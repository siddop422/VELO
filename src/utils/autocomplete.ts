export type CompletionKind = 'variable' | 'param' | 'function' | 'struct' | 'field' | 'builtin' | 'keyword' | 'type' | 'word';

export interface CompletionItem {
  label: string;
  kind: CompletionKind;
  detail: string;
  insertText: string;
  score: number;
}

export interface CompletionContext {
  query: string;
  replaceStart: number;
  replaceEnd: number;
  dotTarget: string | null;
  lineIndex: number;
  colIndex: number;
  inCommentOrString: boolean;
}

export interface BuiltinDoc {
  name: string;
  signature: string;
  insertText: string;
  summary: string;
}

export const VELO_KEYWORDS = [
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
];

export const VELO_TYPES = ['i64', 'f64', 'bool', 'str', 'void'];

export const VELO_BUILTINS: BuiltinDoc[] = [
  { name: 'println', signature: '(...vals) -> void', insertText: 'println(', summary: 'Print values with newline' },
  { name: 'print', signature: '(...vals) -> void', insertText: 'print(', summary: 'Print values inline' },
  { name: 'len', signature: '(arr_or_str) -> i64', insertText: 'len(', summary: 'Length of array or string' },
  { name: 'push', signature: '(mut arr, val) -> void', insertText: 'push(', summary: 'Append item to mutable array' },
  { name: 'pop', signature: '(mut arr) -> T', insertText: 'pop(', summary: 'Remove and return last item' },
  { name: 'insert', signature: '(mut arr, idx, val) -> void', insertText: 'insert(', summary: 'Insert element at index' },
  { name: 'remove_at', signature: '(mut arr, idx) -> T', insertText: 'remove_at(', summary: 'Remove element at index' },
  { name: 'clear', signature: '(mut arr) -> void', insertText: 'clear(', summary: 'Remove all elements from array' },
  { name: 'contains', signature: '(arr_or_str, val) -> bool', insertText: 'contains(', summary: 'Check membership or substring' },
  { name: 'str_at', signature: '(s: str, idx: i64) -> str', insertText: 'str_at(', summary: 'Single-character string at index' },
  { name: 'substr', signature: '(s: str, start: i64, len: i64) -> str', insertText: 'substr(', summary: 'Extract substring' },
  { name: 'to_str', signature: '(val) -> str', insertText: 'to_str(', summary: 'Convert value to string' },
  { name: 'to_i64', signature: '(val) -> i64', insertText: 'to_i64(', summary: 'Convert number/bool/str to i64' },
  { name: 'to_f64', signature: '(val) -> f64', insertText: 'to_f64(', summary: 'Convert number/str to f64' },
  { name: 'sqrt', signature: '(x: f64) -> f64', insertText: 'sqrt(', summary: 'Square root' },
  { name: 'pow', signature: '(base: f64, exp: f64) -> f64', insertText: 'pow(', summary: 'Raise base to exponent' },
  { name: 'sin', signature: '(rad: f64) -> f64', insertText: 'sin(', summary: 'Sine in radians' },
  { name: 'cos', signature: '(rad: f64) -> f64', insertText: 'cos(', summary: 'Cosine in radians' },
  { name: 'tan', signature: '(rad: f64) -> f64', insertText: 'tan(', summary: 'Tangent in radians' },
  { name: 'atan2', signature: '(y: f64, x: f64) -> f64', insertText: 'atan2(', summary: '2-argument arctangent' },
  { name: 'floor', signature: '(x: f64) -> f64', insertText: 'floor(', summary: 'Round down to integer float' },
  { name: 'ceil', signature: '(x: f64) -> f64', insertText: 'ceil(', summary: 'Round up to integer float' },
  { name: 'round', signature: '(x: f64) -> f64', insertText: 'round(', summary: 'Round to nearest integer float' },
  { name: 'abs', signature: '(x: i64 | f64) -> same', insertText: 'abs(', summary: 'Absolute value' },
  { name: 'min', signature: '(a, b) -> same', insertText: 'min(', summary: 'Minimum of two numbers' },
  { name: 'max', signature: '(a, b) -> same', insertText: 'max(', summary: 'Maximum of two numbers' },
  { name: 'clamp', signature: '(val, lo, hi) -> same', insertText: 'clamp(', summary: 'Clamp value within [lo, hi]' },
  { name: 'seed_rand', signature: '(seed: i64) -> void', insertText: 'seed_rand(', summary: 'Seed PRNG deterministically' },
  { name: 'rand_int', signature: '(lo: i64, hi: i64) -> i64', insertText: 'rand_int(', summary: 'Random integer in [lo, hi]' },
  { name: 'rand_f64', signature: '() -> f64', insertText: 'rand_f64(', summary: 'Random float in [0.0, 1.0)' },
  { name: 'clock_ns', signature: '() -> i64', insertText: 'clock_ns(', summary: 'Monotonic clock in nanoseconds' },
  { name: 'clock_ms', signature: '() -> i64', insertText: 'clock_ms(', summary: 'Monotonic clock in milliseconds' },
  { name: 'canvas_init', signature: '(w: i64, h: i64) -> void', insertText: 'canvas_init(', summary: 'Initialize 2D game canvas' },
  { name: 'clear_screen', signature: '(r: i64, g: i64, b: i64) -> void', insertText: 'clear_screen(', summary: 'Clear canvas with RGB color' },
  { name: 'draw_rect', signature: '(x, y, w, h, r, g, b) -> void', insertText: 'draw_rect(', summary: 'Draw filled rectangle' },
  { name: 'draw_circle', signature: '(cx, cy, radius, r, g, b) -> void', insertText: 'draw_circle(', summary: 'Draw filled circle' },
  { name: 'draw_line', signature: '(x1, y1, x2, y2, r, g, b) -> void', insertText: 'draw_line(', summary: 'Draw 1px line segment' },
  { name: 'draw_text', signature: '(txt: str, x, y, size, r, g, b) -> void', insertText: 'draw_text(', summary: 'Draw crisp canvas text' },
  { name: 'assert', signature: '(cond: bool, msg?: str) -> void', insertText: 'assert(', summary: 'Fail current test if condition is false' },
  { name: 'assert_eq', signature: '(actual, expected) -> void', insertText: 'assert_eq(', summary: 'Assert two values are strictly equal' },
  { name: 'trim', signature: '(s: str) -> str', insertText: 'trim(', summary: 'Strip leading and trailing whitespace' },
  { name: 'upper', signature: '(s: str) -> str', insertText: 'upper(', summary: 'Convert string to uppercase' },
  { name: 'lower', signature: '(s: str) -> str', insertText: 'lower(', summary: 'Convert string to lowercase' },
  { name: 'starts_with', signature: '(s: str, prefix: str) -> bool', insertText: 'starts_with(', summary: 'Check if string starts with prefix' },
  { name: 'ends_with', signature: '(s: str, suffix: str) -> bool', insertText: 'ends_with(', summary: 'Check if string ends with suffix' },
  { name: 'split', signature: '(s: str, sep: str) -> [str]', insertText: 'split(', summary: 'Split string into array by delimiter' },
  { name: 'join', signature: '(arr: [str], sep: str) -> str', insertText: 'join(', summary: 'Join string array with separator' },
  { name: 'replace', signature: '(s: str, old: str, new: str) -> str', insertText: 'replace(', summary: 'Replace all occurrences of substring' },
  { name: 'sort', signature: '(mut arr: [T]) -> void', insertText: 'sort(', summary: 'Sort mutable numeric or string array ascending' },
  { name: 'reverse', signature: '(mut arr: [T]) -> void', insertText: 'reverse(', summary: 'Reverse mutable array in place' },
];

