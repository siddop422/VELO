import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FilePlus2,
  Plus,
  Search,
  Wand2,
  X,
} from 'lucide-react';
import type { CompilerDiagnostic } from '../types/compiler';
import {
  getCompletions,
  type CompletionContext,
  type CompletionItem,
  type CompletionKind,
} from '../utils/autocomplete';
import { formatVeloCode } from '../utils/veloFormatter';
import { tokenizeVeloForHighlight, type HighlightKind } from '../utils/veloLanguage';
import { extractImportTargets, type WorkspaceFile } from '../utils/workspace';

interface JumpToRequest {
  line: number;
  column?: number;
  nonce: number;
}

interface CodeEditorProps {
  code: string;
  onChange: (nextCode: string) => void;
  onRun: () => void;
  diagnostics: CompilerDiagnostic[];
  activeFileName: string;
  openTabs: string[];
  files: Record<string, WorkspaceFile>;
  onSelectTab: (filename: string) => void;
  onCloseTab: (filename: string) => void;
  onQuickCreateFile: () => void;
  onDownloadActive: () => void;
  jumpToRequest?: JumpToRequest | null;
}

const SPAN_CLASSES: Record<HighlightKind, string> = {
  keyword: 'text-amber-400 font-medium',
  type: 'text-sky-400',
  builtin: 'text-emerald-400',
  number: 'text-violet-300',
  string: 'text-emerald-300',
  comment: 'text-slate-500 italic',
  operator: 'text-slate-300',
  plain: 'text-slate-100',
};

const KIND_LABEL: Record<CompletionKind, { short: string; cls: string }> = {
  variable: { short: 'var', cls: 'text-sky-400' },
  param: { short: 'arg', cls: 'text-sky-300' },
  field: { short: 'fld', cls: 'text-emerald-300' },
  function: { short: 'fn', cls: 'text-amber-400' },
  struct: { short: 'str', cls: 'text-amber-300' },
  builtin: { short: 'std', cls: 'text-emerald-400' },
  type: { short: 'typ', cls: 'text-sky-400' },
  keyword: { short: 'kw', cls: 'text-amber-500' },
  word: { short: 'abc', cls: 'text-slate-400' },
};

function offsetToLineCol(text: string, offset: number): { line: number; col: number } {
  const clamped = Math.max(0, Math.min(offset, text.length));
  const before = text.slice(0, clamped);
  const lastNl = before.lastIndexOf('\n');
  const line = before.split('\n').length;
  const col = clamped - (lastNl === -1 ? 0 : lastNl + 1) + 1;
  return { line, col };
}

function lineColToOffset(text: string, targetLine: number, targetCol = 1): number {
  const lines = text.split('\n');
  const clampedLine = Math.max(1, Math.min(targetLine, lines.length));
  let offset = 0;
  for (let i = 0; i < clampedLine - 1; i++) {
    offset += lines[i].length + 1;
  }
  const lineLen = lines[clampedLine - 1]?.length ?? 0;
  return offset + Math.max(0, Math.min(targetCol - 1, lineLen));
}

