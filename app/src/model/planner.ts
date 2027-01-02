// The planner. One pure function: the same stored data and the same moment always give the same plan.
// It walks forward day by day, fills each day's free time by a few rules, and remembers what it has already placed.
// Nothing here touches the screen or the database, so every rule can be tested on its own.
//
// Time is counted in "places": one place is one session of the length the student chose.

import { addDays, clock, dateSaid, dayName, gap, long, mins, monthShort, near, toDate, up5, weekday } from './dates';
import type { Busy, Change, Dated, Did, Subject, Task, Topic, World } from './types';
import { practiceMinutes } from './parts/practice';
import { needsOf } from './series';
import { barredBy, earliest, ruleOf, type DayFacts } from './taskrules';

export type Kind = 'learn' | 'recall' | 'revise' | 'paper' | 'task' | 'code' | 'again';
/** What put a session into the plan. `why` says the same in one sentence. */
export type Cause =
  | 'rule' // a rule of the student asks for this day
  | 'time' // the student set the hour
  | 'pin' // the student chose the day
  | 'repeat' // it comes back on this weekday
  | 'late' // its date has passed
  | 'due' // a deadline that no longer waits
  | 'part' // a piece of work with time left, or without a date
  | 'lock' // the last days before an exam
  | 'exam' // an exam further away
  | 'tight' // an exam for which every place counts
  | 'today' // the exam is today
  | 'recall'
  | 'again'
  | 'problem'
  | 'next'; // no exam presses: the next topic of its subject

export interface Row {
  key: string;
  type: 'session' | 'busy' | 'fixed';
  a: number;
  b: number;
  n: string;
  /** one line on what to do, in plain words */
  how?: string;
  /** one short sentence on why it is planned, true for this student today */
  why?: string;
  cause?: Cause;
  /** the date behind the reason: of the exam, the deadline or the recall */
  by?: string | null;
  kind?: Kind;
  s?: string | null;
  /** ids of the topics, task or problem behind it */
  ref?: string[];
  url?: string | null;
  done?: boolean;
  running?: boolean;
  /** minutes already worked on it in sittings that were stopped, while it is still open */
  sp?: number;
  /** drawn on the wheel only: a sitting already worked on this piece of work, which is still open */
  sat?: boolean;
  /** true for the one session that makes the day count */
  key1?: boolean;
  ev?: Dated;
  /** why it stands at this hour, as data: the screens put it into words */
  slot?: Slot;
}
export interface Slot {
  /** free: the first free study time left. after: right after `n`. hour: the student's own hour.
   *  rule: not before the time the student gave. with: beside the task the student named. */
  id: 'free' | 'after' | 'hour' | 'rule' | 'with';
  n?: string;
  a?: number;
}
export interface DayPlan {
  d: string;
  rows: Row[];
  sessions: number;
  /** how many sessions of the chosen length this day is meant to hold */
  places: number;
  spare: number;
  focus: Dated | null;
  off: boolean;
  /** an exam on this day that isn't over yet */
  exam: Dated | null;
  /** nothing more fits this day: its places or its free time are used up */
  full?: boolean;
  /** when the chosen hours don't fit into the free time: what was asked for and what fits, in minutes */
  capped: { asked: number; fits: number } | null;
}
export interface Fit {
  ev: Dated;
  fits: boolean;
  left: Topic[];
  /** minutes before the exam that hold nothing, or only work that could wait until after it */
  spare: number;
  need: number;
  /** set: the student said what it covers. all: the whole subject. guess: a quiz or an internal, and nobody has said yet. */
  scope: 'set' | 'all' | 'guess';
  /** the student said "Ready" */
  ready: boolean;
}
export interface Lock {
  id: string;
  k: 'exam' | 'task';
  n: string;
  /** its date, and the first day on which only its work is planned */
  d: string;
  from: string;
  /** the student said "Ready", so the lock is lifted */
  ready: boolean;
}
export interface Plan {
  today: string;
  days: DayPlan[];
  fits: Fit[];
  focus: Dated | null;
  /** everything in its last days, nearest first, lifted ones included */
  locks: Lock[];
  /** what waits today because of a lock */
  waits: string[];
  /** tasks that can't be finished by their date in the chosen hours, with the minutes that are missing */
  short: { t: Task; m: number }[];
  /** tasks whose own target doesn't fit: the day they are now planned to be done by, or null beyond the plan */
  eased: { t: Task; to: string | null }[];
  /** the exam for which coding practice waits, or null */
  codeWaits: Dated | null;
  /** minutes a study session really takes this student */
  pace: number;
  missed: number;
  reduced: boolean;
}
export interface Problem {
  key: string;
  n: string;
  url: string;
  /** its own minutes, as Practice shows them */
  m?: number;
}
export interface Now {
  today: string;
  minute: number;
  ms: number;
}

const RECALL_GAPS = [2, 5, 14, 30];
/**
 * Breaks, as chosen in Study times. The default: 5 min after each block, and 15 once 2 h of work have gone by since the last
 * long break ('short', an older choice, is the same). 'long' is 10 min and 30 after every third block; 'none' none.
 */
const gapAfter = (brk: unknown) => (brk === 'none' ? 0 : brk === 'long' ? 10 : 5);
/** The break after the `n`th block of a day, as a break card shows it: longer after every third. */
export const breakLen = (brk: unknown, n: number) =>
  brk === 'none' ? 0 : brk === 'long' ? (n % 3 === 0 ? 30 : 10) : n % 3 === 0 ? 15 : 5;
/**
 * The break the planner keeps after a block, with `worked` minutes of work since the last long break and `n` the block's
 * place in threes. Returns the gap and whether it was a long one.
 */
