// The next seven days: what each holds, why it is light or heavy, what a change would do before it is made, and whether
// the work fits before each exam. The planner decides, this only explains it and tries things out on a copy.

import { addDays, clock, dayName, gap, isDate, isTime, long, mins, near, shortDate, weekday } from '../dates';
import { freeSpans, makePlan, type DayPlan, type Now, type Plan, type Problem, type Row } from '../planner';
import type { Busy, Change, Dated, Day, Flat, Item, Task, Topic, World } from '../types';
import { act, count, listed, logOf, nothing, restDays, words, type Act } from './shared';

const onDay = (d: string, today: string) => {
  const x = near(d, today);
  return /^(today|tomorrow|yesterday)$/.test(x) ? x : `on ${x}`;
};
export const mondayOf = (d: string) => addDays(d, -((weekday(d) + 6) % 7));

// ── what the planner doesn't know by itself ──────────────────────────────
/**
 * The same student, with two things written so that the planner understands them: classes cancelled on one day, and a week
 * the student wants lighter or fuller. Give every plan this world, not the stored one.
 */
export function honour(w: World, today: string): World {
  const off = [...w.days.values()].filter((x) => Array.isArray(x.nc) && x.nc.length);
  let busy = w.busy;
  for (const day of off)
    busy = busy.flatMap((x): Busy[] => {
      if (!(day.nc as string[]).includes(x.id) || !x.days.includes(weekday(day.d))) return [x];
      // the class stands until the day before and from the day after
      const until = isDate(x.until) && x.until < day.d ? x.until : addDays(day.d, -1),
        from = isDate(x.from) && x.from > day.d ? x.from : addDays(day.d, 1);
      return [
        { ...x, until },
        { ...x, from },
      ].filter((y: Item) => !(isDate(y.from) && isDate(y.until) && y.until < y.from));
    });
  const level = levelNow(w, today);
  if (!level) return busy === w.busy ? w : { ...w, busy };
  // Lighter or fuller by one session a day, so that the difference can be felt. It is counted from what the hours of
  // this week really hold, because someone who asks for four hours and has two already works a lighter day.
  const x = { ...w, busy },
    len = w.me.len;
  const by = (asked: number, off: boolean) => {
    const holds = [0, 1, 2, 3, 4, 5, 6]
      .map((i) => addDays(mondayOf(today), i))
      .filter((d) => w.me.offDays.includes(weekday(d)) === off)
      .map((d) => freeSpans(x, d).reduce((n, [a, b]) => n + Math.floor((b - a + 10) / (len + 10)), 0));
    const now = Math.min(Math.max(1, Math.round(asked / len)), Math.max(1, ...holds));
    return Math.max(1, now + level) * len;
  };
  return { ...x, me: { ...w.me, cap: by(w.me.cap, false), capOff: by(w.me.capOff, true) } };
}
/** A copy of the student with these changes made, to see what they would do. Nothing is stored. */
export function withChanges(w: World, changes: Change[]): World {
  const o: World = {
    ...w,
    busy: [...w.busy],
    goals: [...w.goals],
    subs: [...w.subs],
    tops: [...w.tops],
    tasks: [...w.tasks],
    dated: [...w.dated],
    probs: new Map(w.probs),
    days: new Map(w.days),
    did: [...w.did],
    cant: [...w.cant],
  };
  const join = (old: Item | undefined, c: Change): Item => {
    const x = { ...(old || { id: c.id, k: '' }), ...c.f, id: c.id } as Item;
    for (const k of Object.keys(x)) if (x[k] == null) delete x[k];
    return x;
  };
  const LISTS: Record<string, keyof World> = {
    sub: 'subs',
    top: 'tops',
    task: 'tasks',
    busy: 'busy',
    goal: 'goals',
    did: 'did',
    cant: 'cant',
  };
  for (const c of changes) {
    if (c.b === 'setup' && c.id === 'me') {
      o.me = { ...o.me, ...join(o.me, c) } as World['me'];
      continue;
    }
    if (c.b === 'practice') {
      const x = join(o.probs.get(c.id), c);
      if (x.del) o.probs.delete(c.id);
      else o.probs.set(c.id, x as never);
      continue;
    }
    if (c.f.k === 'day' || (c.b.startsWith('log-') && isDate(c.id))) {
      o.days.set(c.id, join(o.days.get(c.id), { ...c, f: { k: 'day', d: c.id, ...c.f } }) as Day);
      continue;
    }
    const names: (keyof World)[] =
      c.b === 'events' ? ['dated'] : c.f.k ? [LISTS[String(c.f.k)]] : ['subs', 'tops', 'tasks', 'busy'];
    for (const name of names) {
      const l = o[name] as Item[] | undefined;
      if (!l) continue;
      const i = l.findIndex((x) => x.id === c.id);
      if (i < 0 && !c.f.k) continue;
      const x = join(l[i], c);
      if (i >= 0) l.splice(i, 1, ...(x.del ? [] : [x]));
      else if (!x.del) l.push(x);
    }
  }
  o.dated.sort((x, y) => (x.d + (x.a || '')).localeCompare(y.d + (y.a || '')));
  return o;
}

