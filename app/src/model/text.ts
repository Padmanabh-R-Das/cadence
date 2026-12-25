// Lines from the question bank hold fractions {a/b}, powers ^{…}, indices _{…} and `code`. This turns them into pieces
// that any screen can draw. There is no HTML in them.

export type Token =
  | { k: 'text'; s: string }
  | { k: 'code'; s: string }
  | { k: 'up'; c: Token[] }
  | { k: 'down'; c: Token[] }
  | { k: 'over'; a: Token[]; b: Token[] };

/** The place just after a piece of code that begins at `i`, or -1 when it never ends. */
const afterCode = (s: string, i: number) => s.indexOf('`', i + 1);
/** Where the brace that opens at `i` closes. -1 when it doesn't. */
function closes(s: string, i: number) {
  let deep = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '`') {
      j = afterCode(s, j);
      if (j < 0) return -1;
    } else if (s[j] === '{') deep++;
    else if (s[j] === '}' && --deep === 0) return j;
  }
  return -1;
}
/** The two sides of a fraction. Null for braces that are just braces, as in the set {1, 2}. */
function sides(s: string): [string, string] | null {
  let deep = 0,
    at = -1;
  for (let j = 0; j < s.length; j++) {
    const c = s[j];
    if (c === '`') {
      j = afterCode(s, j);
      if (j < 0) return null;
    } else if ('{(['.includes(c)) deep++;
    else if ('})]'.includes(c)) deep--;
    else if (!deep && c === ',') return null;
    else if (!deep && c === '/') {
      if (at >= 0) return null;
      at = j;
    }
  }
  const a = s.slice(0, Math.max(0, at)).trim(),
    b = s.slice(at + 1).trim();
  return at > 0 && a && b ? [a, b] : null;
}

export function tokens(s: string, deep = 0): Token[] {
  const out: Token[] = [];
  const text = (x: string) => {
    const last = out[out.length - 1];
    if (last?.k === 'text') last.s += x;
    else out.push({ k: 'text', s: x });
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i],
      brace = c === '{' ? i : (c === '^' || c === '_') && s[i + 1] === '{' ? i + 1 : -1,
      end = c === '`' ? afterCode(s, i) : brace >= 0 && deep < 8 ? closes(s, brace) : -1;
    if (c === '`' && end > i + 1) out.push({ k: 'code', s: s.slice(i + 1, end) });
    else if (brace > i && end > brace + 1)
      out.push({ k: c === '^' ? 'up' : 'down', c: tokens(s.slice(brace + 1, end), deep + 1) });
    else {
      const two = brace === i && end > 0 ? sides(s.slice(i + 1, end)) : null;
      if (!two) {
        text(c);
        continue;
      }
      out.push({ k: 'over', a: tokens(two[0], deep + 1), b: tokens(two[1], deep + 1) });
    }
    i = end;
  }
  return out;
}

const wrap = (x: string) => (/^[\p{L}\p{N}.]+$/u.test(x) ? x : `(${x})`);
const flat = (l: Token[]): string =>
  l
    .map((t) =>
      t.k === 'text' || t.k === 'code'
        ? t.s
        : t.k === 'over'
          ? `${wrap(flat(t.a))}/${wrap(flat(t.b))}`
          : (t.k === 'up' ? '^' : '_') + wrap(flat(t.c)),
    )
    .join('');
/** The same line as plain text, for a screen reader, a notification or a list. */
export const plain = (s: string) => flat(tokens(s));