export function breakAfter(brk: unknown, worked: number, n: number): { gap: number; long: boolean } {
  if (brk === 'none') return { gap: 0, long: false };
  if (brk === 'long') return n % 3 === 0 ? { gap: 30, long: true } : { gap: 10, long: false };
  return worked >= 120 ? { gap: 15, long: true } : { gap: 5, long: false };
}
/** When the last sitting of a day ended, in minutes from midnight, from the sittings the clock kept. */
export function lastSitting(day?: { sw?: string[] | null } | null): number | null {
  const e = day?.sw?.length ? day.sw[day.sw.length - 1].split('|')[2] : '';
  return e && /^\d\d:\d\d$/.test(e) ? Number(e.slice(0, 2)) * 60 + Number(e.slice(3)) : null;
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Days until the next recall: never longer than about a third of the time left to the exam. */
export const recallGap = (stage: number, toExam: number | null) =>
  Math.min(RECALL_GAPS[clamp(stage, 0, 3)], toExam == null ? 99 : Math.max(1, Math.round(0.3 * toExam)));

/** Days kept for revision, fixed on the day the exam is added so that the window doesn't keep sliding away. */
export const revisionDays = (added: string, exam: string) => clamp(Math.round(0.3 * gap(added, exam)), 1, 10);

/** Quizzes, internals and practicals: they cover a part, and the subject goes on after them. */
export const isPart = (e: { n: string }) =>
  /\b(quiz\w*|mid\w*|(?:class |unit |weekly |surprise )?tests?|internals?|sessionals?|minors?|unit|vivas?|labs?|practicals?|cia|cat|ct|ut|ia|isa|ise|mst|mse|cie)\b/i.test(
    e.n,
  );
/** The topics an exam covers. When nobody has said it for a quiz or an internal, it is a guess, and marked as one:
 *  what has been learnt so far and at least three topics, and for a mid-semester exam at least half the list. */
export function scopeOf(e: Dated, all: Topic[]): { tops: Topic[]; scope: Fit['scope'] } {
  if (e.cov || e.cf) return { tops: all.slice(e.cf || 0, e.cov || all.length), scope: 'set' };
  if (!isPart(e)) return { tops: all, scope: 'all' };
  const known = all.reduce((n, t, i) => (t.d ? i + 1 : n), 0),
    least = /\b(quiz\w*|class test|surprise|weekly|vivas?|labs?|practicals?)\b/i.test(e.n)
      ? 3
      : Math.ceil(all.length / 2);
  return { tops: all.slice(0, Math.max(known, least)), scope: 'guess' };
}

/** "Ready" counts for the date it was said about. */
export const isReady = (x: { rd?: string | null; d?: string | null; due?: string | null; k: string }) =>
  !!x.rd && x.rd === (x.k === 'task' ? x.due : x.d);
/** The one change behind the Ready button, for an exam or a task. */
export const readyChange = (x: Dated | Task, on: boolean): Change => ({
  b: x.k === 'task' ? 'tasks' : 'events',
  id: x.id,
  f: { rd: on ? ((x.k === 'task' ? (x as Task).due : (x as Dated).d) ?? null) : null },
});
/** A task that takes two sessions or more gets the last days before its date. A small one only needs its place. */
const isBig = (t: Task, len: number) => t.m - (t.x || 0) >= len * 1.5;
/** Everything whose last days have come, nearest first. A lock is lifted by "Ready", by finishing, and by its date. */
export function locksOf(w: World, d: string): Lock[] {
  const n = w.me.focus;
  if (!(n > 0)) return [];
  const has = new Set(w.tops.map((t) => t.s)),
    on = new Set(w.subs.filter((s) => !s.off).map((s) => s.id));
  const l: Lock[] = [];
  for (const e of w.dated)
    if (e.k === 'exam' && e.st !== 'skip' && e.s && on.has(e.s) && has.has(e.s) && e.d > d && gap(d, e.d) <= n)
      l.push({ id: e.id, k: 'exam', n: e.n, d: e.d, from: addDays(e.d, -n), ready: isReady(e) });
  for (const t of w.tasks)
    if (!t.d && !t.rep?.length && t.due && t.due > d && gap(d, t.due) <= n && !(t.from && t.from > d))
      if (isBig(t, w.me.len))
        l.push({ id: t.id, k: 'task', n: t.n, d: t.due, from: addDays(t.due, -n), ready: isReady(t) });
  return l.sort((x, y) => (x.d + x.id).localeCompare(y.d + y.id));
}

const HOW: Record<Kind, string> = {
  learn: 'Study it, then use the last 10 minutes with your notes closed.',
  recall: 'Close your notes and write what you remember. Solve one question. Then open them and correct it.',
  revise: 'Solve mixed questions from these topics against the clock.',
  paper: 'One timed paper, then fix every mistake.',
  task: '',
  code: 'Write it from scratch. If you are stuck for 25 minutes, look at one hint.',
  again: 'Solve it again without looking at your old answer.',
};

type Span = [number, number];
/** An exam without a time keeps the college day free, and counts as over at its end. */
const COLLEGE: Span = [480, 1020];

/** Free time on a day: the study windows, minus everything that takes time. */
export function freeSpans(w: World, d: string, from = 0): Span[] {
  const day = w.days.get(d);
  const off = isOffDay(w, d);
  let free = (off ? w.me.winOff : w.me.win).map((x) => {
    const [a, b] = x.split('-').map(mins);
    const e = b <= a ? b + 1440 : b;
    return (a < mins(w.me.flip) ? [a + 1440, e + 1440] : [a, e]) as Span;
  });
  const cut = (a: number, b: number) => {
    free = free.flatMap(
      ([x, y]) =>
        (b <= x || a >= y
          ? [[x, y]]
          : [
              [x, a],
              [b, y],
            ]
        ).filter(([p, q]) => q - p >= 10) as Span[],
    );
  };
  for (const x of busyOn(w, d)) cut(x.a, x.b);
  for (const x of day?.busy || []) {
    const m = readBusy(x, w.me.flip);
    if (m) cut(m.a, m.b);
  }
  for (const e of w.dated)
    if (e.d === d && e.st !== 'skip' && (e.a || (e.k === 'exam' && !e.to))) {
      const [a, b] = hoursOf(e);
      cut(a - (e.a ? (e.k === 'exam' ? 60 : 10) : 0), b + (e.a ? 10 : 0));
    }
  if (from > 0) cut(-1440, from);
  // study times that overlap count once
  return free
    .sort((p, q) => p[0] - q[0])
    .reduce<Span[]>((l, [a, b]) => {
      const p = l[l.length - 1];
      if (p && a <= p[1]) p[1] = Math.max(p[1], b);
      else l.push([a, b]);
      return l;
    }, []);
}
/** The free time of whole days, remembered for as long as nothing it depends on has changed: a plan looks at a hundred days, and
 *  is made anew after every tick. */
let memo: { sign: string; days: Map<string, { free: Span[]; holds: number }> } = { sign: '', days: new Map() };
function freeDays(w: World) {
  const { win, winOff, offDays, flip, len } = w.me;
  const sign = JSON.stringify([
    [win, winOff, offDays, flip, len],
    w.busy,
    w.dated.map((e) => [e.k, e.d, e.a, e.b, e.st, e.to]),
    [...w.days.values()].filter((x) => x.busy?.length).map((x) => [x.d, x.busy]),
  ]);
  if (memo.sign !== sign) memo = { sign, days: new Map() };
  const { days } = memo;
  return (d: string) => {
    let x = days.get(d);
    if (!x) {
      const free = freeSpans(w, d);
      days.set(d, (x = { free, holds: holds(free, len) }));
    }
    return x;
  };
}
/** "22:00-01:00 Party" on one day. What starts after midnight still belongs to the evening before. */
function readBusy(x: string, flip: string) {
  const m = x.match(/^(\d\d:\d\d)-(\d\d:\d\d) ?(.*)$/);
  if (!m) return null;
  let a = mins(m[1]),
    b = mins(m[2]);
  if (b < a) b += 1440;
  if (a < mins(flip) && b <= mins(flip)) [a, b] = [a + 1440, b + 1440];
  return { a, b, n: m[3] || 'Busy' };
}
const hoursOf = (e: Dated): Span =>
  !e.a
    ? COLLEGE
    : [
        mins(e.a),
        e.b ? (mins(e.b) <= mins(e.a) ? mins(e.b) + 1440 : mins(e.b)) : mins(e.a) + (e.k === 'exam' ? 180 : 60),
      ];
/** Days without classes: the usual ones, and every day of a vacation. */
const isOffDay = (w: World, d: string) => w.me.offDays.includes(weekday(d)) || onBreak(w, d);
export const onBreak = (w: World, d: string) => w.dated.some((e) => e.k === 'break' && e.d <= d && (e.b || e.d) >= d);
/** Everything that takes time on a day, by name: what repeats, what was said for that day alone, and dates with an hour. */
export function takenOn(w: World, d: string): { n: string; a: number; b: number }[] {
  const own = (w.days.get(d)?.busy || []).map((x) => readBusy(x, w.me.flip)).filter((x) => !!x);
  const dated = w.dated
    .filter((e) => e.d === d && e.st !== 'skip' && e.a && e.k !== 'break')
    .map((e) => ({ n: e.n, a: hoursOf(e)[0], b: hoursOf(e)[1] }));
  return [...busyOn(w, d), ...own, ...dated].map(({ n, a, b }) => ({ n, a, b }));
}
/** What a rule may ask about a day. */
export const dayFacts = (w: World, d: string, today: string): DayFacts => ({
  d,
  today,
  off: isOffDay(w, d),
  exam: w.dated.some((e) => e.k === 'exam' && e.st !== 'skip' && (e.d === d || (!!e.to && e.d <= d && e.to >= d))),
});
const busyOn = (w: World, d: string) =>
  w.busy
    .filter(
      (x: Busy) =>
        x.days.includes(weekday(d)) &&
        (!x.from || x.from <= d) &&
        (!x.until || x.until >= d) &&
        !(x.t === 'class' && onBreak(w, d)),
    )
    .map((x) => ({
      key: x.id,
      n: x.n,
      a: mins(x.a),
      b: mins(x.b) <= mins(x.a) ? mins(x.b) + 1440 : mins(x.b),
      t: x.t,
    }));

/** How many sessions really fit: ten minutes between them, half an hour after every third. */
function holds(spans: Span[], len: number) {
  let n = 0;
  for (const [a, b] of spans) for (let t = up5(a); t + len <= b; t += len + (n % 3 === 0 ? 30 : 10)) n++;
  return n;
}
/** How many sessions a day should hold: the hours the student chose, as far as the free time holds them. */
export function capacity(w: World, d: string, free: Span[], fits = holds(free, w.me.len)) {
  const asked = askedOn(w, d);
  return free.some(([a, b]) => b - a >= 20) ? Math.min(asked, Math.max(1, fits)) : 0;
}
const askedMin = (w: World, d: string) => (isOffDay(w, d) ? w.me.capOff : w.me.cap);
const askedOn = (w: World, d: string) => Math.max(1, Math.round(askedMin(w, d) / w.me.len));

/** Whole days in a row, just before today, on which something was planned and nothing was done. */
export function missedDays(w: World, today: string) {
  let n = 0;
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today, -i),
      day = w.days.get(d);
    if (d < w.me.made || w.did.some((x) => x.d === d) || day?.off) break;
    if (day && !day.pl?.length) continue;
    n++;
  }
  return n;
}

/** How many of today's sessions were put off. Their places stay empty: "Not today" never brings new work. */
export function putOff(keys: string[]) {
  const packed = new Set(
    keys
      .filter((k) => k.startsWith('rec:') && k.includes('+'))
      .flatMap((k) =>
        k
          .slice(4)
          .split('+')
          .map((id) => 'rec:' + id),
      ),
  );
  return keys.filter((k) => !packed.has(k)).length;
}
/** Minutes already spent today on a session that was stopped before its end. */
export const spentOn = (day: { sp?: string[] | null } | undefined, key: string) =>
  Number((day?.sp || []).find((x) => x.startsWith(key + '|'))?.slice(key.length + 1)) || 0;
/**
 * Minutes of stopped work that is still open: kept on this day, or on an earlier day of the same open session. The figures
 * add up from one sitting to the next, so the largest one is the whole; work finished since then has its own record.
 */
export function openSpent(w: Pick<World, 'days' | 'did'>, d: string, key: string): number {
  let best = 0;
  for (const day of w.days.values())
    if (day.d <= d && gap(day.d, d) <= 14) {
      const m = spentOn(day, key);
      if (m > best && !w.did.some((x) => x.key === key && x.d >= day.d)) best = m;
    }
  return best;
}

/** What a study session really takes this student: the middle of the last eight, once there are four. Never shorter than chosen. */
export function paceOf(w: World, today: string) {
  const l = w.did
    .filter((x) => x.t === 'learn' && x.pm && x.d < today) // not today's own, or the day would change while it runs

    .slice(-8)
    .map((x) => x.m / x.pm!)
    .sort((a, b) => a - b);
  const r = l.length < 4 ? 1 : clamp(l[l.length >> 1], 1, 1.5);
  return r < 1.12 ? w.me.len : Math.round((w.me.len * r) / 5) * 5;
}

// ── the sentences that give the reason ───────────────────────────────────
const nth = (n: number, one: string, many = one + 's') => `${n}\u00a0${n === 1 ? one : many}`;
/** "in 3 days", "tomorrow" */
const until = (d: string, on: string) => {
  const n = gap(d, on);
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in\u00a0${n}\u00a0days`;
};
/** "yesterday", "on Friday", "on 12 Jan" */
const onDay = (on: string, d: string) => {
  const n = gap(d, on);
  return Math.abs(n) <= 1
    ? near(on, d)
    : `on ${n > 1 && n < 7 ? dayName(on) : `${toDate(on).getDate()}\u00a0${monthShort(on)}`}`;
};
const weekdays = (l: number[]) => {
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    x = [...l].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((n) => names[n]);
  if (x.length === 7) return 'every day';
  return `every ${x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}` : x[0]}`;
};

interface SimTopic {
  t: Topic;
  left: number;
  d: string | null;
  r: number;
  rn: string | null;
  at: string | null;
}
interface SimTask {
  t: Task;
  left: number;
  /** some of it is placed or done already: what needs it may follow */
  began?: boolean;
  /** minutes placed after its date */
  late: number;
}
type New = Omit<Row, 'type' | 'a' | 'b'> & { m: number; before?: number; at?: number | null };