// ── a lighter or a fuller week ───────────────────────────────────────────
export type Level = -1 | 0 | 1;
export function levelNow(w: World, today: string): Level {
  return w.me.wk === mondayOf(today) && (w.me.wl === -1 || w.me.wl === 1) ? w.me.wl : 0;
}
export interface Load {
  /** this week, as the student chose it */
  level: Level;
  /** what the last two weeks suggest. Null when it is the same, or when too little is known. */
  suggest: Level | null;
  say: string;
}
/**
 * Looks at the last 14 days. Days off, exam days and days Cadence knows nothing about are left out, and with fewer than
 * five days left it suggests nothing.
 */
export function weekLoad(w: World, today: string): Load {
  const rest = restDays(w),
    did = new Set(w.did.map((x) => x.d)),
    level = levelNow(w, today);
  for (const p of w.probs.values()) if (!p.pre) did.add(p.d);
  let judged = 0,
    held = 0;
  for (let i = 1; i <= 14; i++) {
    const d = addDays(today, -i);
    if (rest.has(d) || !w.days.get(d)?.pl?.length) continue;
    judged++;
    if (did.has(d)) held++;
  }
  const mine = { '-1': 'A lighter week, as you chose.', '0': 'A normal week.', '1': 'A fuller week, as you chose.' }[
    level
  ];
  if (judged < 5) return { level, suggest: null, say: mine };
  const share = held / judged,
    best: Level = share < 0.6 ? -1 : share >= 0.9 ? 1 : 0;
  if (best === level || (best === 1 && level === 0 && rest.has(today))) return { level, suggest: null, say: mine };
  if (best === 0)
    return {
      level,
      suggest: level === -1 ? 0 : null,
      say: level === -1 ? `${mine} The last days went well, so a normal one would fit again.` : mine,
    };
  return {
    level,
    suggest: best,
    say:
      best === -1
        ? `${mine} The last two weeks were hard to keep. A lighter one may suit you better.`
        : `${mine} You worked on ${held} of ${judged} planned days. A little more would fit, if you want.`,
  };
}
export const setLevel = (level: Level, today: string): Act =>
  act(
    [{ b: 'setup', id: 'me', f: { k: 'me', wl: level || null, wk: level ? mondayOf(today) : null } }],
    level < 0 ? 'A lighter week' : level > 0 ? 'A fuller week' : 'A normal week',
  );