export function CodeEditor({
  code,
  onChange,
  onRun,
  diagnostics,
  activeFileName,
  openTabs,
  files,
  onSelectTab,
  onCloseTab,
  onQuickCreateFile,
  onDownloadActive,
  jumpToRequest,
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);

  const [suggestions, setSuggestions] = useState<CompletionItem[]>([]);
  const [suggestCtx, setSuggestCtx] = useState<CompletionContext | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  // Find & Replace state
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  const lines = useMemo(() => code.split('\n'), [code]);

  const extraSources = useMemo(() => {
    const imported = extractImportTargets(code);
    const sources: string[] = [];
    for (const target of imported) {
      if (target !== activeFileName && files[target]) {
        sources.push(files[target].content);
      }
    }
    return sources;
  }, [code, activeFileName, files]);

  const errorLines = useMemo(() => {
    const map = new Map<number, CompilerDiagnostic>();
    for (const d of diagnostics) {
      if (d.line > 0 && (!d.file || d.file === activeFileName) && !map.has(d.line)) {
        map.set(d.line, d);
      }
    }
    return map;
  }, [diagnostics, activeFileName]);

  const highlightedLines = useMemo(
    () => lines.map((line) => tokenizeVeloForHighlight(line)),
    [lines],
  );

  // Compute search matches
  const matches = useMemo(() => {
    if (!findOpen || !findQuery) return [];
    const haystack = caseSensitive ? code : code.toLowerCase();
    const needle = caseSensitive ? findQuery : findQuery.toLowerCase();
    if (!needle) return [];
    const found: Array<{ start: number; end: number }> = [];
    let idx = 0;
    while (idx <= haystack.length - needle.length && found.length < 500) {
      const hit = haystack.indexOf(needle, idx);
      if (hit === -1) break;
      found.push({ start: hit, end: hit + needle.length });
      idx = hit + Math.max(1, needle.length);
    }
    return found;
  }, [code, findOpen, findQuery, caseSensitive]);

  const updateCursorFromElement = useCallback(
    (el: HTMLTextAreaElement | null, textSnapshot: string) => {
      if (!el) return;
      const pos = offsetToLineCol(textSnapshot, el.selectionStart ?? 0);
      setCursorPos(pos);
    },
    [],
  );

  const selectRangeAndScroll = useCallback(
    (start: number, end: number, textSnapshot: string) => {
      const ta = textareaRef.current;
      const scroller = scrollContainerRef.current;
      if (!ta) return;
      ta.focus();
      ta.selectionStart = start;
      ta.selectionEnd = end;
      const loc = offsetToLineCol(textSnapshot, start);
      setCursorPos(loc);
      if (scroller) {
        const lineHeight = 24;
        const targetTop = Math.max(0, (loc.line - 4) * lineHeight);
        scroller.scrollTop = targetTop;
      }
    },
    [],
  );

  // Handle jump requests from diagnostics or AST outline clicks
  useEffect(() => {
    if (!jumpToRequest) return;
    const offset = lineColToOffset(code, jumpToRequest.line, jumpToRequest.column ?? 1);
    requestAnimationFrame(() => {
      selectRangeAndScroll(offset, offset, code);
    });
  }, [jumpToRequest, code, selectRangeAndScroll]);

  const closeSuggestions = useCallback(() => {
    setSuggestions([]);
    setSuggestCtx(null);
    setSelectedIndex(0);
  }, []);

  const refreshSuggestions = useCallback(
    (nextCode: string, cursorOffset: number, manual: boolean) => {
      const { context, items } = getCompletions(nextCode, cursorOffset, {
        manual,
        limit: 8,
        extraSources,
      });
      if (items.length === 0) {
        closeSuggestions();
        return;
      }
      setSuggestCtx(context);
      setSuggestions(items);
      setSelectedIndex(0);
    },
    [closeSuggestions, extraSources],
  );

  const acceptSuggestion = useCallback(
    (item: CompletionItem) => {
      if (!suggestCtx) return;
      const before = code.slice(0, suggestCtx.replaceStart);
      const after = code.slice(suggestCtx.replaceEnd);
      const nextCode = before + item.insertText + after;
      const nextCaret = suggestCtx.replaceStart + item.insertText.length;
      onChange(nextCode);
      closeSuggestions();
      requestAnimationFrame(() => {
        const ta = textareaRef.current;
        if (ta) {
          ta.focus();
          ta.selectionStart = nextCaret;
          ta.selectionEnd = nextCaret;
          setCursorPos(offsetToLineCol(nextCode, nextCaret));
        }
      });
    },
    [code, onChange, suggestCtx, closeSuggestions],
  );

  const handleFormat = useCallback(() => {
    const formatted = formatVeloCode(code);
    if (formatted !== code) {
      onChange(formatted);
    }
    closeSuggestions();
  }, [code, onChange, closeSuggestions]);

  const jumpToMatch = useCallback(
    (index: number) => {
      if (matches.length === 0) return;
      const wrapped = ((index % matches.length) + matches.length) % matches.length;
      setActiveMatchIdx(wrapped);
      const m = matches[wrapped];
      selectRangeAndScroll(m.start, m.end, code);
    },
    [matches, code, selectRangeAndScroll],
  );

  const handleReplaceCurrent = useCallback(() => {
    if (matches.length === 0) return;
    const idx = Math.min(activeMatchIdx, matches.length - 1);
    const m = matches[idx];
    const nextCode = code.slice(0, m.start) + replaceQuery + code.slice(m.end);
    onChange(nextCode);
    const nextCaret = m.start + replaceQuery.length;
    requestAnimationFrame(() => {
      selectRangeAndScroll(nextCaret, nextCaret, nextCode);
    });
  }, [matches, activeMatchIdx, code, replaceQuery, onChange, selectRangeAndScroll]);

  const handleReplaceAll = useCallback(() => {
    if (!findQuery || matches.length === 0) return;
    let out = '';
    let last = 0;
    for (const m of matches) {
      out += code.slice(last, m.start) + replaceQuery;
      last = m.end;
    }
    out += code.slice(last);
    onChange(out);
    setActiveMatchIdx(0);
  }, [findQuery, matches, code, replaceQuery, onChange]);

  const openFindBar = useCallback(() => {
    setFindOpen(true);
    closeSuggestions();
    requestAnimationFrame(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    });
  }, [closeSuggestions]);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const nextCode = e.target.value;
    const cursor = e.target.selectionStart ?? nextCode.length;
    onChange(nextCode);
    setCursorPos(offsetToLineCol(nextCode, cursor));
    refreshSuggestions(nextCode, cursor, false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      closeSuggestions();
      onRun();
      return;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openFindBar();
      return;
    }

    if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      handleFormat();
      return;
    }

    // VS Code-style Ctrl+Space manual autocomplete trigger
    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      const ta = e.currentTarget;
      refreshSuggestions(code, ta.selectionStart ?? 0, true);
      return;
    }

    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        const chosen = suggestions[selectedIndex] ?? suggestions[0];
        if (chosen) acceptSuggestion(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSuggestions();
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = code.slice(0, start) + '    ' + code.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = start + 4;
        ta.selectionEnd = start + 4;
        setCursorPos(offsetToLineCol(next, start + 4));
      });
    }
  };

  const popupPosition = useMemo(() => {
    if (!suggestCtx) return { top: 0, left: 12 };
    const lineHeight = 24;
    const charWidth = 7.82;
    const rawTop = suggestCtx.lineIndex * lineHeight + 36;
    const rawLeft = Math.max(8, suggestCtx.colIndex * charWidth + 12);
    const maxLeft = Math.max(8, (scrollContainerRef.current?.clientWidth ?? 520) - 340);
    return {
      top: rawTop,
      left: Math.min(rawLeft, maxLeft),
    };
  }, [suggestCtx]);

  return (
    <section
      aria-label="Velo source editor"
      className="flex flex-col flex-1 min-w-0 min-h-[340px] lg:min-h-0 bg-[#0B0F17] border-b lg:border-b-0 lg:border-r border-slate-800/90"
    >
      {/* Open Editor Tabs Strip */}
      <div
        role="tablist"
        aria-label="Open files"
        className="flex items-center bg-[#090D14] border-b border-slate-800/90 overflow-x-auto shrink-0"
      >
        {openTabs.map((tabName) => {
          const fileObj = files[tabName];
          const isActive = tabName === activeFileName;
          const isDirty = fileObj ? fileObj.content !== fileObj.savedContent : false;
          return (
            <div
              key={tabName}
              className={`group flex items-center border-r border-slate-800/70 shrink-0 ${
                isActive
                  ? 'bg-[#0B0F17] text-slate-100 border-t-2 border-t-amber-500'
                  : 'bg-[#090D14] text-slate-400 hover:bg-[#0E131D] hover:text-slate-200 border-t-2 border-t-transparent'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(tabName)}
                className="pl-3 pr-2 py-2 font-mono text-xs font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500"
              >
                {tabName}
                {isDirty ? <span className="text-amber-400 ml-1">*</span> : null}
              </button>
              {openTabs.length > 1 && (
                <button
                  type="button"
                  onClick={() => onCloseTab(tabName)}
                  aria-label={`Close ${tabName}`}
                  className="mr-1.5 p-0.5 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800/80"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onQuickCreateFile}
          aria-label="Quick create file"
          title="New .vl file"
          className="px-2.5 py-2 text-slate-400 hover:text-amber-400 hover:bg-[#0E131D] transition-colors shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Editor Sub-Header: Cursor + Productivity Actions */}
      <div className="h-9 px-3.5 border-b border-slate-800/80 bg-[#0E131D] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0 tabular-nums">
          <span className="font-mono text-slate-300 truncate">{activeFileName}</span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{lines.length} lines</span>
          <span className="text-slate-700 hidden sm:inline" aria-hidden="true">·</span>
          <span className="hidden sm:inline whitespace-nowrap">
            Ln {cursorPos.line}, Col {cursorPos.col}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => (findOpen ? setFindOpen(false) : openFindBar())}
            title="Find & Replace (Ctrl/Cmd+F)"
            aria-pressed={findOpen}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors whitespace-nowrap ${
              findOpen
                ? 'bg-slate-800 text-amber-400'
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
            }`}
          >
            <Search className="w-3 h-3" aria-hidden="true" />
            <span>Find</span>
          </button>
          <button
            type="button"
            onClick={handleFormat}
            title="Format Velo code (Shift+Alt+F)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <Wand2 className="w-3 h-3" aria-hidden="true" />
            <span>Format</span>
          </button>
          <button
            type="button"
            onClick={onDownloadActive}
            title={`Download ${activeFileName}`}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>.vl</span>
          </button>
        </div>
      </div>

      {/* Collapsible Find & Replace Bar */}
      {findOpen && (
        <div
          role="region"
          aria-label="Find and Replace"
          className="px-3 py-2 border-b border-slate-800 bg-[#0E131D] flex flex-wrap items-center gap-2 text-xs shrink-0"
        >
          <div className="flex items-center gap-1">
            <input
              ref={findInputRef}
              type="text"
              value={findQuery}
              onChange={(e) => {
                setFindQuery(e.target.value);
                setActiveMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToMatch(e.shiftKey ? activeMatchIdx - 1 : activeMatchIdx + 1);
                } else if (e.key === 'Escape') {
                  setFindOpen(false);
                }
              }}
              placeholder="Find..."
              aria-label="Find text"
              className="w-36 px-2 py-1 rounded bg-[#0B0F17] border border-slate-700 font-mono text-slate-100 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => setCaseSensitive((v) => !v)}
              aria-pressed={caseSensitive}
              title="Match Case"
              className={`px-1.5 py-1 rounded font-mono border text-[11px] ${
                caseSensitive
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
              }`}
            >
              Aa
            </button>
            <span className="px-1.5 text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
              {findQuery
                ? matches.length > 0
                  ? `${Math.min(activeMatchIdx + 1, matches.length)}/${matches.length}`
                  : '0/0'
                : '0'}
            </span>
            <button
              type="button"
              onClick={() => jumpToMatch(activeMatchIdx - 1)}
              aria-label="Previous match"
              className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            >
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => jumpToMatch(activeMatchIdx + 1)}
              aria-label="Next match"
              className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            >
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <input
              type="text"
              value={replaceQuery}
              onChange={(e) => setReplaceQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setFindOpen(false);
              }}
              placeholder="Replace with..."
              aria-label="Replace text"
              className="w-32 px-2 py-1 rounded bg-[#0B0F17] border border-slate-700 font-mono text-slate-100 focus:outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={handleReplaceCurrent}
              disabled={matches.length === 0}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={handleReplaceAll}
              disabled={matches.length === 0}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium"
            >
              All
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFindOpen(false)}
            aria-label="Close find bar"
            className="ml-auto p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-auto bg-[#0B0F17]">
        <div className="relative min-h-full min-w-full w-max flex">
          {/* Line Numbers Gutter */}
          <div
            aria-hidden="true"
            className="sticky left-0 z-20 w-12 shrink-0 py-3 pr-3 text-right font-mono text-[13px] leading-6 text-slate-600 select-none bg-[#0B0F17] border-r border-slate-800/60 tabular-nums"
          >
            {lines.map((_, idx) => {
              const lineNum = idx + 1;
              const hasErr = errorLines.has(lineNum);
              return (
                <div
                  key={lineNum}
                  className={hasErr ? 'text-red-400 font-semibold bg-red-500/15 px-1 rounded-sm' : ''}
                >
                  {lineNum}
                </div>
              );
            })}
          </div>

          {/* Flow-sized Highlight Layer + Overlaid Textarea + Autocomplete Popup */}
          <div className="relative flex-1 min-w-0 min-h-full">
            <pre
              aria-hidden="true"
              className="pointer-events-none m-0 p-3 font-mono text-[13px] leading-6 whitespace-pre min-h-full"
            >
              {highlightedLines.map((spans, idx) => {
                const lineNum = idx + 1;
                const hasErr = errorLines.has(lineNum);
                return (
                  <div
                    key={lineNum}
                    className={hasErr ? 'bg-red-500/15 -mx-3 px-3' : undefined}
                  >
                    {spans.length === 0 ? '\u200b' : null}
                    {spans.map((span, sIdx) => (
                      <span key={sIdx} className={SPAN_CLASSES[span.kind]}>
                        {span.text}
                      </span>
                    ))}
                  </div>
                );
              })}
            </pre>

            <textarea
              ref={textareaRef}
              aria-label="Velo code editor"
              value={code}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              onKeyUp={(e) => updateCursorFromElement(e.currentTarget, code)}
              onClick={(e) => {
                closeSuggestions();
                updateCursorFromElement(e.currentTarget, code);
              }}
              onBlur={() => {
                setTimeout(() => closeSuggestions(), 120);
              }}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              className="code-input absolute inset-0 z-10 w-full h-full resize-none bg-transparent p-3 font-mono text-[13px] leading-6 text-transparent caret-amber-400 focus:outline-none whitespace-pre overflow-hidden selection:bg-amber-500/25"
            />

            {suggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Code suggestions"
                style={{ top: `${popupPosition.top}px`, left: `${popupPosition.left}px` }}
                className="absolute z-30 w-[320px] max-w-[92vw] rounded-md border border-slate-700 bg-[#0E131D] shadow-xl overflow-hidden"
              >
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/50">
                  {suggestions.map((item, idx) => {
                    const active = idx === selectedIndex;
                    const kindMeta = KIND_LABEL[item.kind];
                    return (
                      <button
                        key={`${item.kind}-${item.label}`}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          acceptSuggestion(item);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 font-mono text-xs transition-colors ${
                          active
                            ? 'bg-amber-500/15 text-slate-100'
                            : 'text-slate-300 hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className={`w-7 shrink-0 text-[11px] font-semibold ${kindMeta.cls}`}>
                            {kindMeta.short}
                          </span>
                          <span className="truncate font-medium text-slate-100">{item.label}</span>
                        </span>
                        <span className="text-[11px] text-slate-400 truncate max-w-[140px]">
                          {item.detail}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="px-2.5 py-1 bg-[#0B0F17] border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-500 font-sans">
                  <span>Tab or Enter to insert</span>
                  <span>Esc to dismiss</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