/** `horizon` asks for more days than the usual two weeks or the last exam. 0 or more. With -1 only today is worked out. */
export function makePlan(w: World, now: Now, problems: Problem[] = [], horizon = 0): Plan {
  const { me } = w,
    today = now.today,
    LEN = me.len,
    PACE = paceOf(w, today);
  const cost = (m: number) => Math.max(0.3, m / LEN);
  const subs = new Map<string, Subject>(w.subs.filter((s) => !s.off).map((s) => [s.id, s]));
  const subName = (s?: string | null) => (s && subs.get(s)?.n) || '';
  const credit = w.subs.length ? w.subs.reduce((n, s) => n + (s.cr || 3), 0) / w.subs.length : 3;
  /** Every exam that is still ahead. Today's counts until its end. */
  const ahead = w.dated
    .filter((e) => e.k === 'exam' && e.st !== 'skip' && (e.d > today || (e.d === today && hoursOf(e)[1] > now.minute)))
    .sort((a, b) => (a.d + a.id).localeCompare(b.d + b.id));
  /** ... and those the plan still works for: the student hasn't said "Ready". */
  const exams = ahead.filter((e) => !isReady(e));
  const lastExam = ahead.length ? ahead[ahead.length - 1].d : today;
  const far = clamp(Math.max(13, horizon, gap(today, lastExam)), 13, 150),
    days = horizon < 0 ? 0 : far;
  /** The next exam of a subject after this day. On its own day there is nothing left to plan for it, but a short look. */
  const examOf = (s: string, d: string) => exams.find((e) => e.s === s && e.d > d) || null;
  /** The day after which a subject is over: its last exam that covers everything, if no other follows. */
  const lastOf = new Map<string, string>();
  for (const e of w.dated)
    if (e.k === 'exam' && e.s && e.st !== 'skip' && (lastOf.get(e.s) || '') < e.d) lastOf.set(e.s, e.d);
  const over = new Map<string, string>();
  for (const e of w.dated)
    if (e.k === 'exam' && e.s && e.st !== 'skip' && lastOf.get(e.s) === e.d && !isPart(e) && !e.cov && !e.cf)
      over.set(e.s, e.d);
  const ended = (s: string, d: string) => (over.get(s) || '9') <= d;
  const pinnedDone = new Set<SimTopic | SimTask>();

  // what the walk remembers
  const topics: SimTopic[] = w.tops
    .filter((t) => subs.has(t.s))
    .map((t) => ({
      t,
      left: t.d ? 0 : Math.max(1, (t.m || 1) - (t.x || 0)),
      d: t.d || null,
      r: t.r || 0,
      rn: t.rn || null,
      at: null,
    }));
  const topic = new Map(topics.map((x) => [x.t.id, x])),
    setTopics = topics.filter((x) => x.t.pd || x.t.rl?.length);
  const bySub = new Map<string, SimTopic[]>();
  for (const x of topics) {
    const l = bySub.get(x.t.s);
    if (l) l.push(x);
    else bySub.set(x.t.s, [x]);
  }
  const scopes = new Map<string, { part: SimTopic[]; scope: Fit['scope'] }>();
  for (const e of ahead)
    if (e.s && bySub.has(e.s)) {
      const x = scopeOf(
        e,
        bySub.get(e.s)!.map((y) => y.t),
      );
      scopes.set(e.id, { part: x.tops.map((t) => topic.get(t.id)!), scope: x.scope });
    }
  const partOf = (e: Dated) => scopes.get(e.id)?.part || [];
  const rev = (e: Dated) => Math.max(e.rv || 1, 1);
  const known = (l: SimTopic[], d = '') => l.filter((x) => x.left <= 0 && x.at !== d);
  const rounds = (n: number) => Math.ceil(n / 3);
  /** The three topics of one revision session, those recalled least first. Only what has been learnt can be revised. */
  const revisionSet = (part: SimTopic[], had: number, d: string) => {
    const l = known(part, d), // not what is learnt on that same day
      total = Math.max(1, rounds(l.length)),
      k = had % total,
      weak = [...l].sort((a, b) => a.r - b.r || a.t.o - b.t.o);
    return [0, 1, 2].map((j) => weak[(k + j * total) % weak.length]).filter((x, j, a) => x && a.indexOf(x) === j);
  };
  const revisionName = (set: SimTopic[]) =>
    `Revise ${set[0].t.n}${set.length > 1 ? ` and\u00a0${set.length - 1}\u00a0more` : ''}`;
  const touched = new Map<string, string>();
  // a course at the student's own pace gets so many sessions a week and no more: "subject|Monday" and its count
  const paced = new Map<string, number>(),
    weekOf = (s: string, x: string) => `${s}|${addDays(x, -((weekday(x) + 6) % 7))}`,
    addPace = (s: string, x: string, n = 1) => paced.set(weekOf(s, x), (paced.get(weekOf(s, x)) || 0) + n);
  for (const x of w.did) if (x.t === 'learn' && x.s) addPace(x.s, x.d);
  for (const x of w.did)
    for (const s of x.t === 'recall'
      ? x.key
          .slice(4)
          .split('+')
          .map((id) => topic.get(id)?.t.s)
      : [x.s])
      if (s && (touched.get(s) || '') < x.d) touched.set(s, x.d);
  const tasks: SimTask[] = w.tasks
    .filter((t) => !t.d && !t.rep?.length)
    .map((t) => ({ t, left: Math.max(5, t.m - (t.x || 0)), late: 0, began: (t.x || 0) > 0 }));
  // work that comes in order: what a task needs first is placed first (Lesson 25)
  const needs = needsOf(w.tasks),
    simOf = new Map(tasks.map((x) => [x.t.id, x]));
  const waitsFor = (x: SimTask) =>
    [...(needs.get(x.t.id) || [])].some((id) => {
      const pre = simOf.get(id);
      return !!pre && !pre.began && pre.left > 0;
    });
  const revised = new Map<string, number>();
  for (const x of w.did)
    if (x.t === 'revise') {
      const id = x.key.split(':')[1];
      revised.set(id, (revised.get(id) || 0) + 1);
    }
  const papers = new Set(w.did.filter((x) => x.t === 'paper').map((x) => x.key.split(':')[1]));
  const again = [...w.probs.values()]
    .filter((p) => p.nx)
    .sort((a, b) => (a.nx! + a.id).localeCompare(b.nx! + b.id))
    .map((p) => ({ p, nx: p.nx as string | null }));
  let nextProblem = 0;

  // ── what the coming days can hold ──
  const freeDay = freeDays(w);
  const spansOf: Span[][] = [],
    holdsOf: number[] = [];
  for (let i = 0; i <= far; i++) {
    const d = addDays(today, i),
      day = w.days.get(d);
    const x = freeDay(d);
    spansOf.push(x.free);
    const n = day?.off ? 0 : capacity(w, d, x.free, x.holds);
    holdsOf.push(day?.lite ? Math.min(n, 1) : n);
  }
  const missed = missedDays(w, today);
  const soon = exams.some((e) => gap(today, e.d) <= 7);
  /** After two missed days or more, the first days back are lighter. */
  const lighter = (i: number, n: number) =>
    i === 0 && missed >= 7 ? Math.min(n, 1) : i === 0 || (missed >= 7 && i <= 3) ? Math.ceil(n / 2) : n;
  /** places taken by what repeats every week and by what the student fixed to a day */
  const habits = w.tasks.filter((t) => t.rep?.length),
    fixed = new Map<string, number>();
  for (const { t } of tasks) if (t.pd) fixed.set(t.pd, (fixed.get(t.pd) || 0) + cost(Math.min(t.m, LEN * 1.4)));
  const taken = (d: string) => habits.reduce((n, t) => n + (repeats(t, d) ? cost(t.m) : 0), fixed.get(d) || 0);
  /** Whole sessions only: what is left beside them can't hold a topic. */
  const whole = (room: number) => Math.max(0, Math.floor((room * LEN) / PACE + 0.5)) * (PACE / LEN);
  const sumFree = (reduce: boolean) => {
    const l = [0];
    for (let i = 0; i <= far; i++) {
      const room = (reduce ? lighter(i, holdsOf[i]) : holdsOf[i]) - taken(addDays(today, i));
      l.push(l[i] + whole(room));
    }
    return l;
  };
  /** For each exam, nearest first: the places before it, less the work it and all earlier ones still need.
   *  The locked days of an earlier exam are lost to a later one, even when little is left to do for the earlier.
   *  `rest` also counts one round of revision and a paper. */
  /** The exams after a day, each with the topics that no earlier one of them covers. Worked out once for each stretch between exams. */
  const aheadOf = new Map<string, { e: Dated; end: number; own: SimTopic[]; round: number; paper: number }[]>();
  const examsAfter = (d: string) => {
    const list = exams.filter((e) => e.d > d && scopes.has(e.id)),
      key = list[0]?.id || '';
    let l = aheadOf.get(key);
    if (!l) {
      const seen = new Set<SimTopic>();
      l = list.map((e) => ({
        e,
        end: Math.min(far, gap(today, e.d)),
        own: partOf(e).filter((x) => !seen.has(x) && !!seen.add(x)),
        round: rounds(partOf(e).length),
        paper: isPart(e) ? 0 : 2,
      }));
      aheadOf.set(key, l);
    }
    return l;
  };
  const pressure = (d: string, free: number[], roomToday: number) => {
    const i = gap(today, d),
      lost: boolean[] = [],
      list = examsAfter(d);
    let before = 0,
      round = 0;
    return list.map(({ e, end, own, round: once, paper }, n) => {
      let need = 0,
        work = 0,
        locked = 0;
      for (const x of own) need += Math.max(0, x.left);
      need *= PACE / LEN;
      for (const x of tasks) if (x.left > 0 && x.t.due && x.t.due <= e.d) work += cost(x.left);
      const more = Math.max(0, once - (revised.get(e.id) || 0)) + (papers.has(e.id) ? 0 : paper);
      const places = roomToday + free[end] - free[Math.min(end, i + 1)];
      const slack = places - before - need - work,
        rest = slack - round - more;
      // what this exam takes from the later ones
      const next = list.slice(n + 1).find((x) => x.end > end)?.end ?? Infinity;
      for (let j = Math.max(i, end - me.focus); j < end; j++)
        if (!lost[j] && next - j > me.focus) {
          lost[j] = true;
          locked += j === i ? roomToday : free[j + 1] - free[j];
        }
      before += Math.max(need, locked);
      round += Math.max(0, more - Math.max(0, locked - need));
      return { e, need, slack, rest };
    });
  };
  let free = sumFree(false);
  let reduced = false;
  if (missed >= 2 && !soon) {
    // coming back gently is right only while the exams can afford it
    const light = sumFree(true),
      full = pressure(today, free, free[1]);
    if (
      pressure(today, light, light[1]).every((x, i) => x.slack >= 1.5 || (full[i].slack < 0 && gap(today, x.e.d) > 21))
    )
      [reduced, free] = [true, light];
  }
  let codeWaits: Dated | null = null;
  const spareAt: number[] = [];
  const out: DayPlan[] = [];
  const locks = locksOf(w, today);
  const waits: string[] = [];

  for (let i = 0; i <= days; i++) {
    const d = addDays(today, i),
      day = w.days.get(d),
      isToday = i === 0;
    const did = isToday ? w.did.filter((x) => x.d === d) : [];
    const cant = new Set(isToday ? w.cant.filter((x) => x.d === d).map((x) => x.key) : []);
    const rows: Row[] = [];
    for (const x of busyOn(w, d)) rows.push({ key: 'busy:' + x.key, type: 'busy', a: x.a, b: x.b, n: x.n });
    for (const x of day?.busy || []) {
      const m = readBusy(x, me.flip);
      if (m) rows.push({ key: 'busy:' + x, type: 'busy', ...m });
    }
    for (const e of w.dated)
      if ((e.d === d || (e.k === 'exam' && e.to && e.d < d && e.to >= d)) && e.k !== 'break' && e.st !== 'skip')
        rows.push({
          key: 'fixed:' + e.id,
          type: 'fixed',
          a: e.a ? hoursOf(e)[0] : -1,
          b: e.a ? hoursOf(e)[1] : -1,
          n: e.n,
          s: e.s,
          url: e.url,
          ev: e,
        });
    const examNow = ahead.find((e) => e.d === d) || null;
    const facts = dayFacts(w, d, today);

    // a running session comes first, and the rest of today is planned after it
    let start = isToday ? Math.max(day?.an ?? up5(now.minute), 0) : 0;
    const running =
      isToday && day?.ri && day.ra
        ? { key: day.ri, a: up5(now.minute - (now.ms - day.ra) / 6e4 - 4.9), m: day.rm || LEN }
        : null;
    if (running) start = Math.max(now.minute, running.a + running.m) + 10;
    // a sitting that just ended earns its break too, as a planned one would: the next one doesn't start at once
    // the end of the last work today: a sitting the clock kept, or a session finished with Done
    const ends = [lastSitting(day), ...did.filter((x) => x.m > 0).map((x) => clockOf(x)[1])].filter(
        (x): x is number => x != null && x <= now.minute + 1,
      ),
      sat = isToday && !running && ends.length ? Math.max(...ends) : null;
    if (sat != null && sat <= now.minute + 1 && now.minute - sat < 60)
      start = Math.max(start, up5(sat + gapAfter(me.brk)));
    const spans = isToday ? freeSpans(w, d, start) : spansOf[i];
    const chosen = holdsOf[i];
    let n = reduced ? lighter(i, chosen) : chosen;

    // the last days before an exam: only that exam's work is planned
    const near = exams.filter((e) => scopes.has(e.id) && e.d > d && gap(d, e.d) <= me.focus && me.focus > 0);
    const focus = near[0] || null;
    if (focus && !day?.lite && !day?.off) {
      // one session more than usual, if the work needs it and the day holds it
      const need = near.reduce((k, e) => {
        const part = partOf(e);
        return (
          k +
          part.reduce((m, x) => m + Math.max(0, x.left), 0) +
          Math.max(0, rounds(part.length) - (revised.get(e.id) || 0)) +
          (papers.has(e.id) ? 0 : 2)
        );
      }, 0);
      n = Math.max(
        n,
        Math.min(chosen + 1, Math.floor(askedMin(w, d) / LEN) + 1, freeDay(d).holds, Math.ceil(need / gap(d, focus.d))),
      );
    }
    const off = !!day?.off;
    if (off) n = 0;

    const picked: Row[] = [];
    const before = new Map<Row, number>(),
      hour = new Map<Row, number>();
    const count = new Map<string, number>();
    for (const x of did) if (x.s) count.set(x.s, (count.get(x.s) || 0) + 1);
    let lastRef = did.filter((x) => x.t === 'learn').pop()?.key || '';
    const used = new Set(did.map((x) => x.key));
    const doneKinds = new Set(did.map((x) => x.t));
    const runRow = running ? take(running.key, running.m) : null;
    /** places left today */
    let room =
      n - did.reduce((k, x) => k + cost(planned(x)), 0) - (running ? cost(plannedRun(running.key, running.m)) : 0);
    const has = (k = 0) => room >= k + 0.5;
    /** Whatever the rules ask for, a day never holds more than one session beyond the chosen hours, unless the student wants it. */
    let most = day?.lite ? 1 : askedMin(w, d) / LEN + 1,
      asking = false;
    most -= did.reduce((k, x) => k + cost(planned(x)), 0) + (running ? cost(plannedRun(running.key, running.m)) : 0);
    const tooMuch = (m: number, cause: Cause = 'exam') =>
      !asking && !['pin', 'time', 'repeat', 'rule'].includes(cause) && cost(m) > most + 0.01;
    // the student's own rules: a day an item is kept off, and an hour before which nothing of it starts
    const bars = (x: Topic | Task) => !!barredBy(x, facts);
    const tooLate = (x: Topic | Task, m: number) => {
      const from = earliest(x, me.flip);
      return !!from && !spans.some(([a, b]) => b - Math.max(up5(a), from) >= Math.max(10, Math.min(m, m * 0.6)));
    };
    const no = (x: Topic | Task, m: number) => bars(x) || tooLate(x, m);
    const put = (r: New) => {
      const { m, before: limit, at, ...x } = r,
        row: Row = { ...x, type: 'session', a: 0, b: m };
      picked.push(row);
      if (limit != null) before.set(row, limit);
      if (at != null) hour.set(row, at);
      room -= cost(m);
      if (!asking && !['pin', 'time', 'repeat', 'rule'].includes(r.cause!)) most -= cost(m);
      if (r.s) {
        count.set(r.s, (count.get(r.s) || 0) + 1);
        touched.set(r.s, d);
      }
      if (r.kind === 'learn') lastRef = r.key;
    };
    const blocked = (key: string) => used.has(key) || picked.some((r) => r.key === key);
    const roomNow = () => (off ? 0 : whole(isToday ? Math.min(room, holds(spans, LEN)) : room));
    /** The nearest exam for which every place counts from now on, and how the others stand. */
    const look = () => {
      const l = pressure(d, free, roomNow());
      return {
        l,
        tight: l.find((x) => x.need > 0 && x.slack < 1.5) || null,
        rest: Math.min(...l.map((x) => x.rest), 99),
      };
    };

    // 1. what the student fixed: repeating tasks, and topics and tasks set to this day
    const teach = (x: SimTopic, why: string, cause: Cause, by: string | null, at: number | null = null) => {
      const s = x.t.s,
        part = (x.t.m || 1) - x.left,
        key = `top:${x.t.id}#${part}`;
      if (blocked(key) || tooMuch(PACE, cause) || no(x.t, PACE)) return false;
      put({
        key,
        n: partName(x.t, part),
        how: HOW.learn,
        why,
        cause,
        by,
        kind: 'learn',
        s,
        ref: [x.t.id],
        m: PACE,
        at,
      });
      addPace(s, d);
      x.left--;
      if (!x.left) {
        x.d = d;
        x.at = d;
        x.r = 0;
        const e = examOf(s, d);
        x.rn = addDays(d, recallGap(0, e ? gap(d, e.d) : null));
      }
      return true;
    };
    /** A rule that wants this very day: it was asked for, or it is the last day before the one it must be done ahead of. */
    const ruleDay = (x: Topic | Task, day: string) => {
      if (!x.rl?.length) return '';
      if (ruleOf(x, 'on')?.v === day) return 'You asked for it on this day.';
      const by = ruleOf(x, 'before')?.v;
      return by && addDays(day, 1) === by ? `You asked for it before ${onDay(by, day).replace(/^on /, '')}.` : '';
    };
    const setFor = (pd: string, pt?: string | null, gone = false, at: number | null = null) =>
      gone
        ? `You set it for ${clock(late(pt!))}, and that time has gone by.`
        : pd < d
          ? `You planned it for ${onDay(pd, d).replace(/^on /, '')}, and it is still open.${at != null ? ` It keeps its hour, ${clock(at)}, and goes before what you planned after it.` : ''}`
          : pt
            ? `You set it for ${clock(late(pt))}.`
            : `You planned it for ${isToday ? 'today' : onDay(pd, today).replace(/^on /, '')}.`;
    /** An hour that has gone by on the same day no longer holds a task: it gets the next free place.
     *  Planned for a day that has gone by and still open: it keeps its hour on the next day, because that hour is
     *  when the student said they are free. Without it, it waits for a gap that may not come for days, and work
     *  planned after it overtakes it (a "first half" behind its "second half"). */
    const hourOf = (x: { pd?: string | null; pt?: string | null }, m: number) =>
      x.pt && x.pd && x.pd <= d && !past(x.pt, m) ? late(x.pt) : null;
    const past = (t: string, m: number) => isToday && late(t) + m <= Math.max(start, now.minute);
    const late = (t: string) => (mins(t) < mins(me.flip) ? mins(t) + 1440 : mins(t));
    for (const t of habits)
      if (repeats(t, d) && !off && !no(t, t.m)) {
        const key = `task:${t.id}:${d}`,
          gone = !!t.pt && past(t.pt, t.m); // the same promise as hourOf: it moves on, and is at its hour again next time
        if (!blocked(key))
          put({
            key,
            n: t.n,
            how: t.note || '',
            why: `You do this ${weekdays(t.rep!)}.${gone ? ` ${clock(late(t.pt!))} has gone by, so it takes the next free place.` : ''}`,
            cause: 'repeat',
            kind: 'task',
            s: t.s,
            ref: [t.id],
            url: t.url,
            m: t.m,
            at: t.pt && !gone ? late(t.pt) : null,
          });
      }
    if (!off)
      for (const x of setTopics) {
        const asked = ruleDay(x.t, d);
        if (asked && x.left > 0 && x.at == null) teach(x, asked, 'rule', d);
        else if (
          x.t.pd &&
          x.t.pd <= d &&
          x.left > 0 &&
          !did.some((y) => y.key.startsWith(`top:${x.t.id}#`)) &&
          running?.key.split('#')[0] !== 'top:' + x.t.id
        )
          if (x.at == null && !pinnedDone.has(x)) {
            const at = hourOf(x.t, PACE);
            if (
              teach(
                x,
                setFor(x.t.pd, x.t.pt, at == null && !!x.t.pt && x.t.pd === d, at),
                at == null ? 'pin' : 'time',
                x.t.pd,
                at,
              )
            )
              pinnedDone.add(x);
          }
      }
    const doTask = (x: SimTask, why: string, cause: Cause, by: string | null, at: number | null = null) => {
      const m = x.left <= LEN * 1.4 ? x.left : LEN,
        done = Math.max(0, Math.round(x.t.m - x.left)),
        key = `task:${x.t.id}:${done}`;
      if (blocked(key) || tooMuch(m, cause) || no(x.t, m) || (waitsFor(x) && !(x.t.due && x.t.due <= d))) return false; // due now: it can't wait
      x.began = true;
      put({
        key,
        n: taskName(x.t, done, LEN),
        how: x.t.note || x.t.steps?.[0] || '',
        why,
        cause,
        by,
        kind: 'task',
        s: x.t.s,
        ref: [x.t.id],
        url: x.t.url,
        m,
        at,
        ...(x.t.due === d && x.t.dt ? { before: late(x.t.dt) } : {}),
      });
      x.left -= m;
      if (x.t.due && x.t.due < d) x.late += m;
      return true;
    };
    const taskDays = (t: Task) => (t.due ? Math.max(0, gap(d, t.due) - 1) : 14);
    // a long task gets a fair share of each day until it is due, not all of the first days
    const ofTask = (id: string) => (key: string) => key.startsWith(`task:${id}:`);
    const taskCount = (id: string) =>
      [...used, ...picked.map((r) => r.key)].filter((k, i, l) => ofTask(id)(k) && l.indexOf(k) === i).length;
    const share = new Map(
      tasks.map((x) => {
        // measured from the morning, so that finishing one session doesn't change the rest of the day
        const spent = did.filter((y) => ofTask(x.t.id)(y.key)).reduce((n, y) => n + y.m, 0);
        const left = isToday ? Math.max(5, x.t.m - (x.t.x || 0)) + spent : x.left;
        return [x.t.id, Math.max(1, Math.ceil(Math.ceil(left / LEN) / Math.max(1, taskDays(x.t))))];
      }),
    );
    // 2. tasks that can't wait any longer
    if (!off)
      for (const x of [...tasks].sort(
        (a, b) =>
          (a.t.due || '9').localeCompare(b.t.due || '9') ||
          (a.t.pd || '9').localeCompare(b.t.pd || '9') ||
          a.t.id.localeCompare(b.t.id),
      )) {
        const t = x.t;
        if (x.left <= 0 || (t.from && t.from > d && !(t.pd && t.pd <= d)) || (t.pd && t.pd > d)) continue;
        const asked = ruleDay(t, d);
        if (asked) {
          for (let k = 0; x.left > 0 && k < 6; k++) if (!doTask(x, asked, 'rule', d)) break;
          continue;
        }
        if (t.pd && !pinnedDone.has(x)) {
          // the whole of it on the chosen day, as far as the day holds it
          const at = hourOf(t, x.left);
          pinnedDone.add(x);
          doTask(x, setFor(t.pd, t.pt, at == null && !!t.pt && t.pd === d, at), at == null ? 'pin' : 'time', t.pd, at);
          for (let k = 1; x.left > 0 && k < 6 && (has() || k < 2); k++)
            if (!doTask(x, setFor(t.pd), 'pin', t.pd)) break;
        }
        if (!t.due) continue;
        const R = Math.ceil(x.left / LEN),
          D = taskDays(t),
          over = t.due < d,
          // a week later it is ordinary work again; a target the student set for themselves never jumps the queue
          fresh = over && !t.own && gap(t.due, d) <= 7,
          // two dates close together: the nearer one goes first
          exam = focus || look().tight?.e || null,
          behind = !!exam && exam.d <= t.due,
          lock = me.focus > 0 && !over && !behind && gap(d, t.due) <= me.focus && isBig(t, LEN) && !isReady(t),
          urgent = !over && !isReady(t) && R >= Math.max(1, D);
        if (!(fresh || lock || urgent)) continue;
        const left = `${long(x.left)} of work left`;
        const due = t.own ? 'Your own target is' : 'It is due';
        const why = over
          ? `It was due ${onDay(t.due, d)}, so it goes first now.`
          : t.due === d
            ? `${due} today, with ${left}.`
            : `${due} ${until(d, t.due)}, with ${left}.`;
        // a long task whose days are only just enough takes its share of each of them: the first day isn't filled with it alone
        const most = over
          ? focus
            ? 1
            : 2
          : behind
            ? 1
            : lock || D <= 1
              ? 8
              : Math.max(0, share.get(t.id)! - taskCount(t.id));
        for (let k = 0; x.left > 0 && k < most; k++)
          if (!(has() || (D <= 1 && room > -0.6)) || !doTask(x, why, over ? 'late' : 'due', t.due)) break;
      }

    const cramming = focus ? near.map((e) => e.s!) : null;
    const phase = (s: string): { e: Dated | null; inRev: boolean } => {
      const e = examOf(s, d);
      return { e, inRev: !!e && gap(d, e.d) <= Math.max(rev(e), cramming?.includes(s) ? me.focus : 0) };
    };

    // 3. one recall pack: up to three topics that are due, from different subjects where possible
    const due = () =>
      topics
        .filter(
          (x) =>
            x.rn &&
            x.rn <= d &&
            x.left <= 0 &&
            (!cramming || cramming.includes(x.t.s)) &&
            !ended(x.t.s, d) &&
            !(phase(x.t.s).inRev && !cramming && known(partOf(phase(x.t.s).e!)).includes(x)) &&
            !(running && used.has(running.key) && running.key.includes(x.t.id)) &&
            !did.some((y) => y.t === 'recall' && y.key.includes(x.t.id)) &&
            !picked.some((r) => r.kind === 'recall' && r.ref!.includes(x.t.id)),
        )
        .sort((a, b) => a.rn!.localeCompare(b.rn!) || a.t.id.localeCompare(b.t.id));
    const recall = () => {
      const l = due(),
        pack: SimTopic[] = [];
      for (const x of l) if (pack.length < 3 && !pack.some((y) => y.t.s === x.t.s)) pack.push(x);
      for (const x of l) if (pack.length < 3 && !pack.includes(x)) pack.push(x);
      return recallOf(pack);
    };
    const recallOf = (pack: SimTopic[]) => {
      if (!pack.length) return false;
      const key = 'rec:' + pack.map((x) => x.t.id).join('+');
      if (blocked(key) || tooMuch(15 * pack.length)) return false;
      const old = pack.reduce((a, x) => (x.rn! < a ? x.rn! : a), d),
        one = pack.length === 1 ? pack[0] : null;
      put({
        key,
        n: one ? `Recall ${one.t.n}` : `Recall ${pack.length} topics`,
        how: HOW.recall,
        why: one
          ? old === d
            ? `You learnt it${one.d ? ` ${onDay(one.d, d)}` : ''}, and its recall is due today.`
            : `Its recall has been due since ${since(old, d)}.`
          : old === d
            ? `These ${pack.length} topics are due for recall today.`
            : `These ${pack.length} topics are due for recall, the first since ${since(old, d)}.`,
        cause: 'recall',
        by: old,
        kind: 'recall',
        s: pack.every((x) => x.t.s === pack[0].t.s) ? pack[0].t.s : null,
        ref: pack.map((x) => x.t.id),
        m: 15 * pack.length,
      });
      for (const x of pack) {
        x.r++;
        const e = examOf(x.t.s, d);
        x.rn = x.r > 3 ? null : addDays(d, recallGap(x.r, e ? gap(d, e.d) : null));
        touched.set(x.t.s, d);
      }
      return true;
    };
    const paper = (e: Dated) => {
      const half = !has(1) || tooMuch(LEN * 2); // a short day holds only half a paper
      if (tooMuch(LEN)) return false;
      put({
        key: `paper:${e.id}`,
        n: `${e.n}: ${half ? 'half a' : 'one'} timed paper`,
        how: HOW.paper,
        why: `${comes(e, d)}. A full paper shows what is still missing.`,
        cause: 'lock',
        by: e.d,
        kind: 'paper',
        s: e.s,
        ref: [],
        m: half ? LEN : LEN * 2,
      });
      papers.add(e.id);
      return true;
    };
    const revise = (e: Dated, at: number, limit?: number) => {
      const set = revisionSet(partOf(e), at, d),
        key = `rev:${e.id}:${at}`,
        near = !!cramming?.includes(e.s!);
      if (!set.length || blocked(key) || tooMuch(e.d === d ? 30 : LEN)) return false;
      put({
        key,
        n: revisionName(set),
        how: HOW.revise,
        why:
          e.d === d
            ? `${your(e)} is today. One short look before you go.`
            : `${comes(e, d)}, and you have learnt ${set.length > 1 ? 'these topics' : 'this topic'}.`,
        cause: e.d === d ? 'today' : near ? 'lock' : 'exam',
        by: e.d,
        kind: 'revise',
        s: e.s,
        ref: set.map((x) => x.t.id),
        m: e.d === d ? Math.min(30, LEN) : LEN,
        ...(limit != null ? { before: limit } : {}),
      });
      revised.set(e.id, (revised.get(e.id) || 0) + 1);
      return true;
    };

    // 4. study: the subject whose remaining work is largest for the days it has left goes first
    /** 0: the usual limits. 1: a second session of a long task may fill what is left. 2: more was asked for, so no limits. */
    const learn = (more: 0 | 1 | 2 = 0) => {
      type C = { score: number; tie: string; go: () => boolean };
      const list: C[] = [];
      const { tight } = look();
      // when every place counts, only the subjects of that exam and of earlier ones are open
      const only = tight ? new Set(exams.filter((e) => e.d > d && e.d <= tight.e.d).map((e) => e.s)) : null;
      for (const [s, all] of bySub) {
        if (cramming && !cramming.includes(s)) continue;
        if (only && !only.has(s) && !cramming) continue;
        if (ended(s, d) || examNow?.s === s) continue;
        const sub = subs.get(s)!,
          { e, inRev } = phase(s);
        if (!e && sub.pw && (paced.get(weekOf(s, d)) || 0) >= sub.pw) continue;
        const can = (l: SimTopic[]) =>
          l.filter(
            (x) =>
              x.left > 0 &&
              !(x.t.pd && x.t.pd > d) &&
              !(cant.has('top:' + x.t.id) && (day?.pl || picked.some((r) => r.ref?.[0] === x.t.id))) &&
              !no(x.t, PACE),
          );
        const part = e ? partOf(e) : all,
          inside = can(part),
          open = inside.length ? inside : can(all),
          ahead = !inside.length;
        // no more than two of one subject a day, unless more was asked for or every place counts
        if (!cramming && !(tight && !ahead) && more < 2 && (count.get(s) || 0) >= 2) continue;
        const D = e ? gap(d, e.d) : 90;
        if (e && inRev) {
          const l = known(part, d),
            total = rounds(l.length),
            had = revised.get(e.id) || 0,
            last = D === 1,
            lost = !!tight && tight.slack < 0, // not everything fits any more
            boost = cramming && e.d === focus!.d ? 100 : cramming ? 20 : 3;
          let at = had;
          while (at < had + 8 && blocked(`rev:${e.id}:${at}`)) at++; // put off, or already in today: take the next three
          const many = picked.filter((r) => r.key.startsWith(`rev:${e.id}:`)).length;
          if (
            last &&
            !papers.has(e.id) &&
            !blocked(`paper:${e.id}`) &&
            l.length * 2 >= part.length &&
            (!inside.length || lost) &&
            !isPart(e)
          )
            list.push({ score: boost + 9, tie: e.d + s, go: () => paper(e) });
          else if (
            total &&
            many < total &&
            (had < total || ((last || cramming) && !inside.length)) &&
            // topics that were never opened come before revision, but on the last day of a plan that doesn't fit
            (!inside.length || (last && lost) || (!tight && many < 1)) &&
            !(last && had >= total + 2 && !cramming)
          )
            list.push({
              score: boost + (total - had) / Math.max(1, D) + (last && lost ? 5 : 0),
              tie: e.d + s,
              go: () => revise(e, at),
            });
          if (ahead && (had < total || focus)) continue; // topics beyond this exam wait until everything in it has been revised once
        }
        const next = open.find((x) => 'top:' + x.t.id !== lastRef.split('#')[0]) || open[0];
        if (!next) continue;
        const C = clamp((sub.cr || 3) / credit, 0.5, 1.5),
          F = 0.8 + 0.2 * ((sub.hard || 2) - 1),
          quiet = touched.get(s) ? gap(touched.get(s)!, d) : null,
          G = 0.1 * Math.min(7, quiet ?? 7);
        const R = open.reduce((m, x) => m + x.left, 0),
          span = e && !ahead ? Math.max(1, D - rev(e)) : 90;
        const key = `top:${next.t.id}#${(next.t.m || 1) - next.left}`;
        if (blocked(key)) continue;
        const exam = e && !ahead ? e : null,
          topicsLeft = `${nth(inside.length, 'topic')} still to learn`,
          after = all[all.indexOf(next) + 1];
        // the sentence is only written for the one that is chosen
        const why = () =>
          exam
            ? cramming
              ? `${comes(exam, d)}, and this topic is still open.`
              : tight
                ? `${comes(exam, d)} with ${topicsLeft}, so every session counts.`
                : `${comes(exam, d)}, with ${topicsLeft}.`
            : quiet != null && quiet >= 5
              ? `You haven't opened ${sub.n} for ${nth(quiet, 'day')}.`
              : after
                ? `It is next in ${sub.n}, before ${after.t.n}.`
                : `It is the last open topic in ${sub.n}.`;
        list.push({
          score: (ruleOf(next.t, 'before') ? 5 : 0) + (cramming ? 10 : 0) + (inRev && !ahead ? 3 : 0) - (tight && ahead ? 5 : 0) + (R / span) * C * F + G,
          tie: (e?.d || '9') + s,
          go: () => teach(next, why(), exam ? (cramming ? 'lock' : tight ? 'tight' : 'exam') : 'next', exam?.d || null),
        });
      }
      for (const x of tasks)
        if (
          x.left > 0 &&
          !(x.t.pd && x.t.pd > d) &&
          (!x.t.from || x.t.from <= d) &&
          !cramming &&
          !(only && !(x.t.due && x.t.due <= tight!.e.d))
        ) {
          if (more < 2 && taskCount(x.t.id) >= Math.max(more ? 2 : 1, share.get(x.t.id)!)) continue;
          const D = Math.max(1, taskDays(x.t)),
            why = () =>
              !x.t.due
                ? 'It has no date, so it takes a free place.'
                : x.t.due < d
                  ? `It was due ${onDay(x.t.due, d)} and is still open.`
                  : `It is due ${onDay(x.t.due, d)}, so ${x.t.m > LEN * 1.4 ? 'one part' : 'it'} is done early.`;
          list.push({
            score: Math.ceil(x.left / LEN) / D + 0.3 + (ruleOf(x.t, 'before') ? 5 : 0),
            tie: (x.t.due || '9') + x.t.id,
            go: () => doTask(x, why(), 'part', x.t.due || null),
          });
        }
      list.sort((a, b) => b.score - a.score || a.tie.localeCompare(b.tie));
      return list.some((x) => x.go());
    };

    // 5. coding practice: one problem a day, an old one first when it is due
    const turn = gap(me.made, d);
    const codeOff = me.practice === 'off' || !!focus || (typeof me.nocode === 'string' && d < me.nocode);
    /** Exams come first: coding waits when topics would be left out because of it. Where they don't fit anyway, it goes on every third day until three weeks before. */
    const codeOn = (() => {
      if (codeOff || off) return false;
      const x = look().l.find((y) => y.rest < 0.5);
      if (!x) return true;
      const wait = x.slack >= 0 || gap(d, x.e.d) <= 21;
      if (wait && isToday) codeWaits = x.e;
      return !wait && turn % 3 === 0;
    })();
    const code = (kept = false) => {
      if (tooMuch(LEN) || !(codeOn || (kept && !codeOff)) || doneKinds.has('code') || doneKinds.has('again'))
        return false;
      const old = again.find((x) => x.nx && x.nx <= d);
      if (old) {
        put({
          key: 'again:' + old.p.id,
          n: `Solve again: ${old.p.n2 || old.p.id}`,
          how: HOW.again,
          why: `You solved it ${old.p.st === 'help' ? 'with help' : 'alone'} ${onDay(old.p.d, d)}. ${old.nx === d ? 'Today' : 'Now'} you see whether it stayed.`,
          cause: 'again',
          by: old.nx,
          kind: 'again',
          ref: [old.p.id],
          url: (old.p.url as string) || null,
          m: 25,
        });
        old.nx = null;
        return true;
      }
      const p = problems[nextProblem];
      if (!p) return false;
      put({
        key: 'code:' + p.key,
        n: p.n,
        how: HOW.code,
        why: 'It is the next problem on your practice list.',
        cause: 'problem',
        kind: 'code',
        ref: [p.key],
        url: p.url,
        m: Math.min(practiceMinutes(me), p.m || LEN), // the problem's own minutes, as Practice says, within the day's practice time
      });
      nextProblem++;
      return true;
    };

    if (!off) {
      const total = Math.round(did.length + (running ? 1 : 0) + picked.length + Math.max(0, room));
      const hadRecall = doneKinds.has('recall'),
        hadCode = doneKinds.has('code') || doneKinds.has('again');
      const pressed = look();
      // recalls hold back only while every place is needed, and still fits, for topics that were never opened
      const recallOn = !pressed.tight || (pressed.tight.slack < 0 && turn % 3 === 0);
      // the morning of an exam: one short look, if there is time before it
      if (examNow && !isReady(examNow) && has() && !doneKinds.has('revise') && scopes.has(examNow.id)) {
        const end = hoursOf(examNow)[0] - (examNow.a ? 60 : 0);
        if (spans.some(([a, b]) => Math.min(b, end) - up5(a) >= 20)) revise(examNow, revised.get(examNow.id) || 0, end);
      }
      if (isToday && day?.pl) {
        keepMorning(day.pl);
        // a place that was left empty in the morning stays empty: only what fell out, or longer hours, make room
        if (day.pn && day.pa)
          room -= Math.max(
            0,
            day.pn - day.pa.reduce((k, x) => k + cost(Number(x.split('|')[2]) - Number(x.split('|')[1])), 0),
          );
      }
      /** Is this the session that "Not today" was said about? */
      const isPut = (r: Row, key: string) =>
        r.kind === 'learn'
          ? key === 'top:' + r.ref![0]
          : r.kind === 'code' || r.kind === 'again'
            ? key === 'code'
            : key === r.key || (r.kind === 'recall' && r.ref!.some((id) => key === 'rec:' + id));
      // what was put off and has already left the list counts as if it were there, and its place is filled with nothing new
      const gone0 = day?.pl ? putOff([...cant].filter((key) => !picked.some((r) => isPut(r, key)))) : 0;
      if (cant.size && day?.pl && n <= (day.pn || n)) room = 0;
      /** more recalls are overdue than one pack holds */
      const waiting = () => topics.some((x) => x.rn && x.rn < d) && due().filter((x) => x.rn! < d).length > 3;
      const kinds = (k: Kind[]) => picked.some((r) => k.includes(r.kind!));
      const noCode = () => hadCode || kinds(['code', 'again']),
        noRecall = () => hadRecall || kinds(['recall']);
      if (total >= 4) {
        // a full day: one recall, study, one problem. A second recall when many are waiting
        if (has() && !noRecall() && recallOn) recall();
        if (has(2) && recallOn && waiting()) recall();
        const keep = codeOn && !noCode() ? 1 : 0;
        while (has(keep) && learn());
        if (has() && !noCode()) code();
      } else if (total >= 2) {
        // two or three sessions: study first, and one place shared by recall and coding on alternate days
        const late = waiting(); // many are waiting: recall takes the place more often
        if (
          !noRecall() &&
          !noCode() &&
          has() &&
          (has(1) || doneKinds.has('learn') || doneKinds.has('revise') || kinds(['learn', 'revise', 'task']))
        ) {
          if (recallOn && (turn % 2 === 0 || late)) {
            if (!recall()) code();
          } else if (!code() && recallOn) recall();
        }
      } else if (total === 1 && has()) {
        // study, recall, study, coding
        if (turn % 4 === 1 && recallOn) recall();
        else if (turn % 4 === 3) code();
      }
      while (has() && learn(1));
      if (has() && !noCode()) code();
      if (has() && !noRecall()) recall();
      // one more session was asked for: a place beyond the usual ones
      while (isToday && day?.mo && did.length + (running ? 1 : 0) + picked.length + gone0 < day.mo) {
        const at = picked.length;
        asking = true;
        if (!learn(2) && !(!noRecall() && recall()) && !(!noCode() && code())) break;
        for (const r of picked.slice(at)) r.why = `You asked for one more. ${r.why}`;
      }
      // "Not today": the day is planned as before and only that session goes, so its place stays empty
      if (cant.size) {
        const skipped = putOff([...cant]);
        const gone = picked.filter((r) => [...cant].some((key) => isPut(r, key)));
        for (let k = picked.length - 1; k >= 0 && gone.length < skipped && !day?.pl; k--)
          if (!gone.includes(picked[k]) && picked[k].kind !== 'task') gone.push(picked[k]);
        for (const r of gone) {
          giveBack(r);
          picked.splice(picked.indexOf(r), 1);
        }
      }
      // "with that task": where it is planned this goes too, and without it this waits
      const ruled = [...tasks, ...topics].filter((x) => x.t.rl?.length);
      for (const x of ruled) {
        const mate = simOf.get(ruleOf(x.t, 'with')?.v || '');
        if (!mate) continue;
        const isTask = 'late' in x,
          here = picked.some((r) => r.kind === 'task' && r.ref![0] === mate.t.id),
          mine = picked.find((r) => r.kind === (isTask ? 'task' : 'learn') && r.ref![0] === x.t.id);
        if (here && !mine && x.left > 0 && !cant.has(isTask ? '' : 'top:' + x.t.id)) {
          asking = true;
          const why = `You asked for it with ${mate.t.n}.`;
          if (isTask) doTask(x, why, 'rule', d);
          else teach(x, why, 'rule', d);
          asking = false;
        } else if (!here && mine && mate.left > 0) {
          giveBack(mine);
          picked.splice(picked.indexOf(mine), 1);
        }
      }
      // the session that makes the day count comes first: study before a recall or a problem
      const rank = (r: Row) =>
        r.cause === 'today'
          ? -1
          : r.kind === 'task'
            ? 0
            : total >= 4
              ? r.kind === 'recall'
                ? 1
                : r.kind === 'code' || r.kind === 'again'
                  ? 3
                  : 2
              : r.kind === 'recall' || r.kind === 'code' || r.kind === 'again'
                ? 3
                : 2;
      picked.sort((x, y) => rank(x) - rank(y));
    }
    if (isToday && cramming) {
      for (const [s, l] of bySub)
        if (!cramming.includes(s) && !ended(s, d) && l.some((x) => x.left > 0)) waits.push(subName(s));
      for (const x of tasks) if (x.left > 0 && !picked.some((r) => r.ref?.[0] === x.t.id)) waits.push(x.t.n);
      if (me.practice !== 'off') waits.push('Coding practice');
    }

    // put the chosen sessions on the clock: 10 minutes between them, half an hour after every third
    const placed: Row[] = [];
    let open = spans.map((x) => [...x] as Span);
    const walls = rows.filter((r) => r.a >= 0).map((r) => [r.a, r.b] as Span);
    if (running) walls.push([running.a, Math.max(now.minute, running.a + running.m)]);
    for (const x of did) walls.push(clockOf(x));
    // stopped earlier, today or on a day before: only the rest is left, and the row says how much was done
    if (isToday)
      for (const r of picked) {
        const m = openSpent(w, d, r.key);
        if (m) Object.assign(r, { b: Math.max(r.a + 10, r.b - m), sp: m });
      }
    // two at the same hour: what was planned for the earlier day goes first
    for (const r of picked
      .filter((x) => hour.has(x))
      .sort((x, y) => hour.get(x)! - hour.get(y)! || (x.by || '9').localeCompare(y.by || '9'))) {
      const m = r.b,
        want = hour.get(r)!;
      // never two things at once: what the student set for an hour that is taken comes right after it
      let a = want;
      for (let k = 0; k < 40; k++) {
        const hit = walls.find(([p, q]) => a < q && a + m > p);
        if (!hit) break;
        a = up5(hit[1]);
      }
      if (a !== want && r.why) r.why = `You set it for ${clock(want)}, but that time is taken.`;
      r.a = a;
      r.b = a + m;
      r.slot = { id: a === want ? 'hour' : 'free', a };
      walls.push([r.a, r.b]);
      placed.push(r);
      open = open.flatMap(
        ([x, y]) =>
          (r.b <= x || r.a >= y
            ? [[x, y]]
            : [
                [x, r.a - 5],
                [r.b + 5, y],
              ]
          ).filter(([p, q]) => q - p >= 10) as Span[],
      );
    }
    if (isToday && day?.mo && picked.length > placed.length && !open.some(([a, b]) => b - up5(a) >= LEN)) {
      // one more session was asked for after the study time
      const s = Math.max(start, now.minute);
      open = walls.reduce<Span[]>(
        (l, [p, q]) =>
          l.flatMap(
            ([x, y]) =>
              (q + 10 <= x || p - 10 >= y
                ? [[x, y]]
                : [
                    [x, p - 10],
                    [q + 10, y],
                  ]
              ).filter(([u, v]) => v - u >= 15) as Span[],
          ),
        [[s, s + 600]],
      );
    }
    let since3 = did.length % 3,
      worked = 0;
    const noPlace: Row[] = [];
    // what has an hour it must be ready by goes first
    const queue = [...picked].sort((x, y) => (before.get(x) ?? 9999) - (before.get(y) ?? 9999));
    /** The item behind a row, where a rule can be kept. */
    const itemOf = (r: Row) =>
      r.kind === 'task'
        ? simOf.get(r.ref![0])?.t || habits.find((t) => t.id === r.ref![0])
        : r.kind === 'learn'
          ? topic.get(r.ref![0])?.t
          : undefined;
    const mateOf = (r: Row) => {
      const id = ruleOf(itemOf(r) || {}, 'with')?.v;
      return id ? picked.find((x) => x !== r && x.kind === 'task' && x.ref![0] === id) : undefined;
    };
    // what goes with another task is placed right after it
    for (const r of [...queue]) {
      const mate = mateOf(r);
      if (!mate) continue;
      queue.splice(queue.indexOf(r), 1);
      queue.splice(queue.indexOf(mate) + 1, 0, r);
    }
    for (const r of queue) {
      if (hour.has(r)) continue;
      const m = day?.lite ? Math.min(20, r.b) : r.b,
        limit = before.get(r) ?? 9999,
        item = itemOf(r),
        from = item ? earliest(item, me.flip) : 0,
        mate = mateOf(r),
        beside = mate && placed.includes(mate) ? mate.b : 0;
      let floor = Math.max(from, beside);
      const fit = (min: number, end: number) =>
        open.findIndex(([a, b]) => Math.min(b, end) - Math.max(up5(a), floor) >= min);
      const find = () => {
        let at = fit(m, limit);
        if (at < 0) at = fit(Math.max(15, m * 0.6), limit);
        if (at < 0 && r.cause !== 'today') at = fit(m, 9999);
        if (at < 0 && r.cause !== 'today') at = fit(Math.max(15, m * 0.6), 9999);
        return at;
      };
      let at = find();
      if (at < 0 && beside > from) {
        floor = from; // no room after its companion: anywhere that day is still with it
        at = find();
      }
      if (at < 0) {
        noPlace.push(r);
        continue;
      }
      const a = Math.max(up5(open[at][0]), floor),
        waited = a > up5(open[at][0]);
      // the free time before a later start stays free for what comes next
      if (a - 5 - open[at][0] >= 10) {
        open.splice(at, 0, [open[at][0], a - 5]);
        at++;
      }
      const end = r.cause === 'today' ? Math.min(open[at][1], limit) : open[at][1];
      r.a = a;
      r.b = Math.min(a + m, end);
      const last = [...rows, ...placed].filter((x) => x.b > 0 && x.b <= a && a - x.b <= 35).sort((x, y) => y.b - x.b)[0];
      r.slot = beside
        ? { id: 'with', n: mate!.n }
        : waited && a === from
          ? { id: 'rule', a: from }
          : last
            ? { id: 'after', n: last.n, a }
            : { id: 'free', a };
      placed.push(r);
      since3 = (since3 + 1) % 3;
      worked += r.b - r.a;
      const rest = open[at][1],
        // the break after a block, as chosen in Study times (see breakAfter)
        br = breakAfter(me.brk, worked, since3);
      if (br.long) worked = 0;
      open[at][0] = r.b + br.gap;
      if (open[at][0] >= rest) open.splice(at, 1); // full
    }
    // no clock time left for it: hand it back so that a later day takes it
    for (const r of noPlace) giveBack(r);
    placed.sort((a, b) => a.a - b.a);
    // on the same day, what is needed first takes the earlier hour (both are the same length, so they trade places)
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) {
        const x = placed[i],
          y = placed[j];
        if (x.kind !== 'task' || y.kind !== 'task' || x.b - x.a !== y.b - y.a) continue;
        if (needs.get(x.ref?.[0] || '')?.has(y.ref?.[0] || '')) {
          [x.a, y.a] = [y.a, x.a];
          [x.b, y.b] = [y.b, x.b];
          [placed[i], placed[j]] = [y, x];
        }
      }
    if (running && runRow) placed.unshift({ ...runRow, a: running.a, b: running.a + running.m, running: true });
    for (const x of did) {
      const [a, b] = clockOf(x);
      rows.push({ key: x.key, type: 'session', a, b, n: x.n, s: x.s, kind: x.t as Kind, done: true });
    }
    rows.push(...placed);
    rows.sort((a, b) => a.a - b.a || a.b - b.b);
    const first = rows.find((r) => r.type === 'session');
    if (first) first.key1 = true;
    const sessions = placed.length + did.length,
      filled = placed.reduce((k, r) => k + cost(r.b - r.a), 0) + did.reduce((k, x) => k + cost(planned(x)), 0),
      asked = off || day?.lite ? 0 : askedOn(w, d);
    spareAt.push(off ? 0 : Math.max(0, chosen - filled));
    out.push({
      d,
      rows,
      sessions,
      places: n,
      spare: Math.max(0, Math.round(n - filled)),
      focus,
      off,
      exam: examNow,
      full: !off && (room < 0.5 || !!noPlace.length || !open.some(([a, b]) => b - up5(a) >= 15)),
      capped: chosen < asked ? { asked: askedMin(w, d), fits: chosen * LEN } : null,
    });

    /** The list of this morning stays through the day: doing one thing, or running late, never swaps the others.
     *  What has become impossible or pointless since then falls out. */
    function keepMorning(pl: string[]) {
      const keys = pl.map((x) => x.slice(0, x.indexOf('|')));
      const { tight } = look();
      for (const [at, key] of keys.entries()) {
        if (!has() || blocked(key)) continue;
        const [kind] = key.split(':'),
          rest = key.slice(kind.length + 1);
        if (kind === 'top') {
          const [id, part] = rest.split('#'),
            x = topic.get(id);
          if (!x || x.left <= 0 || Number(part) !== (x.t.m || 1) - x.left || (x.t.pd && x.t.pd > d)) continue;
          const s = x.t.s,
            e = examOf(s, d);
          if (ended(s, d) || examNow?.s === s || (cramming && !cramming.includes(s))) continue;
          if (tight && !(e && e.d <= tight.e.d)) continue;
          const inside = (e ? partOf(e) : []).filter((y) => y.left > 0),
            open = inside.length ? inside : bySub.get(s)!.filter((y) => y.left > 0 && !(y.t.pd && y.t.pd > d)),
            same = keys
              .slice(at)
              .filter((k) => k.startsWith('top:') && topic.get(k.slice(4).split('#')[0])?.t.s === s).length;
          if (open.indexOf(x) < 0 || open.indexOf(x) >= same) continue; // the student has changed the order since
          teachNext(x, e && inside.length ? e : null, inside.length, tight?.e || null);
        } else if (kind === 'rec') {
          const pack = rest.split('+').map((id) => topic.get(id));
          const l = due();
          if (pack.every((x) => x && l.includes(x))) recallOf(pack as SimTopic[]);
        } else if (kind === 'rev' || kind === 'paper') {
          const [id, at] = rest.split(':'),
            e = exams.find((x) => x.id === id);
          if (!e || e.d <= d || (cramming && !cramming.includes(e.s!))) continue;
          if (kind === 'rev') revise(e, Number(at) || 0);
          else if (!papers.has(id)) paper(e);
        } else if (kind === 'task') {
          const id = rest.slice(0, rest.lastIndexOf(':')),
            x = tasks.find((y) => y.t.id === id);
          if (!x || x.left <= 0 || (x.t.pd && x.t.pd > d) || (x.t.from && x.t.from > d) || cramming) continue;
          if (tight && !(x.t.due && x.t.due <= tight.e.d)) continue;
          doTask(
            x,
            !x.t.due
              ? 'It has no date, so it takes a free place.'
              : `It is due ${onDay(x.t.due, d)}, so ${x.t.m > LEN * 1.4 ? 'one part' : 'it'} is done early.`,
            'part',
            x.t.due || null,
          );
        } else if (kind === 'code' && problems[nextProblem]?.key === rest && !again.some((x) => x.nx && x.nx <= d))
          code(true);
        else if (kind === 'again' && again.find((x) => x.nx && x.nx <= d)?.p.id === rest) code(true);
      }
    }
    function teachNext(x: SimTopic, e: Dated | null, left: number, tight: Dated | null) {
      const sub = subs.get(x.t.s)!,
        topicsLeft = `${nth(left, 'topic')} still to learn`;
      return e
        ? teach(
            x,
            cramming ? `${comes(e, d)}, and this topic is still open.` : `${comes(e, d)}, with ${topicsLeft}.`,
            cramming ? 'lock' : tight ? 'tight' : 'exam',
            e.d,
          )
        : teach(x, `It is next in ${sub.n}.`, 'next', null);
    }
    function giveBack(r: Row) {
      const m = r.b > r.a && r.a > 0 ? r.b - r.a : r.b;
      if (r.kind === 'learn') {
        const x = topic.get(r.ref![0])!;
        addPace(x.t.s, d, -1);
        x.left++;
        x.d = x.t.d || null;
        x.rn = null;
        x.at = null;
        pinnedDone.delete(x);
      } else if (r.kind === 'recall')
        for (const id of r.ref!) {
          const x = topic.get(id)!;
          x.r = Math.max(0, x.r - 1);
          x.rn = addDays(d, 1);
        }
      else if (r.kind === 'revise') {
        const id = r.key.split(':')[1];
        revised.set(id, (revised.get(id) || 1) - 1);
      } else if (r.kind === 'paper') papers.delete(r.key.split(':')[1]);
      else if (r.kind === 'task') {
        const x = tasks.find((y) => y.t.id === r.ref![0]);
        if (x) {
          x.left += m + (isToday ? openSpent(w, d, r.key) : 0);
          if (x.t.due && x.t.due < d) x.late -= m;
          pinnedDone.delete(x);
        }
      } else if (r.kind === 'code') nextProblem--;
      else if (r.kind === 'again') {
        const x = again.find((y) => y.p.id === r.ref![0]);
        if (x) x.nx = addDays(d, 1);
      }
    }
    /** When something was done: it ended at the noted time. After midnight it still belongs to this day. */
    function clockOf(x: Did): Span {
      const b = mins(x.a) + (mins(x.a) < mins(me.flip) ? 1440 : 0);
      return [b - x.m, b];
    }
    /** How long a finished session was meant to take, so that a long one doesn't push others out of the day. */
    function planned(x: Did) {
      return x.pm || plannedRun(x.key, x.m);
    }
    function plannedRun(key: string, m: number) {
      const p = (day?.pa || []).find((y) => y.startsWith(key + '|'))?.split('|');
      if (p) return Number(p[2]) - Number(p[1]);
      const kind = key.split(':')[0];
      return kind === 'top'
        ? PACE
        : kind === 'rec'
          ? 15 * key.split('+').length
          : kind === 'paper'
            ? 2 * LEN
            : kind === 'again'
              ? 25
              : kind === 'task'
                ? Math.min(m, LEN * 1.4)
                : LEN;
    }
    /** The running session as a row. It also counts as done for the rest of the plan, so that it isn't planned a second time. */
    function take(key: string, m: number): Row {
      const [kind, rest] = [key.split(':')[0], key.slice(key.indexOf(':') + 1)],
        base = { key, type: 'session' as const, a: 0, b: 0, why: `You started it at ${clock(running!.a)}.` };
      const mark = (s: string | null | undefined, k: Kind) => {
        used.add(key);
        doneKinds.add(k);
        if (k === 'learn') lastRef = key;
        if (s) {
          count.set(s, (count.get(s) || 0) + 1);
          touched.set(s, d);
        }
      };
      const until = (s: string) => {
        const e = examOf(s, d);
        return e ? gap(d, e.d) : null;
      };
      if (kind === 'top') {
        const x = topic.get(rest.split('#')[0]);
        mark(x?.t.s, 'learn');
        if (x) pinnedDone.add(x);
        if (x && x.left > 0 && !--x.left) {
          x.d = d;
          x.at = d;
          x.r = 0;
          x.rn = addDays(d, recallGap(0, until(x.t.s)));
        }
        return {
          ...base,
          n: x ? partName(x.t, Number(rest.split('#')[1]) || 0) : 'Study',
          s: x?.t.s,
          kind: 'learn',
          ref: x ? [x.t.id] : [],
          how: HOW.learn,
        };
      }
      if (kind === 'rec') {
        const pack = rest
          .split('+')
          .map((id) => topic.get(id))
          .filter((x): x is SimTopic => !!x);
        mark(null, 'recall');
        for (const x of pack) {
          x.r++;
          x.rn = x.r > 3 ? null : addDays(d, recallGap(x.r, until(x.t.s)));
          touched.set(x.t.s, d);
        }
        return {
          ...base,
          n: pack.length === 1 ? `Recall ${pack[0].t.n}` : `Recall ${pack.length} topics`,
          kind: 'recall',
          ref: pack.map((x) => x.t.id),
          how: HOW.recall,
        };
      }
      if (kind === 'rev' || kind === 'paper') {
        const e = w.dated.find((x) => x.id === rest.split(':')[0]),
          had = Number(rest.split(':')[1]) || 0,
          set = kind === 'rev' && e && scopes.has(e.id) ? revisionSet(partOf(e), had, d) : [];
        mark(e?.s, kind === 'rev' ? 'revise' : 'paper');
        if (e) {
          if (kind === 'rev') revised.set(e.id, (revised.get(e.id) || 0) + 1);
          else papers.add(e.id);
        }
        return {
          ...base,
          n: set.length ? revisionName(set) : `${e?.n || 'Exam'}: one timed paper`,
          s: e?.s,
          kind: kind === 'rev' ? 'revise' : 'paper',
          ref: set.map((x) => x.t.id),
          how: HOW[kind === 'rev' ? 'revise' : 'paper'],
        };
      }
      if (kind === 'task') {
        const [id, done] = rest.split(':'),
          t = w.tasks.find((x) => x.id === id),
          x = tasks.find((y) => y.t.id === id);
        mark(t?.s, 'task');
        if (x) {
          x.left = Math.max(0, x.left - m - spentOn(day, key));
          pinnedDone.add(x);
        }
        return {
          ...base,
          n: t ? (t.rep?.length ? t.n : taskName(t, Number(done) || 0, LEN)) : 'Task',
          s: t?.s,
          kind: 'task',
          ref: t ? [t.id] : [],
          how: t?.note || t?.steps?.[0] || '',
          url: t?.url,
        };
      }
      const old = again.find((x) => x.p.id === rest),
        p = problems.find((x) => x.key === rest),
        o = w.probs.get(rest);
      mark(null, kind === 'again' ? 'again' : 'code');
      if (kind === 'again') {
        if (old) old.nx = null;
      } else if (problems[nextProblem]?.key === rest) nextProblem++;
      return {
        ...base,
        n:
          kind === 'again'
            ? `Solve again: ${o?.n2 || rest}`
            : p?.n ||
              String(
                o?.n2 || day?.pl?.find((x) => x.startsWith(key + '|'))?.slice(key.length + 1) || 'Coding practice',
              ),
        kind: kind === 'again' ? 'again' : 'code',
        ref: [rest],
        url: p?.url || (o?.url as string),
        how: HOW[kind === 'again' ? 'again' : 'code'],
      };
    }
  }

  // does everything fit before each exam?
  const fits: Fit[] =
    days < far
      ? []
      : ahead
          .filter((e) => scopes.has(e.id))
          .map((e) => {
            const { part, scope } = scopes.get(e.id)!,
              left = part.filter((x) => x.left > 0 || (x.at != null && x.at >= e.d)).map((x) => x.t);
            const span = clamp(gap(today, e.d), 0, spareAt.length);
            // places that hold nothing, coding, or topics of no exam up to then: all of it could make room
            const needed = new Set(ahead.filter((x) => x.d <= e.d).flatMap((x) => partOf(x).map((y) => y.t.id)));
            const could = out
              .slice(0, span)
              .flatMap((x) => x.rows)
              .filter((r) => r.type === 'session' && !r.done && !r.running)
              .filter(
                (r) =>
                  r.kind === 'code' ||
                  (r.kind === 'learn' && !needed.has(r.ref![0]) && r.cause !== 'pin' && r.cause !== 'time'),
              )
              .reduce((n, r) => n + r.b - r.a, 0);
            return {
              ev: e,
              left,
              fits: !left.length,
              spare: Math.round(spareAt.slice(0, span).reduce((a, b) => a + b, 0) * LEN + could),
              need: part.reduce((n, x) => n + (x.t.d ? 0 : Math.max(1, (x.t.m || 1) - (x.t.x || 0))), 0) * PACE,
              scope,
              ready: isReady(e),
            };
          });
  const short =
    days < far
      ? []
      : tasks
          .filter((x) => x.t.due && x.t.due >= today && gap(today, x.t.due) <= far && x.late + x.left >= 5)
          .map((x) => ({ t: x.t, m: Math.round(x.late + x.left) }));
  // an own target that doesn't fit is moved, not flagged: to the last day the plan has work for it, if it lies in the plan
  const eased = short
    .filter((x) => x.t.own)
    .map((x) => {
      const on = out.filter((o) => o.rows.some((r) => r.type === 'session' && r.ref?.[0] === x.t.id)).pop()?.d;
      return { t: x.t, to: on && on > x.t.due! ? on : null };
    });
  return {
    today,
    days: out,
    fits,
    focus: out[0].focus,
    locks,
    waits,
    short: short.filter((x) => !x.t.own),
    eased,
    codeWaits,
    pace: PACE,
    missed,
    reduced,
  };
}
/** A task that can't be finished by its date says so where it stands, not only in a part that may never be opened.
 *  Only a plan that looked far enough ahead knows this, so it is added afterwards: today's plan stays the same however far it looks. */
