// What the days became: time, the part of it that was shown, and the student's own words.
// A day without a record is a day Cadence knows nothing about. It is never called missed, failed or zero.

import { addDays, dayName, gap, isTime, long, mins, monthShort, shortDate, toDate } from '../dates';
import type { Did, World } from '../types';
import { answerOn, keyOfDid } from './answers';
import { markOf } from './practice';
import { act, byText, count, listed, logOf, nothing, restDays, words, type Act } from './shared';
import type { Parts } from './types';

/**
 * How much of a session was shown, 0 to 1. A session keeps one figure for each of its steps: 0 nothing, 1 ticked, 2 shown.
 * Marks of a paper show all of it. Without either it rests on the student's word, which is fine, and counts as time.
 */
export function shownPart(x: Did, w: World): number {
  if (typeof x.mk === 'string' && x.mk) return 1;
  if ((x.t === 'code' || x.t === 'again') && w.probs.get(x.key.slice(x.key.indexOf(':') + 1))?.file) return 1;
  const s = typeof x.sh === 'string' ? x.sh : '';
  return s ? [...s].filter((c) => c === '2').length / s.length : 0;
}
/** What stopped work is called: its own name where one was kept, otherwise the task's or the topic's. */
function nameOf(w: World, d: string, key: string): { n: string; s: string | null } {
  const done = w.did.find((x) => x.key === key);
  if (done) return { n: done.n, s: done.s || null };
  const pl = w.days.get(d)?.pl?.find((x) => x.startsWith(key + '|'));
  const id = key.replace(/^(task|top|code|again|paper|rev):/, '').split(/[:#]/)[0],
    t = key.startsWith('task:') ? w.tasks.find((x) => x.id === id) : undefined,
    top = key.startsWith('top:') ? w.tops.find((x) => x.id === id) : undefined;
  const prob = key.startsWith('code:') || key.startsWith('again:') ? w.probs.get(id)?.n2 : undefined;
  return {
    n: pl ? pl.slice(key.length + 1) : t?.n || top?.n || (prob ? String(prob) : 'Work stopped for now'),
    s: t?.s || top?.s || null,
  };
}
/**
 * The work as the Log counts it: what was finished, and what was stopped for now and is still open. A session that went on
 * over several days counts on each day with that day's minutes, because the stored figures add up from one day to the next.
 */
export function worked(w: World): Did[] {
  const sits = new Map<string, { d: string; m: number; at: string }[]>();
  for (const day of w.days.values())
    for (const e of day.sp || []) {
      const i = e.lastIndexOf('|'),
        key = e.slice(0, i),
        m = Number(e.slice(i + 1)),
        at = day.sa?.find((x) => x.startsWith(key + '|'))?.slice(key.length + 1) || '';
      if (key && m > 0) sits.set(key, [...(sits.get(key) || []), { d: day.d, m, at }]);
    }
  /** The minutes already counted on earlier days of the same open session: since it was last finished, at most 14 days back. */
  const counted = (key: string, d: string) => {
    const lastDone = w.did.filter((x) => x.key === key && x.d < d).reduce((a, x) => (x.d > a ? x.d : a), '');
    return Math.max(
      0,
      ...(sits.get(key) || []).filter((x) => x.d < d && x.d > lastDone && gap(x.d, d) <= 14).map((x) => x.m),
    );
  };
  const out: Did[] = w.did.map((x) => (sits.has(x.key) ? { ...x, m: Math.max(0, x.m - counted(x.key, x.d)) } : x));
  for (const [key, l] of sits)
    for (const x of l) {
      if (w.did.some((y) => y.key === key && y.d === x.d)) continue; // finished that day: the finished record holds it
      const m = x.m - counted(key, x.d);
      if (m >= 1)
        out.push({
          id: `${x.d}:open:${key}`,
          k: 'did',
          d: x.d,
          key,
          ...nameOf(w, x.d, key),
          m,
          a: x.at,
          t: 'open',
        });
    }
  return out;
}
const byDay = (w: World) => {
  const out = new Map<string, Did[]>();
  for (const x of worked(w)) out.set(x.d, [...(out.get(x.d) || []), x]);
  return out;
};
const solvedOn = (w: World, d: string) =>
  [...w.probs.values()].filter((p) => p.d === d && !p.pre && ['alone', 'help', 'team', 'no'].includes(markOf(p)));

export interface Ray {
  d: string;
  /** minutes worked, and how many of them were shown */
  m: number;
  shown: number;
  /** some of it was marked on a later day: it counts in full, only the edge is drawn dashed */
  late: boolean;
  /** work: something is known. rest: a day off. exam: an exam day. unknown: nothing is known, which isn't a failure. */
  is: 'work' | 'rest' | 'exam' | 'unknown';
  today: boolean;
  /** the student wrote a line about it */
  line: boolean;
  /** what kind of day it was, also when work was done on it */
  day: 'exam' | 'rest' | null;
  /** a day before the plan was made, or today: nothing to fill in */
  fill: boolean;
}
export interface Rays {
  days: Ray[];
  minutes: number;
  shown: number;
  /** the day with the most work. Null when nothing is known. */
  best: string | null;
  say: string;
}
/** The n days that end with "end", which is today unless the student looks further back. */
export function rays(w: World, parts: Parts, today: string, n = 28, end = today): Rays {
  const by = byDay(w),
    solved = new Set([...w.probs.values()].filter((p) => !p.pre && markOf(p) !== 'skip').map((p) => p.d)),
    exams = new Set(w.dated.filter((e) => e.k === 'exam' && e.st !== 'skip').map((e) => e.d));
  const days = Array.from({ length: n }, (_, i): Ray => {
    const d = addDays(end, i - n + 1),
      l = by.get(d) || [],
      worked = l.length > 0 || solved.has(d);
    const day = exams.has(d) ? 'exam' : w.days.get(d)?.off ? 'rest' : null,
      is = worked ? 'work' : day || 'unknown';
    return {
      d,
      m: l.reduce((s, x) => s + x.m, 0),
      shown: Math.round(l.reduce((s, x) => s + x.m * shownPart(x, w), 0)),
      late: l.some((x) => !!x.lt),
      is,
      today: d === today,
      day,
      line: parts.lines.has(d),
      fill: is === 'unknown' && d < today && d >= w.me.made,
    };
  });
  const minutes = days.reduce((s, x) => s + x.m, 0),
    shown = days.reduce((s, x) => s + x.shown, 0),
    best = [...days].filter((x) => x.m).sort((a, b) => b.m - a.m || byText(b.d, a.d))[0]?.d || null;
  return {
    days,
    minutes,
    shown,
    best,
    say: minutes
      ? `${long(minutes)} in four weeks${shown ? `, ${long(shown)} of it shown` : ''}. The fullest day was ${shortDate(best!)}.`
      : 'Your days will show here once you finish something.',
  };
}

export interface Showed {
  n: string;
  /** where it was read, or that it is the student's word */
  from: string;
  sure: boolean;
}
const span = (a: string, b: string) =>
  a.slice(0, 7) === b.slice(0, 7)
    ? `${toDate(a).getDate()} to ${toDate(b).getDate()}\u00a0${monthShort(b)}`
    : `${toDate(a).getDate()}\u00a0${monthShort(a)} to ${toDate(b).getDate()}\u00a0${monthShort(b)}`;
/** What came out of these days, the things others can see first. */
export function showed(w: World, from: string, to: string): Showed[] {
  const on = (d: unknown): d is string => typeof d === 'string' && d >= from && d <= to,
    out: Showed[] = [],
    alone = [...w.probs.values()].filter((p) => on(p.d) && !p.pre && markOf(p) === 'alone'),
    pushed = alone.filter((p) => p.file).length,
    said = alone.length - pushed;
  if (pushed) out.push({ n: `${count(pushed, 'problem')} solved alone`, from: 'From your pushed code', sure: true });
  for (const x of w.did)
    if (on(x.d) && typeof x.mk === 'string' && x.mk)
      out.push({
        n: `${x.n.replace(/: one timed paper$/, '')}: ${x.mk.replace('/', ' of ')}`,
        from: `The marks you entered on ${shortDate(x.d)}`,
        sure: true,
      });
  const tops = w.tops.filter((t) => on(t.d) && (t.pf as number) === 1),
    names = (l: string[]) => listed(l.length > 3 ? [...l.slice(0, 3), `${l.length - 3}\u00a0more`] : l);
  if (tops.length)
    out.push({
      n: `${count(tops.length, 'topic')} learnt: ${names(tops.map((t) => t.n))}`,
      from: 'You answered questions or explained it',
      sure: true,
    });
  if (said)
    out.push({ n: `${count(said, 'problem')}${pushed ? ' more' : ''} solved alone`, from: 'Your word', sure: false });
  const word = w.tops.filter((t) => on(t.d) && (t.pf as number) !== 1);
  if (word.length)
    out.push({
      n: `${count(word.length, 'topic')} studied: ${names(word.map((t) => t.n))}`,
      from: 'Your word',
      sure: false,
    });
  const tasks = w.tasks.filter((t) => on(t.d));
  if (tasks.length)
    out.push({
      n: `${count(tasks.length, 'task')} finished: ${names(tasks.map((t) => t.n))}`,
      from: 'Your word',
      sure: false,
    });
  return out;
}

// ── the student's own words ──────────────────────────────────────────────
/** One line about a day, as short as they like. An empty one is taken away. */
export function writeLine(parts: Parts, d: string, text: string, today: string): Act {
  const n = words(text, 280),
    old = parts.lines.get(d);
  if (d > today || n === (old?.n || '')) return nothing;
  return n
    ? act([{ b: logOf(d), id: d + ':line', f: { k: 'line', d, n, del: null } }], 'Your line is kept')
    : act([{ b: logOf(d), id: old!.id, f: { del: 1 } }], 'Your line is removed');
}
export interface OwnLine {
  d: string;
  n: string;
  /** written on a day without any record: it tells what got in the way */
  reason: boolean;
}
/** All lines, the newest first. */
export function ownLines(w: World, parts: Parts): OwnLine[] {
  const known = new Set([
    ...worked(w).map((x) => x.d),
    ...[...w.probs.values()].filter((p) => !p.pre && markOf(p) !== 'skip').map((p) => p.d),
  ]);
  return [...parts.lines.values()].map((x) => ({ d: x.d, n: x.n, reason: !known.has(x.d) })).reverse();
}

// ── one day ──────────────────────────────────────────────────────────────
export interface LogDay {
  d: string;
  is: Ray['is'];
  items: {
    key: string;
    n: string;
    m: number;
    shown: number;
    late: boolean;
    at: string | null;
    /** stopped for now: the work is still open */
    open: boolean;
    s: string | null;
    mk: string | null;
    /** for a problem: how it went, and the line kept about what went wrong */
    how?: string;
    wrong?: string;
  }[];
  problems: { key: string; n: string; how: string; wrong?: string }[];
  dates: string[];
  minutes: number;
  shown: number;
  line: string;
  /** the nearest days before and after it that hold something */
  before: string | null;
  after: string | null;
  say: string;
}
const HOW: Record<string, string> = { alone: 'alone', help: 'with help', team: 'with the team', no: 'not yet' };
export function lookUp(w: World, parts: Parts, d: string, today: string): LogDay {
  const all = worked(w),
    // a problem that has a line of work says its answer there, and is not listed a second time
    seen = new Set<string>(),
    wrong = (key: string) =>
      parts.wrongs
        .filter((x) => x.p === key && x.d === d)
        .map((x) => x.n)
        .join('. ') || undefined,
    items = all
      .filter((x) => x.d === d)
      .map((x) => {
        const id = /^(code|again):/.test(x.key) ? keyOfDid(x) : '',
          m = id ? answerOn(w, id, d) : null;
        if (id) seen.add(id);
        return {
          key: x.key,
          n: x.n,
          m: x.m,
          shown: Math.round(x.m * shownPart(x, w)),
          late: !!x.lt,
          at: x.lt ? null : x.a || null,
          open: x.t === 'open',
          s: x.s || null,
          mk: typeof x.mk === 'string' && x.mk ? x.mk : null,
          ...(m && HOW[m] ? { how: HOW[m], wrong: wrong(id) } : {}),
        };
      }),
    problems = solvedOn(w, d)
      .filter((p) => !seen.has(p.id))
      .map((p) => ({ key: p.id, n: String(p.n2 || p.id), how: HOW[markOf(p)], wrong: wrong(p.id) })),
    dates = w.dated.filter((e) => e.d === d && e.st !== 'skip' && e.k !== 'break').map((e) => e.n),
    minutes = items.reduce((s, x) => s + x.m, 0),
    shown = items.reduce((s, x) => s + x.shown, 0),
    line = parts.lines.get(d)?.n || '',
    exam = w.dated.some((e) => e.d === d && e.k === 'exam' && e.st !== 'skip'),
    is = items.length || problems.length ? 'work' : exam ? 'exam' : w.days.get(d)?.off ? 'rest' : 'unknown';
  const known = [
    ...new Set([
      ...all.map((x) => x.d),
      ...[...w.probs.values()].filter((p) => !p.pre).map((p) => p.d),
      ...parts.lines.keys(),
    ]),
  ].sort();
  return {
    d,
    is,
    items,
    problems,
    dates,
    minutes,
    shown,
    line,
    before: known.filter((x) => x < d).pop() || null,
    after: known.find((x) => x > d && x <= today) || null,
    say:
      is === 'work'
        ? minutes
          ? `${long(minutes)}${shown ? `, ${long(shown)} of it shown` : ''}.`
          : `${count(problems.length, 'problem')}.`
        : is === 'exam'
          ? 'An exam day.'
          : is === 'rest'
            ? 'A day off.'
            : d > today
              ? 'This day is still ahead.'
              : 'Nothing is known about this day.',
  };
}

// ── last week in three lines ─────────────────────────────────────────────
export interface WeekReport {
  from: string;
  to: string;
  title: string;
  /** hours, what was shown, one thing to change. The last one is left out when nothing in the data says so. */
  lines: string[];
}
/** The week from Monday to Sunday that ended last. Null when nothing is known about it. */
export function lastWeek(w: World, parts: Parts, today: string): WeekReport | null {
  const back = (toDate(today).getDay() + 6) % 7,
    from = addDays(today, -back - 7),
    to = addDays(from, 6),
    r = rays(w, parts, to, 7),
    worked = r.days.filter((x) => x.is === 'work').length;
  if (!worked) return null;
  const out = showed(w, from, to),
    sure = out.filter((x) => x.sure),
    lines = [
      r.minutes
        ? `${long(r.minutes)} on ${count(worked, 'day')}. The fullest was ${dayName(r.best!)}.`
        : `You solved problems on ${count(worked, 'day')}.`,
      sure.length
        ? `You showed ${listed(sure.slice(0, 2).map((x) => x.n))}.`
        : out.length
          ? `By your word: ${listed(out.slice(0, 2).map((x) => x.n))}.`
          : 'Nothing was finished yet, but the time is not lost: the next step is shorter now.',
      oneThing(w, parts, from, to),
    ].filter((x): x is string => !!x);
  return { from, to, title: `Last week, ${span(from, to)}`, lines };
}
/** One thing to change after these days, only when they say so themselves. The days must be over. */
export function oneThing(w: World, parts: Parts, from: string, to: string): string | null {
  const r = rays(w, parts, to, gap(from, to) + 1),
    did = w.did.filter((x) => x.d >= from && x.d <= to),
    sure = showed(w, from, to).some((x) => x.sure);
  const timed = did.filter((x) => typeof x.pm === 'number' && x.pm > 0),
    ratio =
      timed.length >= 3 ? timed.reduce((n, x) => n + x.m, 0) / timed.reduce((n, x) => n + (x.pm as number), 0) : 1;
  if (ratio >= 1.3)
    return `Sessions ran about ${Math.round((ratio - 1) * 100)}% longer than planned. Longer sessions, or fewer of them, would fit you better.`;
  const top = Math.max(...r.days.map((x) => x.m)),
    rest = restDays(w);
  if (r.minutes >= 180 && top / r.minutes > 0.6 && r.days.filter((x) => !rest.has(x.d)).length > 3)
    return 'Most of it was on one day. The same time spread over three days stays in memory better.';
  if (!sure && r.minutes >= 120) return 'Nothing was shown yet. Explaining one topic in your own words would do it.';
  return null;
}

/** A stretch of the day that was really worked, as the wheel draws it, in minutes of that day (past midnight goes on above 1440). */
export interface Sitting {
  key: string;
  n: string;
  s: string | null;
  a: number;
  b: number;
  /** the work was finished that day; otherwise it is still open and the rest of it is planned */
  done: boolean;
}
/**
 * The hours of the day that went into work, sitting by sitting: work stopped for now as well as work finished, so the wheel
 * shows time where it was spent and not only what is planned. Each sitting kept with its own hours stands where it was; the
 * minutes known without hours (told afterwards, or kept before sittings had hours) end where the work last stopped or ended.
 */
export function sittingsOn(w: World, d: string): Sitting[] {
  const day = w.days.get(d),
    flip = mins(w.me.flip || '03:00'),
    at = (t: string) => mins(t) + (mins(t) < flip ? 1440 : 0),
    out: Sitting[] = [];
  const spans = (key: string) =>
    (day?.sw || [])
      .filter((x) => x.startsWith(key + '|'))
      .map((x) => {
        const [p, q] = x.slice(key.length + 1).split('|');
        if (!isTime(p) || !isTime(q)) return null;
        const a = at(p);
        let b = at(q);
        if (b < a) b += 1440;
        return [a, b] as [number, number];
      })
      .filter((x): x is [number, number] => !!x && x[1] > x[0])
      .sort((x, y) => x[0] - y[0]);
  const put = (key: string, n: string, s: string | null, m: number, end: string, done: boolean) => {
    const l = spans(key),
      known = l.reduce((k, [a, b]) => k + b - a, 0);
    for (const [a, b] of l) out.push({ key, n, s, a, b, done });
    const rest = Math.round(m - known);
    if (rest >= 1 && isTime(end)) {
      // finished: the last sitting ended when it was marked done. Still open: what has no hours came before the kept sittings
      const b = done || !l.length ? at(end) : l[0][0];
      out.push({ key, n, s, a: b - rest, b, done });
    }
  };
  for (const x of worked(w)) if (x.d === d && x.t === 'open') put(x.key, x.n, x.s || null, x.m, x.a, false);
  for (const x of w.did) if (x.d === d && spans(x.key).length) put(x.key, x.n, x.s || null, x.m, x.a, true);
  return out.sort((x, y) => x.a - y.a);
}
