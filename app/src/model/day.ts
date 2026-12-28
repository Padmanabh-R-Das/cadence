// What the screens say about a day, worked out from the plan: the floor, the reason for the order, what has moved and where to.
// Pure functions, like the planner: they get the data and the moment, and never change anything.

import { addDays, clock, gap, near } from './dates';
import { isPart, onBreak, type Now, type Plan, type Row } from './planner';
import type { Day, Task, World } from './types';

/** What a session is about, without its part or its number: "top:abc", "task:k1", "rev:e1", "code". */
export const baseOf = (key: string) => {
  const [kind, id = ''] = key.split(':');
  return kind === 'code' || kind === 'again' || kind === 'rec' ? kind : `${kind}:${id.split('#')[0]}`;
};
const sessions = (plan: Plan, i = 0) => plan.days[i].rows.filter((r) => r.type === 'session');
const todo = (plan: Plan, i = 0) => sessions(plan, i).filter((r) => !r.done);

// ── the floor ────────────────────────────────────────────────────────────
export interface Floor {
  /** the planned session it is taken from, cut to `m` minutes. Null when nothing is asked of this day. */
  row: Row | null;
  n: string;
  m: number;
  why: string;
  /** true once something was done today, whatever it was */
  done: boolean;
  /** false on exam days, days off and vacation: such a day never counts against anyone */
  counts: boolean;
  day: 'usual' | 'exam' | 'off' | 'break';
}
const kindOf = (w: World, d: string): Floor['day'] =>
  w.days.get(d)?.off
    ? 'off'
    : w.dated.some((e) => e.k === 'exam' && e.st !== 'skip' && (e.d === d || (e.to && e.d <= d && e.to >= d)))
      ? 'exam'
      : onBreak(w, d)
        ? 'break'
        : 'usual';
/** The least that counts today: one small true task out of the plan, with its reason. */
export function floorOf(w: World, plan: Plan): Floor {
  const d = plan.today,
    day = kindOf(w, d),
    counts = day === 'usual',
    done = w.did.some((x) => x.d === d),
    rest = { row: null, m: 0, done, counts, day };
  if (day === 'exam')
    return { ...rest, n: 'Your exam', why: 'Today the exam is enough. Nothing else is asked of you.' };
  if (day === 'off') return { ...rest, n: 'A day off', why: 'You took this day off, so nothing is asked of you.' };
  const l = todo(plan).filter((r) => !r.running);
  if (!l.length)
    return {
      ...rest,
      n: done ? 'Done for today' : 'Nothing planned',
      why: done ? 'What was planned today is done.' : 'No session is planned for the rest of today.',
    };
  // the nearest date first, then whatever is whole within 25 minutes, then the start of the first session
  const urgent = l.find((r) => (r.cause === 'due' || r.cause === 'lock') && r.by && gap(d, r.by) <= 1),
    small = l
      .filter((r) => r.b - r.a <= 25 && r.cause !== 'time')
      .sort((a, b) => a.b - a.a - (b.b - b.a) || a.a - b.a)[0],
    r = urgent || small || l[0],
    m = Math.min(r.b - r.a, 20 + (r === small ? 5 : 0)),
    whole = m >= r.b - r.a;
  return {
    row: { ...r, b: r.a + m },
    n: r.n,
    m,
    why: `${whole ? `It takes only ${m}\u00a0minutes.` : `The first ${m}\u00a0minutes are enough.`} ${r.why || ''}`.trim(),
    done,
    counts,
    day,
  };
}
export interface FloorDay {
  d: string;
  /** held: something was done. free: an exam, a day off or a vacation. open: today, nothing yet. missed: nothing was done.
   *  ahead: still to come. none: before the student began, or nothing was planned. */
  st: 'held' | 'free' | 'open' | 'missed' | 'ahead' | 'none';
}
/** The seven days of this week, from Monday. */
export function floorWeek(w: World, today: string): FloorDay[] {
  const back = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - back),
      day = w.days.get(d);
    const st: FloorDay['st'] = w.did.some((x) => x.d === d)
      ? 'held'
      : kindOf(w, d) !== 'usual'
        ? 'free'
        : d > today
          ? 'ahead'
          : d === today
            ? 'open'
            : !w.me.made || d < w.me.made || (day?.pl && !day.pl.length)
              ? 'none'
              : 'missed';
    return { d, st };
  });
}

