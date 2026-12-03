import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  bundleVeloProject,
  remapDiagnostics,
  type LineOrigin,
} from './projectBundler.ts';

const execFileAsync = promisify(execFile);

export type ExecutionMode = 'vm' | 'native' | 'both';

export interface DrawCmd {
  kind: 'clear' | 'rect' | 'circle' | 'line' | 'text';
  a: number;
  b: number;
  c: number;
  d: number;
  r: number;
  g: number;
  bl: number;
  text: string;
}

export interface GameFrameResult {
  ok: boolean;
  sessionId?: string;
  width: number;
  height: number;
  commands: DrawCmd[];
  stdout: string;
  execUs: number;
  vmSteps: number;
  error?: string;
  diagnostics?: CompilerDiagnostic[];
}

export interface CompilerDiagnostic {
  severity: string;
  line: number;
  column: number;
  message: string;
  hint: string;
  file?: string;
}

export interface CompilerToken {
  kind: string;
  lexeme: string;
  line: number;
  col: number;
}

export interface BytecodeInstruction {
  addr: number;
  op: string;
  arg1: number;
  arg2: number;
  strArg: string;
  comment: string;
}

export interface CompilerStats {
  lexUs: number;
  parseUs: number;
  checkUs: number;
  codegenUs: number;
  execUs: number;
  constantsFolded: number;
  bytecodeCount: number;
  vmSteps: number;
  tokenCount: number;
  nativeCompileUs?: number;
  nativeExecUs?: number;
}

export interface AstSymbolMeta {
  structs: Array<{ name: string; line?: number; file?: string; fields: Array<{ name: string; type: string }> }>;
  functions: Array<{
    name: string;
    returnType: string;
    line: number;
    file?: string;
    params: Array<{ name: string; mut: boolean; type: string }>;
  }>;
  globals?: Array<{ name: string; type: string; mut: boolean; line: number; file?: string }>;
  tests?: Array<{ name: string; line: number; file?: string }>;
}

export interface VeloTestResult {
  name: string;
  passed: boolean;
  durationUs: number;
  error: string;
  output: string;
}

export interface TestRunResult {
  ok: boolean;
  diagnostics: CompilerDiagnostic[];
  testResults: VeloTestResult[];
  passedCount: number;
  failedCount: number;
  totalUs: number;
  ast: AstSymbolMeta;
  includedFiles?: string[];
}

export interface BuildBinaryResult {
  ok: boolean;
  filename: string;
  binaryBase64: string;
  binarySizeBytes: number;
  nativeCompileUs: number;
  target: string;
  stripped: boolean;
  cppCode: string;
  diagnostics: CompilerDiagnostic[];
  includedFiles?: string[];
}

export interface CompileResult {
  ok: boolean;
  mode: ExecutionMode;
  isGame?: boolean;
  hasCanvas?: boolean;
  canvasWidth?: number;
  canvasHeight?: number;
  drawCmds?: DrawCmd[];
  diagnostics: CompilerDiagnostic[];
  tokens: CompilerToken[];
  ast: AstSymbolMeta;
  bytecode: BytecodeInstruction[];
  cppCode: string;
  stdout: string;
  nativeStdout?: string;
  nativeError?: string;
  stats: CompilerStats;
  includedFiles?: string[];
}

const PROJECT_ROOT = path.resolve(process.env.VELO_PROJECT_ROOT || process.cwd());
const COMPILER_CPP_PATH = process.env.VELO_COMPILER_CPP || path.resolve(PROJECT_ROOT, 'compiler', 'velo.cpp');
const COMPILER_BIN_PATH = process.env.VELO_COMPILER_BIN || path.resolve(PROJECT_ROOT, 'compiler', process.platform === 'win32' ? 'velo.exe' : 'velo');
const HOST_TARGET = `${process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux'}-${process.arch}`;

let ensureBuildPromise: Promise<void> | null = null;

