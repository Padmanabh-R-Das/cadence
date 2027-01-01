// The long road: the years of the course, the phases on it, milestones with a number, and ladders without dates.
// Behind means behind the milestone's own straight line, never behind the share of all years.

import { addDays, gap, isDate, near, shortDate, toDate } from '../dates';
import type { Change, Dated, Flat, Item, Task, World } from '../types';
import { isCode } from './codecheck';
import { trackView, type TrackDef } from './practice';
import { act, count, dueToday, nothing, openDays, restDays, words, type Act } from './shared';
import type { Goal, Ladder, Mile, Parts, Phase, Rung } from './types';

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const set = (id: string, f: Record<string, Flat>): Change => ({ b: 'setup', id, f });
const one = (x: number) => Math.round(x * 10) / 10;

// ── milestones ───────────────────────────────────────────────────────────
/** Values that other parts know: the average of a subject's marks, for example. Null when nothing is known. */
export type Readings = (m: Mile) => number | null;

/** The tasks that serve one milestone or step, done or planned. */
const serving = (w: World, id: string) => w.tasks.filter((t) => t.way === id && !t.del);
/** The finished tasks that finished a step, the earliest first. Nothing is written: a task that is not done any more opens it again. */
export const finishers = (w: World, id: string): Task[] =>
  serving(w, id)
    .filter((t) => t.fin && t.d)
    .sort((a, b) => a.d!.localeCompare(b.d!));
