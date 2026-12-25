// Reads a plan the student already has, pasted as plain lines, from a note, a sheet or a chat with an AI.
// Nothing is saved here: the screen shows what every line was understood as, and the student corrects it first.

import { addDays, gap, isDate, iso } from '../dates';
import { parse } from '../parse';
import type { Change, Flat, World } from '../types';
import { courseStart } from './roadmap';
import { act, count, nothing, words, type Act } from './shared';
import type { Parts, Source } from './types';

export type RowKind = 'goal' | 'phase' | 'mile' | 'habit' | 'step' | 'list' | 'event' | 'skip';
export interface PlanRow {
  i: number;
  kind: RowKind;
  n: string;
  /** phases: both days. Goals, milestones, events and steps: b alone. */
  a: string | null;
  b: string | null;
  days: number[] | null;
  m: number;
  src: Source;
  to: number;
  un: string | null;
  /** ticked already in the pasted text */
  done: boolean;
  url: string | null;
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const M = `(${MON.join('|')})[a-z]*\\.?`,
  Y = "(?:[ ,']*(20\\d\\d))?",
  TO = ' *(?:-|–|—|to|till|until|through|and) *',
  BY = '(?:by|before|until|till|in|during|from|end of|by the end of|by end of)? *';
const first = (y: number, m: number) => iso(new Date(y, m, 1)),
  last = (y: number, m: number) => iso(new Date(y, m + 1, 0));

interface Span {
  a: string;
  b: string;
  /** true for a real stretch, false for one day or "by June" */
  long: boolean;
  /** the line without these words */
  rest: string;
}
interface Around {
  today: string;
  /** where the next stretch without a date begins */
  at: string;
  start: string | null;
  len: number;
}
/** Months, semesters, years of the course, "week 3 to 5", "4 weeks": what a plan for years is written in. */
export function readSpan(text: string, c: Around): Span | null {
  const low = text.toLowerCase(),
    Y0 = Number(c.today.slice(0, 4)),
    M0 = Number(c.today.slice(5, 7)) - 1;
  const cut = (x: RegExpMatchArray) => text.slice(0, x.index!) + ' ' + text.slice(x.index! + x[0].length);
  const mon = (x: string) => MON.indexOf(x.slice(0, 3));
  // a month without a year is the next one that isn't over
  const near = (m: number, y?: string) => (y ? Number(y) : m >= M0 ? Y0 : Y0 + 1);
  let x = low.match(new RegExp(`\\b(?:from +)?${M}${Y}${TO}${M}${Y}(?![a-z\\d])`));
  if (x && !/\d *$/.test(low.slice(Math.max(0, x.index! - 3), x.index!))) {
    const m1 = mon(x[1]),
      m2 = mon(x[3]),
      y2 = x[4] ? Number(x[4]) : x[2] ? Number(x[2]) + (m2 < m1 ? 1 : 0) : 0,
      y1 = x[2]
        ? Number(x[2])
        : y2
          ? y2 - (m2 < m1 ? 1 : 0)
          : m2 < m1
            ? M0 <= m2
              ? Y0 - 1
              : Y0
            : near(m2) === Y0
              ? Y0
              : Y0 + 1;
    return { a: first(y1, m1), b: last(y2 || y1 + (m2 < m1 ? 1 : 0), m2), long: true, rest: cut(x) };
  }
  if (c.start) {
    const s = Number(c.start.slice(0, 4)),
      m0 = Number(c.start.slice(5, 7)) - 1,
      nth = '(\\d|first|second|third|fourth|fifth|final|last)(?:st|nd|rd|th)?';
    const no = (t: string) =>
      /^\d/.test(t)
        ? Number(t[0])
        : /final|last/.test(t)
          ? c.len
          : ['', 'first', 'second', 'third', 'fourth', 'fifth'].indexOf(t);
    x = low.match(new RegExp(`${BY}\\b(?:(?:sem|semester)[ -]*(\\d)|(\\d)(?:st|nd|rd|th)? *(?:sem|semester))\\b`));
    if (x) {
      const n = Number(x[1] || x[2]),
        a = iso(new Date(s, m0 + 6 * (n - 1) - (n % 2 ? 0 : 1), 1));
      return n >= 1 && n <= 2 * c.len
        ? {
            a,
            b: last(Number(a.slice(0, 4)), Number(a.slice(5, 7)) - 1 + 4),
            long: !/^(by|before|until)/.test(x[0]),
            rest: cut(x),
          }
        : null;
    }
    x = low.match(new RegExp(`${BY}\\b(?:year[ -]*(\\d)|${nth} *year)\\b`));
    if (x) {
      const n = x[1] ? Number(x[1]) : no(x[2]);
      if (n >= 1 && n <= c.len)
        return {
          a: iso(new Date(s + n - 1, m0, 1)),
          b: iso(new Date(s + n, m0, 0)),
          long: !/^(by|before|until|end|by the end|by end)/.test(x[0]),
          rest: cut(x),
        };
    }
  }
  x = low.match(new RegExp(`${BY}\\bsummer${Y}\\b`));
  if (x) {
    const y = x[1] ? Number(x[1]) : M0 > 6 ? Y0 + 1 : Y0;
    return { a: first(y, 5), b: last(y, 6), long: !/^(by|before|until)/.test(x[0]), rest: cut(x) };
  }
  // "Week 1-4", "Month 2": counted from today
  x = low.match(new RegExp(`\\b(week|month)s? *(\\d{1,2})(?:${TO}(\\d{1,2}))?\\b`));
  if (x) {
    const n = Number(x[2]),
      z = Number(x[3] || x[2]),
      unit = x[1] === 'week' ? 7 : 30;
    if (n >= 1 && z >= n)
      return { a: addDays(c.today, (n - 1) * unit), b: addDays(c.today, z * unit - 1), long: true, rest: cut(x) };
  }
  // "(4 weeks)", "for 2 months": follows what came before
  x = low.match(/(?:\bfor +)?\(?\b(\d{1,2})(?:(?: *(?:-|–|to) *)(\d{1,2}))? *(weeks?|months?)\b\)?/);
  if (x) {
    const n = Number(x[2] || x[1]) * (x[3][0] === 'w' ? 7 : 30);
    return { a: c.at, b: addDays(c.at, Math.max(6, n - 1)), long: true, rest: cut(x) };
  }
  x = low.match(
    new RegExp(
      `(?:(by|before|until|till|in|during|end of|by the end of|by end of) +)?\\b${M}(?:[ ,']+(20\\d\\d))?(?![a-z]|[ ,]*\\d)`,
    ),
  );
  // "may" is a word too: as a month it needs a capital letter or a word before it
  if (
    x &&
    (x[2] !== 'may' || x[1] || x[3] || /\bMay\b/.test(text)) &&
    new RegExp(`^${M}$`).test(
      x[0]
        .trim()
        .split(/\s+/)
        .filter((t) => MON.some((z) => t.startsWith(z)))[0] || '',
    )
  ) {
    const word = x[0]
      .match(/[a-z]+\.?/g)!
      .find((t) => MON.some((z) => t.startsWith(z)))!
      .replace('.', '');
    if (
      !/^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/.test(
        word,
      )
    )
      return null;
    const m = mon(x[2]),
      y = near(m, x[3]);
    if (x[1] === 'before') return { a: first(y, m), b: addDays(first(y, m), -1), long: false, rest: cut(x) };
    return { a: first(y, m), b: last(y, m), long: !x[1] || x[1] === 'in' || x[1] === 'during', rest: cut(x) };
  }
  return null;
}

const tidy = (x: string) =>
  x
    .replace(/\*\*|__|`/g, '')
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:.–—|-]+|[\s,;:–—|-]+$/g, '')
    .replace(/\b(?:by|in|on|before|until|from|during|for)$/i, '')
    .trim();
const cap = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x);

/** What is counted in a line, and up to which number. */
function counted(n: string): { src: Source; to: number; un: string | null } | null {
  const low = n.toLowerCase().replace(/(\d),(\d{3})\b/g, '$1$2');
  let m = low.match(/\bc\.?g\.?p\.?a\.?\D{0,12}(\d(?:\.\d+)?)\b/) || low.match(/\b(\d(?:\.\d+)?)\+? *c\.?g\.?p\.?a\b/);
  if (m) return { src: 'typed', to: Number(m[1]), un: 'CGPA' };
  m =
    low.match(/\b(?:rating|codeforces|codechef|leetcode)\b[^\d]{0,24}(\d{3,4})\b(?! *(?:problems?|questions?))/) ||
    low.match(/\b(\d{3,4})\+? *(?:rating|rated|on codeforces|on codechef)\b/);
  if (m) return { src: 'typed', to: Number(m[1]), un: 'rating' };
  m = low.match(
    /\b(\d{1,4})\+? +(?:[a-z]+ +){0,2}?(problems?|questions?|applications?|papers?|mocks?|interviews?|tests?|projects?|prs?|pull requests?|subjects?|chapters?|books?|users?|people|customers?|clients?|contests?|videos?|lectures?|courses?|blogs?|articles?|files?|lessons?)\b/,
  );
  if (m && Number(m[1]) > 1) {
    const u = m[2],
      many = /s$|people/.test(u) ? u : u + 's';
    return /^(problem|question)/.test(u) && !/\b(gate|aptitude|exam|pyqs?)\b/.test(low)
      ? { src: 'practice', to: Number(m[1]), un: null }
      : { src: 'typed', to: Number(m[1]), un: many === 'prs' ? 'changes' : many };
  }
  return null;
}
const DOT = '\u2024';
const EACH = /\b(daily|every ?day|each day|a day|per day|every|weekly|a week|per week|weekdays|weekends)\b/i;

export function readPlan(text: string, today: string, w: World, len: number): PlanRow[] {
  const start = courseStart(w)?.d || null,
    out: PlanRow[] = [],
    lines = text
      .split('\n')
      .filter((l) => l.trim() && !/^[\s=*_~|:-]+$/.test(l))
      .slice(0, 120);
  let at = today,
    stretch: PlanRow | null = null;
  lines.forEach((raw, i) => {
    const done = /^\s*(?:[-*•]\s*)?\[[xX]\]/.test(raw),
      head = /^\s*#{1,6}\s/.test(raw) || /:\s*\**\s*$/.test(raw),
      url = raw.match(/https:\/\/[^\s)>\]]+/)?.[0] || null;
    let l = raw
      .replace(/https?:\/\/[^\s)>\]]+/g, ' ')
      .replace(/\*\*|__|`/g, '')
      // a CGPA of 8.5 is not the 8th of May
      .replace(/(\d)\.(\d)/g, `$1${DOT}$2`)
      .replace(/^\s*#{1,6}\s*/, '')
      .replace(/^\s*(?:[-*•◦‣+]\s*)?(?:\[[ xX]?\]\s*)?/, '')
      .replace(/^\s*(?:\(?\d{1,2}[.)]\s+)/, '')
      .replace(/^\s*(?:step|phase|stage|milestone)\s*\d+\s*(?:[:.)–-]\s*|(?=\())/i, '');
    const row: PlanRow = {
      i,
      kind: 'step',
      n: '',
      a: null,
      b: null,
      days: null,
      m: 45,
      src: 'yes',
      to: 1,
      un: null,
      done,
      url,
    };
    const said = l.match(
      /^\s*(?:my\s+)?(?:long[ -]term\s+)?(?:main\s+)?(goal|aim|target|dream|objective)s?\s*[:–-]\s*(.+)$/i,
    );
    if (said) l = said[2];
    // a day such as "30 June" is more exact than a month, but "every Monday" is not a day
    const habit = EACH.test(l) && !/\b(by|before) /i.test(l),
      p = parse(l, today);
    const span = habit ? null : readSpan(l, { today, at, start, len }),
      exact =
        !habit &&
        p.d &&
        /\d/.test(l) &&
        !(span?.long && p.d >= span.a && p.d <= span.b && !/\d{1,2}(st|nd|rd|th)?[ /-]/.test(l))
          ? p.d
          : null;
    if (said) {
      row.kind = 'goal';
      row.b = exact || span?.b || null;
      row.n = tidy(exact ? p.n : span ? span.rest : l);
    } else if (habit) {
      row.kind = 'habit';
      const times = l.match(/\b(\d|once|twice) *(?:times|x)? *(?:a|per) week\b/i),
        t = times ? (/once/i.test(times[1]) ? 1 : /twice/i.test(times[1]) ? 2 : Number(times[1])) : 0;
      row.days =
        p.rep ||
        (t
          ? [[6], [2, 5], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]][Math.min(6, t) - 1]
          : /\bweekly|a week|per week\b/i.test(l)
            ? [6]
            : [0, 1, 2, 3, 4, 5, 6]);
      row.m = Math.min(240, Math.max(10, p.m || 45));
      row.n = tidy(p.n.replace(/\b(?:\d|once|twice)? *(?:times|x)? *(?:a|per) (?:week|day)\b|\bweekly\b/gi, ' '));
    } else if (p.to && p.d) {
      row.kind = p.kind === 'event' ? 'event' : 'phase';
      [row.a, row.b] = [p.d, p.to];
      row.n = tidy(p.n);
    } else if (exact) {
      row.kind = p.kind === 'event' ? 'event' : 'mile';
      row.b = exact;
      row.n = tidy(p.n);
    } else if (span) {
      const n = tidy(span.rest),
        c = counted(n.replaceAll(DOT, '.'));
      row.kind = span.long && !(c && !head) ? 'phase' : 'mile';
      row.n = n;
      row.a = row.kind === 'phase' ? span.a : null;
      row.b = span.b;
    } else {
      row.n = tidy(l);
      row.kind = head ? 'list' : 'step';
    }
    row.n = cap(words((row.n || tidy(l)).replaceAll(DOT, '.'), 90));
    if (row.n.length < 2 || !/\p{L}/u.test(row.n)) return;
    if (row.kind === 'mile') {
      const c = counted(row.n);
      if (c) Object.assign(row, c);
      // what is over is either done or has to be asked about: it is never put on the road as missed
      if (row.b! <= today) row.kind = 'skip';
    }
    if (row.kind === 'phase') {
      if (row.b! < today) row.kind = 'skip';
      else {
        stretch = row;
        at = addDays(row.b!, 1);
      }
    } else if (row.kind === 'goal' || row.kind === 'list') stretch = null;
    else if (row.kind === 'step' && stretch) row.b = stretch.b;
    if (row.kind === 'event' && row.b && row.b < today) row.kind = 'skip';
    out.push(row);
  });
  // a heading with nothing under it is a step itself
  return out.map((r, k) =>
    r.kind === 'list' && !['step', 'mile', 'habit'].includes(out[k + 1]?.kind) ? { ...r, kind: 'step' as const } : r,
  );
}