// ── seven days ───────────────────────────────────────────────────────────
export interface Block {
  key: string;
  n: string;
  kind: 'class' | 'busy' | 'date' | 'study';
  /** what kind of study */
  of: Row['kind'] | null;
  s: string | null;
  /** minutes since midnight. A date without a time has -1. */
  a: number;
  b: number;
  m: number;
  done: boolean;
  running: boolean;
  /** can be put on another day */
  move: boolean;
  /** joins a live class, or opens the page of an event */
  url: string | null;
}
export interface DayView {
  d: string;
  blocks: Block[];
  /** minutes of study planned, and already done */
  plan: number;
  did: number;
  /** minutes of study time that stay free */
  free: number;
  off: boolean;
  lite: boolean;
  /** classes that were cancelled on this day, to bring them back */
  gone: { id: string; n: string }[];
  is: 'off' | 'light' | 'usual' | 'full';
  why: string;
}
const sessions = (x: DayPlan) => x.rows.filter((r) => r.type === 'session');
/** Only learning a topic and doing a dated task may move. Recalls, revision and problems have days of their own. */
const canMove = (r: Row, w: World) =>
  r.type === 'session' &&
  !r.done &&
  !r.running &&
  (r.kind === 'learn' || (r.kind === 'task' && !w.tasks.find((t) => t.id === r.ref?.[0])?.rep?.length));

function dayView(x: DayPlan, w: World, today: string): DayView {
  const day = w.days.get(x.d),
    class_ = new Map(w.busy.map((y) => [y.id, y])),
    own = sessions(x),
    plan = own.filter((r) => !r.done).reduce((n, r) => n + r.b - r.a, 0),
    did = own.filter((r) => r.done).reduce((n, r) => n + r.b - r.a, 0);
  const blocks = x.rows.map((r): Block => {
    const b = r.type === 'busy' ? class_.get(r.key.slice(5)) : undefined;
    return {
      key: r.key,
      n: r.n,
      kind: r.type === 'session' ? 'study' : r.type === 'fixed' ? 'date' : b?.t === 'class' ? 'class' : 'busy',
      of: r.type === 'session' ? r.kind || null : null,
      s: r.s || (typeof b?.s === 'string' ? b.s : null),
      a: r.a,
      b: r.b,
      m: Math.max(0, r.b - r.a),
      done: !!r.done,
      running: !!r.running,
      move: canMove(r, w),
      url: r.url || (typeof b?.url === 'string' ? b.url : null),
    };
  });
  const free = freeSpans(w, x.d).reduce((n, [a, b]) => n + b - a, 0),
    offDay =
      w.me.offDays.includes(weekday(x.d)) || w.dated.some((e) => e.k === 'break' && e.d <= x.d && (e.b || e.d) >= x.d),
    usual = offDay ? w.me.capOff : w.me.cap,
    all = plan + did,
    is = x.off ? 'off' : all < 0.6 * usual ? 'light' : all > 1.2 * usual ? 'full' : 'usual';
  return {
    d: x.d,
    blocks,
    plan,
    did,
    free: Math.max(0, free - plan - did),
    off: x.off,
    lite: !!day?.lite,
    gone: ((day?.nc as string[]) || []).flatMap((id) => {
      const b = class_.get(id);
      return b ? [{ id, n: b.n }] : [];
    }),
    is,
    why: whyDay(x, w, { is, plan: all, free, usual, today }),
  };
}
/** One sentence on why a day looks as it does. Each one names something that is really in the data. */
function whyDay(
  x: DayPlan,
  w: World,
  o: { is: DayView['is']; plan: number; free: number; usual: number; today: string },
): string {
  const exam = w.dated.find((e) => e.k === 'exam' && e.d === x.d && e.st !== 'skip'),
    held = w.dated.find((e) => e.k === 'break' && e.d <= x.d && (e.b || e.d) >= x.d),
    time = long(o.plan);
  if (x.off) return 'Day off. Nothing is planned, and nothing counts as missed.';
  if (exam)
    return `${exam.n}${exam.a ? ` at ${clock(mins(exam.a))}` : ''}.${o.plan ? ` ${time} of study around it.` : ' Nothing else is planned.'}`;
  if (w.days.get(x.d)?.lite) return 'A light day, as you asked: one short session is enough.';
  if (x.focus)
    return `Kept for ${x.focus.n}, ${gap(x.d, x.focus.d) === 1 ? 'the day after' : `${gap(x.d, x.focus.d)}\u00a0days later`}. ${o.plan ? time : 'Its work is done'}.`;
  const due = w.tasks.filter((t) => !t.d && t.due && gap(x.d, t.due) >= 0 && gap(x.d, t.due) <= 1),
    busy = due.find((t) => sessions(x).some((r) => r.kind === 'task' && r.ref?.[0] === t.id));
  if (o.is === 'full')
    return busy
      ? `${time}, more than usual: ${busy.n} is due ${gap(x.d, busy.due!) ? 'the day after' : 'that day'}.`
      : `${time}, more than usual.`;
  if (o.is === 'light') {
    if (!o.free) return 'No free study time on this day.';
    if (o.free < o.usual) {
      const last = Math.max(
        0,
        ...w.busy.filter((b) => b.t === 'class' && x.rows.some((r) => r.key === 'busy:' + b.id)).map((b) => mins(b.b)),
      );
      return `${o.plan ? time : 'Free'}: ${last ? `classes until ${clock(last)} leave` : 'your hours leave'} ${long(o.free)} of study time.`;
    }
    return o.plan ? `${time}. Nothing more is needed on this day.` : 'Nothing is needed on this day.';
  }
  return held
    ? `${time}. No classes: ${held.n}.`
    : busy
      ? `${time}. ${busy.n} is due ${gap(x.d, busy.due!) ? 'the day after' : 'that day'}.`
      : `${time}, a usual day.`;
}

