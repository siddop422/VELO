export interface LineOrigin {
  file: string;
  line: number;
}

export interface DiagnosticLike {
  severity: string;
  line: number;
  column: number;
  message: string;
  hint: string;
  file?: string;
}

export interface BundleResult {
  ok: boolean;
  bundledSource: string;
  lineOrigins: LineOrigin[];
  includedFiles: string[];
  diagnostics: DiagnosticLike[];
}

const SAFE_FILENAME_RE = /^[A-Za-z0-9_-]{1,48}\.vl$/;
const IMPORT_LINE_RE = /^\s*import\s+"([^"\r\n]+)"\s*;?\s*(?:\/\/.*)?$/;

export function isValidVeloFilename(name: string): boolean {
  return SAFE_FILENAME_RE.test(name);
}

export function sanitizeWorkspaceFiles(
  rawFiles: unknown,
  maxFiles = 32,
  maxTotalChars = 50_000,
): { files: Record<string, string>; error?: string } | null {
  if (rawFiles === undefined || rawFiles === null) return null;
  if (typeof rawFiles !== 'object' || Array.isArray(rawFiles)) {
    return { files: {}, error: 'Invalid "files" map: expected an object mapping filename to source code' };
  }
  const entries = Object.entries(rawFiles as Record<string, unknown>);
  if (entries.length === 0) {
    return { files: {}, error: 'Workspace "files" map cannot be empty' };
  }
  if (entries.length > maxFiles) {
    return { files: {}, error: `Workspace cannot exceed ${maxFiles} files` };
  }

  let totalChars = 0;
  const clean: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [name, content] of entries) {
    if (!isValidVeloFilename(name)) {
      return {
        files: {},
        error: `Invalid filename "${name}". Use letters, numbers, underscores, or hyphens ending in .vl`,
      };
    }
    if (typeof content !== 'string') {
      return { files: {}, error: `Invalid source content for "${name}"` };
    }
    totalChars += content.length;
    if (totalChars > maxTotalChars) {
      return {
        files: {},
        error: `Combined workspace source exceeds ${maxTotalChars} character limit`,
      };
    }
    clean[name] = content;
  }

  return { files: clean };
}

function resolveImportTarget(rawTarget: string, files: Record<string, string>): string | null {
  const trimmed = rawTarget.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) {
    return null;
  }
  if (isValidVeloFilename(trimmed) && Object.prototype.hasOwnProperty.call(files, trimmed)) {
    return trimmed;
  }
  const withExt = trimmed.endsWith('.vl') ? trimmed : `${trimmed}.vl`;
  if (isValidVeloFilename(withExt) && Object.prototype.hasOwnProperty.call(files, withExt)) {
    return withExt;
  }
  return null;
}

export function bundleVeloProject(
  entryFile: string,
  files: Record<string, string>,
): BundleResult {
  const diagnostics: DiagnosticLike[] = [];
  const lineOrigins: LineOrigin[] = [];
  const outputLines: string[] = [];
  const includedFiles: string[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();

  if (!isValidVeloFilename(entryFile) || !Object.prototype.hasOwnProperty.call(files, entryFile)) {
    return {
      ok: false,
      bundledSource: '',
      lineOrigins: [],
      includedFiles: [],
      diagnostics: [
        {
          severity: 'error',
          file: entryFile,
          line: 1,
          column: 1,
          message: `Entry file '${entryFile}' not found in workspace`,
          hint: 'Select or create a valid .vl entry file.',
        },
      ],
    };
  }

  function visit(filename: string) {
    if (visited.has(filename)) return;
    visiting.add(filename);

    const src = files[filename] ?? '';
    const lines = src.split(/\r?\n/);
    const emittedForFile: Array<{ text: string; lineNum: number }> = [];

    for (let idx = 0; idx < lines.length; idx++) {
      const lineNum = idx + 1;
      const lineText = lines[idx];
      const match = lineText.match(IMPORT_LINE_RE);
      if (match) {
        const rawTarget = match[1];
        if (rawTarget.includes('..') || rawTarget.includes('/') || rawTarget.includes('\\')) {
          diagnostics.push({
            severity: 'error',
            file: filename,
            line: lineNum,
            column: 1,
            message: `Invalid import path "${rawTarget}": workspace imports must stay inside the project root`,
            hint: 'Use a flat workspace module filename like: import "math_kit.vl"',
          });
          emittedForFile.push({ text: '', lineNum });
          continue;
        }
        const resolved = resolveImportTarget(rawTarget, files);
        if (!resolved) {
          diagnostics.push({
            severity: 'error',
            file: filename,
            line: lineNum,
            column: 1,
            message: `Module "${rawTarget}" not found in workspace`,
            hint: 'Create that .vl file in the Files sidebar or check the spelling.',
          });
          emittedForFile.push({ text: '', lineNum });
          continue;
        }
        if (visiting.has(resolved)) {
          diagnostics.push({
            severity: 'error',
            file: filename,
            line: lineNum,
            column: 1,
            message: `Circular import detected: '${filename}' -> '${resolved}'`,
            hint: 'Move shared structs or helpers into a separate module imported by both files.',
          });
          emittedForFile.push({ text: '', lineNum });
          continue;
        }
        visit(resolved);
        emittedForFile.push({ text: `// [import ${resolved}]`, lineNum });
      } else {
        emittedForFile.push({ text: lineText, lineNum });
      }
    }

    visiting.delete(filename);
    visited.add(filename);
    includedFiles.push(filename);

    for (const entry of emittedForFile) {
      outputLines.push(entry.text);
      lineOrigins.push({ file: filename, line: entry.lineNum });
    }
  }

  visit(entryFile);

  return {
    ok: diagnostics.length === 0,
    bundledSource: outputLines.join('\n'),
    lineOrigins,
    includedFiles,
    diagnostics,
  };
}

export function remapDiagnostics<T extends DiagnosticLike>(
  diagnostics: T[],
  lineOrigins: LineOrigin[],
  fallbackFile?: string,
): T[] {
  if (lineOrigins.length === 0) return diagnostics;
  return diagnostics.map((d) => {
    if (d.line >= 1 && d.line <= lineOrigins.length) {
      const origin = lineOrigins[d.line - 1];
      return {
        ...d,
        file: origin.file,
        line: origin.line,
      };
    }
    return fallbackFile ? { ...d, file: fallbackFile } : d;
  });
}
