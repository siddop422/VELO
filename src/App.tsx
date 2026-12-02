import { apiFetch } from './utils/api';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CodeEditor } from './components/CodeEditor';
import { CompilerSourceView } from './components/CompilerSourceView';
import { ExamplesView } from './components/ExamplesView';
import { InspectorPanel } from './components/InspectorPanel';
import { LanguageGuideView } from './components/LanguageGuideView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import type {
  ActivePage,
  BuildBinaryResult,
  CompileResult,
  ExecutionMode,
  InspectorTab,
  TestRunResult,
} from './types/compiler';
import { type VeloExample } from './utils/veloLanguage';
import {
  closeWorkspaceTab,
  createInitialWorkspaceState,
  createWorkspaceFile,
  deleteWorkspaceFile,
  loadWorkspaceFromStorage,
  markWorkspaceFilesSaved,
  openExampleIntoWorkspace,
  openWorkspaceTab,
  renameWorkspaceFile,
  saveWorkspaceToStorage,
  toProjectFilesMap,
  updateWorkspaceFileContent,
  type WorkspaceState,
} from './utils/workspace';

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('workbench');
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspaceFromStorage());
  const [activeExampleId, setActiveExampleId] = useState<string | null>(null);
  const [mode, setMode] = useState<ExecutionMode>('vm');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('output');

  const [result, setResult] = useState<CompileResult | null>(null);
  const [compiledSource, setCompiledSource] = useState<string>('');
  const [compileRunId, setCompileRunId] = useState<number>(0);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const [testResult, setTestResult] = useState<TestRunResult | null>(null);
  const [isTesting, setIsTesting] = useState<boolean>(false);

  const [buildResult, setBuildResult] = useState<BuildBinaryResult | null>(null);
  const [isBuildingBinary, setIsBuildingBinary] = useState<boolean>(false);

  const [networkError, setNetworkError] = useState<string | null>(null);
  const [jumpToRequest, setJumpToRequest] = useState<{
    line: number;
    column?: number;
    nonce: number;
  } | null>(null);

  const activeFileName = workspace.activeFile;
  const code = workspace.files[activeFileName]?.content ?? '';
  const projectFiles = useMemo(() => toProjectFilesMap(workspace), [workspace]);

  // Persist multi-file workspace automatically
  useEffect(() => {
    saveWorkspaceToStorage(workspace);
  }, [workspace]);

  const runCompile = useCallback(
    async (
      sourceCode: string,
      execMode: ExecutionMode,
      allFiles: Record<string, string>,
      entryFile: string,
    ) => {
      setIsRunning(true);
      setNetworkError(null);
      try {
        const res = await apiFetch('/api/compile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: sourceCode,
            mode: execMode,
            files: allFiles,
            entryFile,
          }),
        });
        const data = (await res.json()) as CompileResult & { error?: string };
        if (!res.ok) {
          setNetworkError(data.error || `Server error (${res.status})`);
          setResult(null);
          return;
        }
        setResult(data);
        setCompiledSource(sourceCode);
        setCompileRunId((prev) => prev + 1);
        setWorkspace((prev) => markWorkspaceFilesSaved(prev, [entryFile]));
        if (!data.ok) {
          setInspectorTab('output');
        } else if (data.isGame || data.hasCanvas) {
          setInspectorTab('preview');
        }
      } catch (err) {
        setNetworkError(err instanceof Error ? err.message : 'Unable to reach compiler server');
      } finally {
        setIsRunning(false);
      }
    },
    [],
  );

  const runTests = useCallback(
    async (sourceCode: string, allFiles: Record<string, string>, entryFile: string) => {
      setIsTesting(true);
      setNetworkError(null);
      setInspectorTab('tests');
      try {
        const res = await apiFetch('/api/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: sourceCode,
            files: allFiles,
            entryFile,
          }),
        });
        const data = (await res.json()) as TestRunResult & { error?: string };
        if (!res.ok) {
          setNetworkError(data.error || `Test runner failed (${res.status})`);
          return;
        }
        setTestResult(data);
      } catch (err) {
        setNetworkError(err instanceof Error ? err.message : 'Unable to reach test runner');
      } finally {
        setIsTesting(false);
      }
    },
    [],
  );

  const runBuildBinary = useCallback(async () => {
    setIsBuildingBinary(true);
    setNetworkError(null);
    setInspectorTab('export');
    try {
      const res = await apiFetch('/api/build-binary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          files: projectFiles,
          entryFile: activeFileName,
          targetName: activeFileName.replace(/\.vl$/, ''),
        }),
      });
      const data = (await res.json()) as BuildBinaryResult & { error?: string };
      if (!res.ok) {
        setNetworkError(data.error || `Release build failed (${res.status})`);
        return;
      }
      setBuildResult(data);
    } catch (err) {
      setNetworkError(err instanceof Error ? err.message : 'Unable to reach release builder');
    } finally {
      setIsBuildingBinary(false);
    }
  }, [code, projectFiles, activeFileName]);

  // Compile active workspace entry file once on mount
  useEffect(() => {
    const initial = loadWorkspaceFromStorage();
    const entry = initial.activeFile;
    const entryCode = initial.files[entry]?.content ?? '';
    if (entryCode) {
      void runCompile(entryCode, 'vm', toProjectFilesMap(initial), entry);
    }
  }, [runCompile]);

  const handleRunButton = () => {
    if (activePage !== 'workbench') {
      setActivePage('workbench');
    }
    void runCompile(code, mode, projectFiles, activeFileName);
  };

  const handleCodeChange = (nextCode: string) => {
    setWorkspace((prev) => updateWorkspaceFileContent(prev, prev.activeFile, nextCode));
  };

  const handleSelectFile = (filename: string) => {
    const nextWs = openWorkspaceTab(workspace, filename);
    setWorkspace(nextWs);
    setActiveExampleId(null);
    const nextCode = nextWs.files[filename]?.content ?? '';
    if (filename === 'snake_game.vl') {
      setInspectorTab('preview');
    }
    void runCompile(nextCode, mode, toProjectFilesMap(nextWs), filename);
  };

  const handleCreateFile = (rawName: string, content?: string) => {
    const res = createWorkspaceFile(workspace, rawName, content);
    if (res.error || !res.createdName) {
      return { error: res.error };
    }
    setWorkspace(res.state);
    setActiveExampleId(null);
    return {};
  };

  const handleQuickCreateFile = () => {
    let idx = 1;
    while (workspace.files[`module_${idx}.vl`]) idx++;
    handleCreateFile(`module_${idx}.vl`);
  };

  const handleRenameFile = (oldName: string, rawNewName: string) => {
    const res = renameWorkspaceFile(workspace, oldName, rawNewName);
    if (res.error) return { error: res.error };
    setWorkspace(res.state);
    return {};
  };

  const handleDeleteFile = (filename: string) => {
    setWorkspace((prev) => deleteWorkspaceFile(prev, filename));
  };

  const handleDownloadFile = (filename: string) => {
    const file = workspace.files[filename];
    if (!file) return;
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    setWorkspace((prev) => markWorkspaceFilesSaved(prev, [filename]));
  };

  const handleCloseTab = (filename: string) => {
    setWorkspace((prev) => closeWorkspaceTab(prev, filename));
  };

  const handleSelectExample = (example: VeloExample) => {
    const opened = openExampleIntoWorkspace(workspace, example.id, example.code);
    setWorkspace(opened.state);
    setActiveExampleId(example.id);
    setActivePage('workbench');
    setInspectorTab(example.id === 'snake' || example.id === 'toolkit-demo' ? 'preview' : 'output');
    void runCompile(example.code, mode, toProjectFilesMap(opened.state), opened.filename);
  };

  const handleResetWorkspace = () => {
    const fresh = createInitialWorkspaceState();
    setWorkspace(fresh);
    setActiveExampleId(null);
    setTestResult(null);
    setBuildResult(null);
    setInspectorTab('output');
    void runCompile(
      fresh.files[fresh.activeFile].content,
      mode,
      toProjectFilesMap(fresh),
      fresh.activeFile,
    );
  };

  const handleChangeMode = (nextMode: ExecutionMode) => {
    setMode(nextMode);
    void runCompile(code, nextMode, projectFiles, activeFileName);
  };

  const handleJumpToLocation = (file: string, line: number, column = 1) => {
    if (workspace.files[file] && file !== activeFileName) {
      setWorkspace((prev) => openWorkspaceTab(prev, file));
    }
    setJumpToRequest({ line, column, nonce: Date.now() + Math.random() });
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0F17] text-slate-100 overflow-x-hidden lg:overflow-hidden">
      <TopBar
        activePage={activePage}
        onSelectPage={setActivePage}
        onRun={handleRunButton}
        isRunning={isRunning}
      />

      {activePage === 'workbench' && (
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <Sidebar
            files={workspace.files}
            activeFile={activeFileName}
            onSelectFile={handleSelectFile}
            onCreateFile={handleCreateFile}
            onRenameFile={handleRenameFile}
            onDeleteFile={handleDeleteFile}
            onDownloadFile={handleDownloadFile}
            onResetWorkspace={handleResetWorkspace}
            activeExampleId={activeExampleId}
            onSelectExample={handleSelectExample}
          />
          <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:flex-row">
            <CodeEditor
              code={code}
              onChange={handleCodeChange}
              onRun={() => void runCompile(code, mode, projectFiles, activeFileName)}
              diagnostics={result?.diagnostics ?? []}
              activeFileName={activeFileName}
              openTabs={workspace.openTabs}
              files={workspace.files}
              onSelectTab={handleSelectFile}
              onCloseTab={handleCloseTab}
              onQuickCreateFile={handleQuickCreateFile}
              onDownloadActive={() => handleDownloadFile(activeFileName)}
              jumpToRequest={jumpToRequest}
            />
            <InspectorPanel
              mode={mode}
              onChangeMode={handleChangeMode}
              activeTab={inspectorTab}
              onChangeTab={setInspectorTab}
              result={result}
              testResult={testResult}
              isTesting={isTesting}
              onRunTests={() => void runTests(code, projectFiles, activeFileName)}
              buildResult={buildResult}
              isBuildingBinary={isBuildingBinary}
              onBuildBinary={() => void runBuildBinary()}
              sourceCode={compiledSource}
              projectFiles={projectFiles}
              activeFileName={activeFileName}
              compileRunId={compileRunId}
              isRunning={isRunning}
              networkError={networkError}
              onRun={() => void runCompile(code, mode, projectFiles, activeFileName)}
              onJumpToLocation={handleJumpToLocation}
            />
          </div>
        </main>
      )}

      {activePage === 'examples' && <ExamplesView onOpenExample={handleSelectExample} />}
      {activePage === 'guide' && <LanguageGuideView onOpenExample={handleSelectExample} />}
      {activePage === 'compiler' && <CompilerSourceView />}
    </div>
  );
}