/** The value now. Null when nobody has said it yet, which is not the same as zero. */
export function valueOf(
  m: Mile,
  w: World,
  parts: Parts,
  defs: TrackDef[],
  today: string,
  read?: Readings,
): number | null {
  if (m.src === 'yes') return m.st === 'done' || finishers(w, m.id).length ? 1 : 0;
  if (m.src === 'typed') return typeof m.v === 'number' ? m.v : null;
  // where nothing was recorded, what the student typed holds
  if (m.src === 'marks') return read?.(m) ?? averageMarks(w, m.ref) ?? (typeof m.v === 'number' ? m.v : null);
  if (m.src === 'push') return pushed(m, parts);
  if (m.ref) {
    const def = defs.find((d) => d.id === m.ref);
    return def ? trackView(def, w, parts, today, new Set()).alone + (m.pre || 0) : null;
  }
  // a number for "before Cadence" replaces the problems that were only ticked as solved before
  return (m.pre || 0) + [...w.probs.values()].filter((p) => p.st === 'solo' && !(m.pre && p.pre)).length;
}
/** Files of code in the student's repository: the newer of what the code check read and what was asked for here. */
function pushed(m: Mile, parts: Parts): number | null {
  const r = parts.repo,
    typed = typeof m.v === 'number' ? m.v : null;
  if (!r?.at || !r.fs?.length || (typed != null && (m.at || '') > r.at)) return typed;
  return new Set(r.fs.map((x) => x.slice(x.indexOf('|') + 1)).filter(isCode)).size;
}
export interface Paper {
  id: string;
  n: string;
  d: string;
  got: number;
  of: number;
  /** an exam, or a practice paper that was marked after working on it */
  from: 'exam' | 'paper';
}
/** Marks look like "34/50". Null when they are something else. */
export function readMarksOf(x: unknown): { got: number; of: number } | null {
  const m = typeof x === 'string' && x.replace(/\s+/g, '').match(/^(\d+(?:\.\d+)?)(?:\/|of|outof)(\d+(?:\.\d+)?)$/i),
    got = m ? Number(m[1]) : NaN,
    of = m ? Number(m[2]) : NaN;
  return of > 0 && got <= of ? { got, of } : null;
}
/** Every mark that is known, of one subject or of all, the newest first. Exams keep theirs in "mk". */
export function papersOf(w: World, s?: string | null): Paper[] {
  const fit = (x: Item) => !s || x.s === s;
  return [
    ...w.dated
      .filter((e) => (e.k === 'exam' || e.k === 'paper') && fit(e))
      .map((e) => ({ x: e as Item, d: e.d, from: 'exam' as const })),
    ...w.did.filter((x) => x.t === 'paper' && fit(x)).map((x) => ({ x: x as Item, d: x.d, from: 'paper' as const })),
  ]
    .flatMap(({ x, d, from }) => {
      const m = readMarksOf(x.mk);
      return m ? [{ id: x.id, n: String(x.n), d, from, ...m }] : [];
    })
    .sort((a, b) => b.d.localeCompare(a.d) || a.id.localeCompare(b.id));
}
/** The average in percent, every paper counting the same. Exams alone, as soon as there is one. */
export function averageMarks(w: World, s?: string | null): number | null {
  const l = papersOf(w, s),
    real = l.filter((x) => x.from === 'exam'),
    use = real.length ? real : l;
  return use.length ? Math.round(use.reduce((n, x) => n + (100 * x.got) / x.of, 0) / use.length) : null;
}
export const saveMarks = (e: { id: string; n: string }, text: string): Act => {
  const m = readMarksOf(text);
  return m
    ? act([{ b: 'events', id: e.id, f: { mk: `${m.got}/${m.of}` } }], `${e.n}: ${m.got} of ${m.of}`)
    : !text.trim()
      ? act([{ b: 'events', id: e.id, f: { mk: null } }], `No marks for ${e.n}`)
      : nothing;
};
/** Marks of an exam that Cadence never planned. It is kept as a paper, because a past exam would end the subject's plan. */
export const addMarks = (id: string, s: string | null, n: string, d: string, text: string): Act => {
  const m = readMarksOf(text);
  return m && words(n) && isDate(d)
    ? act(
        [{ b: 'events', id, f: { k: 'paper', n: words(n, 90), s, d, mk: `${m.got}/${m.of}` } }],
        `${words(n)}: ${m.got} of ${m.of}`,
      )
    : nothing;
};
/** open: on its way. missed: its day has passed. parked: let go by the student. */
export type MileState = 'open' | 'done' | 'missed' | 'parked';
export interface MileView {
  id: string;
  n: string;
  goal: string | null;
  src: Mile['src'];
  unit: string;
  have: number | null;
  to: number;
  by: string;
  /** days left, negative when it has passed */
  left: number;
  /** where it should be this morning. Null for a yes or no, and once it is over. */
  due: number | null;
  /** how much is missing to that. Null when the value isn't known. */
  behind: number | null;
  /** how much a day from here, one decimal, days off and exam days left out. Null when it can't be said. */
  perDay: number | null;
  /** 0 to 1, for a bar. Null when the value isn't known. */
  part: number | null;
  duePart: number | null;
  state: MileState;
  /** typed values: the day they were typed */
  at: string | null;
  /** the day it was reached, when that is known */
  on: string | null;
  /** the task whose finishing reached it, when nothing else did */
  won: string | null;
  /** what it needs from here in words, such as "3 a day" or "1 every 2 weeks". Empty when that would say nothing. */
  need: string;
  say: string;
}
/** Numbers that come as a result, not by doing a little every day. */
const STEADY = /cgpa|sgpa|gpa|cpi|spi|percent|%|rank|marks/i;
/** How much, and how often, in the words a student would use. Always rounded up, so that it is enough. */
export function pace(left: number, days: number): string {
  if (!(left > 0) || !(days > 0)) return '';
  const day = left / days,
    up = (x: number) => (x < 10 ? Math.ceil(x * 2 - 0.02) / 2 : Math.ceil(x - 0.02));
  if (day >= 1) return `${up(day)} a day`;
  if (day * 7 >= 1) return `${Math.ceil(day * 7 - 0.02)} a week`;
  const weeks = Math.floor(1 / (day * 7));
  return weeks < 2 ? '1 a week' : `1 every ${weeks} weeks`;
}
export function mileView(
  m: Mile,
  w: World,
  parts: Parts,
  defs: TrackDef[],
  today: string,
  read?: Readings,
  rest = restDays(w),
): MileView {
  const have = valueOf(m, w, parts, defs, today, read),
    yes = m.src === 'yes',
    v0 = m.v0 || 0,
    down = m.to < v0, // a smaller number can be the goal: a rank, or hours on the phone
    reached = m.st === 'done' || !!m.dn || (have != null && (down ? have <= m.to : have >= m.to)),
    left = gap(today, m.by),
    state: MileState = reached ? 'done' : m.st === 'parked' ? 'parked' : left < 0 ? 'missed' : 'open';
  const raw = dueToday(rest, { from: m.from, by: m.by, v0, to: m.to }, today),
    due = yes || state !== 'open' ? null : down ? Math.ceil(raw) : Math.floor(raw),
    behind = due == null || have == null ? null : Math.max(0, down ? have - due : due - have),
    days = openDays(rest, today, addDays(m.by, 1)),
    share = (x: number) => (m.to === v0 ? 1 : clamp((x - v0) / (m.to - v0), 0, 1));
  const won = yes && m.st !== 'done' && !m.dn ? finishers(w, m.id)[0] : undefined,
    on = m.dn || won?.d || null,
    // how far its tasks have come, for a step without a number of its own. The numbers alone say when a number is reached.
    mine = serving(w, m.id),
    tasked = mine.length ? mine.filter((t) => t.d).length / mine.length : null;
  const unit = m.un || (m.src === 'practice' ? 'problems' : m.src === 'push' ? 'files' : m.src === 'marks' ? '%' : '');
  const perDay = yes || have == null || state !== 'open' || days <= 0 ? null : one(Math.abs(m.to - have) / days);
  const of = unit === '%' ? `${have}% now, ${m.to}% is the goal` : `${have} of ${m.to}${unit ? ' ' + unit : ''}`;
  const say =
    state === 'done'
      ? on
        ? `Reached on ${shortDate(on)}`
        : 'Reached'
      : state === 'parked'
        ? 'Let go for now'
        : state === 'missed'
          ? `Its day was ${shortDate(m.by)}. Choose how to go on.`
          : have == null
            ? m.src === 'marks'
              ? 'No marks are known yet.'
              : m.src === 'push'
                ? 'Your repository was not read yet.'
                : 'Type where you are now, and Cadence can say how much a day it needs.'
            : yes
              ? `${left === 0 ? 'Today is its day' : `${count(left, 'day')} left`}`
              : m.from > today
                ? `Begins on ${shortDate(m.from)}`
                : !have && !down
                  ? `${m.to}${unit === '%' ? '%' : unit ? ` ${unit}` : ''} to go, from zero.${behind ? ` ${due} by today would be on time.` : ''}`
                  : behind
                    ? `${of}. ${due}${unit === '%' ? '%' : ''} by today would be on time.`
                    : `${of}. On time.`;
  return {
    id: m.id,
    n: m.n,
    goal: m.g || null,
    src: m.src,
    unit,
    have,
    to: m.to,
    by: m.by,
    left,
    due,
    behind,
    perDay,
    part: have == null ? tasked : reached ? 1 : yes ? (tasked ?? share(have)) : share(have),
    on,
    won: won?.n ?? null,
    duePart: due == null ? null : share(due),
    state,
    at: m.src === 'typed' || m.src === 'push' ? m.at || null : null,
    need:
      yes || have == null || state !== 'open' || STEADY.test(unit) || down
        ? ''
        : pace(Math.abs(m.to - have), m.from > today ? openDays(rest, m.from, addDays(m.by, 1)) : days).replace(
            /^(\S+)/,
            `$1${unit === 'rating' ? ' points' : ''}`,
          ),
    say,
  };
}
export interface Miles {
  /** the nearest open one, first on the page */
  next: MileView | null;
  /** those whose day has passed come first: they wait for an answer */
  missed: MileView[];
  open: MileView[];
  done: MileView[];
  parked: MileView[];
}
export function mileViews(w: World, parts: Parts, defs: TrackDef[], today: string, read?: Readings): Miles {
  const rest = restDays(w),
    all = parts.miles.map((m) => mileView(m, w, parts, defs, today, read, rest)),
    of = (s: MileState) => all.filter((x) => x.state === s);
  const open = of('open');
  return { next: open[0] || null, missed: of('missed'), open, done: of('done').reverse(), parked: of('parked') };
}