const IDENT_CHAR_RE = /[A-Za-z0-9_]/;

export function getCompletionContext(code: string, cursorOffset: number): CompletionContext {
  const clamped = Math.max(0, Math.min(cursorOffset, code.length));
  const before = code.slice(0, clamped);
  const lastNl = before.lastIndexOf('\n');
  const lineStart = lastNl === -1 ? 0 : lastNl + 1;
  const lineTextBefore = code.slice(lineStart, clamped);
  const lineIndex = before.split('\n').length - 1;
  const colIndex = clamped - lineStart;

  // Detect single-line comments or unclosed string literals on current line
  let inString = false;
  let inComment = false;
  for (let i = 0; i < lineTextBefore.length; i++) {
    const ch = lineTextBefore[i];
    if (!inString && ch === '/' && lineTextBefore[i + 1] === '/') {
      inComment = true;
      break;
    }
    if (ch === '"' && lineTextBefore[i - 1] !== '\\') {
      inString = !inString;
    }
  }

  let wordStart = clamped;
  while (wordStart > lineStart && IDENT_CHAR_RE.test(code[wordStart - 1])) {
    wordStart--;
  }
  const query = code.slice(wordStart, clamped);

  // Check if preceded by `<ident>.` for struct field access
  let dotTarget: string | null = null;
  if (wordStart > lineStart && code[wordStart - 1] === '.' && code[wordStart - 2] !== '.') {
    let targetStart = wordStart - 1;
    while (targetStart > lineStart && IDENT_CHAR_RE.test(code[targetStart - 1])) {
      targetStart--;
    }
    const candidateTarget = code.slice(targetStart, wordStart - 1);
    if (candidateTarget.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(candidateTarget)) {
      dotTarget = candidateTarget;
    }
  }

  return {
    query,
    replaceStart: wordStart,
    replaceEnd: clamped,
    dotTarget,
    lineIndex,
    colIndex,
    inCommentOrString: inString || inComment,
  };
}