// ── does it fit? ─────────────────────────────────────────────────────────
export interface FitLine {
  id: string;
  n: string;
  d: string;
  fits: boolean;
  /** names of the topics that don't fit */
  left: string[];
  /** minutes that are missing, 0 when it fits */
  short: number;
  say: string;
}
export const fitLines = (plan: Plan, w: World): FitLine[] =>
  plan.fits.map((f) => {
    const short = f.left.reduce((n, t) => n + Math.max(1, (t.m || 1) - (t.x || 0)), 0) * w.me.len,
      day = near(f.ev.d, plan.today),
      left = f.left.map((t) => t.n),
      shown = left.length > 3 ? [...left.slice(0, 3), `${left.length - 3}\u00a0more`] : left;
    return {
      id: f.ev.id,
      n: f.ev.n,
      d: f.ev.d,
      fits: f.fits,
      left,
      short,
      say: f.fits
        ? f.need
          ? `Yes. Everything fits before ${f.ev.n}, ${day}.`
          : `Yes. Every topic for ${f.ev.n}, ${day}, was studied.`
        : `Not yet. ${listed(shown)} ${left.length === 1 ? "doesn't" : "don't"} fit before ${f.ev.n}, ${day}. About ${long(short)} are missing.`,
    };
  });
export interface Room {
  n: string;
  do: Act;
}
/** Ways to make everything fit before an exam. Each was tried on a copy first, so none of them promises too much. */
export function makeRoom(w: World, now: Now, problems: Problem[], id: string): Room[] {
  const fits = (l: Change[]) => {
    const x = makePlan(honour(withChanges(w, l), now.today), now, problems).fits.find((f) => f.ev.id === id);
    return !!x?.fits;
  };
  if (fits([])) return [];
  const e = w.dated.find((x) => x.id === id),
    out: Room[] = [],
    me = (f: Record<string, Flat>): Change[] => [{ b: 'setup', id: 'me', f: { k: 'me', ...f } }];
  if (!e) return [];
  if (w.me.practice !== 'off' && !(typeof w.me.nocode === 'string' && w.me.nocode >= e.d)) {
    const l = me({ nocode: e.d });
    if (fits(l)) out.push({ n: `Pause coding practice until ${e.n}`, do: act(l, `Practice comes back after ${e.n}`) });
  }
  for (const k of [1, 2, 3]) {
    const more = k * 30,
      l = me({ cap: w.me.cap + more, capOff: w.me.capOff + more });
    if (fits(l)) {
      out.push({ n: `Study ${more}\u00a0min more each day`, do: act(l, `${more}\u00a0min more each day`) });
      break;
    }
  }
  const off = [...w.days.values()].filter((x) => x.off && x.d >= now.today && x.d < e.d).map((x) => x.d);
  if (off.length) {
    const l = off.map((d): Change => ({ b: logOf(d), id: d, f: { k: 'day', d, off: null } }));
    if (fits(l))
      out.push({
        n: `Study on ${off.length === 1 ? 'your day off' : `your ${off.length} days off`}`,
        do: act(l, 'Days off taken back'),
      });
  }
  return out;
}