export function sayTight(p: Plan): Plan {
  for (const x of p.short) {
    const r = p.days.flatMap((o) => o.rows).find((y) => y.type === 'session' && !y.done && y.ref?.[0] === x.t.id);
    if (r && !r.why?.includes("doesn't fit")) r.why = `${r.why ? r.why + ' ' : ''}${tight(x.m, x.t.due!, p.today)}`;
  }
  for (const x of p.eased) {
    const r = p.days.flatMap((o) => o.rows).find((y) => y.type === 'session' && !y.done && y.ref?.[0] === x.t.id);
    if (r && !r.why?.includes('so it moved')) r.why = eased(x.t.due!, x.to, p.today);
  }
  return p;
}
/** What a task says whose own target doesn't fit: where it moved, and that the date was the student's own. */
export const eased = (due: string, to: string | null, today: string) =>
  `Your own target ${due === today ? 'today' : onDay(due, today)} doesn't fit, so it moved${to ? ` to ${onDay(to, today).replace(/^on /, '')}` : ' later'}.`;
/** What a task that can't be finished by its date says, with what can be done about it. */
export const tight = (m: number, due: string, today: string) =>
  `${long(m)} of it doesn't fit before ${due === today ? 'the end of today' : onDay(due, today).replace(/^on /, '')}: give it more study time, move its date, or make it smaller.`;

