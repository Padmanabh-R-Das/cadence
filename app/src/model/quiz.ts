// Three questions after a topic: which ones to ask, and how to mark them as a kind and exact teacher would.

// ── the question bank ────────────────────────────────────────────────────
export interface Question {
  i: string;
  /** 1 knows the idea, 2 can use it, 3 the usual trap */
  l: number;
  t: 'mcq' | 'num' | 'word';
  q: string;
  code?: string;
  o?: string[];
  /** mcq: place of the right option. num: the number. word: every accepted answer, in small letters. */
  a: number | string[];
  tol?: number;
  u?: string;
  /** for each wrong option, the name of the slip that leads there */
  e?: string[];
  w: string;
}
export interface BankTopic {
  t: string;
  q: Question[];
  /** what to explain aloud, and the points it has to contain */
  say: string;
  must: string[];
  /** one small thing to make from a blank page or file */
  do: string;
}

/** A short, steady number for a text: the same text always gives the same one. */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}
/** Shuffles in the same way for the same seed, so that a quiz looks the same after a reload and on another device. */
export const shuffled = <T>(l: T[], seed: string): T[] =>
  l
    .map((x, i) => ({ x, at: hash(`${seed}/${i}`) }))
    .sort((a, b) => a.at - b.at)
    .map((y) => y.x);

/** Text without capitals, signs, accents and a leading article. */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .replace(/^(a|an|the) (?=.)/, '');
export const nameKey = (s: string) => norm(s).replace(/ /g, '');

// ── choosing ─────────────────────────────────────────────────────────────
export interface Asked {
  q: Question;
  /** the order the options are shown in: order[0] is the option that stands first */
  order: number[];
  /** it was asked before */
  again: boolean;
}
const idOf = (x: string) => x.slice(0, -1);

/**
 * Picks the questions: unseen ones first, then ones that went wrong, then the ones seen longest ago, spread over the levels.
 * `qs` is the topic's list of asked questions. The seed (the topic and the day) makes the choice repeatable.
 * `slips` are names of earlier mistakes: questions in which one of them can happen again go before all others.
 */
export function pickQuiz(all: Question[], qs: string[] | null | undefined, seed: string, slips: string[] = [], n = 3) {
  const seen = qs || [],
    at = new Map(seen.map((x, i) => [idOf(x), i])),
    names = new Set(slips.map(nameKey));
  const rank = (q: Question) => {
    if (q.e?.some((e) => e && names.has(nameKey(e)))) return 0;
    const i = at.get(q.i);
    return i == null ? 1 : seen[i].endsWith('+') ? 3 : 2;
  };
  const pool = shuffled(all, seed).map((q) => ({ q, r: rank(q), i: at.get(q.i) ?? -1 })),
    out: Question[] = [];
  const has = (l: number) => Number(out.some((x) => x.l === l));
  while (out.length < Math.min(n, all.length)) {
    const left = pool.filter((x) => !out.includes(x.q));
    // of equal rank, a level that isn't in the quiz yet goes first, then what was asked longest ago
    left.sort((a, b) => a.r - b.r || has(a.q.l) - has(b.q.l) || a.i - b.i);
    out.push(left[0].q);
  }
  return out
    .sort((a, b) => a.l - b.l)
    .map((q): Asked => ({ q, order: q.t === 'mcq' ? shuffled([0, 1, 2, 3], seed + q.i) : [], again: at.has(q.i) }));
}