export interface WeekView {
  days: DayView[];
  /** what this week is for, in one line. "own" when the student wrote it. */
  /** from: the student's own words, the nearest exam, or the subject with the most sessions */
  aim: { say: string; own: boolean; from?: 'own' | 'date' | 'most' } | null;
  load: Load;
  fits: FitLine[];
  /** the days kept for one exam only, if they begin within 14 days */
  kept: { from: string; to: string; n: string; say: string } | null;
  /** what is left out this week, and why */
  out: { n: string; why: string; id?: string; k?: 'date' | 'sub' | 'code' }[];
  /** dates after these seven days */
  later: { id: string; n: string; d: string; left: number; kind: 'exam' | 'event' | 'task' }[];
}
export function weekView(plan: Plan, w: World, from = plan.today): WeekView {
  const today = plan.today,
    days = plan.days.filter((x) => x.d >= from).slice(0, 7),
    end = days.length ? days[days.length - 1].d : from;
  const next = w.dated.find((e) => e.k === 'exam' && e.st !== 'skip' && e.d >= today && gap(today, e.d) <= 14),
    of = next && plan.fits.find((f) => f.ev.id === next.id);
  const own = w.me.wk2 === mondayOf(today) && typeof w.me.aim === 'string' ? w.me.aim : '';
  const count_ = new Map<string, number>();
  for (const x of days) for (const r of sessions(x)) if (r.s && !r.done) count_.set(r.s, (count_.get(r.s) || 0) + 1);
  const most = [...count_].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0],
    sub = most && w.subs.find((s) => s.id === most[0]);
  const aim = own
    ? { say: own, own: true, from: 'own' as const }
    : next
      ? {
          say: `${next.n} ${onDay(next.d, today)}${of && of.need ? `: ${long(of.need)} of new topics are left` : ''}.`,
          own: false,
          from: 'date' as const,
        }
      : sub
        ? { say: `${sub.n}: ${count(most[1], 'session')} in these seven days.`, own: false, from: 'most' as const }
        : null;
  // the planner may name the days it keeps itself, for a large task too
  const locks = (plan as { locks?: { n: string; d: string; from: string; ready: boolean }[] }).locks,
    lock = locks?.find((x) => !x.ready),
    held = plan.days.slice(0, 14).find((x) => x.focus),
    first = lock
      ? { n: lock.n, d: lock.d, from: lock.from > today ? lock.from : today }
      : held && { n: held.focus!.n, d: held.focus!.d, from: held.d };
  return {
    days: days.map((x) => dayView(x, w, today)),
    aim,
    load: weekLoad(w, today),
    fits: fitLines(plan, w),
    kept: first
      ? {
          from: first.from,
          to: addDays(first.d, -1),
          n: first.n,
          say:
            first.from === today
              ? `Until ${near(first.d, today)} only ${first.n} is planned.`
              : `From ${near(first.from, today)} only ${first.n} is planned.`,
        }
      : null,
    out: [
      ...w.dated
        .filter((e) => e.st === 'skip' && e.d >= from && e.d <= end)
        .map((e) => ({ n: e.n, why: `${near(e.d, today)}, skipped by you`, id: e.id, k: 'date' as const })),
      ...w.subs.filter((s) => s.off).map((s) => ({ n: s.n, why: 'paused by you', id: s.id, k: 'sub' as const })),
      ...(typeof w.me.nocode === 'string' && w.me.nocode > from && w.me.practice !== 'off'
        ? [{ n: 'Coding practice', why: `paused until ${shortDate(w.me.nocode)}`, k: 'code' as const }]
        : []),
    ],
    later: [
      ...w.dated
        .filter((e) => e.d > end && e.k !== 'break' && e.st !== 'skip')
        .map((e) => ({
          id: e.id,
          n: e.n,
          d: e.d,
          left: gap(today, e.d),
          kind: e.k === 'exam' ? ('exam' as const) : ('event' as const),
        })),
      ...w.tasks
        .filter((t) => !t.d && !t.rep?.length && t.due && t.due > end)
        .map((t) => ({ id: t.id, n: t.n, d: t.due!, left: gap(today, t.due!), kind: 'task' as const })),
    ].sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id)),
  };
}
/** The student's own line for this week. An empty one brings the suggested line back. */
export const setAim = (text: string, today: string): Act =>
  act(
    [{ b: 'setup', id: 'me', f: { k: 'me', aim: words(text) || null, wk2: words(text) ? mondayOf(today) : null } }],
    words(text) ? 'This week has its aim' : 'The aim is worked out again',
  );

