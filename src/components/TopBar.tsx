import { Play, Loader2 } from 'lucide-react';
import type { ActivePage } from '../types/compiler';

interface TopBarProps {
  activePage: ActivePage;
  onSelectPage: (page: ActivePage) => void;
  onRun: () => void;
  isRunning: boolean;
}

const NAV_ITEMS: Array<{ id: ActivePage; label: string }> = [
  { id: 'workbench', label: 'Workbench' },
  { id: 'examples', label: 'Examples' },
  { id: 'guide', label: 'Language Guide' },
  { id: 'compiler', label: 'Compiler C++' },
];

export function TopBar({ activePage, onSelectPage, onRun, isRunning }: TopBarProps) {
  return (
    <div className="shrink-0 border-b border-slate-800/90 bg-[#0E131D]">
      <header className="h-14 px-4 lg:px-6 flex items-center justify-between gap-4 md:gap-8">
        <a
          href="#workbench"
          onClick={(e) => {
            e.preventDefault();
            onSelectPage('workbench');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded px-1"
        >
          Velo
        </a>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPage(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`py-1 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  active
                    ? 'text-amber-400 border-amber-400'
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onRun}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 active:bg-amber-600 disabled:opacity-60 text-[#0B0F17] text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E131D]"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            )}
            <span>{isRunning ? 'Compiling' : 'Run Program'}</span>
          </button>
        </div>
      </header>

      {/* Mobile navigation strip so all 4 views stay visible without horizontal clipping */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-between gap-2 px-4 py-1.5 border-t border-slate-800/70 bg-[#0B0F17]"
      >
        {NAV_ITEMS.map((item) => {
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPage(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`py-1 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                active
                  ? 'text-amber-400 border-amber-400'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