export async function ensureCompilerBinary(): Promise<void> {
  if (ensureBuildPromise) {
    return ensureBuildPromise;
  }
  ensureBuildPromise = (async () => {
    const cppExists = fs.existsSync(COMPILER_CPP_PATH);
    if (!cppExists) {
      throw new Error('Compiler source compiler/velo.cpp not found');
    }
    const binExists = fs.existsSync(COMPILER_BIN_PATH);
    let needsBuild = !binExists;
    // Packaged desktop/mobile builds supply a prebuilt compiler. Rebuild it only when explicitly requested.
    if (binExists && !process.env.VELO_COMPILER_BIN && process.env.VELO_REBUILD_COMPILER === '1') {
      needsBuild = true;
    }
    if (needsBuild) {
      await execFileAsync(
        process.env.CXX || 'g++',
        ['-O3', '-std=c++20', '-Wall', '-Wextra', COMPILER_CPP_PATH, '-o', COMPILER_BIN_PATH],
        { timeout: 30000, maxBuffer: 2 * 1024 * 1024 },
      );
    }
  })().finally(() => {
    ensureBuildPromise = null;
  });
  return ensureBuildPromise;
}

export function getCompilerSource(): string {
  return fs.readFileSync(COMPILER_CPP_PATH, 'utf8');
}

function runVeloBinary(source: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(COMPILER_BIN_PATH, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error('Velo compiler execution timed out after 4000ms'));
      }
    }, 4000);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 2 * 1024 * 1024) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 256 * 1024) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        if (code !== 0 && !stdout.trim().startsWith('{')) {
          reject(new Error(stderr || `Velo compiler exited with code ${code}`));
          return;
        }
        resolve(stdout);
      }
    });

    child.stdin.write(source, 'utf8');
    child.stdin.end();
  });
}

