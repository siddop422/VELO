import test from 'node:test';
import assert from 'node:assert/strict';
import { formatVeloCode } from './veloFormatter';

test('formats nested braces, match arms, and structs with 4-space indentation', () => {
  const messy = `struct Point {
x: i64,
    y: i64
}


fn check(n: i64) -> str {
match n {
1 => {
return "one"
}
else => return "other"
}
}
`;

  const expected = `struct Point {
    x: i64,
    y: i64
}

fn check(n: i64) -> str {
    match n {
        1 => {
            return "one"
        }
        else => return "other"
    }
}
`;

  assert.equal(formatVeloCode(messy), expected);
});

test('ignores braces inside strings and comments while formatting', () => {
  const input = `fn main() {
// comment with { unpaired brace
let msg = "hello } { world"
if true {
println(msg)
}
}`;
  const formatted = formatVeloCode(input);
  assert.equal(
    formatted,
    `fn main() {
    // comment with { unpaired brace
    let msg = "hello } { world"
    if true {
        println(msg)
    }
}
`,
  );
});
