import { ArrowRight } from 'lucide-react';
import { LANGUAGE_COMPARISONS, VELO_EXAMPLES, type VeloExample } from '../utils/veloLanguage';

interface LanguageGuideViewProps {
  onOpenExample: (example: VeloExample) => void;
}

const CORE_BUILTINS = [
  { name: 'import "mod.vl" / match x { ... }', signature: 'module & dispatch', desc: 'Link workspace .vl files cleanly and branch on value patterns with else/_ fallback.' },
  { name: 'test "name" { assert_eq(a, b) }', signature: 'assert / assert_eq', desc: 'Built-in unit test blocks executed via Run Tests or --test.' },
  { name: 'println(...) / print(...)', signature: '(any...) -> void', desc: 'Variadic output for primitives, arrays, and structs.' },
  { name: 'len(x)', signature: '(str | [T]) -> i64', desc: 'Returns O(1) length of an array or string.' },
  { name: 'push / pop / sort / reverse', signature: '(mut [T], val?)', desc: 'Mutate, sort ascending, or reverse arrays in place.' },
  { name: 'insert / remove_at / clear', signature: '(mut [T], idx, val?)', desc: 'Insert at index, remove at index, or clear array.' },
  { name: 'contains(hay, needle)', signature: '([T] | str, val) -> bool', desc: 'Checks array element membership or substring match.' },
  { name: 'trim / upper / lower / replace', signature: '(str, ...) -> str', desc: 'Commercial string whitespace trimming, casing, and global replace.' },
  { name: 'split / join / starts_with / ends_with', signature: '(str, str) -> [str] | str | bool', desc: 'Parse delimited records, join string arrays, and check affixes.' },
  { name: 'str_at / substr', signature: '(str, i64, i64?) -> str', desc: 'Character extraction and string slicing.' },
  { name: 'to_str / to_i64 / to_f64', signature: '(any) -> str | i64 | f64', desc: 'Safe conversions including parsing numeric strings.' },
  { name: 'sqrt / pow / sin / cos / tan / atan2', signature: '(f64, ...) -> f64', desc: 'Hardware floating-point math & trigonometry.' },
  { name: 'floor / ceil / round / abs / min / max / clamp', signature: '(num, ...) -> same', desc: 'Rounding, clamping, and polymorphic numeric helpers.' },
  { name: 'seed_rand / rand_int / rand_f64', signature: '(i64?) -> i64 | f64', desc: '64-bit Mersenne Twister PRNG for games & simulations.' },
  { name: 'clock_ns() / clock_ms()', signature: '() -> i64', desc: 'High-resolution monotonic steady-clock timers.' },
];

const GAME_BUILTINS = [
  { name: 'fn start()', signature: 'lifecycle hook', desc: 'Optional setup hook called once before the first frame.' },
  { name: 'fn update(key: str)', signature: 'lifecycle hook', desc: 'Ticked by the C++20 VM with keyboard input ("ArrowUp", "w", "r", etc.).' },
  { name: 'fn draw()', signature: 'lifecycle hook', desc: 'Renders the current frame to the 2D canvas preview.' },
  { name: 'canvas_init(w, h)', signature: '(i64, i64) -> void', desc: 'Sets canvas pixel dimensions (default 400 x 400).' },
  { name: 'clear_screen(r, g, b)', signature: '(i64, i64, i64) -> void', desc: 'Fills the frame buffer with an RGB background color.' },
  { name: 'draw_rect(x, y, w, h, r, g, b)', signature: '(7 x i64) -> void', desc: 'Draws a filled rectangle at (x, y).' },
  { name: 'draw_circle(cx, cy, rad, r, g, b)', signature: '(6 x i64) -> void', desc: 'Draws a filled circle centered at (cx, cy).' },
  { name: 'draw_line(x1, y1, x2, y2, r, g, b)', signature: '(7 x i64) -> void', desc: 'Draws a crisp 1px line segment.' },
  { name: 'draw_text(txt, x, y, size, r, g, b)', signature: '(str, 6 x i64) -> void', desc: 'Draws monospace HUD text onto the canvas.' },
];

