export interface VeloExample {
  id: string;
  title: string;
  summary: string;
  category: string;
  code: string;
}

export const VELO_EXAMPLES: VeloExample[] = [
  {
    id: 'fibonacci',
    title: 'Recursive Fibonacci',
    summary: 'Compare Velo bytecode VM against zero-overhead native C++20 lowering.',
    category: 'Benchmark',
    code: `// Velo: Rust-speed execution without lifetimes or semicolons
fn fib(n: i64) -> i64 {
    if n <= 1 {
        return n
    }
    return fib(n - 1) + fib(n - 2)
}

fn main() {
    let folded = 10 + 20 * 3
    let start = clock_ns()
    let result = fib(27)
    let elapsed_us = (clock_ns() - start) / 1000

    println("Constant-folded:", folded)
    println("fib(27) =", result)
    println("Internal timer (us):", elapsed_us)
}
`,
  },
  {
    id: 'snake',
    title: 'Playable Snake Game',
    summary: 'Live 2D Snake running inside the C++20 VM with keyboard controls & canvas preview.',
    category: 'Game Dev',
    code: `// Playable Snake in Velo (.vl)
// Runs live inside the C++20 VM. Steer with Arrow keys or WASD, press R to restart.

mut snake_x: [i64] = []
mut snake_y: [i64] = []
mut dir = 0
mut food_x = 14
mut food_y = 10
mut score = 0
mut best = 0
mut game_over = false

fn spawn_food() {
    for attempt in 0..40 {
        let fx = rand_int(0, 19)
        let fy = rand_int(0, 19)
        mut blocked = false
        for i in 0..len(snake_x) {
            if snake_x[i] == fx && snake_y[i] == fy {
                blocked = true
                break
            }
        }
        if !blocked {
            food_x = fx
            food_y = fy
            return
        }
    }
}

fn start() {
    canvas_init(400, 440)
    snake_x = [5, 4, 3]
    snake_y = [10, 10, 10]
    dir = 0
    score = 0
    game_over = false
    food_x = 14
    food_y = 10
}

fn update(key: str) {
    if key == "r" || key == "R" {
        start()
        return
    }
    if game_over {
        if key == "Enter" || key == " " {
            start()
        }
        return
    }

    if (key == "ArrowRight" || key == "d" || key == "D") && dir != 2 {
        dir = 0
    } else if (key == "ArrowDown" || key == "s" || key == "S") && dir != 3 {
        dir = 1
    } else if (key == "ArrowLeft" || key == "a" || key == "A") && dir != 0 {
        dir = 2
    } else if (key == "ArrowUp" || key == "w" || key == "W") && dir != 1 {
        dir = 3
    }

    mut nx = snake_x[0]
    mut ny = snake_y[0]
    if dir == 0 {
        nx += 1
    } else if dir == 1 {
        ny += 1
    } else if dir == 2 {
        nx -= 1
    } else {
        ny -= 1
    }

    if nx < 0 || nx >= 20 || ny < 0 || ny >= 20 {
        game_over = true
        return
    }

    let ate = nx == food_x && ny == food_y
    mut check_len = len(snake_x)
    if !ate {
        check_len -= 1
    }
    for i in 0..check_len {
        if snake_x[i] == nx && snake_y[i] == ny {
            game_over = true
            return
        }
    }

    insert(snake_x, 0, nx)
    insert(snake_y, 0, ny)
    if ate {
        score += 10
        best = max(best, score)
        spawn_food()
    } else {
        pop(snake_x)
        pop(snake_y)
    }
}

fn draw() {
    clear_screen(11, 15, 23)
    draw_rect(0, 0, 400, 40, 14, 19, 29)
    draw_line(0, 40, 400, 40, 30, 41, 59)

    for gx in 1..20 {
        draw_line(gx * 20, 40, gx * 20, 440, 20, 27, 40)
    }
    for gy in 1..20 {
        draw_line(0, gy * 20 + 40, 400, gy * 20 + 40, 20, 27, 40)
    }

    // Food orb
    draw_circle(food_x * 20 + 10, food_y * 20 + 50, 7, 244, 63, 94)

    // Snake segments (head to tail)
    for i in 0..len(snake_x) {
        let px = snake_x[i] * 20 + 2
        let py = snake_y[i] * 20 + 42
        if i == 0 {
            draw_rect(px, py, 16, 16, 52, 211, 153)
        } else {
            draw_rect(px, py, 16, 16, 16, 185, 129)
        }
    }

    draw_text("SCORE " + to_str(score), 14, 25, 14, 226, 232, 240)
    draw_text("BEST " + to_str(best), 312, 25, 14, 245, 158, 11)

    if game_over {
        draw_rect(64, 185, 272, 92, 15, 23, 42)
        draw_text("GAME OVER", 146, 222, 20, 248, 113, 113)
        draw_text("Press R or Space to restart", 95, 252, 13, 203, 213, 225)
    }
}
`,
  },
  {
    id: 'prime-sieve',
    title: 'Prime Sieve (10,000)',
    summary: 'Fast mutable array sieve with compile-time bounds & mutability safety.',
    category: 'Algorithms',
    code: `// Sieve of Eratosthenes using mut arrays
fn count_primes(limit: i64) -> i64 {
    mut is_prime: [bool] = []
    for i in 0..=limit {
        push(is_prime, i >= 2)
    }

    mut p = 2
    while p * p <= limit {
        if is_prime[p] {
            mut mult = p * p
            while mult <= limit {
                is_prime[mult] = false
                mult += p
            }
        }
        p += 1
    }

    mut count = 0
    for i in 2..=limit {
        if is_prime[i] {
            count += 1
        }
    }
    return count
}

fn main() {
    let t0 = clock_ns()
    let total = count_primes(10000)
    let dt = (clock_ns() - t0) / 1000
    println("Primes <= 10,000:", total)
    println("Elapsed (us):", dt)
}
`,
  },
  {
    id: 'quicksort',
    title: 'In-Place Quicksort',
    summary: 'Pass mutable arrays with mut params instead of Rust &mut lifetimes.',
    category: 'Memory',
    code: `// Velo enforces mutability at compile time without &mut sigils
fn swap(mut arr: [i64], i: i64, j: i64) {
    let tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
}

fn partition(mut arr: [i64], low: i64, high: i64) -> i64 {
    let pivot = arr[high]
    mut i = low - 1
    for j in low..high {
        if arr[j] <= pivot {
            i += 1
            swap(arr, i, j)
        }
    }
    swap(arr, i + 1, high)
    return i + 1
}

fn quicksort(mut arr: [i64], low: i64, high: i64) {
    if low < high {
        let p = partition(arr, low, high)
        quicksort(arr, low, p - 1)
        quicksort(arr, p + 1, high)
    }
}

fn main() {
    mut data = [64, 34, 25, 12, 22, 11, 90, 5, 42, 17]
    println("Before:", data)
    quicksort(data, 0, len(data) - 1)
    println("Sorted:", data)
}
`,
  },
  {
    id: 'structs-physics',
    title: 'Particle Simulation',
    summary: 'Value structs, floating-point math, and deterministic step integration.',
    category: 'Structs',
    code: `struct Body {
    x: f64,
    y: f64,
    vx: f64,
    vy: f64
}

fn step(mut b: Body, dt: f64) {
    let gravity = -9.81
    b.vy += gravity * dt
    b.x += b.vx * dt
    b.y += b.vy * dt
}

fn speed(b: Body) -> f64 {
    return sqrt(b.vx * b.vx + b.vy * b.vy)
}

fn main() {
    mut ball = Body { x: 0.0, y: 100.0, vx: 12.5, vy: 0.0 }
    for tick in 1..=5 {
        step(ball, 0.25)
        println("tick", tick, "-> y:", ball.y, "speed:", speed(ball))
    }
}
`,
  },
  {
    id: 'toolkit-demo',
    title: 'Stdlib & Canvas Demo',
    summary: 'Strings, math, random numbers, for-in loops, and static 2D scene rendering.',
    category: 'Stdlib',
    code: `// Demonstrates Velo's built-in programming & game-dev toolkit
fn main() {
    seed_rand(7)
    mut palette_scores = [24, 58, 91, 43]
    insert(palette_scores, 1, 77)

    mut total = 0
    for val in palette_scores {
        total += val
    }

    let tag = substr("VELO-ENGINE", 0, 4)
    println(tag, "contains 77:", contains(palette_scores, 77), "sum:", total)
    println("sin(0) + cos(0) =", sin(0.0) + cos(0.0), "clamp(150, 0, 100) =", clamp(150, 0, 100))

    canvas_init(400, 260)
    clear_screen(11, 15, 23)
    for i in 0..len(palette_scores) {
        let bar_h = palette_scores[i] * 2
        draw_rect(35 + i * 70, 220 - bar_h, 46, bar_h, 245, 158, 11)
    }
    draw_text("VELO 2D CANVAS", 128, 28, 15, 226, 232, 240)
}
`,
  },
  {
    id: 'cli-pipeline',
    title: 'Match & String Pipeline',
    summary: 'Pattern matching, commercial string splitting/sorting, and unit tests.',
    category: 'Commercial',
    code: `// Commercial text normalization, match dispatch & unit tests
fn classify_level(lvl: str) -> i64 {
    match upper(trim(lvl)) {
        "ERR", "FATAL" => return 3
        "WARN" => return 2
        "INFO" => return 1
        else => return 0
    }
}

fn main() {
    let raw = "  INFO:boot | warn:cache | ERR:socket  "
    let entries = split(trim(raw), "|")
    mut tags: [str] = []
    for entry in entries {
        let parts = split(trim(entry), ":")
        let sev = classify_level(parts[0])
        push(tags, upper(parts[0]) + "#" + to_str(sev))
    }
    sort(tags)
    println("Processed:", join(tags, ", "))
}

test "severity classifier" {
    assert_eq(classify_level("  err "), 3)
    assert_eq(classify_level("WARN"), 2)
    assert_eq(classify_level("debug"), 0)
}
`,
  },
  {
    id: 'safety-demo',
    title: 'Mutability Error Demo',
    summary: 'See how Velo catches accidental mutation with clear, actionable hints.',
    category: 'Diagnostics',
    code: `// Intentionally tries to mutate an immutable 'let' binding.
// Click Run to inspect the compiler diagnostic, then change 'let' to 'mut'.
fn main() {
    let score = 100
    score += 25
    println("Score:", score)
}
`,
  },
];