// ── reading a number the way it was meant ────────────────────────────────
const SMALL = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const FIGURE = '\\d[\\d,.]*|[.,]\\d+';
/** Everything a written figure can mean: "1,234" is 1234, or 1.234 where a comma is used for decimals. */
function figure(s: string): number[] {
  const commas = s.split(',').length - 1,
    dots = s.split('.').length - 1,
    // with both signs, the later one is the decimal sign
    text = commas && dots && s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s;
  const out: number[] = [];
  if (commas && !dots) {
    if (/^\d{1,3}(,\d{2,3})*,\d{3}$/.test(s)) out.push(Number(s.replace(/,/g, '')));
    if (commas === 1) out.push(Number(s.replace(',', '.')));
  } else out.push(Number(!commas && dots > 1 ? s.replace(/\./g, '') : text.replace(/,/g, '')));
  return out.filter(Number.isFinite);
}
/** One part of an answer: 12, 2^10, 1.5×10^-3, √2, 2π. */
const PART = new RegExp(
  `^(${FIGURE})?(?:e([+-]?\\d+)|\\*10\\^([+-]?\\d+)|\\^([+-]?\\d+))?(?:\\*?√(${FIGURE}))?(?:\\*?(π))?$`,
  'i',
);
function part(s: string): number[] | null {
  const m = s.match(PART);
  if (!m || (!m[1] && !m[5] && !m[6])) return null;
  const times =
    (m[5] ? Math.sqrt(figure(m[5])[0]) : 1) * Math.pow(10, Number(m[2] ?? m[3] ?? 0)) * (m[6] ? Math.PI : 1);
  return (m[1] ? figure(m[1]) : [1]).map((x) => (m[4] ? Math.pow(x, Number(m[4])) : x) * times);
}
/** Units that measure the same thing, so that 0.005 s is as good as 5 ms. */
// prettier-ignore
const UNITS: Record<string, [string, number]> = {
  ns: ['s', 1e-9], us: ['s', 1e-6], 'µs': ['s', 1e-6], 'μs': ['s', 1e-6], ms: ['s', 1e-3], s: ['s', 1], sec: ['s', 1], min: ['s', 60], h: ['s', 3600],
  B: ['B', 1], KB: ['B', 1e3], kB: ['B', 1e3], MB: ['B', 1e6], GB: ['B', 1e9], TB: ['B', 1e12], KiB: ['B', 1024], MiB: ['B', 1024 ** 2],
  Hz: ['Hz', 1], kHz: ['Hz', 1e3], MHz: ['Hz', 1e6], GHz: ['Hz', 1e9], bps: ['bps', 1], kbps: ['bps', 1e3], Mbps: ['bps', 1e6], Gbps: ['bps', 1e9],
  mm: ['m', 1e-3], cm: ['m', 1e-2], m: ['m', 1], km: ['m', 1e3], g: ['g', 1], kg: ['g', 1e3], mV: ['V', 1e-3], V: ['V', 1], mA: ['A', 1e-3], A: ['A', 1],
};
const plainUnit = (x: string) =>
  x
    .replace(/[\s.()]/g, '')
    .toLowerCase()
    .replace(/s$/, '');