interface ParsedSymbols {
  vars: Map<string, { kind: 'variable' | 'param'; detail: string; typeName?: string }>;
  functions: Map<string, { detail: string; arity: number }>;
  structs: Map<string, Array<{ name: string; type: string }>>;
  words: Set<string>;
}

function stripCommentsAndStrings(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
}

export function extractSymbolsFromVelo(code: string): ParsedSymbols {
  const cleaned = stripCommentsAndStrings(code);
  const vars = new Map<string, { kind: 'variable' | 'param'; detail: string; typeName?: string }>();
  const functions = new Map<string, { detail: string; arity: number }>();
  const structs = new Map<string, Array<{ name: string; type: string }>>();
  const words = new Set<string>();

  // Structs & fields
  const structRe = /\bstruct\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{([^}]*)\}/g;
  let sm: RegExpExecArray | null;
  while ((sm = structRe.exec(cleaned)) !== null) {
    const sName = sm[1];
    const body = sm[2];
    const fields: Array<{ name: string; type: string }> = [];
    const fieldRe = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(\[[A-Za-z0-9_\[\]]+\]|[A-Za-z_][A-Za-z0-9_]*)/g;
    let fm: RegExpExecArray | null;
    while ((fm = fieldRe.exec(body)) !== null) {
      fields.push({ name: fm[1], type: fm[2] });
    }
    structs.set(sName, fields);
  }

  // Functions & parameters
  const fnRe = /\bfn\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)(?:\s*->\s*(\[[A-Za-z0-9_\[\]]+\]|[A-Za-z_][A-Za-z0-9_]*))?/g;
  let fnm: RegExpExecArray | null;
  while ((fnm = fnRe.exec(cleaned)) !== null) {
    const fnName = fnm[1];
    const paramStr = fnm[2].trim();
    const retType = fnm[3] || 'void';
    const paramList = paramStr ? paramStr.split(',').map((p) => p.trim()).filter(Boolean) : [];
    functions.set(fnName, {
      detail: `(${paramStr}) -> ${retType}`,
      arity: paramList.length,
    });
    for (const rawParam of paramList) {
      const pm = /^(?:mut\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(\[[A-Za-z0-9_\[\]]+\]|[A-Za-z_][A-Za-z0-9_]*)/.exec(rawParam);
      if (pm) {
        vars.set(pm[1], {
          kind: 'param',
          detail: rawParam,
          typeName: pm[2],
        });
      }
    }
  }

  // Variables: let / mut
  const varRe = /\b(let|mut)\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s*:\s*(\[[A-Za-z0-9_\[\]]+\]|[A-Za-z_][A-Za-z0-9_]*))?(?:\s*=\s*([^\n]+))?/g;
  let vm: RegExpExecArray | null;
  while ((vm = varRe.exec(cleaned)) !== null) {
    const mutability = vm[1];
    const vName = vm[2];
    let inferred = vm[3];
    const rhs = (vm[4] || '').trim();
    if (!inferred && rhs) {
      const structLit = /^([A-Za-z_][A-Za-z0-9_]*)\s*\{/.exec(rhs);
      if (structLit && structs.has(structLit[1])) {
        inferred = structLit[1];
      } else if (rhs.startsWith('"')) {
        inferred = 'str';
      } else if (rhs === 'true' || rhs === 'false') {
        inferred = 'bool';
      } else if (rhs.startsWith('[')) {
        inferred = 'array';
      } else if (/^-?\d+\.\d+/.test(rhs)) {
        inferred = 'f64';
      } else if (/^-?\d+/.test(rhs)) {
        inferred = 'i64';
      }
    }
    vars.set(vName, {
      kind: 'variable',
      detail: inferred ? `${mutability} ${vName}: ${inferred}` : `${mutability} variable`,
      typeName: inferred,
    });
  }

  // For-loop variables
  const forRe = /\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\b/g;
  let form: RegExpExecArray | null;
  while ((form = forRe.exec(cleaned)) !== null) {
    if (!vars.has(form[1])) {
      vars.set(form[1], { kind: 'variable', detail: 'loop binding' });
    }
  }

  // Collect general words in file for closest-word fallback
  const wordRe = /\b([A-Za-z_][A-Za-z0-9_]{1,})\b/g;
  let wm: RegExpExecArray | null;
  while ((wm = wordRe.exec(cleaned)) !== null) {
    words.add(wm[1]);
  }

  return { vars, functions, structs, words };
}