export type HighlightKind =
  | 'keyword'
  | 'type'
  | 'builtin'
  | 'number'
  | 'string'
  | 'comment'
  | 'operator'
  | 'plain';

export interface HighlightSpan {
  text: string;
  kind: HighlightKind;
}

const KEYWORDS = new Set([
  'fn',
  'struct',
  'test',
  'match',
  'import',
  'let',
  'mut',
  'if',
  'else',
  'while',
  'for',
  'in',
  'return',
  'break',
  'continue',
  'true',
  'false',
]);

const TYPES = new Set(['i64', 'f64', 'bool', 'str', 'void']);

const BUILTINS = new Set([
  'print',
  'println',
  'assert',
  'assert_eq',
  'len',
  'push',
  'pop',
  'insert',
  'remove_at',
  'clear',
  'contains',
  'sort',
  'reverse',
  'str_at',
  'substr',
  'trim',
  'upper',
  'lower',
  'starts_with',
  'ends_with',
  'split',
  'join',
  'replace',
  'to_str',
  'to_f64',
  'to_i64',
  'sqrt',
  'pow',
  'sin',
  'cos',
  'tan',
  'atan2',
  'floor',
  'ceil',
  'round',
  'abs',
  'min',
  'max',
  'clamp',
  'seed_rand',
  'rand_int',
  'rand_f64',
  'clock_ns',
  'clock_ms',
  'canvas_init',
  'clear_screen',
  'draw_rect',
  'draw_circle',
  'draw_line',
  'draw_text',
]);