/** What the number is multiplied by because of the unit typed after it. Null when the unit measures something else. */
function unitFactor(typed: string, wanted: string): number | null {
  if (!typed || !wanted || plainUnit(typed) === plainUnit(wanted)) return 1;
  const a = UNITS[typed.trim()],
    b = UNITS[wanted.trim()];
  return !a || !b ? 1 : a[0] === b[0] ? a[1] / b[1] : null;
}
/** Every number a typed answer can stand for. Empty when it isn't a number. */
export function readNumber(text: string, unit = ''): number[] {
  let s = text
    .replace(/[½¼¾⅓⅔]/g, (x) => ` ${x.normalize('NFKC').replace('⁄', '/')}`)
    .replace(/[−–—]/g, '-')
    .replace(
      /[⁰¹²³⁴-⁹⁻⁺]+/g,
      (x) => '^' + [...x].map((c) => (c === '⁻' ? '-' : c === '⁺' ? '' : SMALL.indexOf(c))).join(''),
    )
    .replace(/[×·]/g, '*')
    .replace(/(\d)\s*x\s*(?=10\s*[\^*])/gi, '$1*')
    .replace(/\*\*/g, '^')
    .replace(/\\?sqrt\s*\(?\s*([\d.,]+)\s*\)?/gi, '√$1')
    .replace(/(^|[^a-z])pi\b/gi, '$1π')
    .replace(/^\s*(ans(wer)?|[a-z])\s*(=|:|is\b)\s*/i, '')
    .replace(/^\s*(=|≈|~|₹|rs\.?|\$)\s*/i, '')
    .replace(/[{}]/g, '')
    .replace(/[.,\s]+$/, '')
    .trim();
  const sign = s.startsWith('-') ? -1 : 1;
  s = s.replace(/^[+-]\s*/, '');
  const inUnit = (values: number[], tail: string) => {
    if (/^(%|percent|per cent)$/i.test(tail) && !/%|percent/i.test(unit))
      return [...values, ...values.map((x) => x / 100)];
    const f = unitFactor(tail.replace(/[.!]+$/, ''), unit);
    return f == null ? [] : values.map((x) => x * f);
  };
  const mixed = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)(.*)$/);
  if (mixed && +mixed[3]) return inUnit([sign * (+mixed[1] + +mixed[2] / +mixed[3])], mixed[4].trim());
  // the longest beginning that is a number; what follows is the unit
  const joined = s.replace(/(\d)\s+(?=\d)/g, '$1').replace(/\s*([/^*])\s*/g, '$1');
  for (let end = joined.length; end > 0; end--) {
    const head = joined.slice(0, end).trim(),
      tail = joined.slice(end).trim();
    if (/^[\d.,^*/]/.test(tail) || /[.,]$/.test(head)) continue;
    const [a, b, more] = head.split('/').map(part);
    if (!a || b === null || more !== undefined) continue;
    const values = (b ? a.flatMap((x) => b.map((y) => x / y)) : a).filter(Number.isFinite).map((x) => x * sign);
    return inUnit(values, tail);
  }
  return [];
}
/** Does this value go on after the third decimal, as 1/3 and √2 do? Then nobody is asked for more than two decimals. */
const endless = (x: number) => Math.abs(x * 1000 - Math.round(x * 1000)) > 1e-6;
function sameNumber(typed: string, q: Question): boolean {
  const want = Number(q.a),
    room = Math.max(q.tol || 0, 1e-6 * Math.max(1, Math.abs(want))) * (1 + 1e-9),
    decimals = typed.replace(/\s/g, '').match(/^[^\d]*\d*[.,](\d{2,})/)?.[1].length || 0,
    ten = Math.pow(10, decimals),
    // rounded, or simply cut off, after two decimals or more
    short = decimals && endless(want) && Math.abs(want) >= 0.1 ? [Math.round(want * ten), Math.trunc(want * ten)] : [];
  return readNumber(typed, q.u).some(
    (x) => Math.abs(x - want) <= room || short.some((y) => Math.abs(x - y / ten) < 1e-9 * Math.max(1, Math.abs(x))),
  );
}

// ── reading a word ───────────────────────────────────────────────────────
/** One letter wrong, missing, added or swapped. */
export function oneSlip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i),
    y = b.slice(i);
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}
const forms = (s: string) => [s, s + 's', s + 'es', s.replace(/y$/, 'ies')];
/** 1 right, 0.5 right with a spelling slip, 0 wrong. */
function sameWord(typed: string, answers: string[]): number {
  const x = nameKey(typed);
  if (!x) return 0;
  if (answers.some((a) => forms(nameKey(a)).includes(x) || forms(x).includes(nameKey(a)))) return 1;
  // only long words, and never the first letter: cyclic and acyclic are different things
  const near = (y: string) => y.length >= 6 && x.length >= 6 && !/\d/.test(x + y) && x[0] === y[0] && oneSlip(x, y);
  return answers.some((a) => near(nameKey(a))) ? 0.5 : 0;
}

