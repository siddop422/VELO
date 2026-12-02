import test from 'node:test';
import assert from 'node:assert/strict';
import {
  closeWorkspaceTab,
  createInitialWorkspaceState,
  createWorkspaceFile,
  deleteWorkspaceFile,
  extractImportTargets,
  normalizeVeloFilename,
  openExampleIntoWorkspace,
  renameWorkspaceFile,
  updateWorkspaceFileContent,
} from './workspace';

test('normalizeVeloFilename appends .vl and rejects unsafe paths', () => {
  assert.deepEqual(normalizeVeloFilename('utils'), { name: 'utils.vl' });
  assert.deepEqual(normalizeVeloFilename('game_loop.vl'), { name: 'game_loop.vl' });
  assert.ok(normalizeVeloFilename('../secret.vl').error);
  assert.ok(normalizeVeloFilename('dir/file.vl').error);
  assert.ok(normalizeVeloFilename('').error);
  assert.ok(normalizeVeloFilename('bad file!').error);
});

test('workspace file create, edit, rename, tab close, and delete preserve valid invariants', () => {
  let ws = createInitialWorkspaceState();
  assert.equal(ws.activeFile, 'main.vl');
  assert.ok(ws.files['math_kit.vl']);

  const created = createWorkspaceFile(ws, 'parser_helpers');
  assert.equal(created.error, undefined);
  assert.equal(created.createdName, 'parser_helpers.vl');
  ws = created.state;
  assert.equal(ws.activeFile, 'parser_helpers.vl');
  assert.ok(ws.openTabs.includes('parser_helpers.vl'));

  ws = updateWorkspaceFileContent(ws, 'parser_helpers.vl', 'fn parse() -> i64 { return 1 }\n');
  assert.notEqual(
    ws.files['parser_helpers.vl'].content,
    ws.files['parser_helpers.vl'].savedContent,
  );

  const renamed = renameWorkspaceFile(ws, 'parser_helpers.vl', 'lexer_helpers.vl');
  assert.equal(renamed.error, undefined);
  ws = renamed.state;
  assert.equal(ws.activeFile, 'lexer_helpers.vl');
  assert.equal(ws.files['parser_helpers.vl'], undefined);
  assert.ok(ws.files['lexer_helpers.vl']);

  ws = closeWorkspaceTab(ws, 'lexer_helpers.vl');
  assert.equal(ws.openTabs.includes('lexer_helpers.vl'), false);
  assert.ok(ws.files['lexer_helpers.vl']);

  ws = deleteWorkspaceFile(ws, 'lexer_helpers.vl');
  assert.equal(ws.files['lexer_helpers.vl'], undefined);
});

test('openExampleIntoWorkspace keeps custom user files intact and extracts imports', () => {
  let ws = createInitialWorkspaceState();
  ws = createWorkspaceFile(ws, 'custom_app.vl', 'import "math_kit.vl"\nfn main() {}\n').state;

  const opened = openExampleIntoWorkspace(ws, 'fibonacci', 'fn main() { println(1) }');
  assert.equal(opened.filename, 'fibonacci.vl');
  assert.ok(opened.state.files['custom_app.vl']);
  assert.equal(opened.state.activeFile, 'fibonacci.vl');

  const imports = extractImportTargets('import "math_kit.vl"\nimport "cli_args"\nfn main() {}');
  assert.deepEqual(imports, ['math_kit.vl', 'cli_args.vl']);
});