// ── trying a change before making it ─────────────────────────────────────
export interface Preview {
  /** the change itself, ready to be made */
  do: Act;
  /** what else moves, with the day it was on and the day it goes to (null: no longer in the next two weeks) */
  moves: { n: string; from: string; to: string | null }[];
  /** exams that stop or begin to fit */
  fits: { n: string; now: boolean; left: string[] }[];
  say: string[];
}
const base = (key: string) => key.split('#')[0].split(':').slice(0, 2).join(':');
/** The first day on which each topic or task is worked on in the next two weeks. */
function firstDays(p: Plan) {
  const out = new Map<string, { n: string; d: string }>();
  for (const x of p.days.slice(0, 14))
    for (const r of sessions(x))
      if (!r.done && (r.kind === 'learn' || r.kind === 'task') && !out.has(base(r.key)))
        out.set(base(r.key), { n: r.n.replace(/, part\u00a0\d+$/, ''), d: x.d });
  return out;
}
/** What a change would do to the next two weeks. Nothing is stored until "do" is used. */
export function preview(w: World, now: Now, problems: Problem[], change: Act, self = ''): Preview {
  const a = makePlan(honour(w, now.today), now, problems),
    b = makePlan(honour(withChanges(w, change.changes), now.today), now, problems),
    before = firstDays(a),
    after = firstDays(b);
  const moves = [...before]
    .filter(([k, x]) => k !== self && after.get(k)?.d !== x.d)
    .map(([k, x]) => ({ n: x.n, from: x.d, to: after.get(k)?.d || null }))
    .sort((x, y) => x.from.localeCompare(y.from) || (x.n < y.n ? -1 : 1));
  const fits = b.fits.flatMap((f) => {
    const was = a.fits.find((x) => x.ev.id === f.ev.id);
    return was && was.fits !== f.fits ? [{ n: f.ev.n, now: f.fits, left: f.left.map((t) => t.n) }] : [];
  });
  const day = (d: string | null) => (d ? near(d, now.today) : 'later than two weeks');
  const say = moves.slice(0, 3).map((m) => `${m.n} goes from ${day(m.from)} to ${day(m.to)}.`);
  if (moves.length > 3) say.push(`${count(moves.length - 3, 'more thing')} ${moves.length === 4 ? 'moves' : 'move'}.`);
  for (const f of fits)
    say.push(
      f.now
        ? `Everything fits before ${f.n} again.`
        : `Then not everything fits before ${f.n}: ${listed(f.left.slice(0, 3))}.`,
    );
  if (!say.length) say.push('Nothing else moves.');
  return { do: change, moves, fits, say };
}

