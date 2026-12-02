import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Code2,
  Download,
  FileCode2,
  FilePlus2,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { VELO_EXAMPLES, type VeloExample } from '../utils/veloLanguage';
import { normalizeVeloFilename, type WorkspaceFile } from '../utils/workspace';

interface SidebarProps {
  files: Record<string, WorkspaceFile>;
  activeFile: string;
  onSelectFile: (filename: string) => void;
  onCreateFile: (rawName: string, content?: string) => { error?: string };
  onRenameFile: (oldName: string, rawNewName: string) => { error?: string };
  onDeleteFile: (filename: string) => void;
  onDownloadFile: (filename: string) => void;
  onResetWorkspace: () => void;
  activeExampleId: string | null;
  onSelectExample: (example: VeloExample) => void;
}

export function Sidebar({
  files,
  activeFile,
  onSelectFile,
  onCreateFile,
  onRenameFile,
  onDeleteFile,
  onDownloadFile,
  onResetWorkspace,
  activeExampleId,
  onSelectExample,
}: SidebarProps) {
  const [sidebarMode, setSidebarMode] = useState<'files' | 'examples'>('files');
  const [isCreating, setIsCreating] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const [renamingFile, setRenamingFile] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const fileList = Object.values(files).sort((a, b) => a.name.localeCompare(b.name));

  const submitNewFile = (e: FormEvent) => {
    e.preventDefault();
    const res = onCreateFile(newFileName);
    if (res.error) {
      setCreateError(res.error);
      return;
    }
    setNewFileName('');
    setCreateError(null);
    setIsCreating(false);
  };

  const startRename = (filename: string) => {
    setRenamingFile(filename);
    setRenameValue(filename);
    setRenameError(null);
  };

  const submitRename = (e: FormEvent) => {
    e.preventDefault();
    if (!renamingFile) return;
    const res = onRenameFile(renamingFile, renameValue);
    if (res.error) {
      setRenameError(res.error);
      return;
    }
    setRenamingFile(null);
    setRenameError(null);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const normalized = normalizeVeloFilename(file.name);
    const targetName = normalized.error ? 'imported_module.vl' : normalized.name;
    let uniqueName = targetName;
    if (files[uniqueName]) {
      const stem = uniqueName.replace(/\.vl$/, '');
      uniqueName = `${stem}_${Math.floor(Date.now() % 1000)}.vl`;
    }
    const res = onCreateFile(uniqueName, text);
    if (res.error) {
      setCreateError(res.error);
      setIsCreating(true);
    }
  };

  return (
    <aside
      aria-label="Workspace explorer and examples"
      className="w-full lg:w-64 shrink-0 min-h-0 border-b lg:border-b-0 lg:border-r border-slate-800/90 bg-[#0E131D] flex flex-col"
    >
      {/* Mode Switcher: Files | Examples */}
      <div className="px-3 py-2.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Sidebar view"
          className="inline-flex items-center p-0.5 rounded bg-[#0B0F17] border border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sidebarMode === 'files'}
            onClick={() => setSidebarMode('files')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              sidebarMode === 'files'
                ? 'bg-slate-800 text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Files ({fileList.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sidebarMode === 'examples'}
            onClick={() => setSidebarMode('examples')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              sidebarMode === 'examples'
                ? 'bg-slate-800 text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Examples
          </button>
        </div>

        {sidebarMode === 'files' ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setIsCreating((prev) => !prev);
                setCreateError(null);
              }}
              aria-label="New file"
              title="Create new .vl file"
              className="p-1.5 rounded text-slate-300 hover:text-amber-400 hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              aria-label="Import .vl file"
              title="Import .vl file from disk"
              className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".vl,text/plain"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={onResetWorkspace}
            title="Restore starter workspace files"
            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-100 px-2 py-1 rounded hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {sidebarMode === 'files' ? (
        <div className="p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto">
          {isCreating && (
            <form
              onSubmit={submitNewFile}
              className="mb-1 p-2 rounded-md border border-amber-500/40 bg-[#0B0F17] space-y-1.5 min-w-[210px]"
            >
              <label htmlFor="new-velo-file-input" className="block text-[11px] font-medium text-slate-300">
                New Velo Module (.vl)
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="new-velo-file-input"
                  type="text"
                  autoFocus
                  value={newFileName}
                  onChange={(e) => {
                    setNewFileName(e.target.value);
                    setCreateError(null);
                  }}
                  placeholder="utils.vl"
                  className="flex-1 min-w-0 px-2 py-1 rounded bg-[#111723] border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  aria-label="Confirm new file"
                  className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-[#0B0F17] text-xs font-semibold shrink-0"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setCreateError(null);
                  }}
                  aria-label="Cancel new file"
                  className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              {createError && <p className="text-[11px] text-red-400">{createError}</p>}
            </form>
          )}

          {fileList.map((file) => {
            const isSelected = activeFile === file.name;
            const isDirty = file.content !== file.savedContent;

            if (renamingFile === file.name) {
              return (
                <form
                  key={file.name}
                  onSubmit={submitRename}
                  className="p-1.5 rounded-md border border-amber-500/40 bg-[#0B0F17] space-y-1 min-w-[200px]"
                >
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      aria-label={`Rename ${file.name}`}
                      value={renameValue}
                      onChange={(e) => {
                        setRenameValue(e.target.value);
                        setRenameError(null);
                      }}
                      className="flex-1 min-w-0 px-2 py-1 rounded bg-[#111723] border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      aria-label="Save rename"
                      className="p-1 rounded bg-amber-500 hover:bg-amber-400 text-[#0B0F17]"
                    >
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingFile(null)}
                      aria-label="Cancel rename"
                      className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                  {renameError && <p className="text-[11px] text-red-400">{renameError}</p>}
                </form>
              );
            }

            return (
              <div
                key={file.name}
                className={`group flex items-center justify-between gap-1 px-2.5 py-2 rounded-md shrink-0 lg:shrink lg:w-full transition-colors ${
                  isSelected
                    ? 'bg-slate-800/90 text-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/45 hover:text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectFile(file.name)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                >
                  <FileCode2
                    className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-amber-400' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-xs font-medium truncate">
                    {file.name}
                    {isDirty ? ' *' : ''}
                  </span>
                </button>

                <div className="flex items-center gap-0.5 shrink-0 opacity-80 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => startRename(file.name)}
                    aria-label={`Rename ${file.name}`}
                    title="Rename file"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-700/70"
                  >
                    <Pencil className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadFile(file.name)}
                    aria-label={`Download ${file.name}`}
                    title="Download .vl file"
                    className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-700/70"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                  </button>
                  {fileList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteFile(file.name)}
                      aria-label={`Delete ${file.name}`}
                      title="Delete file"
                      className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-700/70"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto">
          {VELO_EXAMPLES.map((example) => {
            const isSelected = activeExampleId === example.id;
            return (
              <button
                key={example.id}
                type="button"
                onClick={() => onSelectExample(example)}
                className={`text-left px-3 py-2.5 rounded-md shrink-0 lg:shrink lg:w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isSelected
                    ? 'bg-slate-800/90 text-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Code2
                    className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-amber-400' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium whitespace-nowrap truncate">{example.title}</span>
                </div>
                <div className="mt-1 pl-5.5 text-xs text-slate-500 hidden lg:block leading-relaxed">
                  {example.category} · {example.summary}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-auto hidden lg:block border-t border-slate-800/80 p-3.5 space-y-2 text-xs text-slate-400">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-300">Quick Reference</span>
          {sidebarMode === 'files' && (
            <button
              type="button"
              onClick={onResetWorkspace}
              className="text-[11px] text-slate-500 hover:text-slate-200 transition-colors"
            >
              Reset Starter
            </button>
          )}
        </div>
        <div className="space-y-1 font-mono text-[11px] leading-relaxed text-slate-400">
          <div>
            <span className="text-amber-400">import</span> &quot;math_kit.vl&quot;
          </div>
          <div>
            <span className="text-amber-400">match</span> x {'{ 1 => ... }'}
          </div>
          <div>
            <span className="text-amber-400">test</span> &quot;spec&quot; {'{ '}
            <span className="text-emerald-400">assert_eq</span>(a, b) {'}'}
          </div>
          <div>
            <span className="text-amber-400">mut</span> n = 0 <span className="text-slate-600">·</span>{' '}
            <span className="text-amber-400">let</span> c = 1
          </div>
        </div>
      </div>
    </aside>
  );
}