export interface WayOn {
  id: 'date' | 'smaller' | 'go';
  n: string;
  /** what Cadence suggests. The student can change both. */
  by?: string;
  to?: number;
  do: Act;
}
/** Three ways on from a milestone whose day has passed. Each is ready to be used as it is. */
export function waysOn(m: Mile, v: MileView, today: string): WayOn[] {
  const v0 = m.v0 || 0,
    took = Math.max(1, gap(m.from, m.by)),
    gone = v.have == null ? 0 : Math.abs(v.have - v0),
    rate = gone / Math.max(1, gap(m.from, today)),
    need = v.have == null ? 0 : Math.abs(m.to - v.have);
  // at the speed so far, with a week to spare; without any speed, half the time it had before
  const days = clamp(rate > 0 ? Math.ceil(need / rate) + 7 : Math.round(took / 2), 14, 180),
    by = addDays(today, days),
    ways: WayOn[] = [{ id: 'date', n: `Give it a new day: ${shortDate(by)}`, by, do: moveMile(m, by, today, v.have) }];
  if (v.src !== 'yes' && v.have != null) {
    const mid = Math.round((v.have + m.to) / 2);
    if (gone >= 1 && need > 0)
      ways.push({
        id: 'smaller',
        n: `Take the ${v.have}${v.unit ? ' ' + v.unit : ''} you reached as the goal`,
        to: v.have,
        do: shrinkMile(m, v.have, today),
      });
    else if (mid !== m.to && mid !== v.have)
      ways.push({
        id: 'smaller',
        n: `Make it smaller: ${mid}${v.unit ? ' ' + v.unit : ''} by ${shortDate(by)}`,
        to: mid,
        by,
        do: act([set(m.id, { to: mid, by, from: today, v0: v.have, st: null })], `${m.n}: ${mid} by ${shortDate(by)}`),
      });
  }
  return [...ways, { id: 'go', n: 'Let it go', do: parkMile(m) }];
}
/** A new day. Its line starts again from today, so nobody is behind at once. */
export const moveMile = (m: Mile, by: string, today: string, have: number | null, note = ''): Act =>
  isDate(by) && by > today
    ? act(
        [set(m.id, { by, from: today, v0: have ?? m.v0 ?? null, st: null, ...(note ? { nt: words(note) } : {}) })],
        `${m.n}: now by ${shortDate(by)}`,
      )
    : nothing;