export function editDistance(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[la][lb];
}

function isSubsequence(needle: string, haystack: string): { matched: boolean; gaps: number } {
  let ni = 0;
  let gaps = 0;
  let lastMatch = -1;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi++) {
    if (haystack[hi] === needle[ni]) {
      if (lastMatch !== -1) gaps += hi - lastMatch - 1;
      lastMatch = hi;
      ni++;
    }
  }
  return { matched: ni === needle.length, gaps };
}

const KIND_BOOST: Record<CompletionKind, number> = {
  field: 26,
  variable: 24,
  param: 22,
  function: 20,
  struct: 18,
  builtin: 15,
  type: 10,
  keyword: 8,
  word: 4,
};

export function scoreCompletionCandidate(query: string, label: string, kind: CompletionKind): number {
  if (!query) return 10 + KIND_BOOST[kind];

  const qLower = query.toLowerCase();
  const lLower = label.toLowerCase();
  const boost = KIND_BOOST[kind];

  if (label === query) return 1000 + boost;
  if (label.startsWith(query)) {
    return 420 + boost - Math.min(30, label.length - query.length);
  }
  if (lLower.startsWith(qLower)) {
    return 360 + boost - Math.min(30, label.length - query.length);
  }

  // Word-boundary segment match (e.g., typing "rect" matches "draw_rect", "x" matches "snake_x")
  const segIdx = lLower.indexOf('_' + qLower);
  if (segIdx !== -1) {
    return 290 + boost - segIdx;
  }

  const subIdx = lLower.indexOf(qLower);
  if (subIdx !== -1) {
    return 230 + boost - subIdx;
  }

  // Subsequence fuzzy match (e.g. "drw_r" -> "draw_rect")
  const subseq = isSubsequence(qLower, lLower);
  if (subseq.matched) {
    return Math.max(80, 175 + boost - subseq.gaps * 4 - (label.length - query.length));
  }

  // Closest-word edit distance fallback (catches typos like "snka" -> "snake_x", "pritnln" -> "println")
  const maxAllowedDist = query.length <= 2 ? 1 : Math.min(3, Math.ceil(query.length * 0.5));
  const prefixSlice = lLower.slice(0, Math.min(lLower.length, qLower.length + 1));
  const firstSegment = lLower.split('_')[0] || lLower;
  const fullDist = editDistance(qLower, lLower);
  const segDist = firstSegment.length >= 3 ? editDistance(qLower, firstSegment) : fullDist;
  const atBoundary = lLower[prefixSlice.length] === '_';
  const prefixDist = editDistance(qLower, prefixSlice) + (!atBoundary && lLower.length > qLower.length + 2 ? 1 : 0);
  const bestDist = Math.min(fullDist, prefixDist, segDist);

  if (bestDist <= maxAllowedDist) {
    return 115 + boost - bestDist * 26 - Math.min(8, Math.abs(label.length - query.length));
  }

  return -1;
}