export function tokenizeVeloForHighlight(line: string): HighlightSpan[] {
  const spans: HighlightSpan[] = [];
  let i = 0;
  const n = line.length;

  while (i < n) {
    const ch = line[i];

    // Single-line comment
    if (ch === '/' && line[i + 1] === '/') {
      spans.push({ text: line.slice(i), kind: 'comment' });
      break;
    }

    // Whitespace
    if (ch === ' ' || ch === '\t') {
      let j = i + 1;
      while (j < n && (line[j] === ' ' || line[j] === '\t')) j++;
      spans.push({ text: line.slice(i, j), kind: 'plain' });
      i = j;
      continue;
    }

    // String literal
    if (ch === '"') {
      let j = i + 1;
      while (j < n) {
        if (line[j] === '\\' && j + 1 < n) {
          j += 2;
        } else if (line[j] === '"') {
          j++;
          break;
        } else {
          j++;
        }
      }
      spans.push({ text: line.slice(i, j), kind: 'string' });
      i = j;
      continue;
    }

    // Numbers
    if (ch >= '0' && ch <= '9') {
      let j = i + 1;
      while (
        j < n &&
        ((line[j] >= '0' && line[j] <= '9') ||
          line[j] === '_' ||
          (line[j] === '.' && line[j + 1] !== '.'))
      ) {
        j++;
      }
      spans.push({ text: line.slice(i, j), kind: 'number' });
      i = j;
      continue;
    }

    // Identifiers / keywords / types / builtins
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      let j = i + 1;
      while (
        j < n &&
        ((line[j] >= 'a' && line[j] <= 'z') ||
          (line[j] >= 'A' && line[j] <= 'Z') ||
          (line[j] >= '0' && line[j] <= '9') ||
          line[j] === '_')
      ) {
        j++;
      }
      const word = line.slice(i, j);
      let kind: HighlightKind = 'plain';
      if (KEYWORDS.has(word)) kind = 'keyword';
      else if (TYPES.has(word)) kind = 'type';
      else if (BUILTINS.has(word)) kind = 'builtin';
      spans.push({ text: word, kind });
      i = j;
      continue;
    }

    // Operators
    if ('+-*/%=<>!&|.'.includes(ch)) {
      let j = i + 1;
      while (j < n && '=<>!&|.'.includes(line[j])) j++;
      spans.push({ text: line.slice(i, j), kind: 'operator' });
      i = j;
      continue;
    }

    spans.push({ text: ch, kind: 'plain' });
    i++;
  }

  return spans;
}