export const shrinkMile = (m: Mile, to: number, today: string): Act =>
  act([set(m.id, { to, dn: today, st: 'done' })], `${m.n}: ${to} is the goal, and you reached it`);
export const parkMile = (m: Mile): Act => act([set(m.id, { st: 'parked' })], `Let go: ${m.n}`);
/** A number the student typed, or one read from outside. The earlier ones are kept, one for each day. */
export const typeValue = (m: Mile, v: number, today: string): Act =>
  (m.src === 'typed' || m.src === 'push' || m.src === 'marks') && Number.isFinite(v)
    ? act([set(m.id, { v, at: today, vs: grown(m, v, today) })], `${m.n}: ${v}`)
    : nothing;
const grown = (m: Mile, v: number, today: string) => {
  // a value from before this list existed is its first point
  const old = m.vs || (typeof m.v === 'number' && m.at ? [`${m.at}|${m.v}`] : []);
  return [...old.filter((x) => !x.startsWith(today + '|')), `${today}|${v}`].slice(-40);
};
/** The values so far, for a line or for "what moved". */
export const valuesOf = (m: Mile): { d: string; v: number }[] =>
  (m.vs || (typeof m.v === 'number' && m.at ? [`${m.at}|${m.v}`] : []))
    .map((x) => ({ d: x.slice(0, 10), v: Number(x.slice(11)) }))
    .filter((x) => isDate(x.d) && Number.isFinite(x.v))
    .sort((a, b) => a.d.localeCompare(b.d));
/** Passed, by the student's word. */
export const passMile = (m: Mile, today: string, note = ''): Act =>
  act([set(m.id, { st: 'done', dn: today, nt: words(note) || null })], `Reached: ${m.n}`);
/** Takes "passed" or "let go" back. */
export const reopenMile = (m: Mile): Act => act([set(m.id, { st: null, dn: null })], `Open again: ${m.n}`);

export interface MileForm {
  n: string;
  src: Mile['src'];
  to: number;
  by: string;
  g?: string | null;
  ref?: string | null;
  un?: string | null;
  v?: number | null;
  /** practice: solved alone before Cadence */
  pre?: number | null;
}
/** What is wrong with it, in plain words. Empty when it can be saved. */
export function mileProblem(x: MileForm, today: string): string {
  if (!words(x.n)) return 'Give it a name.';
  if (!isDate(x.by) || x.by <= today) return 'Choose a day after today.';
  if (x.src !== 'yes' && !Number.isFinite(x.to)) return 'Choose a number to reach.';
  if (x.src === 'typed' && x.v != null && x.v === x.to) return 'You are there already. Choose another number.';
  return '';
}
/** Saves a new milestone, or changes one. A change of number or day starts its line again from today. */
export function saveMile(x: MileForm, id: string, old: Mile | null, have: number | null, today: string): Act {
  if (mileProblem(x, today)) return nothing;
  const again =
      !old || old.to !== x.to || old.by !== x.by || old.src !== x.src || (old.ref || null) !== (x.ref || null),
    now = x.src === 'typed' ? (x.v ?? null) : have;
  return act(
    [
      set(id, {
        k: 'mile',
        n: words(x.n, 90),
        g: x.g || null,
        src: x.src,
        ref: x.ref || null,
        un: x.un ? words(x.un, 20) : null,
        to: x.src === 'yes' ? 1 : x.to,
        by: x.by,
        ...(x.src === 'practice' ? { pre: x.pre || null } : {}),
        ...(again ? { from: today, v0: now, st: null, dn: null } : {}),
        ...(x.src === 'typed' && x.v != null && x.v !== old?.v
          ? { v: x.v, at: today, vs: old ? grown(old, x.v, today) : [`${today}|${x.v}`] }
          : {}),
      }),
    ],
    `${old ? 'Changed' : 'Added'} ${words(x.n, 90)}`,
  );
}

