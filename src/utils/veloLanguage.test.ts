import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VELO_EXAMPLES,
  formatMicroseconds,
  tokenizeVeloForHighlight,
} from './veloLanguage';

test('tokenizeVeloForHighlight classifies keywords, types, builtins, numbers, strings, comments', () => {
  const spans = tokenizeVeloForHighlight('fn add(mut x: i64) -> i64 { draw_rect(0, 0, 10, 10, 1, 2, 3) println("hi", 42) // note');
  const byText = new Map(spans.map((s) => [s.text, s.kind]));

  assert.equal(byText.get('fn'), 'keyword');
  assert.equal(byText.get('mut'), 'keyword');
  assert.equal(byText.get('i64'), 'type');
  assert.equal(byText.get('draw_rect'), 'builtin');
  assert.equal(byText.get('println'), 'builtin');
  assert.equal(byText.get('"hi"'), 'string');
  assert.equal(byText.get('42'), 'number');
  assert.equal(byText.get('// note'), 'comment');
});

test('tokenizeVeloForHighlight preserves exact original line text when joined', () => {
  const line = '    for i in 0..=10 { arr[i] = to_f64(i) * 1.5 }';
  const spans = tokenizeVeloForHighlight(line);
  assert.equal(spans.map((s) => s.text).join(''), line);
});

test('formatMicroseconds formats microseconds, milliseconds, and seconds cleanly', () => {
  assert.equal(formatMicroseconds(undefined), '—');
  assert.equal(formatMicroseconds(450), '450 µs');
  assert.equal(formatMicroseconds(2530), '2.53 ms');
  assert.equal(formatMicroseconds(1_250_000), '1.25 s');
});

test('all VELO_EXAMPLES have non-empty titles and valid entry points', () => {
  assert.ok(VELO_EXAMPLES.some((e) => e.id === 'snake'));
  for (const ex of VELO_EXAMPLES) {
    assert.ok(ex.title.length > 0);
    const hasMain = ex.code.includes('fn main()');
    const hasGameHooks = ex.code.includes('fn update(') && ex.code.includes('fn draw()');
    assert.ok(hasMain || hasGameHooks, `Example ${ex.id} missing entry point`);
  }
});
