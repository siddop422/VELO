import test from 'node:test';
import assert from 'node:assert/strict';
import { getCompletionContext, getCompletions } from './autocomplete';

const SAMPLE_SNAKE = `
struct Point {
    x: i64,
    y: i64
}

mut snake_x: [i64] = []
mut snake_y: [i64] = []
mut food_pos = Point { x: 14, y: 10 }

fn spawn_food(seed_val: i64) -> i64 {
    return rand_int(0, 19)
}

fn draw() {
    let player_score = 10
    sn
}
`;

test('recommends matching variables, functions, and keywords from partial prefix', () => {
  const offset = SAMPLE_SNAKE.lastIndexOf('sn') + 2;
  const { context, items } = getCompletions(SAMPLE_SNAKE, offset);
  assert.equal(context.query, 'sn');
  assert.ok(items.length >= 2);
  assert.equal(items[0].label, 'snake_x');
  assert.equal(items[0].kind, 'variable');
  assert.equal(items[1].label, 'snake_y');
});

test('recommends closest matching variable or builtin on typos via edit distance', () => {
  const code = `
mut snake_head = 5
fn main() {
    let x = snkae
}
`;
  const offset = code.lastIndexOf('snkae') + 5;
  const { items } = getCompletions(code, offset);
  assert.ok(items.some((i) => i.label === 'snake_head'));
  assert.equal(items[0].label, 'snake_head');

  const shortTypo = code.replace('snkae', 'snka');
  const shortRes = getCompletions(shortTypo, shortTypo.lastIndexOf('snka') + 4);
  assert.equal(shortRes.items[0].label, 'snake_head');

  const builtinTypo = `
fn main() {
    pritnln
}
`;
  const offset2 = builtinTypo.lastIndexOf('pritnln') + 7;
  const res2 = getCompletions(builtinTypo, offset2);
  assert.equal(res2.items[0].label, 'println');
  assert.equal(res2.items[0].kind, 'builtin');
});

test('suggests struct fields after dot operator', () => {
  const code = `
struct Player {
    health: i64,
    speed: f64
}

fn main() {
    mut hero = Player { health: 100, speed: 5.5 }
    let h = hero.
}
`;
  const offset = code.lastIndexOf('hero.') + 5;
  const { context, items } = getCompletions(code, offset);
  assert.equal(context.dotTarget, 'hero');
  assert.deepEqual(
    items.map((i) => i.label),
    ['health', 'speed'],
  );
});

test('suppresses suggestions inside comments and string literals', () => {
  const code = `
fn main() {
    // sn
    println("sn")
}
`;
  const commentOffset = code.indexOf('// sn') + 5;
  assert.equal(getCompletions(code, commentOffset).items.length, 0);

  const strOffset = code.indexOf('"sn"') + 3;
  assert.equal(getCompletions(code, strOffset).items.length, 0);
});

test('suggests cross-file imported symbols and commercial stdlib builtins', () => {
  const mathKit = `
struct Vec2 { x: f64, y: f64 }
fn dot_product(a: Vec2, b: Vec2) -> f64 { return 0.0 }
`;
  const mainCode = `
import "math_kit.vl"
fn main() {
    let d = dot_p
}
`;
  const res = getCompletions(mainCode, mainCode.lastIndexOf('dot_p') + 5, {
    extraSources: [mathKit],
  });
  assert.equal(res.items[0]?.label, 'dot_product');

  const strCode = 'fn main() { let s = starts_w }';
  const builtinRes = getCompletions(strCode, strCode.indexOf('starts_w') + 8);
  assert.equal(builtinRes.items[0]?.label, 'starts_with');
});