/** What is missing before a row can be saved. Empty when nothing is. */
export function rowProblem(r: PlanRow, today: string): string {
  if (r.kind === 'skip') return '';
  if (!words(r.n)) return 'It needs a name.';
  if (r.kind === 'mile' && !(isDate(r.b) && r.b > today)) return 'Choose a day after today.';
  if (r.kind === 'event' && !(isDate(r.b) && r.b >= today)) return 'Choose its day.';
  if (r.kind === 'phase' && !(isDate(r.a) && isDate(r.b) && r.b >= r.a && r.b >= today))
    return 'Choose its first and last day.';
  if (r.kind === 'habit' && !r.days?.length) return 'Choose the days.';
  return '';
}
/** Puts the rows on the road, in one step. Milestones go to the goal above them, steps become one ladder for each heading. */
export function takePlan(rows: PlanRow[], id: (p: string) => string, w: World, parts: Parts, today: string): Act {
  const out: Change[] = [],
    put = (b: string, i: string, f: Record<string, Flat>) => (out.push({ b, id: i, f }), i),
    use = rows.filter((r) => r.kind !== 'skip' && !rowProblem(r, today));
  let goal: string | null = null,
    phase: { id: string; a: string; b: string; n: string } | null = null,
    ladder: { id: string; n: number } | null = null,
    title = '',
    goals = Math.max(-1, ...parts.goals.map((g) => Number(g.o) || 0)),
    ladders = Math.max(-1, ...parts.ladders.map((g) => Number(g.o) || 0));
  const solved = [...w.probs.values()].filter((p) => p.st === 'solo').length;
  for (const r of use) {
    const n = words(r.n, 90);
    if (r.kind === 'goal') {
      goal = put('setup', id('g'), { k: 'goal', n, by: r.b, o: ++goals });
      ladder = null;
      title = '';
    } else if (r.kind === 'list') {
      title = n;
      ladder = null;
    } else if (r.kind === 'phase') {
      phase = { id: id('f'), a: r.a!, b: r.b!, n };
      put('setup', phase.id, { k: 'phase', n: words(n, 60), a: r.a, b: r.b, aim: null, end: null });
      ladder = null;
      title = '';
    } else if (r.kind === 'mile')
      put('setup', id('m'), {
        k: 'mile',
        n,
        g: goal,
        src: r.src,
        to: r.src === 'yes' ? 1 : r.to,
        un: r.un,
        by: r.b,
        from: today,
        v0: r.src === 'practice' ? solved : null,
        ...(r.done ? { st: 'done', dn: today } : {}),
      });
    else if (r.kind === 'event') put('events', id('e'), { k: 'event', n, d: r.b, url: r.url, s: null });
    else if (r.kind === 'habit')
      put('tasks', id('k'), {
        k: 'task',
        n,
        rep: r.days,
        m: r.m,
        from: phase && phase.a > today ? phase.a : today,
        until: phase?.b || null,
        ph: phase?.id || null,
      });
    else {
      if (!ladder) {
        ladder = { id: id('l'), n: 0 };
        put('setup', ladder.id, { k: 'ladder', n: words(title || phase?.n || 'My plan', 60), why: null, o: ++ladders });
      }
      put('setup', id('r'), {
        k: 'rung',
        l: ladder.id,
        n,
        act: null,
        cl: null,
        by: r.b,
        url: r.url,
        o: ladder.n++,
        d: r.done ? today : null,
      });
    }
  }
  const real = use.filter((r) => r.kind !== 'list').length;
  return real ? act(out, `${count(real, 'line')} of your plan on the road`) : nothing;
}
/** How a row reads in one line, before it is saved. */
export const spanDays = (r: PlanRow) => (r.a && r.b ? gap(r.a, r.b) + 1 : 0);
