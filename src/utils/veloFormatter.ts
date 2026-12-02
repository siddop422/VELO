function countBraceDelta(line: string, state: { inBlockComment: boolean }): {
  leadingClosers: number;
  netDelta: number;
} {
  let leadingClosers = 0;
  let startedCode = false;
  let balance = 0;
  let inString = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];

    if (state.inBlockComment) {
      if (ch === '*' && next === '/') {
        state.inBlockComment = false;
        i++;
      }
      continue;
    }

    if (!inString && ch === '/' && next === '/') {
      break;
    }
    if (!inString && ch === '/' && next === '*') {
      state.inBlockComment = true;
      i++;
      continue;
    }
    if (ch === '"' && (i === 0 || line[i - 1] !== '\\')) {
      inString = !inString;
      startedCode = true;
      continue;
    }
    if (inString) continue;

    if (ch === ' ' || ch === '\t') continue;

    if (!startedCode && ch === '}') {
      leadingClosers++;
      balance--;
      continue;
    }

    startedCode = true;
    if (ch === '{') balance++;
    else if (ch === '}') balance--;
  }

  return { leadingClosers, netDelta: balance };
}

export function formatVeloCode(source: string): string {
  const rawLines = source.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let indent = 0;
  let blankStreak = 0;
  const commentState = { inBlockComment: false };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0) {
      blankStreak++;
      if (out.length > 0 && blankStreak <= 1) {
        out.push('');
      }
      continue;
    }
    blankStreak = 0;

    const { leadingClosers, netDelta } = countBraceDelta(trimmed, commentState);
    const lineIndent = Math.max(0, indent - leadingClosers);
    out.push(`${'    '.repeat(lineIndent)}${trimmed}`);
    indent = Math.max(0, indent + netDelta);
  }

  while (out.length > 0 && out[out.length - 1] === '') {
    out.pop();
  }
  return out.length === 0 ? '' : `${out.join('\n')}\n`;
}