export function getCompletions(
  code: string,
  cursorOffset: number,
  options: { manual?: boolean; limit?: number; extraSources?: string[] } = {},
): { context: CompletionContext; items: CompletionItem[] } {
  const { manual = false, limit = 9, extraSources } = options;
  const context = getCompletionContext(code, cursorOffset);

  if (context.inCommentOrString) {
    return { context, items: [] };
  }
  if (!manual && context.dotTarget === null && context.query.length === 0) {
    return { context, items: [] };
  }

  const symbols = extractSymbolsFromVelo(code);
  const importedSymbols =
    extraSources && extraSources.length > 0 ? extractSymbolsFromVelo(extraSources.join('\n')) : null;
  if (importedSymbols) {
    for (const [k, v] of importedSymbols.structs.entries()) {
      if (!symbols.structs.has(k)) symbols.structs.set(k, v);
    }
    for (const [k, v] of importedSymbols.functions.entries()) {
      if (!symbols.functions.has(k)) symbols.functions.set(k, v);
    }
  }
  const candidates = new Map<string, { label: string; kind: CompletionKind; detail: string; insertText: string }>();

  if (context.dotTarget) {
    const varInfo = symbols.vars.get(context.dotTarget);
    const targetStructFields = varInfo?.typeName ? symbols.structs.get(varInfo.typeName) : undefined;
    if (targetStructFields) {
      for (const f of targetStructFields) {
        candidates.set(f.name, {
          label: f.name,
          kind: 'field',
          detail: `${varInfo?.typeName}.${f.name}: ${f.type}`,
          insertText: f.name,
        });
      }
    } else {
      for (const [sName, fields] of symbols.structs.entries()) {
        for (const f of fields) {
          candidates.set(f.name, {
            label: f.name,
            kind: 'field',
            detail: `${sName}.${f.name}: ${f.type}`,
            insertText: f.name,
          });
        }
      }
    }
  } else {
    for (const [name, info] of symbols.vars.entries()) {
      candidates.set(name, {
        label: name,
        kind: info.kind,
        detail: info.detail,
        insertText: name,
      });
    }
    for (const [name, info] of symbols.functions.entries()) {
      candidates.set(name, {
        label: name,
        kind: 'function',
        detail: `fn ${name}${info.detail}`,
        insertText: `${name}(`,
      });
    }
    for (const [name, fields] of symbols.structs.entries()) {
      candidates.set(name, {
        label: name,
        kind: 'struct',
        detail: `struct { ${fields.map((f) => f.name).join(', ')} }`,
        insertText: name,
      });
    }
    for (const b of VELO_BUILTINS) {
      if (!candidates.has(b.name)) {
        candidates.set(b.name, {
          label: b.name,
          kind: 'builtin',
          detail: `${b.signature} · ${b.summary}`,
          insertText: b.insertText,
        });
      }
    }
    for (const t of VELO_TYPES) {
      if (!candidates.has(t)) {
        candidates.set(t, { label: t, kind: 'type', detail: 'primitive type', insertText: t });
      }
    }
    for (const kw of VELO_KEYWORDS) {
      if (!candidates.has(kw)) {
        candidates.set(kw, { label: kw, kind: 'keyword', detail: 'keyword', insertText: kw });
      }
    }
    for (const w of symbols.words) {
      if (!candidates.has(w) && w !== context.query) {
        candidates.set(w, { label: w, kind: 'word', detail: 'word in file', insertText: w });
      }
    }
  }

  const scored: CompletionItem[] = [];
  for (const item of candidates.values()) {
    const score = scoreCompletionCandidate(context.query, item.label, item.kind);
    if (score >= 0) {
      scored.push({ ...item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));

  // If user already typed the complete single exact token and didn't press Ctrl+Space, hide menu
  if (
    !manual &&
    scored.length === 1 &&
    scored[0].label === context.query
  ) {
    return { context, items: [] };
  }

  // Avoid suggesting the exact word being typed when it came from only `word` self-scan
  const filtered = scored.filter((item) => !(item.kind === 'word' && item.label === context.query));

  return {
    context,
    items: filtered.slice(0, limit),
  };
}
