import { apiFetch } from '../utils/api';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Copy, Check } from 'lucide-react';
import { COMPILER_PASSES } from '../utils/veloLanguage';

export function CompilerSourceView() {
  const [source, setSource] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch('/api/compiler-source')
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load C++ compiler source');
        return (await res.json()) as { filename: string; source: string };
      })
      .then((data) => {
        if (active) {
          setSource(data.source);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to fetch compiler source');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const lines = useMemo(() => source.split('\n'), [source]);

  const filteredLines = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lines
      .map((text, idx) => ({ num: idx + 1, text }))
      .filter((item) => (!q ? true : item.text.toLowerCase().includes(q)));
  }, [lines, query]);

  const jumpToAnchor = (anchor: string) => {
    setQuery('');
    requestAnimationFrame(() => {
      const idx = lines.findIndex((l) => l.includes(anchor));
      if (idx >= 0 && containerRef.current) {
        const lineHeight = 20;
        containerRef.current.scrollTo({ top: Math.max(0, idx * lineHeight - 24), behavior: 'smooth' });
      }
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <main className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0B0F17]">
      <div className="px-6 py-4 border-b border-slate-800 bg-[#0E131D] flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-100">
            Velo Compiler C++20 Source
          </h1>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            compiler/velo.cpp · {lines.length.toLocaleString()} lines · compiled with g++ -O3 -std=c++20
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter C++ lines..."
              aria-label="Filter C++ compiler source"
              className="pl-8 pr-3 py-1.5 rounded-md bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 w-52"
            />
          </div>

          <button
            type="button"
            onClick={handleCopy}
            disabled={!source}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-800 bg-[#111723] hover:bg-slate-800 text-xs text-slate-200 transition-colors whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Copy C++ Source</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Pass Jump Navigation */}
      <div className="px-6 py-2 border-b border-slate-800/80 bg-[#0E131D]/60 flex items-center gap-2 overflow-x-auto shrink-0">
        <span className="text-xs text-slate-500 whitespace-nowrap">Compiler Passes:</span>
        {COMPILER_PASSES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => jumpToAnchor(p.anchor)}
            className="px-2.5 py-1 rounded text-xs text-slate-300 hover:text-amber-400 hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div ref={containerRef} className="flex-1 min-h-0 overflow-auto p-4 font-mono text-xs leading-5">
        {loading && <div className="text-slate-400 p-4">Loading compiler/velo.cpp...</div>}
        {error && <div className="text-red-400 p-4">{error}</div>}
        {!loading && !error && (
          <table className="w-full border-collapse tabular-nums">
            <tbody>
              {filteredLines.map((line) => (
                <tr key={line.num} className="hover:bg-slate-800/25">
                  <td className="w-12 pr-4 text-right text-slate-600 select-none align-top">
                    {line.num}
                  </td>
                  <td className="text-slate-200 whitespace-pre">{line.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