async function runNativeLowering(cppCode: string): Promise<{
  nativeStdout: string;
  nativeCompileUs: number;
  nativeExecUs: number;
  nativeError?: string;
}> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'velo-native-'));
  const cppFile = path.resolve(tmpDir, 'program.cpp');
  const binFile = path.resolve(tmpDir, process.platform === 'win32' ? 'program.exe' : 'program');

  if (!cppFile.startsWith(tmpDir + path.sep) || !binFile.startsWith(tmpDir + path.sep)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw new Error('Invalid temporary compilation path');
  }

  try {
    fs.writeFileSync(cppFile, cppCode, 'utf8');

    const compileStart = process.hrtime.bigint();
    await execFileAsync(process.env.CXX || 'g++', ['-O3', '-std=c++20', cppFile, '-o', binFile], {
      timeout: 30000,
      maxBuffer: 1024 * 1024,
    });
    const compileEnd = process.hrtime.bigint();
    const nativeCompileUs = Number((compileEnd - compileStart) / 1000n);

    const execStart = process.hrtime.bigint();
    const { stdout } = await execFileAsync(binFile, [], {
      timeout: 2500,
      maxBuffer: 1024 * 1024,
    });
    const execEnd = process.hrtime.bigint();
    const nativeExecUs = Number((execEnd - execStart) / 1000n);

    return { nativeStdout: stdout.replace(/\r\n/g, '\n'), nativeCompileUs, nativeExecUs };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Native execution failed';
    return {
      nativeStdout: '',
      nativeCompileUs: 0,
      nativeExecUs: 0,
      nativeError: message,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function prepareBundledSource(
  source: string,
  files?: Record<string, string>,
  entryFile?: string,
): {
  ok: boolean;
  bundledSource: string;
  lineOrigins: LineOrigin[];
  includedFiles?: string[];
  diagnostics: CompilerDiagnostic[];
} {
  if (!files || !entryFile) {
    return { ok: true, bundledSource: source, lineOrigins: [], diagnostics: [] };
  }
  const merged = { ...files, [entryFile]: source };
  const bundled = bundleVeloProject(entryFile, merged);
  return {
    ok: bundled.ok,
    bundledSource: bundled.bundledSource,
    lineOrigins: bundled.lineOrigins,
    includedFiles: bundled.includedFiles,
    diagnostics: bundled.diagnostics as CompilerDiagnostic[],
  };
}

function remapAstLocations(ast: AstSymbolMeta, lineOrigins: LineOrigin[], fallbackFile?: string): AstSymbolMeta {
  if (lineOrigins.length === 0) return ast;
  const mapLoc = (line?: number): { line?: number; file?: string } => {
    if (typeof line === 'number' && line >= 1 && line <= lineOrigins.length) {
      return { line: lineOrigins[line - 1].line, file: lineOrigins[line - 1].file };
    }
    return { line, file: fallbackFile };
  };

  return {
    structs: (ast.structs ?? []).map((s) => {
      const loc = mapLoc(s.line);
      return { ...s, line: loc.line, file: loc.file };
    }),
    functions: (ast.functions ?? []).map((fn) => {
      const loc = mapLoc(fn.line);
      return { ...fn, line: loc.line ?? fn.line, file: loc.file };
    }),
    globals: (ast.globals ?? []).map((g) => {
      const loc = mapLoc(g.line);
      return { ...g, line: loc.line ?? g.line, file: loc.file };
    }),
    tests: (ast.tests ?? []).map((t) => {
      const loc = mapLoc(t.line);
      return { ...t, line: loc.line ?? t.line, file: loc.file };
    }),
  };
}

export async function compileAndRunVelo(
  source: string,
  mode: ExecutionMode = 'vm',
  files?: Record<string, string>,
  entryFile?: string,
): Promise<CompileResult> {
  await ensureCompilerBinary();

  const prepared = prepareBundledSource(source, files, entryFile);
  if (!prepared.ok) {
    return {
      ok: false,
      mode,
      diagnostics: prepared.diagnostics,
      tokens: [],
      ast: { structs: [], functions: [], globals: [], tests: [] },
      bytecode: [],
      cppCode: '',
      stdout: '',
      includedFiles: prepared.includedFiles,
      stats: {
        lexUs: 0,
        parseUs: 0,
        checkUs: 0,
        codegenUs: 0,
        execUs: 0,
        constantsFolded: 0,
        bytecodeCount: 0,
        vmSteps: 0,
        tokenCount: 0,
      },
    };
  }

  const args = mode === 'native' ? ['--no-run'] : [];
  const rawJson = await runVeloBinary(prepared.bundledSource, args);
  const parsed = JSON.parse(rawJson) as Omit<CompileResult, 'mode'>;

  const result: CompileResult = {
    ...parsed,
    mode,
    includedFiles: prepared.includedFiles,
    diagnostics: remapDiagnostics(parsed.diagnostics ?? [], prepared.lineOrigins, entryFile),
    ast: remapAstLocations(parsed.ast ?? { structs: [], functions: [] }, prepared.lineOrigins, entryFile),
  };

  if (result.ok && (mode === 'native' || mode === 'both')) {
    const nativeRes = await runNativeLowering(result.cppCode);
    result.nativeStdout = nativeRes.nativeStdout;
    result.stats.nativeCompileUs = nativeRes.nativeCompileUs;
    result.stats.nativeExecUs = nativeRes.nativeExecUs;
    if (nativeRes.nativeError) {
      result.nativeError = nativeRes.nativeError;
      if (mode === 'native') {
        result.ok = false;
        result.diagnostics.push({
          severity: 'error',
          line: 0,
          column: 0,
          message: nativeRes.nativeError,
          hint: 'Check for infinite loops or arithmetic traps.',
        });
      }
    } else if (mode === 'native') {
      result.stdout = nativeRes.nativeStdout;
    }
  }

  return result;
}

export async function runVeloTests(
  source: string,
  files?: Record<string, string>,
  entryFile?: string,
): Promise<TestRunResult> {
  await ensureCompilerBinary();

  const prepared = prepareBundledSource(source, files, entryFile);
  if (!prepared.ok) {
    return {
      ok: false,
      diagnostics: prepared.diagnostics,
      testResults: [],
      passedCount: 0,
      failedCount: 0,
      totalUs: 0,
      ast: { structs: [], functions: [], globals: [], tests: [] },
      includedFiles: prepared.includedFiles,
    };
  }

  const rawJson = await runVeloBinary(prepared.bundledSource, ['--test']);
  const parsed = JSON.parse(rawJson) as {
    ok: boolean;
    diagnostics: CompilerDiagnostic[];
    testResults?: VeloTestResult[];
    ast: AstSymbolMeta;
  };

  const testResults = parsed.testResults ?? [];
  const passedCount = testResults.filter((t) => t.passed).length;
  const failedCount = testResults.length - passedCount;
  const totalUs = testResults.reduce((acc, t) => acc + t.durationUs, 0);
  const diagnostics = remapDiagnostics(parsed.diagnostics ?? [], prepared.lineOrigins, entryFile);

  return {
    ok: parsed.ok && failedCount === 0 && diagnostics.length === 0,
    diagnostics,
    testResults,
    passedCount,
    failedCount,
    totalUs,
    ast: remapAstLocations(parsed.ast ?? { structs: [], functions: [] }, prepared.lineOrigins, entryFile),
    includedFiles: prepared.includedFiles,
  };
}

export async function buildVeloReleaseBinary(
  source: string,
  files?: Record<string, string>,
  entryFile?: string,
  targetName?: string,
): Promise<BuildBinaryResult> {
  await ensureCompilerBinary();

  const safeBase = (targetName || entryFile || 'velo_app')
    .replace(/\.vl$/i, '')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'velo_app';
  const outputName = `${safeBase}${process.platform === 'win32' ? '.exe' : ''}`;

  const prepared = prepareBundledSource(source, files, entryFile);
  if (!prepared.ok) {
    return {
      ok: false,
      filename: outputName,
      binaryBase64: '',
      binarySizeBytes: 0,
      nativeCompileUs: 0,
      target: HOST_TARGET,
      stripped: true,
      cppCode: '',
      diagnostics: prepared.diagnostics,
      includedFiles: prepared.includedFiles,
    };
  }

  const rawJson = await runVeloBinary(prepared.bundledSource, ['--no-run']);
  const parsed = JSON.parse(rawJson) as {
    ok: boolean;
    cppCode: string;
    diagnostics: CompilerDiagnostic[];
  };

  const diagnostics = remapDiagnostics(parsed.diagnostics ?? [], prepared.lineOrigins, entryFile);
  if (!parsed.ok || !parsed.cppCode || diagnostics.some((d) => d.severity === 'error')) {
    return {
      ok: false,
      filename: outputName,
      binaryBase64: '',
      binarySizeBytes: 0,
      nativeCompileUs: 0,
      target: HOST_TARGET,
      stripped: true,
      cppCode: parsed.cppCode ?? '',
      diagnostics,
      includedFiles: prepared.includedFiles,
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'velo-release-'));
  const cppFile = path.resolve(tmpDir, 'program.cpp');
  const binFile = path.resolve(tmpDir, outputName);

  if (!cppFile.startsWith(tmpDir + path.sep) || !binFile.startsWith(tmpDir + path.sep)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    throw new Error('Invalid temporary release build path');
  }

  try {
    fs.writeFileSync(cppFile, parsed.cppCode, 'utf8');
    const compileStart = process.hrtime.bigint();
    await execFileAsync(process.env.CXX || 'g++', ['-O3', '-std=c++20', '-s', cppFile, '-o', binFile], {
      timeout: 12000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const compileEnd = process.hrtime.bigint();
    const nativeCompileUs = Number((compileEnd - compileStart) / 1000n);
    const binBuf = fs.readFileSync(binFile);
    return {
      ok: true,
      filename: outputName,
      binaryBase64: binBuf.toString('base64'),
      binarySizeBytes: binBuf.byteLength,
      nativeCompileUs,
      target: HOST_TARGET,
      stripped: true,
      cppCode: parsed.cppCode,
      diagnostics: [],
      includedFiles: prepared.includedFiles,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Native release build failed';
    return {
      ok: false,
      filename: outputName,
      binaryBase64: '',
      binarySizeBytes: 0,
      nativeCompileUs: 0,
      target: HOST_TARGET,
      stripped: true,
      cppCode: parsed.cppCode,
      diagnostics: [
        {
          severity: 'error',
          file: entryFile,
          line: 1,
          column: 1,
          message,
          hint: 'Ensure entry program defines fn main() cleanly for standalone native binary export.',
        },
      ],
      includedFiles: prepared.includedFiles,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ============================================================================
// Persistent C++20 VM Game Loop Sessions (--game-loop)
// ============================================================================

interface PendingResolver {
  resolve: (frame: GameFrameResult) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface GameSession {
  id: string;
  child: ChildProcessWithoutNullStreams;
  lineBuffer: string;
  waiters: PendingResolver[];
  queue: Promise<unknown>;
  lastActiveAt: number;
  closed: boolean;
}

const MAX_GAME_SESSIONS = 16;
const SESSION_IDLE_MS = 5 * 60 * 1000;
const gameSessions = new Map<string, GameSession>();

function sanitizeGameKey(rawKey: string): string {
  // Strip CR/LF and non-printable control characters so stdin commands cannot be injected
  return rawKey.replace(/[\r\n\x00-\x1f\x7f]/g, '').slice(0, 32);
}

function sanitizeSourceSentinel(source: string): string {
  return source.replace(/^\s*<<<VELO_EOF>>>\s*$/gm, '// sentinel-stripped');
}

function destroySession(sessionId: string): void {
  const session = gameSessions.get(sessionId);
  if (!session) return;
  gameSessions.delete(sessionId);
  session.closed = true;

  while (session.waiters.length > 0) {
    const waiter = session.waiters.shift()!;
    clearTimeout(waiter.timer);
    waiter.reject(new Error('Game session closed'));
  }

  try {
    if (!session.child.killed) {
      session.child.stdin.write('QUIT\n');
      session.child.stdin.end();
      setTimeout(() => {
        if (!session.child.killed) {
          session.child.kill('SIGKILL');
        }
      }, 150).unref();
    }
  } catch {
    try {
      session.child.kill('SIGKILL');
    } catch {
      // ignore
    }
  }
}

function pruneStaleSessions(): void {
  const now = Date.now();
  for (const [id, session] of gameSessions.entries()) {
    if (session.closed || now - session.lastActiveAt > SESSION_IDLE_MS) {
      destroySession(id);
    }
  }
  while (gameSessions.size >= MAX_GAME_SESSIONS) {
    let oldestId: string | null = null;
    let oldestTs = Infinity;
    for (const [id, session] of gameSessions.entries()) {
      if (session.lastActiveAt < oldestTs) {
        oldestTs = session.lastActiveAt;
        oldestId = id;
      }
    }
    if (oldestId) destroySession(oldestId);
    else break;
  }
}

function readNextFrame(session: GameSession, writePayload: string): Promise<GameFrameResult> {
  const run = async (): Promise<GameFrameResult> => {
    if (session.closed || session.child.killed) {
      throw new Error('Game session is closed');
    }
    session.lastActiveAt = Date.now();

    return new Promise<GameFrameResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = session.waiters.findIndex((w) => w.resolve === resolve);
        if (idx >= 0) session.waiters.splice(idx, 1);
        destroySession(session.id);
        reject(new Error('Game VM tick timed out after 2500ms'));
      }, 2500);

      session.waiters.push({ resolve, reject, timer });
      try {
        session.child.stdin.write(writePayload, 'utf8');
      } catch (err) {
        clearTimeout(timer);
        const idx = session.waiters.findIndex((w) => w.resolve === resolve);
        if (idx >= 0) session.waiters.splice(idx, 1);
        destroySession(session.id);
        reject(err instanceof Error ? err : new Error('Failed to write to game VM'));
      }
    });
  };

  const next = session.queue.then(run, run);
  session.queue = next.catch(() => {});
  return next;
}

export async function startGameSession(
  source: string,
  files?: Record<string, string>,
  entryFile?: string,
): Promise<GameFrameResult> {
  await ensureCompilerBinary();
  pruneStaleSessions();

  const prepared = prepareBundledSource(source, files, entryFile);
  if (!prepared.ok) {
    return {
      ok: false,
      width: 400,
      height: 400,
      commands: [],
      stdout: '',
      execUs: 0,
      vmSteps: 0,
      error: prepared.diagnostics[0]?.message ?? 'Project bundle failed',
      diagnostics: prepared.diagnostics,
    };
  }

  const id = crypto.randomUUID();
  const child = spawn(COMPILER_BIN_PATH, ['--game-loop'], {
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: false,
  });

  const session: GameSession = {
    id,
    child,
    lineBuffer: '',
    waiters: [],
    queue: Promise.resolve(),
    lastActiveAt: Date.now(),
    closed: false,
  };

  child.stdout.on('data', (chunk: Buffer) => {
    session.lineBuffer += chunk.toString('utf8');
    let nlIdx = session.lineBuffer.indexOf('\n');
    while (nlIdx !== -1) {
      const line = session.lineBuffer.slice(0, nlIdx).trim();
      session.lineBuffer = session.lineBuffer.slice(nlIdx + 1);
      if (line.length > 0 && session.waiters.length > 0) {
        const waiter = session.waiters.shift()!;
        clearTimeout(waiter.timer);
        try {
          const parsed = JSON.parse(line) as GameFrameResult;
          waiter.resolve(parsed);
        } catch (err) {
          waiter.reject(err instanceof Error ? err : new Error('Invalid JSON from game VM'));
        }
      }
      nlIdx = session.lineBuffer.indexOf('\n');
    }
  });

  child.on('close', () => {
    session.closed = true;
    while (session.waiters.length > 0) {
      const waiter = session.waiters.shift()!;
      clearTimeout(waiter.timer);
      waiter.reject(new Error('Game VM exited unexpectedly'));
    }
    gameSessions.delete(id);
  });

  child.on('error', (err) => {
    session.closed = true;
    while (session.waiters.length > 0) {
      const waiter = session.waiters.shift()!;
      clearTimeout(waiter.timer);
      waiter.reject(err);
    }
    gameSessions.delete(id);
  });

  gameSessions.set(id, session);

  const payload = `${sanitizeSourceSentinel(prepared.bundledSource)}\n<<<VELO_EOF>>>\n`;
  const frame = await readNextFrame(session, payload);
  if (!frame.ok) {
    destroySession(id);
    if (frame.diagnostics) {
      frame.diagnostics = remapDiagnostics(frame.diagnostics, prepared.lineOrigins, entryFile);
    }
    return frame;
  }
  return { ...frame, sessionId: id };
}

export async function tickGameSession(sessionId: string, key: string): Promise<GameFrameResult | null> {
  const session = gameSessions.get(sessionId);
  if (!session || session.closed) return null;
  const safeKey = sanitizeGameKey(key);
  const frame = await readNextFrame(session, `TICK ${safeKey}\n`);
  return { ...frame, sessionId };
}

export async function resetGameSession(sessionId: string): Promise<GameFrameResult | null> {
  const session = gameSessions.get(sessionId);
  if (!session || session.closed) return null;
  const frame = await readNextFrame(session, 'RESET\n');
  return { ...frame, sessionId };
}

export function stopGameSession(sessionId: string): boolean {
  const existed = gameSessions.has(sessionId);
  destroySession(sessionId);
  return existed;
}

export function stopAllGameSessions(): void {
  for (const id of [...gameSessions.keys()]) {
    destroySession(id);
  }
}

