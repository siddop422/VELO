import express from 'express';
import path from 'node:path';
import {
  buildVeloReleaseBinary,
  compileAndRunVelo,
  ensureCompilerBinary,
  getCompilerSource,
  resetGameSession,
  runVeloTests,
  startGameSession,
  stopAllGameSessions,
  stopGameSession,
  tickGameSession,
  type ExecutionMode,
} from './server/compilerRunner.ts';
import { isValidVeloFilename, sanitizeWorkspaceFiles } from './server/projectBundler.ts';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_SOURCE_LENGTH = 50_000;

function parseProjectPayload(rawBody: unknown): {
  code?: string;
  files?: Record<string, string>;
  entryFile?: string;
  error?: string;
} {
  const body = rawBody as { code?: unknown; files?: unknown; entryFile?: unknown } | undefined;
  if (!body || typeof body.code !== 'string') {
    return { error: 'Missing or invalid "code" string in request body' };
  }
  if (body.code.length === 0) {
    return { error: 'Source code cannot be empty' };
  }
  if (body.code.length > MAX_SOURCE_LENGTH) {
    return { error: `Source code exceeds ${MAX_SOURCE_LENGTH} character limit` };
  }

  let files: Record<string, string> | undefined;
  if (body.files !== undefined) {
    const sanitized = sanitizeWorkspaceFiles(body.files, 32, MAX_SOURCE_LENGTH);
    if (sanitized?.error) {
      return { error: sanitized.error };
    }
    files = sanitized?.files;
  }

  let entryFile: string | undefined;
  if (body.entryFile !== undefined) {
    if (typeof body.entryFile !== 'string' || !isValidVeloFilename(body.entryFile)) {
      return { error: 'Invalid "entryFile" name' };
    }
    entryFile = body.entryFile;
  }

  return { code: body.code, files, entryFile };
}

export async function startServer() {
  await ensureCompilerBinary();

  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', compiler: 'velo-cpp20' });
  });

  app.get('/api/compiler-source', (_req, res) => {
    try {
      const source = getCompilerSource();
      res.json({ filename: 'compiler/velo.cpp', source });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load compiler source';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/compile', async (req, res) => {
    const parsed = parseProjectPayload(req.body);
    if (parsed.error || !parsed.code) {
      res.status(400).json({ error: parsed.error ?? 'Invalid request' });
      return;
    }

    const body = req.body as { mode?: unknown };
    const modeRaw = typeof body.mode === 'string' ? body.mode : 'vm';
    if (modeRaw !== 'vm' && modeRaw !== 'native' && modeRaw !== 'both') {
      res.status(400).json({ error: 'Invalid mode. Must be "vm", "native", or "both"' });
      return;
    }

    try {
      const result = await compileAndRunVelo(
        parsed.code,
        modeRaw as ExecutionMode,
        parsed.files,
        parsed.entryFile,
      );
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Compilation failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/test', async (req, res) => {
    const parsed = parseProjectPayload(req.body);
    if (parsed.error || !parsed.code) {
      res.status(400).json({ error: parsed.error ?? 'Invalid request' });
      return;
    }
    try {
      const result = await runVeloTests(parsed.code, parsed.files, parsed.entryFile);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Test run failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/build-binary', async (req, res) => {
    const parsed = parseProjectPayload(req.body);
    if (parsed.error || !parsed.code) {
      res.status(400).json({ error: parsed.error ?? 'Invalid request' });
      return;
    }
    const body = req.body as { targetName?: unknown };
    const targetName = typeof body.targetName === 'string' ? body.targetName : undefined;
    try {
      const result = await buildVeloReleaseBinary(
        parsed.code,
        parsed.files,
        parsed.entryFile,
        targetName,
      );
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Release binary build failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/game/start', async (req, res) => {
    const parsed = parseProjectPayload(req.body);
    if (parsed.error || !parsed.code) {
      res.status(400).json({ error: parsed.error ?? 'Invalid request' });
      return;
    }
    try {
      const frame = await startGameSession(parsed.code, parsed.files, parsed.entryFile);
      res.json(frame);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start game VM';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/game/tick', async (req, res) => {
    const body = req.body as { sessionId?: unknown; key?: unknown } | undefined;
    if (!body || typeof body.sessionId !== 'string' || body.sessionId.length === 0 || body.sessionId.length > 64) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    const key = typeof body.key === 'string' ? body.key : '';
    try {
      const frame = await tickGameSession(body.sessionId, key);
      if (!frame) {
        res.status(404).json({ error: 'Game session not found or expired' });
        return;
      }
      res.json(frame);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Game tick failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/game/reset', async (req, res) => {
    const body = req.body as { sessionId?: unknown } | undefined;
    if (!body || typeof body.sessionId !== 'string' || body.sessionId.length === 0 || body.sessionId.length > 64) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    try {
      const frame = await resetGameSession(body.sessionId);
      if (!frame) {
        res.status(404).json({ error: 'Game session not found or expired' });
        return;
      }
      res.json(frame);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Game reset failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/game/stop', (req, res) => {
    const body = req.body as { sessionId?: unknown } | undefined;
    if (!body || typeof body.sessionId !== 'string' || body.sessionId.length === 0 || body.sessionId.length > 64) {
      res.status(400).json({ error: 'Invalid sessionId' });
      return;
    }
    const stopped = stopGameSession(body.sessionId);
    res.json({ ok: true, stopped });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.env.VELO_PROJECT_ROOT || process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`Velo Studio server listening on http://${HOST}:${PORT}`);
  });

  const cleanup = () => {
    stopAllGameSessions();
    server.close();
  };
  process.on('SIGTERM', cleanup);
  process.on('SIGINT', cleanup);
  return server;
}

if (process.env.VELO_ELECTRON_MAIN !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start Velo Studio server:', err);
    process.exit(1);
  });
}
