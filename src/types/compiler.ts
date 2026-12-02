export type ExecutionMode = 'vm' | 'native' | 'both';

export type ActivePage = 'workbench' | 'examples' | 'guide' | 'compiler';

export type InspectorTab = 'output' | 'tests' | 'preview' | 'export' | 'bytecode' | 'cpp' | 'ast';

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
