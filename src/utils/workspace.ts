import { VELO_EXAMPLES } from './veloLanguage';

export interface WorkspaceFile {
  name: string;
  content: string;
  savedContent: string;
  updatedAt: number;
}

export interface WorkspaceState {
  files: Record<string, WorkspaceFile>;
  openTabs: string[];
  activeFile: string;
}

export const WORKSPACE_STORAGE_KEY = 'velo_studio_workspace_v2';
const SAFE_NAME_BODY_RE = /^[A-Za-z0-9_-]{1,45}$/;

export function normalizeVeloFilename(raw: string): { name: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { name: '', error: 'Enter a file name.' };
  }
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return { name: '', error: 'File name cannot include folders or "..".' };
  }
  const base = trimmed.endsWith('.vl') ? trimmed.slice(0, -3) : trimmed;
  if (!SAFE_NAME_BODY_RE.test(base)) {
    return {
      name: '',
      error: 'Use 1–45 letters, numbers, underscores, or hyphens.',
    };
  }
  return { name: `${base}.vl` };
}

const STARTER_MATH_KIT = `// Reusable vector math module imported by main.vl
struct Vec2 {
    x: f64,
    y: f64
}

fn dot_product(a: Vec2, b: Vec2) -> f64 {
    return a.x * b.x + a.y * b.y
}

fn vec_norm(v: Vec2) -> f64 {
    return sqrt(v.x * v.x + v.y * v.y)
}

fn classify_code(code: i64) -> str {
    match code {
        200, 201 => return "OK"
        404 => return "NOT_FOUND"
        500, 503 => return "SERVER_ERR"
        else => return "OTHER"
    }
}

test "math kit dot product and status match" {
    let a = Vec2 { x: 3.0, y: 4.0 }
    let b = Vec2 { x: 2.0, y: 1.0 }
    assert_eq(dot_product(a, b), 10.0)
    assert_eq(vec_norm(a), 5.0)
    assert_eq(classify_code(201), "OK")
    assert_eq(classify_code(503), "SERVER_ERR")
}
`;

const STARTER_MAIN = `// Commercial Velo Workspace: multi-file imports, match, string/array stdlib & unit tests
import "math_kit.vl"

fn main() {
    let raw_tags = "  velo,native,fast,safe  "
    let clean = trim(raw_tags)
    mut tags = split(clean, ",")
    sort(tags)

    let v = Vec2 { x: 6.0, y: 8.0 }
    println("Module norm:", vec_norm(v), "Status 200 ->", classify_code(200))
    println("Normalized:", upper(join(tags, " | ")))
    println("Prefix check:", starts_with(clean, "velo"), replace(clean, ",", " -> "))
}

test "string normalization pipeline" {
    let s = trim("  alpha,beta  ")
    assert(starts_with(s, "alpha"), "starts with alpha")
    assert(ends_with(s, "beta"), "ends with beta")
    assert_eq(upper(replace(s, ",", ":")), "ALPHA:BETA")
}
`;

export function createInitialWorkspaceState(): WorkspaceState {
  const snakeExample = VELO_EXAMPLES.find((e) => e.id === 'snake')?.code ?? '';
  const now = Date.now();
  return {
    files: {
      'main.vl': { name: 'main.vl', content: STARTER_MAIN, savedContent: STARTER_MAIN, updatedAt: now },
      'math_kit.vl': { name: 'math_kit.vl', content: STARTER_MATH_KIT, savedContent: STARTER_MATH_KIT, updatedAt: now },
      'snake_game.vl': { name: 'snake_game.vl', content: snakeExample, savedContent: snakeExample, updatedAt: now },
    },
    openTabs: ['main.vl', 'math_kit.vl', 'snake_game.vl'],
    activeFile: 'main.vl',
  };
}

export function loadWorkspaceFromStorage(storage?: Pick<Storage, 'getItem'>): WorkspaceState {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : undefined);
  if (!targetStorage) return createInitialWorkspaceState();
  try {
    const raw = targetStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return createInitialWorkspaceState();
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!parsed || typeof parsed.files !== 'object' || parsed.files === null) {
      return createInitialWorkspaceState();
    }
    const cleanFiles: Record<string, WorkspaceFile> = {};
    for (const [key, val] of Object.entries(parsed.files)) {
      const check = normalizeVeloFilename(key);
      if (!check.error && check.name === key && val && typeof val.content === 'string') {
        cleanFiles[key] = {
          name: key,
          content: val.content,
          savedContent: typeof val.savedContent === 'string' ? val.savedContent : val.content,
          updatedAt: typeof val.updatedAt === 'number' ? val.updatedAt : Date.now(),
        };
      }
    }
    const names = Object.keys(cleanFiles);
    if (names.length === 0) return createInitialWorkspaceState();

    const openTabs = Array.isArray(parsed.openTabs)
      ? parsed.openTabs.filter((t): t is string => typeof t === 'string' && Boolean(cleanFiles[t]))
      : [];
    const activeFile =
      typeof parsed.activeFile === 'string' && cleanFiles[parsed.activeFile]
        ? parsed.activeFile
        : openTabs[0] ?? names[0];
    if (!openTabs.includes(activeFile)) {
      openTabs.unshift(activeFile);
    }
    return { files: cleanFiles, openTabs, activeFile };
  } catch {
    return createInitialWorkspaceState();
  }
}

