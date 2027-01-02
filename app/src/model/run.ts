// A session that is running: start, stop, go on, past its planned end, on another device, or forgotten.
// The clock itself is only a moment in the day's record (which row, since when, for how long), so nothing is written while
// it runs, and any device can go on with it. Every function here returns the changes of one action, as one list.

import { hhmm, long } from './dates';
import { spentOn, type Row } from './planner';
import { packMarks, readMarks, type Marked, type Question } from './quiz';
// prettier-ignore
import { closeSession, lookAtCode, lookAtMarks, lookAtNote, lookAtPush, lookAtWords,
  type Closed, type Closing, type Look, type Shown,  type Word,
} from './show';
import {
  edited,
  freeze,
  leftOut,
  sessionOf,
  stepsFor,
  stepsOf,
  tidy,
  touch,
  untouched,
  type About,
  type Edit,
  type Session,
  type Step,
} from './steps';
import type { Change, Day, Flat, World } from './types';

const dayChange = (d: string, f: Record<string, Flat>): Change => ({
  b: 'log-' + d.slice(0, 7),
  id: d,
  f: { k: 'day', d, ...f },
});

/** The student's data and the moment. */
export interface Here extends About {
  all: Session[];
  ms: number;
}

// ── the clock ────────────────────────────────────────────────────────────
export interface Clock {
  key: string;
  /** the day it was started on: a session begun before midnight still belongs to that evening */
  d: string;
  since: number;
  /** minutes since the last start, and from earlier sittings of the same work */
  ran: number;
  before: number;
  /** minutes this sitting is meant to take, and what is left of them. Below 0 it runs over. */
  planned: number;
  left: number;
  state: 'on' | 'over' | 'forgotten';
  /** "7 min over", or empty */
  say: string;
  /** when it was forgotten: how long it may really have been, the likeliest first */
  choices: { m: number; say: string }[];
}
/** The day record that holds a running session. A newer one on another day wins. */
const runningDay = (w: World): Day | undefined =>
  [...w.days.values()].filter((x) => x.ri && x.ra).sort((a, b) => b.ra! - a.ra!)[0];

export function clockOf(h: Pick<Here, 'w' | 'all' | 'ms' | 'today'>): Clock | null {
  const day = runningDay(h.w);
  if (!day) return null;
  const key = day.ri!,
    since = day.ra!,
    planned = day.rm || 45,
    // the clocks of two devices are never quite the same
    ran = Math.max(0, Math.floor((h.ms - since) / 6e4)),
    ses = sessionOf(h.all, key, h.today),
    before = Math.max(ses?.m || 0, spentOn(day, key)),
    left = planned - ran;
  const base = { key, d: day.d, since, ran, before, planned, left };
  const most = Math.max(3 * planned, planned + 120);
  if (ran <= most)
    return { ...base, state: left < 0 ? 'over' : 'on', say: left < 0 ? `${long(-left)} over` : '', choices: [] };
  // left running: the last thing that was marked is the best sign of when it ended, unless that was marked just now
  const seen = ses?.at && ses.at > since ? Math.ceil((ses.at - since) / 6e4) : 0,
    list = [
      ...(seen >= 5 && seen <= most ? [{ m: seen, say: `${long(seen)}, until the last step you marked` }] : []),
      { m: planned, say: `${long(planned)}, as planned` },
      ...(ran <= 600 ? [{ m: ran, say: `All of it, ${long(ran)}` }] : []),
      { m: 0, say: 'I did not get to it' },
    ];
  return {
    ...base,
    state: 'forgotten',
    say: 'The clock ran on by itself. How long did you really work?',
    choices: list.filter((x, i) => list.findIndex((y) => y.m === x.m) === i),
  };
}
/** The minutes to count when nobody says otherwise. */
const fair = (c: Clock) => (c.state === 'forgotten' ? c.choices[0].m : c.ran);

