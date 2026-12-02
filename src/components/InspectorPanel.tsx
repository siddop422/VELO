import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FlaskConical,
  Hammer,
  Package,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import type {
  BuildBinaryResult,
  CompileResult,
  ExecutionMode,
  InspectorTab,
  TestRunResult,
} from '../types/compiler';
import { formatMicroseconds } from '../utils/veloLanguage';
import { GamePreview } from './GamePreview';

interface InspectorPanelProps {
  mode: ExecutionMode;
  onChangeMode: (mode: ExecutionMode) => void;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  result: CompileResult | null;
  testResult: TestRunResult | null;
  isTesting: boolean;
  onRunTests: () => void;
  buildResult: BuildBinaryResult | null;
  isBuildingBinary: boolean;
  onBuildBinary: () => void;
  sourceCode: string;
  projectFiles: Record<string, string>;
  activeFileName: string;
  compileRunId: number;
  isRunning: boolean;
  networkError: string | null;
  onRun: () => void;
  onJumpToLocation: (file: string, line: number, column?: number) => void;
}

const MODES: Array<{ id: ExecutionMode; label: string }> = [
  { id: 'vm', label: 'Velo VM' },
  { id: 'native', label: 'Native (-O3)' },
  { id: 'both', label: 'Compare Both' },
];

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'output', label: 'Output' },
  { id: 'tests', label: 'Tests' },
  { id: 'preview', label: 'Preview' },
  { id: 'export', label: 'Export' },
  { id: 'bytecode', label: 'Bytecode' },
  { id: 'cpp', label: 'C++20' },
  { id: 'ast', label: 'Symbols' },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadBase64Binary(base64: string, filename: string) {
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function downloadTextFile(text: string, filename: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function InspectorPanel({
  mode,
  onChangeMode,
  activeTab,
  onChangeTab,
  result,
  testResult,
  isTesting,
  onRunTests,
  buildResult,
  isBuildingBinary,
  onBuildBinary,
  sourceCode,
  projectFiles,
  activeFileName,
  compileRunId,
  isRunning,
  networkError,
  onRun,
  onJumpToLocation,
}: InspectorPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <section
      aria-label="Compiler output and internals"
      className="flex flex-col flex-1 min-w-0 min-h-[360px] lg:min-h-0 bg-[#111723]"
    >
      {/* Execution Mode Bar */}
      <div className="px-4 py-2 border-b border-slate-800/80 bg-[#0E131D] flex items-center justify-between gap-2 shrink-0">
        <div
          role="group"
          aria-label="Execution engine"
          className="inline-flex items-center p-0.5 rounded-md bg-[#0B0F17] border border-slate-800"
        >
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeMode(m.id)}
                aria-pressed={active}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  active ? 'bg-slate-800 text-amber-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRunTests}
          disabled={isTesting}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <FlaskConical className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>{isTesting ? 'Testing…' : 'Run Tests'}</span>
        </button>
      </div>

      {/* Inspector Stage Tabs */}
      <div
        role="tablist"
        aria-label="Compiler inspection views"
        className="px-4 py-1.5 border-b border-slate-800/80 bg-[#0C111B] flex items-center gap-1 overflow-x-auto shrink-0"
      >
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeTab(t.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                active ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
              {t.id === 'tests' && testResult && testResult.testResults.length > 0 && (
                <span
                  className={`ml-1.5 tabular-nums ${
                    testResult.failedCount > 0 ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {testResult.passedCount}/{testResult.testResults.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Real Compiler Timing Strip */}
      {result && (
        <div className="px-4 py-2 border-b border-slate-800/70 bg-[#0E131D]/60 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 tabular-nums shrink-0">
          <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap">
            {result.ok ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                <span className="text-emerald-400">Compiled</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                <span className="text-red-400">
                  {result.diagnostics.length} {result.diagnostics.length === 1 ? 'Error' : 'Errors'}
                </span>
              </>
            )}
          </span>
          {result.includedFiles && result.includedFiles.length > 1 && (
            <>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <span className="whitespace-nowrap">{result.includedFiles.length} modules linked</span>
            </>
          )}
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span
            className="whitespace-nowrap"
            title={`Lex ${formatMicroseconds(result.stats.lexUs)} · Parse ${formatMicroseconds(result.stats.parseUs)} · Check ${formatMicroseconds(result.stats.checkUs)}`}
          >
            Frontend {formatMicroseconds(result.stats.lexUs + result.stats.parseUs + result.stats.checkUs)}
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span className="whitespace-nowrap">Folded {result.stats.constantsFolded}</span>
          {result.mode !== 'native' && result.ok && (
            <>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <span className="text-slate-200 font-medium whitespace-nowrap">
                VM {formatMicroseconds(result.stats.execUs)}
              </span>
            </>
          )}
          {(result.mode === 'native' || result.mode === 'both') && result.ok && (
            <>
              <span className="text-slate-700" aria-hidden="true">·</span>
              <span className="text-amber-400 font-medium whitespace-nowrap">
                Native {formatMicroseconds(result.stats.nativeExecUs)}
              </span>
            </>
          )}
        </div>
      )}

      {/* Main Inspector Body */}
      <div className="flex-1 min-h-0 overflow-auto p-4">
        {isRunning && !result && activeTab === 'output' && (
          <div className="space-y-3 animate-pulse" aria-busy="true">
            <div className="h-4 w-48 bg-slate-800 rounded" />
            <div className="h-24 w-full bg-slate-800/70 rounded" />
          </div>
        )}

        {networkError && (
          <div role="alert" className="mb-4 p-4 rounded-md border border-red-500/30 bg-red-950/20 text-sm text-red-200">
            <div className="font-semibold text-red-300">Compiler Request Failed</div>
            <p className="mt-1 text-xs text-red-200/80">{networkError}</p>
          </div>
        )}

        {!isRunning && !result && !networkError && activeTab === 'output' && (
          <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
            <Terminal className="w-8 h-8 text-slate-600 mb-3" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-200">Ready to Compile</h2>
            <p className="mt-1 text-xs text-slate-400 max-w-sm">
              Run your Velo program through the C++20 compiler to inspect output, bytecode IR, and native lowering.
            </p>
            <button
              type="button"
              onClick={onRun}
              className="mt-4 px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors"
            >
              Run Program
            </button>
          </div>
        )}

        {/* OUTPUT TAB */}
        {result && activeTab === 'output' && (
          <div className="space-y-4">
            {result.diagnostics.length > 0 && (
              <div className="space-y-2" role="region" aria-label="Compiler diagnostics">
                {result.diagnostics.map((d, idx) => {
                  const targetFile = d.file || activeFileName;
                  const canJump = d.line > 0;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!canJump}
                      onClick={() => canJump && onJumpToLocation(targetFile, d.line, d.column)}
                      className={`w-full text-left p-3.5 rounded-md border border-red-500/35 bg-red-950/25 space-y-1.5 transition-colors ${
                        canJump ? 'hover:bg-red-950/40 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-mono text-red-300 tabular-nums">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" aria-hidden="true" />
                        <span className="font-semibold">Error</span>
                        {d.file && (
                          <>
                            <span className="text-red-500/60" aria-hidden="true">·</span>
                            <span>{d.file}</span>
                          </>
                        )}
                        {d.line > 0 && (
                          <>
                            <span className="text-red-500/60" aria-hidden="true">·</span>
                            <span>
                              Line {d.line}, Col {d.column}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-red-100">{d.message}</p>
                      {d.hint && (
                        <p className="text-xs text-amber-300/90 font-mono">Hint: {d.hint}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {result.ok && result.mode === 'both' && (
              <div className="border border-slate-800 rounded-md overflow-hidden">
                <div className="px-3.5 py-2 bg-[#0E131D] border-b border-slate-800 text-xs font-semibold text-slate-300">
                  Execution Engine Comparison
                </div>
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-slate-400">
                      <th className="py-2 px-3.5 font-medium">Backend</th>
                      <th className="py-2 px-3.5 font-medium text-right">Compile Time</th>
                      <th className="py-2 px-3.5 font-medium text-right">Execution Time</th>
                      <th className="py-2 px-3.5 font-medium text-right">Work / Steps</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 tabular-nums font-mono">
                    <tr className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-3.5 font-sans text-slate-200">Velo C++ Bytecode VM</td>
                      <td className="py-2.5 px-3.5 text-right text-slate-300">
                        {formatMicroseconds(
                          result.stats.lexUs +
                            result.stats.parseUs +
                            result.stats.checkUs +
                            result.stats.codegenUs,
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-slate-200">
                        {formatMicroseconds(result.stats.execUs)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-slate-400">
                        {result.stats.vmSteps.toLocaleString()} steps
                      </td>
                    </tr>
                    <tr className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-3.5 font-sans text-amber-300">Native C++20 (-O3)</td>
                      <td className="py-2.5 px-3.5 text-right text-slate-300">
                        {formatMicroseconds(result.stats.nativeCompileUs)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-amber-400 font-semibold">
                        {formatMicroseconds(result.stats.nativeExecUs)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-slate-400">Machine binary</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {result.ok && (
              <div className="border border-slate-800 rounded-md overflow-hidden bg-[#0B0F17]">
                <div className="px-3.5 py-2 border-b border-slate-800/80 bg-[#0E131D] flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">Program Output</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(result.stdout)}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-100 transition-colors px-2 py-1 rounded hover:bg-slate-800/60"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre
                  data-testid="program-stdout"
                  className="p-3.5 font-mono text-[13px] leading-6 text-slate-100 whitespace-pre-wrap break-words"
                >
                  {result.stdout.length > 0 ? result.stdout : '(Program exited with no output)'}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* TESTS TAB */}
        {activeTab === 'tests' && (
          <div className="space-y-4">
            <div className="border border-slate-800 rounded-md bg-[#0E131D] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-xs font-semibold text-slate-200">Velo Unit Test Runner</h2>
                <p className="text-xs text-slate-400 tabular-nums">
                  {testResult
                    ? `${testResult.passedCount} passed · ${testResult.failedCount} failed · ${formatMicroseconds(testResult.totalUs)}`
                    : 'Execute all test "..." blocks across your workspace modules.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onRunTests}
                disabled={isTesting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isTesting ? 'Running…' : 'Run All Tests'}</span>
              </button>
            </div>

            {testResult && testResult.diagnostics.length > 0 && (
              <div className="space-y-2">
                {testResult.diagnostics.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => d.line > 0 && onJumpToLocation(d.file || activeFileName, d.line, d.column)}
                    className="w-full text-left p-3 rounded-md border border-red-500/35 bg-red-950/25 space-y-1 hover:bg-red-950/40"
                  >
                    <div className="text-xs font-mono text-red-300 tabular-nums">
                      {d.file ? `${d.file} · ` : ''}Line {d.line}, Col {d.column}
                    </div>
                    <div className="text-xs text-red-100">{d.message}</div>
                  </button>
                ))}
              </div>
            )}

            {testResult && testResult.testResults.length === 0 && testResult.diagnostics.length === 0 && (
              <div className="border border-slate-800 rounded-md bg-[#0B0F17] p-6 text-center space-y-1.5">
                <div className="text-sm font-semibold text-slate-200">No Test Blocks Found</div>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Add <code className="font-mono text-amber-400">test &quot;name&quot; {'{ assert_eq(a, b) }'}</code> in your entry module or imported files.
                </p>
              </div>
            )}

            {testResult && testResult.testResults.length > 0 && (
              <div className="border border-slate-800 rounded-md overflow-hidden bg-[#0B0F17] divide-y divide-slate-800/70">
                {testResult.testResults.map((tr, idx) => (
                  <div key={`${tr.name}-${idx}`} className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {tr.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
                        )}
                        <span className="text-xs font-medium text-slate-100 truncate">{tr.name}</span>
                      </div>
                      <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                        {formatMicroseconds(tr.durationUs)}
                      </span>
                    </div>
                    {tr.error && (
                      <div className="pl-6 font-mono text-xs text-red-300">{tr.error}</div>
                    )}
                    {tr.output && (
                      <pre className="ml-6 p-2 rounded bg-[#0E131D] font-mono text-[11px] text-slate-300 whitespace-pre-wrap">
                        {tr.output}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PREVIEW TAB */}
        {result && activeTab === 'preview' && (
          <GamePreview
            sourceCode={sourceCode}
            compileRunId={compileRunId}
            isGame={Boolean(result.ok && result.isGame)}
            hasCanvas={Boolean(result.ok && result.hasCanvas)}
            staticWidth={result.canvasWidth}
            staticHeight={result.canvasHeight}
            staticCommands={result.drawCmds}
            projectFiles={projectFiles}
            entryFile={activeFileName}
          />
        )}

        {/* EXPORT TAB */}
        {activeTab === 'export' && (
          <div className="space-y-4">
            <div className="border border-slate-800 rounded-md bg-[#0E131D] p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-100">Release Binary Builder</h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Bundle workspace imports from <code className="font-mono text-slate-200">{activeFileName}</code>, lower to C++20, and compile a stripped <code className="font-mono text-amber-400">-O3 -s</code> native executable.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onBuildBinary}
                  disabled={isBuildingBinary}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <Hammer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isBuildingBinary ? 'Compiling Release…' : 'Build Release Binary'}</span>
                </button>
              </div>
            </div>

            {buildResult && buildResult.diagnostics.length > 0 && (
              <div className="space-y-2">
                {buildResult.diagnostics.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => d.line > 0 && onJumpToLocation(d.file || activeFileName, d.line, d.column)}
                    className="w-full text-left p-3 rounded-md border border-red-500/35 bg-red-950/25 space-y-1 hover:bg-red-950/40"
                  >
                    <div className="text-xs font-mono text-red-300 tabular-nums">
                      {d.file ? `${d.file} · ` : ''}Line {d.line}, Col {d.column}
                    </div>
                    <div className="text-xs text-red-100">{d.message}</div>
                  </button>
                ))}
              </div>
            )}

            {buildResult && buildResult.ok && (
              <div className="border border-slate-800 rounded-md bg-[#0B0F17] p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                    <span className="font-mono text-sm font-semibold text-slate-100">
                      {buildResult.filename}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-emerald-400 tabular-nums">
                    {formatBytes(buildResult.binarySizeBytes)} · {buildResult.target}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-2.5 rounded bg-[#0E131D] border border-slate-800/80">
                    <div className="text-slate-500">Compile Latency</div>
                    <div className="mt-0.5 font-mono text-slate-200 font-medium">
                      {formatMicroseconds(buildResult.nativeCompileUs)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-[#0E131D] border border-slate-800/80">
                    <div className="text-slate-500">Optimization</div>
                    <div className="mt-0.5 font-mono text-amber-400 font-medium">C++20 -O3 -s</div>
                  </div>
                  <div className="p-2.5 rounded bg-[#0E131D] border border-slate-800/80 col-span-2 sm:col-span-1">
                    <div className="text-slate-500">Linked Modules</div>
                    <div className="mt-0.5 font-mono text-slate-200 font-medium">
                      {buildResult.includedFiles?.length ?? 1}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => downloadBase64Binary(buildResult.binaryBase64, buildResult.filename)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-[#0B0F17] text-xs font-semibold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download Native Binary</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTextFile(buildResult.cppCode, `${buildResult.filename}.cpp`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download C++20 Source</span>
                  </button>
                </div>

                <div className="p-3 rounded bg-[#0E131D] border border-slate-800/70 font-mono text-xs text-slate-400">
                  Run locally: <span className="text-slate-200">chmod +x {buildResult.filename} &amp;&amp; ./{buildResult.filename}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* BYTECODE TAB */}
        {result && activeTab === 'bytecode' && (
          <div className="border border-slate-800 rounded-md overflow-hidden bg-[#0B0F17]">
            <div className="px-3.5 py-2 border-b border-slate-800/80 bg-[#0E131D] flex items-center justify-between gap-2 text-xs text-slate-300">
              <span className="font-semibold">Bytecode Disassembly</span>
              <span className="text-slate-500 tabular-nums">{result.stats.bytecodeCount} instructions</span>
            </div>
            {result.bytecode.length === 0 ? (
              <div className="p-4 text-xs text-slate-400">
                Fix compilation errors to inspect generated bytecode instructions.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left font-mono border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-500">
                      <th className="py-2 px-3 font-medium">Addr</th>
                      <th className="py-2 px-3 font-medium">Opcode</th>
                      <th className="py-2 px-3 font-medium">Operand</th>
                      <th className="py-2 px-3 font-medium">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {result.bytecode.map((ins) => (
                      <tr key={ins.addr} className="hover:bg-slate-800/30">
                        <td className="py-1.5 px-3 text-slate-500">{String(ins.addr).padStart(4, '0')}</td>
                        <td className="py-1.5 px-3 text-amber-400 font-medium">{ins.op}</td>
                        <td className="py-1.5 px-3 text-slate-200">
                          {ins.strArg ? `"${ins.strArg}"` : ins.arg1 !== 0 || ins.op.startsWith('JMP') || ins.op.includes('LOCAL') ? ins.arg1 : '—'}
                        </td>
                        <td className="py-1.5 px-3 text-slate-500">{ins.comment}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* CPP TAB */}
        {result && activeTab === 'cpp' && (
          <div className="border border-slate-800 rounded-md overflow-hidden bg-[#0B0F17]">
            <div className="px-3.5 py-2 border-b border-slate-800/80 bg-[#0E131D] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-300">Lowered C++20 Output</span>
              {result.cppCode && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => downloadTextFile(result.cppCode, `${activeFileName.replace(/\.vl$/, '')}.cpp`)}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-100 transition-colors px-2 py-1 rounded hover:bg-slate-800/60"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Save .cpp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(result.cppCode)}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-100 transition-colors px-2 py-1 rounded hover:bg-slate-800/60"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>
            <pre className="p-3.5 font-mono text-[12px] leading-6 text-slate-200 overflow-x-auto whitespace-pre">
              {result.cppCode || 'Fix compilation errors to inspect generated C++20 code.'}
            </pre>
          </div>
        )}

        {/* AST & SYMBOLS OUTLINE TAB */}
        {result && activeTab === 'ast' && (
          <div className="space-y-4">
            <div className="border border-slate-800 rounded-md overflow-hidden bg-[#0B0F17]">
              <div className="px-3.5 py-2 border-b border-slate-800/80 bg-[#0E131D] text-xs font-semibold text-slate-300 tabular-nums">
                Symbol Outline ({result.ast.structs.length} structs · {result.ast.functions.length} fn · {result.ast.globals?.length ?? 0} globals · {result.ast.tests?.length ?? 0} tests)
              </div>
              <div className="p-2 space-y-1 text-xs font-mono">
                {result.ast.structs.map((s) => (
                  <button
                    key={`struct-${s.name}`}
                    type="button"
                    onClick={() => s.line && onJumpToLocation(s.file || activeFileName, s.line)}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800/60 flex items-center justify-between gap-2 text-slate-200"
                  >
                    <span className="truncate">
                      <span className="text-amber-400">struct</span> {s.name}{' '}
                      <span className="text-slate-400">
                        {'{ '}
                        {s.fields.map((f) => `${f.name}: ${f.type}`).join(', ')}
                        {' }'}
                      </span>
                    </span>
                    <span className="text-slate-500 tabular-nums shrink-0">
                      {s.file ? `${s.file}:` : ''}L{s.line ?? 1}
                    </span>
                  </button>
                ))}
                {(result.ast.globals ?? []).map((g) => (
                  <button
                    key={`global-${g.name}`}
                    type="button"
                    onClick={() => onJumpToLocation(g.file || activeFileName, g.line)}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800/60 flex items-center justify-between gap-2 text-slate-200"
                  >
                    <span className="truncate">
                      <span className="text-amber-400">{g.mut ? 'mut' : 'let'}</span> {g.name}:{' '}
                      <span className="text-sky-400">{g.type}</span>
                    </span>
                    <span className="text-slate-500 tabular-nums shrink-0">
                      {g.file ? `${g.file}:` : ''}L{g.line}
                    </span>
                  </button>
                ))}
                {result.ast.functions.map((fn) => (
                  <button
                    key={`fn-${fn.name}`}
                    type="button"
                    onClick={() => onJumpToLocation(fn.file || activeFileName, fn.line)}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800/60 flex items-center justify-between gap-2 text-slate-200"
                  >
                    <span className="truncate">
                      <span className="text-amber-400">fn</span> {fn.name}(
                      <span className="text-sky-300">
                        {fn.params.map((p) => `${p.mut ? 'mut ' : ''}${p.name}: ${p.type}`).join(', ')}
                      </span>
                      ) -&gt; <span className="text-emerald-400">{fn.returnType}</span>
                    </span>
                    <span className="text-slate-500 tabular-nums shrink-0">
                      {fn.file ? `${fn.file}:` : ''}L{fn.line}
                    </span>
                  </button>
                ))}
                {(result.ast.tests ?? []).map((t, i) => (
                  <button
                    key={`test-${t.name}-${i}`}
                    type="button"
                    onClick={() => onJumpToLocation(t.file || activeFileName, t.line)}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800/60 flex items-center justify-between gap-2 text-slate-200"
                  >
                    <span className="truncate">
                      <span className="text-emerald-400">test</span> &quot;{t.name}&quot;
                    </span>
                    <span className="text-slate-500 tabular-nums shrink-0">
                      {t.file ? `${t.file}:` : ''}L{t.line}
                    </span>
                  </button>
                ))}
                {result.ast.structs.length === 0 &&
                  result.ast.functions.length === 0 &&
                  (result.ast.globals?.length ?? 0) === 0 &&
                  (result.ast.tests?.length ?? 0) === 0 && (
                    <div className="px-2 py-2 text-slate-500">No declarations parsed.</div>
                  )}
              </div>
            </div>

            <div className="border border-slate-800 rounded-md overflow-hidden bg-[#0B0F17]">
              <div className="px-3.5 py-2 border-b border-slate-800/80 bg-[#0E131D] flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold">Lexer Token Stream</span>
                <span className="text-slate-500 tabular-nums">{result.stats.tokenCount} total tokens</span>
              </div>
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-xs text-left font-mono border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-500">
                      <th className="py-1.5 px-3 font-medium">Pos</th>
                      <th className="py-1.5 px-3 font-medium">Kind</th>
                      <th className="py-1.5 px-3 font-medium">Lexeme</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/50">
                    {result.tokens.map((tok, i) => (
                      <tr key={i} className="hover:bg-slate-800/30">
                        <td className="py-1 px-3 text-slate-500">
                          {tok.line}:{tok.col}
                        </td>
                        <td className="py-1 px-3 text-sky-400">{tok.kind}</td>
                        <td className="py-1 px-3 text-slate-200">{tok.lexeme}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