// ── goals ────────────────────────────────────────────────────────────────
export interface GoalView {
  id: string;
  n: string;
  by: string | null;
  miles: MileView[];
  done: number;
  /** the day the student said it was reached */
  reached: string | null;
  /** the dated step to work on: a missed one waits for its answer first */
  next: MileView | null;
  /** each step in the order of its day: how far it is, and how far it would be on time. Parked ones are left out. */
  cells: { id: string; n: string; part: number; due: number }[];
  /** 0 to 1 over all its steps. Null without steps. */
  part: number | null;
  due: number | null;
}
export const goalViews = (parts: Parts, m: Miles): GoalView[] =>
  parts.goals.map((g) => {
    const l = [...m.missed, ...m.open, ...m.done, ...m.parked].filter((x) => x.goal === g.id),
      cells = l
        .filter((x) => x.state !== 'parked')
        .sort((a, b) => a.by.localeCompare(b.by) || a.id.localeCompare(b.id))
        // a step that is reached early may stand ahead of its line, and one without a number is due on its day only
        .map((x) => ({ id: x.id, n: x.n, part: x.part ?? 0, due: x.left < 0 ? 1 : (x.duePart ?? 0) })),
      mean = (k: 'part' | 'due') => (cells.length ? cells.reduce((n, x) => n + x[k], 0) / cells.length : null);
    return {
      id: g.id,
      n: g.n,
      by: isDate(g.by) ? g.by : null,
      miles: l,
      done: l.filter((x) => x.state === 'done').length,
      reached: isDate(g.done) ? g.done : null,
      next: l.find((x) => x.state === 'missed') || l.find((x) => x.state === 'open') || null,
      cells,
      part: mean('part'),
      due: mean('due'),
    };
  });
/** Reached, by the student's word, or back on the road. */
export const reachGoal = (g: Goal, today: string, on: boolean): Act =>
  act([set(g.id, { done: on ? today : null })], on ? `Reached: ${g.n}` : `Back on the road: ${g.n}`);
/** Puts goals or ladders in a new order. Only the ones that moved are written. */
export const orderRows = (rows: { id: string; o?: Flat }[], ids: string[]): Act =>
  act(
    ids.flatMap((id, i) => {
      const r = rows.find((x) => x.id === id);
      return r && r.o !== i ? [set(id, { o: i })] : [];
    }),
    'New order',
  );
export const saveGoal = (id: string, n: string, by: string | null, order: number): Act =>
  words(n)
    ? act([set(id, { k: 'goal', n: words(n), by: isDate(by) ? by : null, o: order })], `Saved: ${words(n)}`)
    : nothing;
/** Removes a goal. Its milestones stay, on their own, unless the student wants them gone too. */
export const removeGoal = (g: Goal, parts: Parts, all = false): Act =>
  act(
    [
      set(g.id, { del: 1 }),
      ...parts.miles.filter((m) => m.g === g.id).map((m) => set(m.id, all ? { del: 1 } : { g: null })),
    ],
    `Removed ${g.n}`,
  );

// ── from the road into the days ──────────────────────────────────────────
/** What to write on a task that comes from a milestone. The student can change it. */
export function taskName(m: {
  n: string;
  src: Mile['src'];
  have: number | null;
  to: number;
  unit: string;
  need: string;
}): string {
  if (m.src === 'practice') {
    const left = Math.max(1, m.to - (m.have || 0)),
      a = Math.min(left, /a day$/.test(m.need) ? Math.ceil(parseFloat(m.need)) : 2);
    return `Solve ${a === 1 ? 'one problem' : `${a} problems`} alone`;
  }
  return m.n;
}
/**
 * A step of the road becomes an ordinary task on one day. It remembers where it came from and counts toward it; one marked
 * to finish its step ("fin") reaches it when it is done. A number is reached by its numbers only.
 */
export function stepTask(
  id: string,
  x: { n: string; m: number; d: string; from: string; phase?: string | null; fin?: boolean },
  today: string,
): Act {
  if (!words(x.n) || !isDate(x.d) || x.d < today || !(x.m >= 5)) return nothing;
  return act(
    [
      {
        b: 'tasks',
        id,
        f: {
          k: 'task',
          n: words(x.n),
          m: Math.min(240, x.m),
          pd: x.d,
          way: x.from,
          ...(x.fin ? { fin: 1 } : {}),
          ...(x.phase ? { ph: x.phase } : {}),
        },
      },
    ],
    `${near(x.d, today).replace(/^./, (c) => c.toUpperCase())}: ${words(x.n)}`,
  );
}
/** The tasks that came from one milestone or step, the nearest first. */
export const tasksFrom = (w: World, id: string): Task[] =>
  w.tasks
    .filter((t) => t.way === id)
    .sort((a, b) => (b.d || '9').localeCompare(a.d || '9') || (a.pd || '9').localeCompare(b.pd || '9'));

