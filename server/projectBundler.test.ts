import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bundleVeloProject,
  remapDiagnostics,
  sanitizeWorkspaceFiles,
  type DiagnosticLike,
} from './projectBundler.ts';

test('bundles topological imports, deduplicates shared modules, and remaps diagnostic line numbers', () => {
  const files = {
    'main.vl': 'import "math_kit.vl"\nimport "vec.vl"\nfn main() {\n    println(square(add_one(3)))\n}\n',
    'math_kit.vl': 'import "vec.vl"\nfn square(x: i64) -> i64 {\n    return x * x\n}\n',
    'vec.vl': 'fn add_one(n: i64) -> i64 {\n    return n + 1\n}\n',
  };

  const bundled = bundleVeloProject('main.vl', files);
  assert.equal(bundled.ok, true);
  assert.deepEqual(bundled.includedFiles, ['vec.vl', 'math_kit.vl', 'main.vl']);

  const lines = bundled.bundledSource.split('\n');
  const mainLine4Index = lines.findIndex((l) => l.includes('println(square'));
  assert.ok(mainLine4Index >= 0);

  const sampleDiags: DiagnosticLike[] = [
    { severity: 'error', line: mainLine4Index + 1, column: 5, message: 'Sample error', hint: '' },
  ];
  const remapped = remapDiagnostics(sampleDiags, bundled.lineOrigins);
  assert.equal(remapped[0].file, 'main.vl');
  assert.equal(remapped[0].line, 4);
});

test('detects missing modules, circular imports, and rejects path traversal', () => {
  const missing = bundleVeloProject('main.vl', {
    'main.vl': 'import "nope.vl"\nfn main() {}\n',
  });
  assert.equal(missing.ok, false);
  assert.match(missing.diagnostics[0].message, /not found/);

  const cyclic = bundleVeloProject('a.vl', {
    'a.vl': 'import "b.vl"\nfn main() {}\n',
    'b.vl': 'import "a.vl"\n',
  });
  assert.equal(cyclic.ok, false);
  assert.match(cyclic.diagnostics[0].message, /Circular import/);

  const traversal = bundleVeloProject('main.vl', {
    'main.vl': 'import "../secret.vl"\nfn main() {}\n',
  });
  assert.equal(traversal.ok, false);
  assert.match(traversal.diagnostics[0].message, /project root/);

  const badMap = sanitizeWorkspaceFiles({ '../bad.vl': 'fn main() {}' });
  assert.ok(badMap?.error);
});