export function saveWorkspaceToStorage(
  state: WorkspaceState,
  storage?: Pick<Storage, 'setItem'>,
): void {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : undefined);
  if (!targetStorage) return;
  try {
    targetStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function updateWorkspaceFileContent(
  state: WorkspaceState,
  filename: string,
  content: string,
): WorkspaceState {
  const existing = state.files[filename];
  if (!existing) return state;
  return {
    ...state,
    files: {
      ...state.files,
      [filename]: {
        ...existing,
        content,
        updatedAt: Date.now(),
      },
    },
  };
}

export function markWorkspaceFilesSaved(state: WorkspaceState, filenames?: string[]): WorkspaceState {
  const targets = filenames ?? Object.keys(state.files);
  const nextFiles = { ...state.files };
  for (const name of targets) {
    const file = nextFiles[name];
    if (file) {
      nextFiles[name] = { ...file, savedContent: file.content };
    }
  }
  return { ...state, files: nextFiles };
}

export function createWorkspaceFile(
  state: WorkspaceState,
  rawName: string,
  initialContent?: string,
): { state: WorkspaceState; createdName?: string; error?: string } {
  const { name, error } = normalizeVeloFilename(rawName);
  if (error) return { state, error };
  if (state.files[name]) {
    return { state, error: `File "${name}" already exists.` };
  }
  const stem = name.replace(/\.vl$/, '');
  const content =
    initialContent ??
    `// ${name}\nfn ${stem}_hello() -> str {\n    return "ready from ${name}"\n}\n\ntest "${stem} module" {\n    assert_eq(${stem}_hello(), "ready from ${name}")\n}\n`;

  const nextFiles = {
    ...state.files,
    [name]: {
      name,
      content,
      savedContent: content,
      updatedAt: Date.now(),
    },
  };
  const openTabs = state.openTabs.includes(name) ? state.openTabs : [...state.openTabs, name];
  return {
    createdName: name,
    state: {
      files: nextFiles,
      openTabs,
      activeFile: name,
    },
  };
}

export function renameWorkspaceFile(
  state: WorkspaceState,
  oldName: string,
  rawNewName: string,
): { state: WorkspaceState; newName?: string; error?: string } {
  if (!state.files[oldName]) {
    return { state, error: `File "${oldName}" does not exist.` };
  }
  const { name: newName, error } = normalizeVeloFilename(rawNewName);
  if (error) return { state, error };
  if (newName === oldName) return { state, newName };
  if (state.files[newName]) {
    return { state, error: `File "${newName}" already exists.` };
  }

  const nextFiles: Record<string, WorkspaceFile> = {};
  for (const [k, v] of Object.entries(state.files)) {
    if (k === oldName) {
      nextFiles[newName] = { ...v, name: newName, updatedAt: Date.now() };
    } else {
      nextFiles[k] = v;
    }
  }
  const openTabs = state.openTabs.map((t) => (t === oldName ? newName : t));
  const activeFile = state.activeFile === oldName ? newName : state.activeFile;
  return {
    newName,
    state: { files: nextFiles, openTabs, activeFile },
  };
}

export function deleteWorkspaceFile(state: WorkspaceState, filename: string): WorkspaceState {
  const allNames = Object.keys(state.files);
  if (!state.files[filename] || allNames.length <= 1) {
    return state;
  }
  const nextFiles = { ...state.files };
  delete nextFiles[filename];
  const openTabs = state.openTabs.filter((t) => t !== filename);
  const remaining = Object.keys(nextFiles);
  let activeFile = state.activeFile;
  if (activeFile === filename) {
    activeFile = openTabs[openTabs.length - 1] ?? remaining[0];
  }
  if (!openTabs.includes(activeFile)) {
    openTabs.push(activeFile);
  }
  return { files: nextFiles, openTabs, activeFile };
}

export function openWorkspaceTab(state: WorkspaceState, filename: string): WorkspaceState {
  if (!state.files[filename]) return state;
  const openTabs = state.openTabs.includes(filename) ? state.openTabs : [...state.openTabs, filename];
  return { ...state, openTabs, activeFile: filename };
}

export function closeWorkspaceTab(state: WorkspaceState, filename: string): WorkspaceState {
  if (state.openTabs.length <= 1) return state;
  const idx = state.openTabs.indexOf(filename);
  if (idx === -1) return state;
  const openTabs = state.openTabs.filter((t) => t !== filename);
  const activeFile =
    state.activeFile === filename ? openTabs[Math.min(idx, openTabs.length - 1)] : state.activeFile;
  return { ...state, openTabs, activeFile };
}

export function openExampleIntoWorkspace(
  state: WorkspaceState,
  exampleId: string,
  code: string,
): { state: WorkspaceState; filename: string } {
  const filename =
    exampleId === 'snake'
      ? 'snake_game.vl'
      : `${exampleId.replace(/[^A-Za-z0-9_-]/g, '_')}.vl`;
  const nextFiles: Record<string, WorkspaceFile> = {
    ...state.files,
    [filename]: {
      name: filename,
      content: code,
      savedContent: code,
      updatedAt: Date.now(),
    },
  };
  const openTabs = state.openTabs.includes(filename) ? state.openTabs : [...state.openTabs, filename];
  return {
    filename,
    state: {
      files: nextFiles,
      openTabs,
      activeFile: filename,
    },
  };
}

export function toProjectFilesMap(state: WorkspaceState): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, file] of Object.entries(state.files)) {
    out[name] = file.content;
  }
  return out;
}

export function extractImportTargets(code: string): string[] {
  const targets: string[] = [];
  const re = /^\s*import\s+"([^"\r\n]+)"/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    const raw = m[1].trim();
    if (raw) {
      targets.push(raw.endsWith('.vl') ? raw : `${raw}.vl`);
    }
  }
  return targets;
}