// ── the road ─────────────────────────────────────────────────────────────
/** The day the course began. When the student never said it, it is worked out from the semester and marked as a guess. */
export function courseStart(w: World): { d: string; guessed: boolean } | null {
  if (isDate(w.me.cs)) return { d: w.me.cs, guessed: false };
  if (!isDate(w.me.made) || !(w.me.sem >= 1)) return null;
  const x = toDate(w.me.made),
    month = x.getMonth() + 1,
    odd = w.me.sem % 2 === 1;
  // odd semesters run from about August to December, even ones from January to June
  const began = odd
    ? month >= 6
      ? x.getFullYear()
      : x.getFullYear() - 1
    : month <= 7
      ? x.getFullYear() - 1
      : x.getFullYear();
  return { d: `${began - Math.ceil(w.me.sem / 2) + 1}-08-01`, guessed: true };
}
const YEARS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
export type When = 'past' | 'now' | 'ahead';
const when = (a: string, b: string, today: string): When => (today < a ? 'ahead' : today > b ? 'past' : 'now');
export interface RoadPhase {
  id: string;
  n: string;
  a: string;
  b: string;
  is: When;
  /** place on the road, 0 to 1 */
  at: number;
  to: number;
}
export interface Road {
  from: string;
  to: string;
  /** the first day is a guess from the semester: ask once */
  guessed: boolean;
  /** where the student stands, 0 to 1 */
  now: number;
  day: number;
  days: number;
  /** the last day of the course, and its place. Goals after it make the road longer. */
  end: string;
  endAt: number;
  years: { i: number; n: string; a: string; b: string; at: number; is: When }[];
  phases: RoadPhase[];
  /** the phase of today. Null between two, or when there is none. */
  phase: RoadPhase | null;
  /** exams, events and milestones as small dots */
  dots: { at: number; d: string; n: string; kind: 'mile' | 'event' }[];
}
/** The years of the course as one path. "len" is how many years it has. Null when the semester isn't known. */
export function road(w: World, parts: Parts, len: number, today: string): Road | null {
  const s = courseStart(w);
  if (!s || !(len > 0)) return null;
  const plus = (n: number) => `${Number(s.d.slice(0, 4)) + n}${s.d.slice(4)}`.replace(/-02-29$/, '-02-28'),
    grad = addDays(plus(len), -1),
    // whoever plans beyond the last semester sees that too, up to three years
    last = [
      ...parts.goals.map((g) => g.by),
      ...parts.miles.filter((m) => m.st !== 'parked').map((m) => m.by),
      ...parts.phases.map((p) => p.b),
    ]
      .filter((d): d is string => isDate(d) && d > grad)
      .sort()
      .pop(),
    far = addDays(grad, 1096),
    end = !last ? grad : last > far ? far : last,
    days = gap(s.d, end) + 1,
    at = (d: string) => clamp(gap(s.d, d) / days, 0, 1);
  const phases = parts.phases
    .filter((p) => p.b >= p.a)
    .map((p): RoadPhase => ({ id: p.id, n: p.n, a: p.a, b: p.b, is: when(p.a, p.b, today), at: at(p.a), to: at(p.b) }));
  const dots = [
    ...parts.miles.filter((m) => m.st !== 'parked').map((m) => ({ d: m.by, n: m.n, kind: 'mile' as const })),
    ...w.dated
      .filter((e) => (e.k === 'event' || e.k === 'contest') && e.st !== 'skip')
      .map((e) => ({ d: e.d, n: e.n, kind: 'event' as const })),
  ]
    .filter((x) => x.d >= s.d && x.d <= end)
    .sort((a, b) => a.d.localeCompare(b.d))
    .map((x) => ({ ...x, at: at(x.d) }));
  return {
    from: s.d,
    to: end,
    guessed: s.guessed,
    now: at(today),
    day: clamp(gap(s.d, today) + 1, 0, gap(s.d, grad) + 1),
    days: gap(s.d, grad) + 1,
    end: grad,
    endAt: at(grad),
    years: Array.from({ length: len }, (_, i) => {
      const a = plus(i),
        b = addDays(plus(i + 1), -1);
      return { i: i + 1, n: `${YEARS[i] || i + 1} year`, a, b, at: at(a), is: when(a, b, today) };
    }),
    phases,
    phase: phases.filter((p) => p.is === 'now').sort((a, b) => gap(a.a, a.b) - gap(b.a, b.b))[0] || null,
    dots,
  };
}
export const setCourseStart = (d: string, years: number | null = null): Act =>
  isDate(d)
    ? act([set('me', { k: 'me', cs: d, ...(years ? { yrs: years } : {}) })], `Your course began on ${shortDate(d)}`)
    : nothing;
/** How many years the course has: what the student said, else what the branch usually takes, else four. */
export const courseYears = (w: World, usual?: number | null): number =>
  Number(w.me.yrs) >= 1 && Number(w.me.yrs) <= 7 ? Number(w.me.yrs) : usual || 4;

// ── a phase, opened ──────────────────────────────────────────────────────
export interface EventLine {
  id: string;
  n: string;
  d: string;
  url: string | null;
  past: boolean;
  /** ask "Did you go, and what came of it?" */
  ask: boolean;
  went: boolean | null;
  came: string;
}
export interface PhaseView {
  id: string;
  n: string;
  a: string;
  b: string;
  is: When;
  aim: string;
  end: string;
  /** full weeks left. Null when it is over or hasn't begun. */
  weeks: number | null;
  habits: { id: string; n: string; days: number[]; m: number; on: boolean }[];
  /** minutes a week the habits take, and minutes a week the student wants to study */
  need: number;
  have: number;
  tasks: { late: Task[]; open: Task[]; done: Task[] };
  events: EventLine[];
  miles: MileView[];
}
/** What belongs to a phase: everything tied to it, and what is dated inside it and tied to no other. */
const inside = (x: Item, d: string | null | undefined, p: Phase) =>
  x.ph ? x.ph === p.id : !!d && d >= p.a && d <= p.b;
