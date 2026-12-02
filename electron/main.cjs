const { app, BrowserWindow, dialog } = require('electron');
const net = require('node:net');
const path = require('node:path');

let httpServer = null;
let mainWindow = null;
let selectedPort = null;

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : null;
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForBackend(port) {
  const endpoint = 'http://127.0.0.1:' + port + '/api/health';
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(endpoint);
      if (response.ok) return;
    } catch {
      // The Express server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('The VELO backend did not become ready within 30 seconds.');
}

async function startBackend() {
  selectedPort = await reservePort();
  const projectRoot = app.getAppPath();
  process.chdir(process.resourcesPath);
  process.env.VELO_PROJECT_ROOT = projectRoot;
  process.env.NODE_ENV = 'production';
  process.env.VELO_ELECTRON_MAIN = '1';
  process.env.PORT = String(selectedPort);
  process.env.HOST = '127.0.0.1';

  if (app.isPackaged) {
    const unpacked = path.join(process.resourcesPath, 'app.asar.unpacked', 'compiler');
    process.env.VELO_COMPILER_BIN = path.join(unpacked, 'velo.exe');
    process.env.VELO_COMPILER_CPP = path.join(unpacked, 'velo.cpp');
  } else {
    process.env.VELO_COMPILER_BIN = path.join(projectRoot, 'compiler', 'velo.exe');
    process.env.VELO_COMPILER_CPP = path.join(projectRoot, 'compiler', 'velo.cpp');
  }

  const { startServer } = require(path.join(projectRoot, 'dist-server', 'server.cjs'));
  httpServer = await startServer();
  await waitForBackend(selectedPort);
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 620,
    show: false,
    backgroundColor: '#0B0F17',
    title: 'VELO Studio',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  await mainWindow.loadURL('http://127.0.0.1:' + selectedPort);
}

app.whenReady().then(async () => {
  try {
    await startBackend();
    await createWindow();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    dialog.showErrorBox('VELO Studio could not start', message);
    app.quit();
  }
});

app.on('before-quit', () => {
  if (httpServer) httpServer.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0 && selectedPort) {
    void createWindow();
  }
});
