import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { VELO_EXAMPLES, type VeloExample } from '../utils/veloLanguage';

interface ExamplesViewProps {
  onOpenExample: (example: VeloExample) => void;
}

export function ExamplesView({ onOpenExample }: ExamplesViewProps) {
  const [filter, setFilter] = useState<string>('All');
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(VELO_EXAMPLES.map((e) => e.category)))],
    [],
  );

  const visibleExamples = useMemo(
    () => (filter === 'All' ? VELO_EXAMPLES : VELO_EXAMPLES.filter((e) => e.category === filter)),
    [filter],
  );

  return (
    <main className="flex-1 overflow-y-auto px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100">
              Velo Example Programs
            </h1>
            <p className="mt-1.5 text-sm text-slate-400 max-w-2xl">
              Load any program directly into the Workbench to compile inside the C++20 bytecode VM or benchmark native machine code.
            </p>
          </div>

          <div role="group" aria-label="Filter examples by category" className="flex flex-wrap items-center gap-1 p-1 rounded-md bg-[#0E131D] border border-slate-800">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  filter === cat
                    ? 'bg-slate-800 text-amber-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleExamples.map((example) => (
            <article
              key={example.id}
              className="border border-slate-800 rounded-md bg-[#111723] flex flex-col justify-between overflow-hidden"
            >
              <div className="p-5 space-y-3">
                <div className="text-xs text-slate-400">
                  {example.category} · {example.code.split('\n').length} lines
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-100">
                  {example.title}
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed">{example.summary}</p>
                <pre className="p-3 rounded bg-[#0B0F17] border border-slate-800/80 font-mono text-xs text-slate-300 overflow-x-auto max-h-40">
                  {example.code.trim().split('\n').slice(0, 8).join('\n')}
                </pre>
              </div>
              <div className="px-5 py-3 border-t border-slate-800/80 bg-[#0E131D] flex justify-end">
                <button
                  type="button"
                  onClick={() => onOpenExample(example)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Open in Workbench</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