const your = (e: Dated) => `Your ${e.n}`;
/** "Your DBMS exam is in 3 days". A date that Cadence only guessed is said as a guess. */
const comes = (e: Dated, d: string) => `${your(e)} is ${dateSaid(d, e.d, e.gs)}`;
/** "yesterday" or "12 Jan", after the word "since" */
const since = (old: string, d: string) =>
  gap(old, d) === 1 ? 'yesterday' : `${toDate(old).getDate()}\u00a0${monthShort(old)}`;
const repeats = (t: Task, d: string) =>
  !!t.rep?.includes(weekday(d)) && (!t.from || t.from <= d) && (!t.until || t.until >= d);
/** A topic that takes two sessions says which one this is, so that the same name on two days isn't a puzzle. */
const partName = (t: Topic, done: number) => ((t.m || 1) > 1 ? `${t.n}, part\u00a0${done + 1}` : t.n);
/** A long task is planned in parts, and each says which one it is. */
const taskName = (t: Task, done: number, len: number) =>
  t.m > len * 1.4 ? `${t.n}, part\u00a0${Math.floor((done + 5) / len) + 1}` : t.n;

/** Everything that was planned since the last open day and wasn't done, and the day each one moved to. */
export function whatMoved(w: World, plan: Plan): { n: string; to: string }[] {
  const past = [...w.days.values()]
      .filter((x) => x.d < plan.today && x.pl?.length)
      .sort((a, b) => b.d.localeCompare(a.d))[0],
    since = past ? gap(past.d, plan.today) : 0;
  if (!past || since > 30) return [];
  // Cadence wasn't opened on the days in between, so ask the planner what they would have held
  const between =
    since > 1
      ? makePlan(w, { today: past.d, minute: 0, ms: 0 })
          .days.slice(1, since)
          .flatMap((x) => x.rows.filter((r) => r.type === 'session').map((r) => ({ key: r.key, n: r.n })))
      : [];
  const lines = [
    ...past.pl!.map((x) => ({ key: x.slice(0, x.indexOf('|')), n: x.slice(x.indexOf('|') + 1) })),
    ...between,
  ];
  const base = (key: string) => key.split('#')[0].split(':').slice(0, 2).join(':');
  const did = new Set(w.did.filter((x) => x.d >= past.d).map((x) => x.key)),
    seen = new Set<string>(),
    out: { n: string; to: string }[] = [];
  for (const { key, n } of lines) {
    if (did.has(key) || seen.has(base(key)) || /^(code|again|rec|rev|paper)/.test(key)) continue;
    const day = plan.days.find((x) => x.rows.some((r) => r.type === 'session' && !r.done && base(r.key) === base(key)));
    if (day) {
      seen.add(base(key));
      out.push({ n, to: day.d });
    }
  }
  return out;
}