export function LanguageGuideView({ onOpenExample }: LanguageGuideViewProps) {
  const snakeExample = VELO_EXAMPLES.find((e) => e.id === 'snake') ?? VELO_EXAMPLES[0];

  return (
    <main className="flex-1 overflow-y-auto px-6 py-8">
      <div className="max-w-7xl mx-auto space-y-10">
        <section className="border-b border-slate-800 pb-6 space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-100">
            Velo Language Design
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-3xl leading-relaxed">
            Velo pairs Rust&apos;s mutability guarantees and C++20&apos;s native <code className="font-mono text-slate-200">-O3</code> performance with a clean, semicolon-free syntax, instant POD bytecode VM execution, and built-in 2D game intrinsics.
          </p>
        </section>

        {/* Velo vs Rust vs C++ Comparison */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-slate-100">
            Velo vs. Rust vs. C++
          </h2>
          <div className="border border-slate-800 rounded-md overflow-hidden bg-[#111723]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0E131D] text-xs text-slate-400">
                    <th className="py-3 px-3.5 font-semibold">Concept</th>
                    <th className="py-3 px-3.5 font-semibold">Velo (.vl)</th>
                    <th className="py-3 px-3.5 font-semibold">Rust (.rs)</th>
                    <th className="py-3 px-3.5 font-semibold">C++ (.cpp)</th>
                    <th className="py-3 px-3.5 font-semibold">Why Faster &amp; Easier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {LANGUAGE_COMPARISONS.map((row) => (
                    <tr key={row.topic} className="align-top">
                      <td className="py-3.5 px-3.5 font-medium text-slate-200 whitespace-nowrap">
                        {row.topic}
                      </td>
                      <td className="py-3.5 px-3.5 font-mono text-xs text-amber-300 whitespace-pre">
                        {row.velo}
                      </td>
                      <td className="py-3.5 px-3.5 font-mono text-xs text-slate-400 whitespace-pre">
                        {row.rust}
                      </td>
                      <td className="py-3.5 px-3.5 font-mono text-xs text-slate-400 whitespace-pre">
                        {row.cpp}
                      </td>
                      <td className="py-3.5 px-3.5 text-xs text-slate-300 leading-relaxed min-w-[200px]">
                        {row.benefit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Core Programming Intrinsics */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-slate-100">
            Standard Programming Intrinsics
          </h2>
          <div className="border border-slate-800 rounded-md overflow-hidden bg-[#111723]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0E131D] text-slate-400">
                    <th className="py-2.5 px-4 font-semibold">Intrinsic</th>
                    <th className="py-2.5 px-4 font-semibold">Signature</th>
                    <th className="py-2.5 px-4 font-semibold">Behavior</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {CORE_BUILTINS.map((b) => (
                    <tr key={b.name} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-mono text-emerald-400 font-medium whitespace-nowrap">{b.name}</td>
                      <td className="py-2.5 px-4 font-mono text-sky-400 whitespace-nowrap">{b.signature}</td>
                      <td className="py-2.5 px-4 text-slate-300">{b.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 2D Game Intrinsics */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-slate-100">
            2D Game Engine &amp; Canvas Hooks
          </h2>
          <div className="border border-slate-800 rounded-md overflow-hidden bg-[#111723]">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0E131D] text-slate-400">
                    <th className="py-2.5 px-4 font-semibold">Hook / Intrinsic</th>
                    <th className="py-2.5 px-4 font-semibold">Signature</th>
                    <th className="py-2.5 px-4 font-semibold">Behavior</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {GAME_BUILTINS.map((b) => (
                    <tr key={b.name} className="hover:bg-slate-800/30">
                      <td className="py-2.5 px-4 font-mono text-amber-300 font-medium whitespace-nowrap">{b.name}</td>
                      <td className="py-2.5 px-4 font-mono text-sky-400 whitespace-nowrap">{b.signature}</td>
                      <td className="py-2.5 px-4 text-slate-300">{b.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="border border-slate-800 rounded-md bg-[#0E131D] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Play Snake or Benchmark Native Lowering
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Open the playable Snake game in the Workbench or run Compare Both on Fibonacci to see Velo VM vs. C++20 (-O3).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenExample(snakeExample)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <span>Play Snake Game</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenExample(VELO_EXAMPLES[0])}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <span>Try Benchmark</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