// ── why this one is first ────────────────────────────────────────────────
export interface First {
  first: Row;
  second: Row | null;
  /** one to three short sentences */
  say: string;
}
/** Why the first open session of today comes before the second. Null when nothing is left. */
export function whyFirst(w: World, plan: Plan): First | null {
  const [a, b] = todo(plan);
  if (!a) return null;
  const why = a.why || '';
  if (!b) return { first: a, second: null, say: `${why} It is the last one planned for today.`.trim() };
  const say = (x: string) => ({ first: a, second: b, say: `${why} ${x}`.trim() });
  if (a.running) return say(`${b.n} follows when you are done.`);
  if (b.cause === 'time') return say(`${b.n} has its own hour, ${clock(b.a)}.`);
  if (a.cause === 'time') return say(`${b.n} comes after it.`);
  const light = (r: Row) => r.kind === 'recall' || r.kind === 'code' || r.kind === 'again';
  if (a.kind === 'task' && a.ref?.[0] === b.ref?.[0]) return say('The next part of it follows.');
  if (a.cause === 'pin') return say(`What you planned yourself goes before the rest, so ${b.n} follows.`);
  if (a.kind === 'task' && b.kind !== 'task')
    return say(
      a.by && b.by && a.by <= b.by ? `${b.n} has a later date.` : `Set work goes before study, so ${b.n} follows.`,
    );
  if (light(b) && !light(a))
    return say(`${b.n} is ${b.kind === 'recall' ? 'a recall' : 'practice'}, and new study goes first.`);
  if (a.kind === 'recall' && !light(b)) return say(`On a full day a short recall opens it, then ${b.n}.`);
  const exam = (r: Row) => r.by && ['exam', 'lock', 'tight'].includes(r.cause || '') && r.by;
  if (a.s && a.s === b.s) {
    const o = (r: Row) => w.tops.find((t) => t.id === r.ref?.[0]);
    const [x, y] = [o(a), o(b)];
    if (a.kind === 'learn' && b.kind === 'learn' && x && y && x.o < y.o)
      return say(`${b.n} comes after it in your list.`);
  } else if (exam(a) && exam(b) && a.by! < b.by!) {
    const other = w.dated.find((e) => e.d === b.by && e.s === b.s);
    return say(
      `${b.n} can wait a little: ${other ? `your ${other.n}` : 'its exam'} is ${gap(a.by!, b.by!)}\u00a0${gap(a.by!, b.by!) === 1 ? 'day' : 'days'} later.`,
    );
  } else if (exam(a) && !exam(b)) return say(`${b.n} has no exam date yet, so it can wait.`);
  return say(b.why ? `Then ${b.n}. ${b.why}` : `Then ${b.n}.`);
}

// ── what moved ───────────────────────────────────────────────────────────
export interface Moved {
  key: string;
  n: string;
  /** when it was planned, in minutes. a is null for days saved before the times were kept. */
  from: { d: string; a: number | null };
  /** where it is now. Null when it is no longer planned. */
  to: { d: string; a: number } | null;
  /** missed: its time went by. pushed: something before it took longer. off: the student said "Not today". */
  why: 'missed' | 'pushed' | 'off';
}
const timesOf = (day: Day) =>
  new Map(
    (day.pa || []).map((x) => {
      const p = x.split('|');
      return [p[0], Number(p[1])];
    }),
  );
