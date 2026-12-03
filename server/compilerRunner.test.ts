import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVeloReleaseBinary,
  compileAndRunVelo,
  resetGameSession,
  runVeloTests,
  startGameSession,
  stopGameSession,
  tickGameSession,
} from './compilerRunner.ts';

test('compiles and runs recursive Fibonacci in Velo VM with constant folding', async () => {
  const code = `
fn fib(n: i64) -> i64 {
    if n <= 1 { return n }
    return fib(n - 1) + fib(n - 2)
}

fn main() {
    let folded = 10 + 20 * 3
    println("folded =", folded)
    println("fib(15) =", fib(15))
}
`;
  const res = await compileAndRunVelo(code, 'vm');
  assert.equal(res.ok, true);
  assert.equal(res.diagnostics.length, 0);
  assert.equal(res.stats.constantsFolded, 2);
  assert.equal(res.stdout.trim(), 'folded = 70\nfib(15) = 610');
});

test('supports mut array parameters, quicksort, and matches native C++20 -O3 output', async () => {
  const code = `
fn swap(mut arr: [i64], i: i64, j: i64) {
    let tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
}

fn sort(mut arr: [i64]) {
    let n = len(arr)
    for i in 0..n {
        for j in (i + 1)..n {
            if arr[j] < arr[i] {
                swap(arr, i, j)
            }
        }
    }
}

fn main() {
    mut nums = [42, 7, 19, 3, 25, 11]
    sort(nums)
    println(nums)
}
`;
  const res = await compileAndRunVelo(code, 'both');
  assert.equal(res.ok, true);
  assert.equal(res.stdout.trim(), '[3, 7, 11, 19, 25, 42]');
  assert.equal(res.nativeStdout?.trim(), '[3, 7, 11, 19, 25, 42]');
  assert.ok((res.stats.nativeExecUs ?? 0) > 0);
});

test('supports structs and field mutation with friendly immutability errors', async () => {
  const badCode = `
struct Vec2 {
    x: f64,
    y: f64
}

fn main() {
    let v = Vec2 { x: 3.0, y: 4.0 }
    v.x = 10.0
    println(v)
}
`;
  const badRes = await compileAndRunVelo(badCode, 'vm');
  assert.equal(badRes.ok, false);
  assert.equal(badRes.diagnostics.length, 1);
  assert.equal(badRes.diagnostics[0].line, 9);
  assert.match(badRes.diagnostics[0].message, /immutable binding 'v'/);
  assert.match(badRes.diagnostics[0].hint, /mut v/);

  const goodCode = badCode.replace('let v =', 'mut v =');
  const goodRes = await compileAndRunVelo(goodCode, 'both');
  assert.equal(goodRes.ok, true);
  assert.equal(goodRes.stdout.trim(), 'Vec2 { 10, 4 }');
  assert.equal(goodRes.nativeStdout?.trim(), 'Vec2 { 10, 4 }');
});

test('supports globals, for-in loops, string/array/math/rand intrinsics, and matching native C++20 output', async () => {
  const code = `
mut counter = 10

fn main() {
    counter %= 4
    mut items = [3, 1, 4]
    insert(items, 1, 9)
    let removed = remove_at(items, 2)
    mut sum = counter + removed
    for x in items {
        sum += x
    }
    let has9 = contains(items, 9)
    let word = "velo-lang"
    let sub = substr(word, 0, 4)
    let ch = str_at(word, 5)
    let num = to_i64("42")
    let trig = round(cos(0.0) + sin(0.0))
    let clamped = clamp(sum, 0, 100)
    println(sub, ch, has9, num, to_str(clamped), to_i64(trig))
}
`;
  const res = await compileAndRunVelo(code, 'both');
  assert.equal(res.ok, true);
  assert.equal(res.stdout.trim(), 'velo l true 42 19 1');
  assert.equal(res.nativeStdout?.trim(), 'velo l true 42 19 1');
});