const eventLine = (e: Dated, today: string): EventLine => {
  const past = e.d < today,
    went = e.went === 1 ? true : e.went === 0 ? false : null;
  return {
    id: e.id,
    n: e.n,
    d: e.d,
    url: e.url || null,
    past,
    ask: past && went == null,
    went,
    came: typeof e.came === 'string' ? e.came : '',
  };
};
const isEvent = (e: Dated) => (e.k === 'event' || e.k === 'contest') && e.st !== 'skip';
export function phaseView(p: Phase, w: World, today: string, miles: MileView[] = []): PhaseView {
  const is = when(p.a, p.b, today),
    once = w.tasks.filter((t) => !t.rep?.length && inside(t, t.due, p)),
    habits = w.tasks
      .filter((t) => t.rep?.length && t.ph === p.id)
      .map((t) => ({ id: t.id, n: t.n, days: t.rep!, m: t.m, on: !t.until || t.until >= today }));
  return {
    id: p.id,
    n: p.n,
    a: p.a,
    b: p.b,
    is,
    aim: p.aim || '',
    end: p.end || '',
    weeks: is === 'now' ? Math.floor((gap(today, p.b) + 1) / 7) : null,
    habits,
    need: habits.filter((h) => h.on).reduce((n, h) => n + h.m * h.days.length, 0),
    have: [0, 1, 2, 3, 4, 5, 6].reduce((n, d) => n + (w.me.offDays.includes(d) ? w.me.capOff : w.me.cap), 0),
    tasks: {
      late: once.filter((t) => !t.d && t.due && t.due < today),
      open: once.filter((t) => !t.d && !(t.due && t.due < today)),
      done: once.filter((t) => t.d),
    },
    events: w.dated.filter((e) => isEvent(e) && inside(e, e.d, p)).map((e) => eventLine(e, today)),
    miles: miles.filter((m) => m.by >= p.a && m.by <= p.b),
  };
}
/** Events of the last 30 days without an answer, the latest first. Older ones are never asked about. */
export const eventsToAsk = (w: World, today: string): EventLine[] =>
  w.dated
    .filter((e) => isEvent(e) && e.d >= addDays(today, -30))
    .map((e) => eventLine(e, today))
    .filter((e) => e.ask)
    .reverse();
/** "Did you go, and what came of it?" Both answers are fine, and the words are optional. */
export const answerEvent = (e: { id: string; n: string }, went: boolean, came = ''): Act =>
  act(
    [{ b: 'events', id: e.id, f: { went: went ? 1 : 0, came: words(came, 280) || null } }],
    went ? `You went: ${e.n}` : `Not this time: ${e.n}`,
  );

export function savePhase(id: string, x: { n: string; a: string; b: string; aim?: string; end?: string }): Act {
  if (!words(x.n) || !isDate(x.a) || !isDate(x.b) || x.b < x.a) return nothing;
  return act(
    [
      set(id, {
        k: 'phase',
        n: words(x.n, 60),
        a: x.a,
        b: x.b,
        aim: words(x.aim || '', 280) || null,
        end: words(x.end || '', 280) || null,
      }),
    ],
    `Saved ${words(x.n, 60)}`,
  );
}
/** Removes a phase. Tasks and events that belonged to it stay in the plan. */
export const removePhase = (p: Phase, w: World): Act =>
  act(
    [
      set(p.id, { del: 1 }),
      ...w.tasks.filter((t) => t.ph === p.id).map((t) => ({ b: 'tasks', id: t.id, f: { ph: null } })),
      ...w.dated.filter((e) => e.ph === p.id).map((e) => ({ b: 'events', id: e.id, f: { ph: null } })),
    ],
    `Removed ${p.n}`,
  );
/** A habit is an ordinary repeating task, so the planner places it without knowing about phases. */
export function saveHabit(id: string, p: Phase, x: { n: string; days: number[]; m: number }): Act {
  const days = [...new Set(x.days)].filter((d) => d >= 0 && d <= 6).sort();
  if (!words(x.n) || !days.length || !(x.m >= 5)) return nothing;
  return act(
    [
      {
        b: 'tasks',
        id,
        f: { k: 'task', n: words(x.n), rep: days, m: Math.min(240, x.m), from: p.a, until: p.b, ph: p.id },
      },
    ],
    `Saved ${words(x.n)}`,
  );
}
/** Stops a habit from today. What was done stays. */
export const stopHabit = (t: { id: string; n: string }, today: string): Act =>
  act([{ b: 'tasks', id: t.id, f: { until: addDays(today, -1) } }], `Stopped: ${t.n}`);