// ── marking ──────────────────────────────────────────────────────────────
/** For an mcq `v` is the place that was tapped, 0 to 3 as shown. Otherwise it is what was typed. Null: left out. */
export interface Answer {
  v: number | string | null;
  /** seconds this question took, when they are known */
  secs?: number | null;
}
/** "+" right, "-" wrong option, "x" wrong number or word, "?" left out, "!" tapped faster than it can be read */
export type Sign = '+' | '-' | 'x' | '?' | '!';
export interface Mark {
  i: string;
  as: Sign;
  /** the name of the slip, when it went wrong */
  slip: string;
}
export interface Marked {
  marks: Mark[];
  /** how many were right, and out of how many that count */
  right: number;
  of: number;
  /** too many were tapped too fast: this quiz says nothing */
  guessed: boolean;
  /** 0 to 1, with what pure luck would give taken off */
  score: number;
}
/** What a list of marks says. Also used for marks that come back from storage. */
export function sumUp(marks: Mark[]): Marked {
  const n = (s: Sign) => marks.filter((m) => m.as === s).length,
    of = marks.length - n('!');
  return {
    marks,
    right: n('+'),
    of,
    guessed: n('!') * 2 > marks.length || (n('!') > 0 && of < 2),
    score: of ? Math.max(0, (n('+') - n('-') / 3) / of) : 0,
  };
}
/** The least seconds in which a question can be read at all, three times faster than people read. */
export const atLeast = (q: Question, again = false) =>
  Math.max(1.5, (q.q.length + (q.code || '').length + 0.5 * (q.o || []).join('').length) / 75) * (again ? 0.5 : 1);

/** Is this one answer right? `spelling` is set when only a letter was off. */
export function isRight(q: Question, order: number[], v: Answer['v']): { ok: boolean; spelling?: boolean } {
  if (v == null || String(v).trim() === '') return { ok: false };
  if (q.t === 'mcq') return { ok: order[Number(v)] === q.a };
  if (q.t === 'num') return { ok: sameNumber(String(v), q) };
  const x = sameWord(String(v), q.a as string[]);
  return x === 0.5 ? { ok: true, spelling: true } : { ok: x === 1 };
}
export const VAGUE = { num: 'Went wrong while working out a number', word: 'Could not recall the right term' };
export const markQuiz = (asked: Asked[], answers: Answer[]): Marked =>
  sumUp(
    asked.map(({ q, order, again }, k): Mark => {
      const { v = null, secs = null } = answers[k] || {},
        i = q.i;
      if (v == null || String(v).trim() === '') return { i, as: '?', slip: '' };
      // only a tap can be a guess: nobody types the right number by luck
      if (q.t === 'mcq' && secs != null && secs < atLeast(q, again)) return { i, as: '!', slip: '' };
      if (isRight(q, order, v).ok) return { i, as: '+', slip: '' };
      return q.t === 'mcq' ? { i, as: '-', slip: q.e?.[order[Number(v)]] || '' } : { i, as: 'x', slip: VAGUE[q.t] };
    }),
  );
/** Marks as short lines for storage, and back. */
export const packMarks = (m: Marked) => m.marks.map((x) => `${x.as}${x.i}|${x.slip}`);
export const readMarks = (l: string[]) =>
  sumUp(
    l.map((x) => {
      const at = x.indexOf('|');
      return { as: x[0] as Sign, i: x.slice(1, at), slip: x.slice(at + 1) };
    }),
  );
/** The topic's list of asked questions after a quiz, the latest last: "id+" right, "id-" wrong, "id?" not judged. */
export function askedNow(qs: string[] | null | undefined, m: Marked): string[] {
  const now = m.marks.map((x) => x.i + (m.guessed || '?!'.includes(x.as) ? '?' : x.as === '+' ? '+' : '-')),
    ids = new Set(now.map(idOf));
  return [...(qs || []).filter((x) => !ids.has(idOf(x))), ...now].slice(-40);
}
/** The right answer as text, to show after marking. */
export const answerOf = (q: Question) =>
  q.t === 'mcq'
    ? q.o![q.a as number]
    : q.t === 'num'
      ? String(q.a).replace('-', '−') + (q.u ? (/^[°%]/.test(q.u) ? '' : ' ') + q.u : '')
      : (q.a as string[])[0];