export function formatMicroseconds(us?: number): string {
  if (us === undefined || Number.isNaN(us)) return '—';
  if (us < 1000) return `${Math.round(us)} µs`;
  if (us < 1_000_000) return `${(us / 1000).toFixed(2)} ms`;
  return `${(us / 1_000_000).toFixed(2)} s`;
}

export interface ComparisonRow {
  topic: string;
  velo: string;
  rust: string;
  cpp: string;
  benefit: string;
}

export const LANGUAGE_COMPARISONS: ComparisonRow[] = [
  {
    topic: 'Variables & Mutability',
    velo: 'let x = 10\nmut count = 0\ncount += 1',
    rust: 'let x = 10;\nlet mut count = 0;\ncount += 1;',
    cpp: 'const int64_t x = 10;\nint64_t count = 0;\ncount += 1;',
    benefit: 'Immutable by default like Rust without semicolons or verbose C++ types.',
  },
  {
    topic: 'Mutable References',
    velo: 'fn push_item(mut arr: [i64]) {\n    push(arr, 42)\n}\npush_item(list)',
    rust: 'fn push_item(arr: &mut Vec<i64>) {\n    arr.push(42);\n}\npush_item(&mut list);',
    cpp: 'void push_item(std::vector<int64_t>& arr) {\n    arr.push_back(42);\n}\npush_item(list);',
    benefit: 'Compile-time mutability safety with zero &mut lifetimes or header boilerplate.',
  },
  {
    topic: 'Loops & Arrays',
    velo: 'for x in scores {\n    println(x)\n}',
    rust: 'for x in &scores {\n    println!("{}", x);\n}',
    cpp: 'for (const auto& x : scores) {\n    std::cout << x << "\\n";\n}',
    benefit: 'Clean range & collection loops plus variadic println() out of the box.',
  },
  {
    topic: '2D Game Setup',
    velo: 'fn start() { canvas_init(400, 440) }\nfn update(key: str) { ... }\nfn draw() { draw_rect(...) }',
    rust: 'Cargo.toml + winit/macroquad\nasync fn main() + event loop',
    cpp: 'CMakeLists.txt + SDL2/GLFW\nmanual window & frame teardown',
    benefit: 'Zero external crates or CMake files—built-in 2D canvas intrinsics & sub-ms VM loop.',
  },
  {
    topic: 'Speed & Lowering',
    velo: 'Fast POD C++20 VM (<50 µs/tick)\nor zero-overhead C++20 (-O3)',
    rust: 'LLVM IR (-C opt-level=3)\nslow cold compile',
    cpp: 'g++ -O3 native binary\nmanual memory pitfalls',
    benefit: 'Instant VM iteration plus native -O3 lowering matching C++ & Rust runtime speed.',
  },
];

export const COMPILER_PASSES = [
  { id: 'lexer', label: '1. Lexer', anchor: '2. Lexer' },
  { id: 'parser', label: '2. Parser & AST', anchor: '4. Parser' },
  { id: 'checker', label: '3. Type & Mutability Checker', anchor: '5. Semantic Analyzer' },
  { id: 'vm', label: '4. Bytecode & C++ VM', anchor: '6. Bytecode IR' },
  { id: 'codegen', label: '5. Native C++20 Lowering', anchor: '7. Native C++20 Code Generator' },
];