/** Puts a topic or a task on one day. Taken from today, its place today stays empty. */
export function moveWork(
  w: World,
  ref: { kind: 'learn' | 'task'; id: string; key?: string },
  to: string,
  today: string,
): Act {
  const isTask = ref.kind === 'task',
    x: Task | Topic | undefined = isTask ? w.tasks.find((t) => t.id === ref.id) : w.tops.find((t) => t.id === ref.id);
  if (!x || !isDate(to) || to < today || (isTask && (x as Task).rep?.length)) return nothing;
  const out: Change[] = [{ b: isTask ? 'tasks' : 'study', id: ref.id, f: { pd: to, ...(isTask ? { pt: null } : {}) } }];
  if (to > today && ref.key) {
    const key = isTask ? ref.key : 'top:' + ref.id;
    out.push({ b: logOf(today), id: `${today}:x:${key}`, f: { k: 'cant', d: today, key } });
  }
  return act(out, `Moved to ${near(to, today)}: ${x.n}`);
}
/** Is it wise to move it there? A plain warning, or nothing. */
export function moveWarning(w: World, ref: { kind: 'learn' | 'task'; id: string }, to: string): string {
  if (ref.kind === 'task') {
    const t = w.tasks.find((x) => x.id === ref.id);
    return t?.due && to > t.due ? `It is due ${shortDate(t.due)}, before that day.` : '';
  }
  const t = w.tops.find((x) => x.id === ref.id),
    e = t && w.dated.find((x) => x.k === 'exam' && x.s === t.s && x.st !== 'skip' && !x.cov && x.d <= to);
  return w.days.get(to)?.off ? 'That is a day off. Nothing is planned on it.' : e ? `That is not before ${e.n}.` : '';
}
/** Everything that can be moved from a row of the plan. Null when it has a day of its own. */
export const refOf = (r: Row, w: World) =>
  canMove(r, w) ? { kind: r.kind as 'learn' | 'task', id: r.ref![0], key: r.key } : null;
export const selfKey = (ref: { kind: 'learn' | 'task'; id: string }) =>
  (ref.kind === 'task' ? 'task:' : 'top:') + ref.id;

// ── one day, changed ─────────────────────────────────────────────────────
const dayRow = (d: string, f: Record<string, Flat>): Change => ({ b: logOf(d), id: d, f: { k: 'day', d, ...f } });
/** "anchor" is the minute from which today is planned again. It is only used when the day is today. */
const again = (d: string, today: string, anchor?: number) => (d === today && anchor != null ? { an: anchor } : {});
export function dayOff(d: string, on: boolean, today: string, to: string | null = null): Act {
  const n = Math.min(60, Math.max(0, to ? gap(d, to) : 0)) + 1,
    days = Array.from({ length: n }, (_, i) => addDays(d, i));
  return act(
    days.map((x) => dayRow(x, { off: on ? 1 : null })),
    !on ? `Studying ${onDay(d, today)}` : n > 1 ? `${n} days off, from ${shortDate(d)}` : `Day off ${onDay(d, today)}`,
  );
}
export const lighterDay = (d: string, on: boolean, today: string, anchor?: number): Act =>
  act(
    [dayRow(d, { lite: on ? 1 : null, ...again(d, today, anchor) })],
    on ? `A light day ${onDay(d, today)}` : 'Back to the usual plan',
  );