test('runs persistent --game-loop sessions (start, tick, reset, stop) cleanly', async () => {
  const gameCode = `
mut snake_x: [i64] = []
mut snake_y: [i64] = []
mut dir = 0

fn start() {
    canvas_init(400, 440)
    snake_x = [10, 9, 8]
    snake_y = [10, 10, 10]
    dir = 0
}

fn update(key: str) {
    if key == "ArrowDown" { dir = 1 }
    if dir == 0 {
        snake_x[0] += 1
    } else {
        snake_y[0] += 1
    }
}

fn draw() {
    clear_screen(11, 15, 23)
    draw_rect(snake_x[0] * 20, snake_y[0] * 20 + 40, 16, 16, 52, 211, 153)
}
`;
  const startFrame = await startGameSession(gameCode);
  assert.equal(startFrame.ok, true);
  assert.ok(startFrame.sessionId);
  assert.equal(startFrame.width, 400);
  assert.equal(startFrame.height, 440);
  const firstRect = startFrame.commands.find((c) => c.kind === 'rect');
  assert.equal(firstRect?.a, 200);
  assert.equal(firstRect?.b, 240);

  const tick1 = await tickGameSession(startFrame.sessionId!, '');
  assert.equal(tick1?.ok, true);
  assert.equal(tick1?.commands.find((c) => c.kind === 'rect')?.a, 220);

  const tick2 = await tickGameSession(startFrame.sessionId!, 'ArrowDown');
  assert.equal(tick2?.ok, true);
  assert.equal(tick2?.commands.find((c) => c.kind === 'rect')?.b, 260);

  const resetFrame = await resetGameSession(startFrame.sessionId!);
  assert.equal(resetFrame?.ok, true);
  assert.equal(resetFrame?.commands.find((c) => c.kind === 'rect')?.a, 200);
  assert.equal(resetFrame?.commands.find((c) => c.kind === 'rect')?.b, 240);

  assert.equal(stopGameSession(startFrame.sessionId!), true);
});

test('supports match expressions, commercial string/array builtins, and matching native output', async () => {
  const code = `
fn grade(score: i64) -> str {
    match score {
        100 => return "perfect"
        90, 95 => { return "honors" }
        else => return "pass"
    }
}

fn main() {
    let clean = trim("  alpha,beta,gamma  ")
    let parts = split(clean, ",")
    mut nums = [40, 10, 30, 20]
    sort(nums)
    reverse(nums)
    println(upper(parts[0]), lower("VELO"), starts_with(clean, "alpha"), ends_with(clean, "gamma"))
    println(replace(clean, ",", "-"), join(parts, "|"), nums, grade(95), grade(50))
}
`;
  const res = await compileAndRunVelo(code, 'both');
  assert.equal(res.ok, true);
  const expected = 'ALPHA velo true true\nalpha-beta-gamma alpha|beta|gamma [40, 30, 20, 10] honors pass';
  assert.equal(res.stdout.trim(), expected);
  assert.equal(res.nativeStdout?.trim(), expected);
});

test('runs unit test blocks, bundles multi-file imports, and builds stripped native release binaries', async () => {
  const files = {
    'math_kit.vl': `
struct Point {
    x: i64,
    y: i64
}

fn manhattan(a: Point, b: Point) -> i64 {
    return abs(a.x - b.x) + abs(a.y - b.y)
}

test "manhattan distance" {
    let p1 = Point { x: 1, y: 2 }
    let p2 = Point { x: 4, y: 6 }
    assert_eq(manhattan(p1, p2), 7)
}
`,
    'main.vl': `
import "math_kit.vl"

fn main() {
    let d = manhattan(Point { x: 0, y: 0 }, Point { x: 3, y: 5 })
    println("dist =", d)
}

test "failing check" {
    assert(false, "expected failure")
}
`,
  };

  const compiled = await compileAndRunVelo(files['main.vl'], 'both', files, 'main.vl');
  assert.equal(compiled.ok, true);
  assert.equal(compiled.stdout.trim(), 'dist = 8');
  assert.equal(compiled.nativeStdout?.trim(), 'dist = 8');

  const testRun = await runVeloTests(files['main.vl'], files, 'main.vl');
  assert.equal(testRun.ok, false);
  assert.equal(testRun.passedCount, 1);
  assert.equal(testRun.failedCount, 1);
  assert.match(testRun.testResults[1].error, /expected failure/);

  const release = await buildVeloReleaseBinary(files['main.vl'], files, 'main.vl', 'route_cli');
  assert.equal(release.ok, true);
  assert.equal(release.filename, process.platform === 'win32' ? 'route_cli.exe' : 'route_cli');
  assert.equal(release.stripped, true);
  assert.ok(release.binarySizeBytes > 8192);
  assert.ok(release.binaryBase64.length > 100);
});