/** The next place of a session that wasn't done. */
function placeOf(plan: Plan, key: string, taken: Set<string>): { d: string; a: number } | null {
  const base = baseOf(key),
    ids = base === 'rec' ? key.slice(4).split('+') : null;
  for (const day of plan.days)
    for (const r of day.rows) {
      if (r.type !== 'session' || r.done || r.running || taken.has(day.d + r.key)) continue;
      if (ids ? r.kind === 'recall' && r.ref!.some((x) => ids.includes(x)) : baseOf(r.key) === base) {
        if (!ids) taken.add(day.d + r.key);
        return { d: day.d, a: r.a };
      }
    }
  return null;
}
/** What this morning's plan held and is no longer at its time: missed, pushed on by something that ran over, or put off. */
export function movedToday(w: World, plan: Plan, now: Now): Moved[] {
  const day = w.days.get(plan.today);
  if (!day?.pl) return [];
  const at = timesOf(day),
    did = new Set(w.did.filter((x) => x.d === plan.today).map((x) => x.key)),
    off = new Set(w.cant.filter((x) => x.d === plan.today).map((x) => x.key)),
    taken = new Set<string>(),
    out: Moved[] = [];
  for (const x of day.pl) {
    const key = x.slice(0, x.indexOf('|')),
      n = x.slice(x.indexOf('|') + 1),
      a = at.get(key) ?? null,
      base = baseOf(key);
    if (did.has(key) || day.ri === key) continue;
    const to = placeOf(plan, key, taken),
      put = off.has(key) || off.has(base);
    if (put) out.push({ key, n, from: { d: plan.today, a }, to, why: 'off' });
    else if (a != null && (!to || to.d !== plan.today || to.a > a))
      out.push({ key, n, from: { d: plan.today, a }, to, why: a < now.minute ? 'missed' : 'pushed' });
  }
  return out;
}
/** What the last opened day held and wasn't done, and where each has gone. Only what the student really saw planned is named. */
export function movedSince(w: World, plan: Plan): Moved[] {
  const past = [...w.days.values()]
    .filter((x) => x.d < plan.today && x.pl?.length)
    .sort((a, b) => b.d.localeCompare(a.d))[0];
  if (!past || gap(past.d, plan.today) > 30) return [];
  const at = timesOf(past),
    did = new Set(w.did.filter((x) => x.d >= past.d).map((x) => x.key)),
    taken = new Set<string>(),
    out: Moved[] = [];
  for (const x of past.pl!) {
    const key = x.slice(0, x.indexOf('|')),
      base = baseOf(key);
    // a daily habit comes back by itself, and one problem done is the day's problem done
    if (
      did.has(key) ||
      /^task:[^:]+:\d{4}-/.test(key) ||
      (base === 'code' && w.did.some((y) => y.d >= past.d && y.t === 'code'))
    )
      continue;
    const to = placeOf(plan, key, taken);
    // a topic or a task that is finished or was removed has no place, and nothing needs to be said about it
    if (to)
      out.push({ key, n: x.slice(x.indexOf('|') + 1), from: { d: past.d, a: at.get(key) ?? null }, to, why: 'missed' });
  }
  return out;
}
/** A shift this small is only the day breathing, not news. */
const SMALL = 30;
/** How long one line of news stays on Today by itself. It can always be read on "What changed". */
export const NEWS = 2 * 36e5;
/** Everything that isn't at its place any more, as it stands now: today's own moves first, then what the last open day left over. */
export function movedNow(w: World, plan: Plan, now: Now): Moved[] {
  // finished or removed in another way: there is nothing to say about it
  const over = (k: string) => {
    const [kind, id] = k.split('#')[0].split(':');
    const x =
      kind === 'task' ? w.tasks.find((t) => t.id === id) : kind === 'top' ? w.tops.find((t) => t.id === id) : null;
    return (kind === 'task' || kind === 'top') && (!x || !!x.d);
  };
  const habit = (k: string) => /^task:[^:]+:\d{4}-/.test(k),
    own = movedToday(w, plan, now).filter((x) =>
      (habit(x.key) && x.to?.d !== plan.today) || (!x.to && over(x.key))
        ? false // it comes back on its own weekday: it did not move there
        : x.why === 'off' || !x.to || x.to.d !== plan.today || x.to.a - (x.from.a ?? x.to.a) >= SMALL,
    ),
    has = new Set(own.map((x) => baseOf(x.key)));
  return [...own, ...movedSince(w, plan).filter((x) => !has.has(baseOf(x.key)))];
}
/** Where each move led when it was first told, and when that was. at 0: the student has read it. */
export type Told = Record<string, { d: string; a: number; at: number }>;
const sameNews = (m: Moved, t?: Told[string]) =>
  !!t && t.d === (m.to?.d || '') && Math.abs(t.a - (m.to?.a ?? 0)) < SMALL;