/** Three ways on from a task whose day has passed. */
export function lateTask(t: Task, today: string): { id: 'today' | 'day' | 'go'; n: string; do: (d?: string) => Act }[] {
  return [
    {
      id: 'today',
      n: 'Do it today',
      do: () => act([{ b: 'tasks', id: t.id, f: { pd: today, due: today } }], `Today: ${t.n}`),
    },
    {
      id: 'day',
      n: 'Give it a new day',
      do: (d = addDays(today, 3)) =>
        isDate(d) && d >= today
          ? act([{ b: 'tasks', id: t.id, f: { due: d, pd: null } }], `${t.n}: now due ${near(d, today)}`)
          : nothing,
    },
    { id: 'go', n: 'Let it go', do: () => act([{ b: 'tasks', id: t.id, f: { del: 1 } }], `Let go: ${t.n}`) },
  ];
}

// ── ladders ──────────────────────────────────────────────────────────────
export interface RungView {
  id: string;
  n: string;
  /** done, now (the one to work on), or ahead */
  is: 'done' | 'now' | 'ahead';
  act: string;
  closes: string;
  by: string | null;
  /** its day has passed and it is still open */
  late: boolean;
  d: string | null;
  url: string | null;
  /** the task whose finishing closed it, when the student did not close it by hand */
  won: string | null;
}
export interface LadderView {
  id: string;
  n: string;
  why: string;
  rungs: RungView[];
  done: number;
  /** how many were meant to be closed by now. Null when no step has a day. */
  due: number | null;
  now: RungView | null;
}
export const ladderViews = (parts: Parts, today: string, w?: World): LadderView[] =>
  parts.ladders.map((l) => {
    const own = parts.rungs
        .filter((r) => r.l === l.id)
        .map((r) => {
          const t = !r.d && w ? finishers(w, r.id)[0] : undefined;
          return t ? { ...r, d: t.d, won: t.n } : { ...r, won: null };
        }),
      first = own.find((r) => !r.d);
    const rungs = own.map((r): RungView => ({
      id: r.id,
      n: r.n,
      is: r.d ? 'done' : r === first ? 'now' : 'ahead',
      act: r.act || '',
      closes: r.cl || '',
      by: isDate(r.by) ? r.by : null,
      late: !r.d && isDate(r.by) && r.by < today,
      d: r.d || null,
      url: r.url || null,
      won: r.won,
    }));
    return {
      id: l.id,
      n: l.n,
      why: l.why || '',
      rungs,
      done: rungs.filter((r) => r.d).length,
      due: rungs.some((r) => r.by) ? rungs.filter((r) => r.by && r.by < today).length : null,
      now: rungs.find((r) => r.is === 'now') || null,
    };
  });
/** Any step may be closed, also out of order: people skip steps. */
export const closeRung = (r: { id: string; n: string }, today: string): Act =>
  act([set(r.id, { d: today })], `Done: ${r.n}`);
export const reopenRung = (r: { id: string; n: string }): Act => act([set(r.id, { d: null })], `Open again: ${r.n}`);
export function saveRung(
  id: string,
  ladder: string,
  x: { n: string; act?: string; cl?: string; by?: string | null; url?: string },
  order: number,
): Act {
  if (!words(x.n)) return nothing;
  return act(
    [
      set(id, {
        k: 'rung',
        l: ladder,
        n: words(x.n, 90),
        act: words(x.act || '', 280) || null,
        cl: words(x.cl || '', 280) || null,
        by: isDate(x.by) ? x.by : null,
        url: /^https:\/\/\S+$/.test(x.url || '') ? x.url! : null,
        o: order,
      }),
    ],
    `Saved ${words(x.n, 90)}`,
  );
}
/** Puts the steps in a new order. Only the ones that moved are written. */
export const orderRungs = (rungs: Rung[], ids: string[]): Act =>
  act(
    ids.flatMap((id, i) => {
      const r = rungs.find((x) => x.id === id);
      return r && r.o !== i ? [set(id, { o: i })] : [];
    }),
    'New order',
  );
export const saveLadder = (id: string, n: string, why = '', order = 0): Act =>
  words(n)
    ? act([set(id, { k: 'ladder', n: words(n, 60), why: words(why, 200) || null, o: order })], `Saved ${words(n, 60)}`)
    : nothing;
export const removeLadder = (l: Ladder, parts: Parts): Act =>
  act(
    [set(l.id, { del: 1 }), ...parts.rungs.filter((r) => r.l === l.id).map((r) => set(r.id, { del: 1 }))],
    `Removed ${l.n}`,
  );
/** Removes a milestone or one step of a ladder. */
export const removeRow = (x: { id: string; n: string }): Act => act([set(x.id, { del: 1 })], `Removed ${x.n}`);