const OFF = { ri: null, ra: null, rm: null };
/** Older clocks that still stand in another day's record, after an Undo or from a device that was offline. The newest one counts. */
const others = (h: Here, c: Clock): Change[] =>
  [...h.w.days.values()].filter((x) => x.ri && x.d !== c.d && x.d !== h.today).map((x) => dayChange(x.d, OFF));

/** Stops the clock and keeps the minutes. `an` is the minute from which the rest of the day is laid out again. */
function stop(h: Here, c: Clock, minutes: number, an: number): Change[] {
  const whole = c.before + minutes,
    kept = minutes >= 3,
    at = new Date(h.ms),
    put = (d: string, f: 'sp' | 'sa', v: string | number) => [
      ...(h.w.days.get(d)?.[f] || []).filter((x) => !x.startsWith(c.key + '|')),
      `${c.key}|${v}`,
    ],
    // the minutes, and the time it was stopped, so that the Log can show it while the work is still open
    began = new Date(c.since),
    ended = new Date(Math.min(h.ms, c.since + minutes * 6e4)),
    hm = (t: Date) => hhmm(t.getHours() * 60 + t.getMinutes()),
    line = (d: string) => ({
      sp: put(d, 'sp', whole),
      sa: put(d, 'sa', hm(at)),
      // every sitting is kept with its own hours, not only the last one, so the wheel can draw each where it was
      sw: [...(h.w.days.get(d)?.sw || []), `${c.key}|${hm(began)}|${hm(ended)}`].slice(-60),
    }),
    ses = sessionOf(h.all, c.key, h.today);
  return [
    ...(c.d === h.today
      ? [...others(h, c), dayChange(c.d, { ...OFF, an, ...(kept ? line(c.d) : {}) })]
      : [...others(h, c), dayChange(c.d, OFF), dayChange(h.today, { an, ...(kept ? line(h.today) : {}) })]),
    ...(ses && kept ? [{ b: 'log-' + ses.d.slice(0, 7), id: ses.id, f: { m: whole } }] : []),
  ];
}
/** Starts a row, or goes on with it. Another session that still runs is stopped first, and its minutes are kept. */
export function startRun(h: Here, r: Row, an: number): Change[] {
  const c = clockOf(h);
  if (c?.key === r.key && c.state !== 'forgotten') return []; // tapped twice, or it already runs on another device
  const out = c ? stop(h, c, fair(c), an) : [],
    f = { ri: r.key, ra: h.ms, rm: Math.max(5, r.b - r.a) },
    mine = out.find((x) => x.id === h.today);
  if (mine) Object.assign(mine.f, f);
  else out.push(dayChange(h.today, f));
  return [...out, put(h, r, {})];
}
export function pauseRun(h: Here, an: number, minutes?: number): Change[] {
  const c = clockOf(h);
  return c ? stop(h, c, minutes ?? fair(c), an) : [];
}
/**
 * Minutes worked without the clock, told afterwards, on the work the student picks: work stopped earlier that is still open,
 * or work planned for that day that the clock never saw. Finished work has its own record and takes none. `from` is the
 * minute of the day it began, when the student knows it: then the sitting is drawn where it was. The rest of the plan
 * shrinks by the same minutes.
 */