/** The moves that are still news. What the student put off is known to them already. */
export const newsOf = (l: Moved[], told: Told, ms: number) =>
  l.filter((m) => m.why !== 'off' && (!sameNews(m, told[m.key]) || (told[m.key].at > 0 && ms - told[m.key].at < NEWS)));
/** Writes down what is told now. With "read" all of it is known. Gives back the same object when nothing is new. */
export function tell(l: Moved[], told: Told, ms: number, read = false): Told {
  const out: Told = {};
  let same = Object.keys(told).length === l.length;
  for (const m of l) {
    const t = told[m.key];
    if (sameNews(m, t) && !(read && t.at)) out[m.key] = t;
    else {
      out[m.key] = { d: m.to?.d || '', a: m.to?.a ?? 0, at: read ? 0 : ms };
      same = false;
    }
  }
  return same ? told : out;
}
/** "Trees was planned for 7:00 PM. Now it is at 8:15 PM." One line for each. */
export function sayMoved(m: Moved, today: string): string {
  const day = (d: string) => (d === today ? '' : ` ${near(d, today)}`);
  const from = m.from.a == null ? near(m.from.d, today) : `${clock(m.from.a)}${day(m.from.d)}`;
  if (!m.to) return `${m.n} was planned for ${from}. It isn't in the plan any more.`;
  const to =
    m.to.d === today
      ? `${m.from.d === today ? '' : 'today '}at ${clock(m.to.a)}`
      : `${near(m.to.d, today)} at ${clock(m.to.a)}`;
  return `${m.n} was planned for ${from}. Now it is ${to}.`;
}

/** The session that runs past its time, and by how much. It is never cut off: the rest of the day moves on. */
export function overrun(w: World, now: Now): { key: string; over: number; m: number } | null {
  const day = w.days.get(now.today);
  if (!day?.ri || !day.ra) return null;
  const spent = Math.floor((now.ms - day.ra) / 6e4),
    m = day.rm || w.me.len;
  return spent > m ? { key: day.ri, over: spent - m, m } : null;
}

// ── late work, said once ─────────────────────────────────────────────────
/** Tasks whose date has passed and that no earlier day has told the student about. */
export function lateSince(w: World, today: string): Task[] {
  const said = new Set([...w.days.values()].filter((x) => x.d < today).flatMap((x) => x.la || []));
  return w.tasks.filter(
    (t) => !t.d && !t.rep?.length && t.due && t.due < today && gap(t.due, today) <= 30 && !said.has(t.id),
  );
}
/** What today says about late work. It stays the same all day, and tomorrow it is silent. */
export function lateNews(w: World, plan: Plan): { t: Task; due: string; to: string | null }[] {
  const la = w.days.get(plan.today)?.la,
    l = w.days.get(plan.today)?.pl ? w.tasks.filter((t) => la?.includes(t.id) && !t.d) : lateSince(w, plan.today);
  return l.map((t) => ({ t, due: t.due!, to: placeOf(plan, `task:${t.id}:0`, new Set())?.d || null }));
}

// ── the end of a semester ────────────────────────────────────────────────
/** True when the last exam of every subject is over: the moment to ask about the next semester. */
export function semesterOver(w: World, today: string): { last: string } | null {
  const l = w.dated.filter((e) => e.k === 'exam' && e.st !== 'skip');
  if (l.some((e) => e.d >= today)) return null;
  const whole = l.filter((e) => e.s && !isPart(e) && !e.cov && !e.cf),
    subs = w.subs.filter((s) => !s.off);
  if (!subs.length || !subs.every((s) => whole.some((e) => e.s === s.id))) return null;
  const last = whole.reduce((a, e) => (e.d > a ? e.d : a), '');
  return gap(last, today) > 60 ? null : { last };
}