/** One class that doesn't take place on one day. The timetable stays as it is. */
export function cancelClass(w: World, id: string, d: string, on: boolean, today: string, anchor?: number): Act {
  const x = w.busy.find((b) => b.id === id),
    old = (w.days.get(d)?.nc as string[]) || [];
  if (!x || !x.days.includes(weekday(d)) || old.includes(id) === on) return nothing;
  const nc = on ? [...old, id] : old.filter((y) => y !== id);
  return act(
    [dayRow(d, { nc: nc.length ? nc : null, ...again(d, today, anchor) })],
    on ? `${x.n} is cancelled ${onDay(d, today)}` : `${x.n} takes place ${onDay(d, today)}`,
  );
}
/** Hours that are taken on this day only. */
export function takeTime(w: World, d: string, a: string, b: string, n: string, today: string, anchor?: number): Act {
  if (!isTime(a) || !isTime(b) || b === a) return nothing;
  const old = w.days.get(d)?.busy || [];
  return act(
    [dayRow(d, { busy: [...old, `${a}-${b} ${words(n, 60) || 'Busy'}`], ...again(d, today, anchor) })],
    `No study ${onDay(d, today)}, ${clock(mins(a))} to ${clock(mins(b))}`,
  );
}
export function giveTimeBack(w: World, d: string, line: string, today: string, anchor?: number): Act {
  const old = w.days.get(d)?.busy || [],
    left = old.filter((x) => x !== line);
  return left.length === old.length
    ? nothing
    : act(
        [dayRow(d, { busy: left.length ? left : null, ...again(d, today, anchor) })],
        `Free again ${onDay(d, today)}`,
      );
}
/** Makes hours of one day repeat every week on these days. */
export function repeatTime(w: World, d: string, line: string, days: number[], id: string, today: string): Act {
  const m = line.match(/^(\d\d:\d\d)-(\d\d:\d\d) ?(.*)$/);
  if (!m || !days.length) return nothing;
  const back = giveTimeBack(w, d, line, today);
  return act(
    [
      ...back.changes,
      {
        b: 'setup',
        id,
        f: { k: 'busy', n: m[3] || 'Busy', days: [...new Set(days)].sort(), a: m[1], b: m[2], t: 'other', from: d },
      },
    ],
    `${m[3] || 'Busy'} repeats${days.length === 7 ? ' every day' : ` on ${listed([...new Set(days)].sort().map((x) => dayName(addDays('2027-01-17', x))))}`}`,
  );
}
/** Is this day different from the student's usual one? */
export const changedDay = (w: World, d: string) => {
  const x = w.days.get(d);
  return !!(x?.off || x?.lite || (x?.nc as string[] | undefined)?.length || x?.busy?.length);
};
/** One tap back to the usual day: no day off, no light day, every class takes place, no extra hours taken. */
export const usualDay = (w: World, d: string, today: string, anchor?: number): Act =>
  changedDay(w, d)
    ? act(
        [dayRow(d, { off: null, lite: null, nc: null, busy: null, ...again(d, today, anchor) })],
        `Your usual day ${onDay(d, today)}`,
      )
    : nothing;
export interface WeekLine {
  /** its Monday, and the last day */
  from: string;
  to: string;
  /** minutes planned on each day, from Monday. Null for a day the plan doesn't reach. */
  mins: (number | null)[];
  plan: number;
  dates: { n: string; d: string }[];
  say: string;
}
/** The weeks after this one, each in one line. A week the plan doesn't reach has its dates only. */
export function weeksAhead(plan: Plan, w: World, n = 4): WeekLine[] {
  const first = addDays(mondayOf(plan.today), 7),
    days = new Map(plan.days.map((x) => [x.d, x]));
  return Array.from({ length: n }, (_, i) => {
    const from = addDays(first, 7 * i),
      to = addDays(from, 6),
      l = Array.from({ length: 7 }, (_, j) => days.get(addDays(from, j))),
      mins = l.map((x) => (x ? sessions(x).reduce((a, r) => a + r.b - r.a, 0) : null)),
      sum = mins.reduce<number>((a, x) => a + (x || 0), 0),
      seen = mins.filter((x) => x != null).length,
      last = mins.reduce<number>((a, x, j) => (x != null ? j : a), 0),
      dates = [
        ...w.dated.filter((e) => e.k !== 'break' && e.st !== 'skip').map((e) => ({ n: e.n, d: e.d })),
        ...w.tasks.filter((t) => t.due && !t.d && !t.rep?.length).map((t) => ({ n: t.n, d: t.due! })),
      ]
        .filter((x) => x.d >= from && x.d <= to)
        .sort((a, b) => a.d.localeCompare(b.d)),
      held = w.dated.find((e) => e.k === 'break' && e.d <= to && (e.b || e.d) >= from),
      hours = !seen
        ? 'Not planned yet'
        : seen < 7
          ? `Planned until ${dayName(addDays(from, last))}: ${long(sum)}`
          : sum
            ? `${long(sum)} planned`
            : 'Nothing planned';
    return { from, to, mins, plan: sum, dates, say: `${hours}${held ? `. No classes: ${held.n}` : ''}` };
  });
}
/** Skips an event, or decides to go after all. */
export const skipDate = (e: Dated, on: boolean): Act =>
  act([{ b: 'events', id: e.id, f: { st: on ? 'skip' : null } }], on ? `Skipped: ${e.n}` : `You are going: ${e.n}`);