export function addTime(h: Here, d: string, key: string, m: number, from?: number | null): Change[] {
  const day = h.w.days.get(d),
    had = spentOn(day, key),
    planned = !!day?.pl?.some((x) => x.startsWith(key + '|')),
    ticked = tickedOn(h.w, d).find((x) => x.key === key);
  if (!(m >= 1) || h.w.did.some((x) => x.key === key && x.d === d)) return [];
  const add = Math.min(600, Math.round(m)),
    at = from != null && from >= 0 && from < 1440 ? Math.round(from) : null;
  // ticked off without the clock (by hand or by the student's AI): the minutes become its finished record, so Today shows it
  if (ticked) {
    const t = h.w.tasks.find((x) => x.id === ticked.id),
      now = new Date(h.ms);
    return [
      {
        b: 'log-' + d.slice(0, 7),
        id: `${d}:${key}`,
        f: {
          k: 'did',
          d,
          key,
          n: ticked.n,
          s: t?.s || null,
          m: had + add,
          a: hhmm(
            at == null ? (d === h.today ? now.getHours() * 60 + now.getMinutes() : 1439) : Math.min(1439, at + add),
          ),
          t: 'task',
          ...(at == null && d !== h.today ? { lt: h.today } : {}),
        },
      },
    ];
  }
  if (!day || !(had || planned)) return [];
  const whole = had + add,
    ses = sessionOf(h.all, key, h.today),
    keep = (f: 'sp' | 'sa', v: string) => [...(day[f] || []).filter((x) => !x.startsWith(key + '|')), `${key}|${v}`],
    end = at == null ? 0 : Math.min(1439, at + add),
    was = day.sa?.find((x) => x.startsWith(key + '|'))?.slice(key.length + 1) || '';
  return [
    dayChange(d, {
      sp: keep('sp', String(whole)),
      ...(at == null
        ? {}
        : {
            sa: was && was > hhmm(end) ? day.sa! : keep('sa', hhmm(end)),
            sw: [...(day.sw || []), `${key}|${hhmm(at)}|${hhmm(end)}`].slice(-60),
          }),
    }),
    ...(ses ? [{ b: 'log-' + ses.d.slice(0, 7), id: ses.id, f: { m: Math.max(ses.m || 0, whole) } }] : []),
  ];
}
/** What minutes worked without the clock can go on, on day `d`: open work first, then what was planned and not yet begun. */
export function timeTargets(w: World, d: string): { key: string; n: string }[] {
  const day = w.days.get(d),
    done = new Set(w.did.filter((x) => x.d === d).map((x) => x.key)),
    out = new Map<string, string>();
  for (const e of day?.sp || []) {
    const key = e.slice(0, e.lastIndexOf('|'));
    if (key && !done.has(key)) out.set(key, '');
  }
  for (const e of day?.pl || []) {
    const i = e.indexOf('|'),
      key = e.slice(0, i);
    if (key && !done.has(key) && !ticked(w, key, d)) out.set(key, e.slice(i + 1));
  }
  const l = [...out].map(([key, n]) => ({ key, n }));
  return [
    ...l,
    ...tickedOn(w, d)
      .filter((x) => !done.has(x.key) && !out.has(x.key))
      .map(({ key, n }) => ({ key, n })),
  ];
}
/** Tasks ticked off on day `d` that have no finished record: they took no time that Cadence knows of. */
function tickedOn(w: World, d: string): { id: string; key: string; n: string }[] {
  const pl = w.days.get(d)?.pl || [];
  return w.tasks
    .filter((t) => t.d === d && !w.did.some((x) => x.d === d && taskOf(x.key) === t.id))
    .map((t) => {
      const e = pl.find((x) => taskOf(x.slice(0, x.indexOf('|'))) === t.id);
      return { id: t.id, key: e ? e.slice(0, e.indexOf('|')) : 'task:' + t.id, n: t.n };
    });
}
const taskOf = (key: string) => (key.startsWith('task:') ? key.slice(5).split(/[:#]/)[0] : '');
const ticked = (w: World, key: string, d: string) =>
  !!taskOf(key) && w.tasks.some((t) => t.id === taskOf(key) && t.d === d);
export function moreTime(h: Here, m = 10): Change[] {
  const c = clockOf(h);
  // over time already: the extra minutes count from now. A forgotten clock is asked about first.
  return c && c.state !== 'forgotten'
    ? [dayChange(c.d, { rm: Math.max(c.planned, Math.ceil(c.ran / 5) * 5) + m })]
    : [];
}

// ── the steps while it runs ──────────────────────────────────────────────
/** The steps of a row as they stand now, and the suggested ones that were left out. */
export function stepsNow(h: Here, r: Row) {
  const ses = sessionOf(h.all, r.key, h.today),
    fixed = !!ses?.base?.length,
    // steps written for the task itself (by the student or their AI) win over the ones kept when it was begun
    t = r.kind === 'task' ? h.w.tasks.find((x) => x.id === r.ref?.[0]) : undefined,
    written = !!t?.steps?.some((s) => s.trim()),
    ok = new Set((t?.ok as string[] | null) || []),
    fresh = fixed && !untouched(ses!) && !written ? [] : stepsFor(r, h, ses?.pl || undefined),
    asks = (l: Step[]) => l.filter((s) => s.kind === 'quiz').length,
    // the questions arrived after the start: they may still come in while nothing was marked
    renew =
      fixed &&
      fresh.length > 0 &&
      (asks(fresh) > asks(stepsOf(ses, fresh)) || (written && freeze(fresh).join() !== ses!.base!.join())),
    use = renew ? { ...ses!, base: freeze(fresh) } : ses,
    steps = stepsOf(use, fresh).map((s) => (ok.has(s.n) && s.st < 1 ? { ...s, st: 1 as const } : s));
  return { steps, out: leftOut(use, fresh), ses, base: renew || !fixed ? fresh : null };
}
/** One change in a session's item, together with its steps when they aren't kept yet. */
function put(h: Here, r: Row, f: Record<string, Flat>): Change {
  const { base, ses } = stepsNow(h, r);
  return touch(h, r, base || [], ses && base ? { base: freeze(base), ...f } : f);
}
export function editStep(h: Here, r: Row, e: Edit): Change[] {
  const f = edited(stepsNow(h, r).steps, e);
  return f ? [put(h, r, f)] : [];
}
/** What a student hands in to show a step. */
export type Proof =
  | { quiz: Marked }
  | { text?: string; secs?: number; ticks?: boolean[] }
  | { code: string }
  | { push: { files: number; lines: number } }
  | { got: number; of: number };
const LONG = 400;
/** Looks at what was handed in and keeps it with the step. One change, and one sentence when it isn't enough yet. */
export function handIn(h: Here, r: Row, id: string, p: Proof): { changes: Change[]; look: Look } {
  const s = stepsNow(h, r).steps.find((x) => x.id === id);
  if (!s) return { changes: [], look: { level: 0, part: 0, why: 'This step is no longer there.' } };
  let look: Look,
    got: Flat = null,
    text: string | null = null;
  if ('quiz' in p) {
    const q = p.quiz;
    look = q.guessed
      ? { level: 1, part: 0, why: 'That was faster than the questions can be read, so it counts as your tick.' }
      : !q.marks.some((x) => '+-x'.includes(x.as))
        ? { level: 0, part: 0, why: 'No question was answered yet.' }
        : { level: 2, part: q.score, why: '' };
    if (look.level) got = packMarks(q);
  } else if ('code' in p) look = lookAtCode(p.code);
  else if ('push' in p) look = lookAtPush(p.push);
  else if ('got' in p) {
    look = lookAtMarks(p.got, p.of);
    got = `${p.got}/${p.of}`;
  } else {
    text = p.text?.trim().slice(0, LONG) || null;
    look =
      s.kind === 'file' || s.kind === 'send'
        ? lookAtNote(p.text || '', s.kind)
        : lookAtWords(
            p,
            (s.id === 'say' && s.t && h.bank(s.t)?.must) || [],
            /\b(3|three)( full)? lines\b/i.test(s.how) ? 3 : 1,
          );
  }
  if (look.level === 2 && got == null) got = String(Math.round(look.part * 100) / 100);
  const f: Record<string, Flat> = { ['s_' + id]: look.level || null, ['e_' + id]: look.level ? got : null };
  if (text) f['w_' + id] = text;
  return { changes: look.level || text ? [put(h, r, f)] : [], look };
}

// ── the end ──────────────────────────────────────────────────────────────
export interface End {
  /** alone, with help, not yet. Null when the student only ticked it off. */
  word: Word | null;
  words?: Record<string, Word>;
  /** finish it now, whatever is open */
  anyway?: boolean;
  whole?: boolean;
  lost?: string[];
  /** the student's answer when the clock was forgotten */
  minutes?: number;
  /** a problem solved with the team: help, and kept as the team */
  team?: boolean;
}
/** What the clock says about one session. A clock that was forgotten, or started after the work, says nothing about pace. */
export function measured(
  planned: number,
  c: Clock | null,
  before: number,
  told?: number,
): { m: number; timed: boolean } {
  if (told != null) return { m: Math.max(0, Math.round(told + before)), timed: false };
  if (!c) return { m: before || planned, timed: false };
  const m = Math.max(1, Math.round(fair(c) + before));
  return { m, timed: c.state !== 'forgotten' && m >= 5 && m >= 0.2 * planned };
}
/** What the steps showed, in the form the verdict needs. */
function shownBy(steps: Step[]): Shown[] {
  return steps.map(({ id, kind, st, t, own, got }): Shown => {
    const base: Shown = { id, kind, st, t, own };
    if (st < 2 && !(kind === 'quiz' && Array.isArray(got))) return base;
    if (Array.isArray(got)) return { ...base, quiz: readMarks(got) };
    const [a, b] = String(got || '')
      .split('/')
      .map(Number);
    return { ...base, part: got ? (b ? a / b : a) : null };
  });
}
/** Finishes a row, whether its clock ran or not. The caller adds the record of a coding problem. */
export function endRun(h: Here, r: Row, e: End, minute: number, an: number): Closed {
  const { steps, out, ses } = stepsNow(h, r),
    c = clockOf(h),
    mine = c?.key === r.key ? c : null,
    // what was begun yesterday evening and finished after the day changed belongs to yesterday
    d = mine?.d || h.today,
    day = h.w.days.get(d),
    before = mine?.before ?? Math.max(ses?.m || 0, spentOn(day, r.key)),
    planned = ses?.pl || (mine ? mine.planned + before : r.b - r.a),
    // a problem answered without a clock adds no time: only what a clock measured, or the student typed, counts
    problem = r.kind === 'code' || r.kind === 'again',
    { m, timed } =
      problem && !mine && e.minutes == null ? { m: before, timed: false } : measured(planned, mine, before, e.minutes),
    ended = mine ? endOf(mine, m - before) : hhmm(minute);
  const texts = ['stop', 'mend', 'why'].map((id) => ses?.['w_' + id]).filter((x): x is string => typeof x === 'string'),
    paper = r.kind === 'paper' ? steps.find((s) => s.id === 'paper')?.got : null,
    closing: Closing = {
      ...e,
      steps: shownBy(steps),
      left: out.length,
      marks: typeof paper === 'string' && paper.includes('/') ? paper : null,
      note: texts[0] || null,
      own: steps.filter((s) => s.id.startsWith('task-') && s.st > 0).map((s) => s.n),
      m,
      pl: planned,
      timed,
      a: ended,
    };
  const asks = (id: string): Question | undefined => {
    for (const t of [...new Set(steps.map((s) => s.t).filter((x): x is string => !!x))]) {
      const q = h.bank(t)?.q.find((x) => x.i === id);
      if (q) return q;
    }
  };
  const done = closeSession(h.w, r, closing, h.slips, d, asks);
  if (ses) done.changes.push({ b: 'log-' + ses.d.slice(0, 7), id: ses.id, f: { ...tidy(ses), m, c: d } });
  if (mine) done.changes.push(...others(h, mine));
  if (mine && d !== h.today) done.changes.push(dayChange(d, OFF), dayChange(h.today, { an }));
  else done.changes.push(dayChange(h.today, { an, ...(mine ? OFF : {}) }));
  return done;
}
/** The time of day at which it ended: now, or for a forgotten clock the start and the real minutes. */
function endOf(c: Clock, minutes: number) {
  const end = new Date(c.since + Math.max(1, minutes) * 6e4);
  return hhmm(end.getHours() * 60 + end.getMinutes());
}
