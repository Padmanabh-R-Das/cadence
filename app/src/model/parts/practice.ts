// Coding practice on five tracks: what is solved alone, where the student should be, today's problems, and what is weak.
// A problem has one record, whichever track it sits in: solving "Two Sum" for LeetCode also counts in Striver's sheet.

import { addDays, gap, shortDate } from '../dates';
import type { Change, Flat, Problem, World } from '../types';
import { act, count, dueToday, nothing, openDays, restDays, type Act } from './shared';
import type { Parts } from './types';

/** A free page for a problem whose own page costs money. "close" marks one that is nearly, but not exactly, the same. */
export interface Free {
  at: string;
  url: string;
  close?: boolean;
}
export interface Prob {
  key: string;
  n: string;
  url: string;
  /** "", "Easy", "Medium", "Hard" or a Codeforces rating */
  lv: string;
  /** extra: if you have time. It is never counted as missing. */
  opt?: boolean;
  /** its own page is only for paying members */
  paid?: boolean;
  free?: Free[];
  /** no free page is known: a search for it */
  look?: string;
}
/** The page the Open button goes to: a free one wherever one exists. */
export const openUrl = (x: Prob) => x.free?.[0]?.url || x.look || x.url;
export interface TrackStep {
  n: string;
  why: string;
  /** where the same idea is used in contests (A2Z only): one line */
  use?: string;
  list: Prob[];
}
export interface TrackDef {
  id: string;
  n: string;
  what: string;
  url: string;
  of: number;
  steps: TrackStep[];
}

/** alone, with help, or couldn't. "team" is solved together with others: good practice, but not the same as alone. */
export type How = 'alone' | 'help' | 'no' | 'team';
/** "skip" was left out by the student, "new" was never tried */
export type Mark = How | 'skip' | 'new';
const MARK: Record<string, Mark> = { solo: 'alone', help: 'help', no: 'no', team: 'team', skip: 'skip' };
const STORED: Record<How, string> = { alone: 'solo', help: 'help', no: 'no', team: 'team' };
export const markOf = (p: Problem | undefined): Mark => (p ? MARK[p.st] || 'new' : 'new');
const isTried = (m: Mark): m is How => m !== 'new' && m !== 'skip';

/** Minutes one problem usually takes. Solving it again takes about half. */
/**
 * How long practice takes on a day: one source for the set-up's words, the Practice page and Today's block. The student's own
 * choice, otherwise one study session.
 */
export const practiceMinutes = (me: { ptime?: unknown; len?: unknown }) => Number(me.ptime) || Number(me.len) || 45;

export function minutesFor(lv: string, again = false): number {
  const r = Number(lv) || 0,
    m = r ? (r <= 900 ? 30 : r <= 1300 ? 45 : 60) : lv === 'Easy' ? 25 : lv === 'Hard' ? 60 : 45;
  return again ? Math.max(15, Math.round(m / 10) * 5) : m;
}

/** Solved alone: it comes back after 7 days, then after 30, then it is yours. With help: 2, 7, then every 21. */
const ALONE = [7, 30],
  HELP = [2, 7, 21];
const FIELDS = ['st', 'd', 'n', 'h', 'f', 'sg', 'nx', 'pre', 'n2', 'url', 'file', 'out'];
type Fields = Record<string, Flat>;
const pack = (p: Problem | undefined) =>
  p ? JSON.stringify(Object.fromEntries(FIELDS.filter((k) => p[k] != null).map((k) => [k, p[k]]))) : '';
function unpack(x: unknown): Fields | null {
  if (typeof x !== 'string' || !x) return null;
  try {
    const y = JSON.parse(x);
    return y && typeof y === 'object' && !Array.isArray(y) ? y : null;
  } catch {
    return null;
  }
}
/** The record as it was this morning. A second answer on one day corrects the first: it isn't another try. */
const morning = (p: Problem | undefined, today: string): Problem | undefined =>
  p && p.d === today && typeof p.pv === 'string'
    ? p.pv
      ? ({ id: p.id, k: 'p', ...unpack(p.pv) } as Problem)
      : undefined
    : p;
/** Every field is written each time, so that nothing of an older record shines through. */
const record = (was: Problem | undefined, f: Fields): Fields => ({
  k: 'p',
  ...Object.fromEntries(FIELDS.map((k) => [k, null])),
  n: was?.n || 0,
  h: (was?.h as number) || null,
  f: (was?.f as number) || null,
  ...f,
  pv: pack(was),
});
/**
 * What an answer changes in a problem's record. With help, or with the team, it keeps returning until it is solved
 * alone. What didn't work returns in 2 days. After three tries that failed it rests for a week, because an easier
 * problem helps more by then.
 */
export function answered(p: Problem | undefined, how: How, today: string): Fields {
  const was = morning(p, today),
    old = markOf(was),
    same = how === 'alone' ? old === 'alone' : how !== 'no' && (old === 'help' || old === 'team'),
    sg = same && typeof was!.sg === 'number' ? was!.sg + 1 : same ? 1 : 0,
    failed = ((was?.f as number) || 0) + (how === 'no' ? 1 : 0),
    wait = how === 'alone' ? ALONE[sg] : how === 'no' ? (failed >= 3 ? 7 : 2) : HELP[Math.min(sg, 2)];
  return record(was, {
    st: STORED[how],
    d: today,
    n: (was?.n || 0) + 1,
    h: ((was?.h as number) || 0) + (how === 'help' ? 1 : 0) || null,
    f: failed || null,
    sg,
    nx: wait ? addDays(today, wait) : null,
  });
}
type Named = Pick<Prob, 'key' | 'n' | 'url'>;
const row = (x: Named, f: Fields, file?: string): Change => ({
  b: 'practice',
  id: x.key,
  f: { ...f, n2: x.n, url: x.url || null, file: file?.slice(0, 200) || null },
});

/**
 * Alone, with help, with the team, or couldn't. It says at once when the problem returns.
 * With a file from the code check the answer rests on work that was shown, not only on the student's word.
 */
export function answer(w: World, x: Named, how: How, today: string, file?: string): Act {
  const f = answered(w.probs.get(x.key), how, today),
    back = f.nx ? ` It comes back in ${gap(today, String(f.nx))}\u00a0days.` : ' It is yours now.';
  const say = {
    alone: 'Solved alone',
    help: 'Solved with help',
    team: 'Solved with the team',
    no: 'Tried, not solved',
  }[how];
  return act([row(x, f, file)], `${say}: ${x.n}.${back}`);
}
/** Left out by the student. It is never offered again and never counted as missing. */
export const skipProblem = (w: World, x: Named, today: string): Act =>
  act([row(x, record(morning(w.probs.get(x.key), today), { st: 'skip', d: today }))], `Left out: ${x.n}`);
/** Solved before Cadence. It counts as solved alone, but not as this week's work, and it doesn't come back by itself. */
const known = (w: World, x: Named, today: string): Change =>
  row(x, record(morning(w.probs.get(x.key), today), { st: 'solo', d: today, pre: 1, sg: 0 }));
export const solvedBefore = (w: World, x: Named, today: string): Act =>
  act([known(w, x, today)], `Solved before: ${x.n}`);
/** Marks all of a step that was never tried as known, to start where one really is. Tried ones keep their marks. */
export function knowStep(def: TrackDef, i: number, w: World, today: string): Act {
  const l = def.steps[i - 1]?.list.filter((x) => !x.opt && markOf(w.probs.get(x.key)) === 'new') || [];
  return l.length
    ? act(
        l.map((x) => known(w, x, today)),
        `${def.steps[i - 1].n}: ${count(l.length, 'problem')} marked as solved before`,
      )
    : nothing;
}
const knownAll = (l: Named[], w: World, today: string, say: string): Act => {
  const fresh = [...new Map(l.map((x) => [x.key, x])).values()].filter((x) => markOf(w.probs.get(x.key)) === 'new');
  return fresh.length
    ? act(
        fresh.map((x) => known(w, x, today)),
        `${say}${count(fresh.length, 'problem')} marked as solved before`,
      )
    : nothing;
};
/** For students who arrive with work behind them: every step up to and with this one is known. Tried problems keep their marks. */
export const knowUpTo = (def: TrackDef, i: number, w: World, today: string): Act =>
  knownAll(
    def.steps.slice(0, Math.max(0, i)).flatMap((s) => s.list.filter((x) => !x.opt)),
    w,
    today,
    `${def.n}: `,
  );
/** The same by number: "I solved the first 200", in the order of the list. */
export const knowFirst = (def: TrackDef, n: number, w: World, today: string): Act => {
  const l = def.steps.flatMap((s) => s.list.filter((x) => !x.opt));
  return knownAll([...new Map(l.map((x) => [x.key, x])).values()].slice(0, Math.max(0, n)), w, today, `${def.n}: `);
};
/** The same for a list the student pasted. */
export const knowThese = (l: Named[], w: World, today: string): Act => knownAll(l, w, today, '');

/** Takes the last mark back. The earlier one returns exactly as it was. */
export function takeBack(w: World, key: string): Act {
  const p = w.probs.get(key),
    old = unpack(p?.pv);
  if (!p || typeof p.pv !== 'string' || (p.pv && !old)) return nothing;
  return act(
    [
      {
        b: 'practice',
        id: key,
        f: old ? { ...Object.fromEntries(FIELDS.map((k) => [k, null])), ...old, pv: null } : { del: 1 },
      },
    ],
    `Taken back: ${nameOf(p)}`,
  );
}

/** Is this track switched on? A2Z follows the older switch until it has a row of its own. */
export function trackOn(w: World, parts: Parts, id: string): boolean {
  if (w.me.practice === 'off') return false;
  const x = parts.tracks.get(id);
  return x ? !!x.on : id === 'a2z';
}

export type StepState = 'done' | 'again' | 'now' | 'begun' | 'ahead' | 'read';
export interface StepView {
  i: number;
  n: string;
  why: string;
  use?: string;
  of: number;
  alone: number;
  help: number;
  no: number;
  /** problems nobody has to solve, and how many of them are solved alone all the same */
  opt: number;
  extra: number;
  /**
   * done: enough is solved alone. again: all tried, some still have to be solved alone. now: the step the student is on.
   * begun: started, but not the current one. ahead: nothing tried yet. read: no problems, only something to read.
   */
  state: StepState;
}
export interface TrackView {
  id: string;
  n: string;
  what: string;
  url: string;
  on: boolean;
  /** problems that count: extra ones and those the student left out are not among them */
  of: number;
  alone: number;
  /** extra problems solved alone, beyond "alone" */
  extra: number;
  /** solved with help or with the team, not yet alone */
  help: number;
  no: number;
  /** solved alone that should be there this morning. Null without a target and a date. */
  due: number | null;
  /** how many are missing to that. 0 when on track, null when there is no target. */
  behind: number | null;
  target: { to: number; by: string; from: string } | null;
  /** problems to solve alone each study day from today to reach the target, one decimal. Null without a target. */
  perDay: number | null;
  /** the step the student is on. Null when every problem was tried. */
  step: StepView | null;
  steps: StepView[];
  next: Prob | null;
  /** why this one, in one line */
  why: string;
}

/** Codeforces steps are rating bands. One moves up after 10 solved alone there, 6 of the last 8 tries alone. */
const UP = { alone: 10, last: 8, need: 6 };
function band(step: TrackStep, w: World) {
  const tried = step.list
      .map((x) => w.probs.get(x.key))
      .filter((p): p is Problem => !!p && !p.pre && isTried(markOf(p)))
      .sort((a, b) => (a.d + a.id < b.d + b.id ? -1 : 1)),
    before = step.list.filter((x) => w.probs.get(x.key)?.pre).length,
    alone = (l: Problem[]) => l.filter((p) => markOf(p) === 'alone').length,
    last = tried.slice(-UP.last);
  return { alone: alone(tried) + before, last: alone(last), tried: last.length, before };
}
function passed(def: TrackDef, step: TrackStep, w: World): boolean {
  if (def.id !== 'cf') return false;
  const b = band(step, w);
  // a band marked as solved before is taken at the student's word
  return b.before >= UP.alone || (b.alone >= UP.alone && b.tried >= UP.last && b.last >= UP.need);
}
export interface LevelUp {
  /** the rating the student is at, and the one above it */
  at: string;
  next: string | null;
  alone: number;
  needAlone: number;
  /** solved alone among the last tries, and how many tries that looks at */
  last: number;
  tried: number;
  needLast: number;
  say: string;
}
/** What is missing to move up to harder problems. Null for tracks that don't have levels. */
export function levelUp(def: TrackDef, w: World, parts: Parts): LevelUp | null {
  if (def.id !== 'cf') return null;
  const i = stepAt(def, w, parts);
  if (i < 0) return null;
  const s = def.steps[i],
    b = band(s, w),
    next = def.steps[i + 1]?.n || null,
    a = Math.max(0, UP.alone - b.alone);
  const last =
    b.tried < UP.last
      ? `${count(UP.last - b.tried, 'more try', 'more tries')} before the last ${UP.last} can be judged`
      : `${b.last} of your last ${UP.last} were alone, ${UP.need} are needed`;
  return {
    at: s.n,
    next,
    alone: b.alone,
    needAlone: UP.alone,
    last: b.last,
    tried: b.tried,
    needLast: UP.need,
    say: !next
      ? 'This is the highest level here.'
      : a
        ? `${next} opens after ${count(a, 'more problem')} solved alone, with ${UP.need} of the last ${UP.last} alone.`
        : `${next} is close: ${last}.`,
  };
}
const fresh = (w: World, s: TrackStep) => s.list.filter((x) => !x.opt && markOf(w.probs.get(x.key)) === 'new');

/** The step to work on: from the one the student chose onwards, then the ones before it. */
function stepAt(def: TrackDef, w: World, parts: Parts): number {
  const chosen = Number(parts.tracks.get(def.id)?.st || (def.id === 'a2z' ? w.me.pstep : 0) || 1),
    from = Math.max(0, Math.min(def.steps.length - 1, chosen - 1)),
    order = def.steps.map((_, i) => i).sort((a, b) => Number(a < from) - Number(b < from) || a - b),
    open = order.filter((i) => fresh(w, def.steps[i]).length > 0);
  return open.find((i) => !passed(def, def.steps[i], w)) ?? open[0] ?? -1;
}

/** The keys of a track, each once, although a problem may sit in two of its steps. The lists never change. */
const kept = new WeakMap<TrackDef, { core: string[]; extra: string[] }>();
function keysOf(def: TrackDef) {
  let x = kept.get(def);
  if (!x) {
    const of = (opt: boolean) => [
      ...new Set(def.steps.flatMap((s) => s.list.filter((y) => !!y.opt === opt).map((y) => y.key))),
    ];
    kept.set(def, (x = { core: of(false), extra: of(true) }));
  }
  return x;
}
/** Everything one track's screen needs. */
export function trackView(def: TrackDef, w: World, parts: Parts, today: string, rest = restDays(w)): TrackView {
  const at = stepAt(def, w, parts),
    set = parts.tracks.get(def.id);
  const steps = def.steps.map((s, i): StepView => {
    const marks = s.list.filter((x) => !x.opt).map((x) => markOf(w.probs.get(x.key))),
      opt = s.list.filter((x) => x.opt),
      n = (m: Mark) => marks.filter((x) => x === m).length,
      of = marks.length - n('skip'),
      alone = n('alone'),
      tried = marks.length - n('new');
    const state: StepState = !s.list.length
      ? 'read'
      : alone >= of || passed(def, s, w)
        ? 'done'
        : i === at
          ? 'now'
          : tried === marks.length
            ? 'again'
            : tried
              ? 'begun'
              : 'ahead';
    return {
      i: i + 1,
      n: s.n,
      why: s.why,
      ...(s.use ? { use: s.use } : {}),
      of,
      alone,
      help: n('help') + n('team'),
      no: n('no'),
      opt: opt.length,
      extra: opt.filter((x) => markOf(w.probs.get(x.key)) === 'alone').length,
      state,
    };
  });
  // a problem that sits in two steps of one track counts once
  const keys = keysOf(def),
    each = (l: string[]) => l.map((k) => markOf(w.probs.get(k))),
    all = each(keys.core),
    total = (m: Mark) => all.filter((x) => x === m).length,
    alone = total('alone');
  const target =
    set?.to && set.by && set.from && set.by >= set.from ? { to: set.to, by: set.by, from: set.from } : null;
  const due = target
    ? Math.min(target.to, Math.floor(dueToday(rest, { ...target, v0: Math.min(set!.v0 || 0, target.to) }, today)))
    : null;
  const left = target ? openDays(rest, today, addDays(target.by, 1)) : 0;
  return {
    id: def.id,
    n: def.n,
    what: def.what,
    url: def.url,
    on: trackOn(w, parts, def.id),
    of: all.length - total('skip'),
    alone,
    extra: each(keys.extra).filter((x) => x === 'alone').length,
    help: total('help') + total('team'),
    no: total('no'),
    due,
    behind: due == null ? null : Math.max(0, due - alone),
    target,
    perDay: !target
      ? null
      : alone >= target.to
        ? 0
        : left > 0
          ? Math.ceil((10 * (target.to - alone)) / left) / 10
          : null,
    step: at < 0 ? null : steps[at],
    steps,
    next: at < 0 ? null : fresh(w, def.steps[at])[0] || null,
    why:
      at < 0
        ? ''
        : def.id === 'cf'
          ? `${def.steps[at].n} is your level now.`
          : `The next one in ${def.steps[at].n}, step ${at + 1} of ${def.steps.length}.`,
  };
}
export function trackViews(defs: TrackDef[], w: World, parts: Parts, today: string): TrackView[] {
  const rest = restDays(w);
  return defs.map((d) => trackView(d, w, parts, today, rest));
}

export interface PracticeItem extends Prob {
  track: string;
  step: string;
  kind: 'again' | 'new';
  /** minutes it usually takes */
  m: number;
  /** how it went last time, and when */
  last?: How;
  since?: string;
  /** one line: why it is here today */
  why: string;
  /** it takes longer than the whole time of today: begin it, and go on tomorrow */
  part?: boolean;
}
const WHY: Record<How, string> = {
  alone: 'You solved it alone. Check that it stayed.',
  help: 'Last time with help. Now alone, from a blank file.',
  team: 'Last time with the team. Now alone, from a blank file.',
  no: "It didn't work last time. Read one hint first, then try again.",
};
export interface PracticeToday {
  /** false when every track is off or practice is paused: then nothing is offered, and nothing is missing */
  on: boolean;
  time: number;
  /** minutes of what is offered below */
  used: number;
  items: PracticeItem[];
  /** problems answered today */
  done: (Prob & { how: How })[];
  /** problems due to be solved again that didn't fit into today's time */
  waiting: number;
  /** the next new problem after today's, for anyone who has time left */
  more: PracticeItem | null;
}

/** The new problems of one track in the order they will be met, up to a number. */
function queue(def: TrackDef, w: World, parts: Parts, max: number): PracticeItem[] {
  const out: PracticeItem[] = [],
    at = stepAt(def, w, parts);
  if (at < 0) return out;
  const steps = [...def.steps.slice(at), ...def.steps.slice(0, at)];
  for (const s of steps) {
    if (s !== steps[0] && passed(def, s, w)) continue;
    for (const x of fresh(w, s)) {
      if (out.length >= max) return out;
      out.push({ ...x, track: def.id, step: s.n, kind: 'new', m: minutesFor(x.lv), why: `New, from ${s.n}` });
    }
  }
  return out;
}
/** Tracks in the order they are served: the one furthest behind its own line first, the rest take turns by day. */
function served(defs: TrackDef[], w: World, parts: Parts, today: string): TrackDef[] {
  const on = defs.filter((d) => trackOn(w, parts, d.id)),
    turn = gap(w.me.made || today, today),
    rest = restDays(w);
  const late = new Map(
    on.map((d) => {
      if (!parts.tracks.get(d.id)?.to) return [d.id, 0];
      const v = trackView(d, w, parts, today, rest);
      return [d.id, v.target && v.behind ? v.behind / v.target.to : 0];
    }),
  );
  return on
    .map((d, i) => ({ d, i: (((i - turn) % on.length) + on.length) % on.length }))
    .sort((a, b) => late.get(b.d.id)! - late.get(a.d.id)! || a.i - b.i)
    .map((x) => x.d);
}
/** The next new problems of all tracks that are on, taking turns. The planner takes them one by one. */
export function nextProblems(defs: TrackDef[], w: World, parts: Parts, today: string, max = 150): PracticeItem[] {
  const lists = served(defs, w, parts, today).map((d) => queue(d, w, parts, max)),
    out = new Map<string, PracticeItem>();
  for (let i = 0; out.size < max && lists.some((l) => i < l.length); i++)
    for (const l of lists) if (l[i] && !out.has(l[i].key) && out.size < max) out.set(l[i].key, l[i]);
  return [...out.values()];
}

const nameOf = (p: Problem) => String(p.n2 || p.id);
/** Today's problems in order: what is due again first, then new ones, and never more than the time allows. */
export function practiceToday(defs: TrackDef[], w: World, parts: Parts, today: string, time: number): PracticeToday {
  const at = new Map<string, { track: string; step: string; x: Prob }>();
  for (const d of defs)
    for (const s of d.steps) for (const x of s.list) if (!at.has(x.key)) at.set(x.key, { track: d.id, step: s.n, x });
  const prob = (p: Problem): Prob =>
    at.get(p.id)?.x || { key: p.id, n: nameOf(p), url: typeof p.url === 'string' ? p.url : '', lv: '' };
  const all = [...w.probs.values()],
    done = all
      .filter((p) => p.d === today && !p.pre && isTried(markOf(p)))
      .sort((a, b) => (a.u || 0) - (b.u || 0) || (a.id < b.id ? -1 : 1))
      .map((p) => ({ ...prob(p), how: markOf(p) as How }));
  const paused = typeof w.me.nocode === 'string' && today < w.me.nocode,
    on = !paused && defs.some((d) => trackOn(w, parts, d.id));
  if (!on) return { on, time: 0, used: 0, items: [], done, waiting: 0, more: null };
  let left = time - done.reduce((n, x) => n + minutesFor(x.lv, (w.probs.get(x.key)?.n || 1) > 1), 0);
  const items: PracticeItem[] = [],
    again = all
      .filter((p) => p.nx && p.nx <= today && p.d !== today && markOf(p) !== 'skip')
      .sort((a, b) => (a.nx! + a.id < b.nx! + b.id ? -1 : 1));
  let waiting = 0;
  for (const p of again) {
    const x = prob(p),
      m = minutesFor(x.lv, true),
      how = markOf(p);
    if (m > left || how === 'new') {
      waiting++;
      continue;
    }
    left -= m;
    items.push({
      ...x,
      track: at.get(p.id)?.track || '',
      step: at.get(p.id)?.step || '',
      kind: 'again',
      m,
      last: how as How,
      since: p.d,
      why: WHY[how as How],
    });
  }
  // while something due didn't fit, no new problem is offered: the debt would only grow
  const coming = nextProblems(defs, w, parts, today, 40),
    full = new Set<string>();
  let more: PracticeItem | null = null;
  for (const x of coming) {
    if (waiting || full.has(x.track) || x.m > left) {
      full.add(x.track);
      more ||= x;
      continue;
    }
    left -= x.m;
    items.push(x);
  }
  // Someone with little time a day would otherwise never get a problem at all: they begin one, and go on tomorrow
  if (!items.length && !done.length && time >= 15) {
    const p = again.find((x) => markOf(x) !== 'new'),
      x: PracticeItem | undefined = p
        ? {
            ...prob(p),
            track: at.get(p.id)?.track || '',
            step: at.get(p.id)?.step || '',
            kind: 'again',
            m: time,
            last: markOf(p) as How,
            since: p.d,
            why: WHY[markOf(p) as How],
          }
        : coming[0] && { ...coming[0], m: time };
    if (x) {
      items.push({ ...x, part: true });
      if (p) waiting--;
      if (more?.key === x.key) more = coming[1] || null;
    }
  }
  if (!more && !coming.length) {
    // everything on the lists was tried: an extra one, for anyone who wants it
    for (const d of defs.filter((x) => trackOn(w, parts, x.id)))
      for (const s of d.steps) {
        const x = s.list.find((y) => y.opt && markOf(w.probs.get(y.key)) === 'new');
        if (x && !more)
          more = { ...x, track: d.id, step: s.n, kind: 'new', m: minutesFor(x.lv), why: 'Extra, if you have time' };
      }
  }
  return { on, time, used: items.reduce((n, x) => n + x.m, 0), items, done, waiting, more };
}

export interface Weak {
  track: string;
  trackName: string;
  step: number;
  n: string;
  tried: number;
  alone: number;
  help: number;
  no: number;
  /** one plain line, such as "5 of 7 needed help or didn't work yet" */
  say: string;
}
/**
 * Steps where the student needs help often. It takes at least four problems tried in a step, and nearly half of them
 * without an answer of one's own, before anything is called weak. Fewer say nothing yet.
 */
export function weakSteps(defs: TrackDef[], w: World, max = 5): Weak[] {
  const out: (Weak & { share: number })[] = [],
    seen = new Set<string>();
  for (const d of defs)
    d.steps.forEach((s, i) => {
      const l = s.list.map((x) => w.probs.get(x.key)).filter((p): p is Problem => !!p && !p.pre && isTried(markOf(p)));
      if (l.length < 4) return;
      const open = l.filter((p) => markOf(p) !== 'alone'),
        // solved alone in the end, but only after several tries
        hard = l.filter((p) => markOf(p) === 'alone' && ((p.f as number) || 0) + ((p.h as number) || 0) >= 2),
        share = (open.length + hard.length / 2) / l.length,
        same = l
          .map((p) => p.id)
          .sort()
          .join();
      if (share < 0.45 || seen.has(same)) return;
      seen.add(same); // two tracks may hold the same problems: say it once
      out.push({
        track: d.id,
        trackName: d.n,
        step: i + 1,
        n: s.n,
        tried: l.length,
        alone: l.length - open.length,
        help: open.filter((p) => markOf(p) !== 'no').length,
        no: open.filter((p) => markOf(p) === 'no').length,
        say: open.length
          ? `${open.length} of ${l.length} needed help or didn't work yet`
          : `${hard.length} of ${l.length} took three tries or more`,
        share,
      });
    });
  return out
    .sort((a, b) => b.share - a.share || b.tried - a.tried || (a.n < b.n ? -1 : 1))
    .slice(0, max)
    .map(({ share: _, ...x }) => (void _, x));
}

export interface Week {
  alone: number;
  help: number;
  no: number;
}
/** How seven days went, up to and with this day. Each problem counts once, with its latest answer. */
export function practiceWeek(w: World, today: string): Week {
  const from = addDays(today, -6),
    out = { alone: 0, help: 0, no: 0 };
  for (const p of w.probs.values()) {
    const m = markOf(p);
    if (!p.pre && p.d >= from && p.d <= today && isTried(m)) out[m === 'team' ? 'help' : m]++;
  }
  return out;
}
/** One sentence on the week. Before an exam, and when there is nothing to say, it is empty. */
export function weekLine(w: World, today: string): string {
  const x = practiceWeek(w, today);
  if (restDays(w).has(today) || !(x.alone + x.help)) return '';
  return `This week: ${count(x.alone, 'problem')} alone${x.help ? `, ${x.help} with help` : ''}.`;
}

export interface Back extends Prob {
  due: string;
  last: How;
  since: string;
}
/** Everything that is waiting to be solved again, the earliest first, and when. */
export function comingBack(defs: TrackDef[], w: World, today: string): { now: Back[]; later: Back[] } {
  const at = new Map(defs.flatMap((d) => d.steps.flatMap((s) => s.list.map((x) => [x.key, x] as const))));
  const all = [...w.probs.values()]
    .filter((p) => p.nx && isTried(markOf(p)))
    .sort((a, b) => (a.nx! + a.id < b.nx! + b.id ? -1 : 1))
    .map((p): Back => ({
      ...(at.get(p.id) || { key: p.id, n: nameOf(p), url: String(p.url || ''), lv: '' }),
      due: p.nx!,
      last: markOf(p) as How,
      since: p.d,
    }));
  return { now: all.filter((x) => x.due <= today), later: all.filter((x) => x.due > today) };
}

export interface StepLine extends Prob {
  mark: Mark;
  /** solved before Cadence, by the student's word */
  before: boolean;
  /** the day it returns */
  due: string | null;
  /** the last mark can be taken back */
  undo: boolean;
}
/** The problems of one step, with the student's marks. */
export const stepList = (def: TrackDef, i: number, w: World): StepLine[] =>
  (def.steps[i - 1]?.list || []).map((x) => {
    const p = w.probs.get(x.key);
    return { ...x, mark: markOf(p), before: !!p?.pre, due: p?.nx || null, undo: typeof p?.pv === 'string' };
  });

// ── tracks: on or off, where to begin, target ────────────────────────────
const setRow = (id: string, f: Fields): Change => ({ b: 'setup', id: 'track-' + id, f: { k: 'track', ...f } });
/** Turns a track on or off. Marks are kept. Turning the last one off pauses practice as a whole. */
export function switchTrack(defs: TrackDef[], w: World, parts: Parts, id: string, on: boolean): Act {
  const def = defs.find((d) => d.id === id);
  if (!def || trackOn(w, parts, id) === on) return nothing;
  const out = [setRow(id, { on: on ? 1 : 0 })],
    others = defs.filter((d) => d.id !== id);
  if (on && w.me.practice === 'off') {
    // practice was off as a whole: only the track that was tapped comes on
    out.push({ b: 'setup', id: 'me', f: { k: 'me', practice: 'a2z' } });
    for (const d of others) if (d.id === 'a2z' || parts.tracks.get(d.id)?.on) out.push(setRow(d.id, { on: 0 }));
  }
  if (!on && !others.some((d) => trackOn(w, parts, d.id)))
    out.push({ b: 'setup', id: 'me', f: { k: 'me', practice: 'off' } });
  return act(out, on ? `${def.n} is on` : `${def.n} is off. Your marks are kept.`);
}
/** Begins at this step. The steps before it come after the last one, unless they are marked as known. */
export const beginAt = (def: TrackDef, w: World, parts: Parts, i: number): Act =>
  i >= 1 && i <= def.steps.length
    ? act(
        [setRow(def.id, { on: trackOn(w, parts, def.id) ? 1 : 0, st: i })],
        `${def.n} begins at ${def.steps[i - 1].n}`,
      )
    : nothing;
/** A target is counted from the day it is set, and from what was already solved by then. */
export function setTarget(v: TrackView, to: number, by: string, today: string): Act {
  if (targetProblem(v, to, by, today)) return nothing;
  return act(
    [setRow(v.id, { on: v.on ? 1 : 0, to, by, from: today, v0: v.alone })],
    `${v.n}: ${to} alone by ${shortDate(by)}`,
  );
}
export const clearTarget = (v: TrackView): Act =>
  v.target ? act([setRow(v.id, { to: null, by: null, from: null, v0: null })], `${v.n}: no target now`) : nothing;

/** Is this target sensible? Returns a plain reason when it isn't, else nothing. */
export function targetProblem(v: TrackView, to: number, by: string, today: string): string {
  if (!Number.isInteger(to) || to < 1) return 'Choose how many problems.';
  if (to > v.of) return `This track has ${count(v.of, 'problem')}.`;
  if (to <= v.alone) return `You have already solved ${count(v.alone, 'problem')} alone. Choose a higher number.`;
  if (by <= today) return 'Choose a day after today.';
  return '';
}

/** How many were newly solved alone in this track during the last two weeks. Solving one again adds nothing. */
export function paceOf(def: TrackDef, w: World, today: string, days = 14): { alone: number; days: number } {
  const from = addDays(today, 1 - days),
    keys = new Set(def.steps.flatMap((s) => s.list.map((x) => x.key)));
  return {
    days,
    alone: [...w.probs.values()].filter(
      (p) => keys.has(p.id) && !p.pre && !p.sg && markOf(p) === 'alone' && p.d >= from && p.d <= today,
    ).length,
  };
}
/** "about 2 a day", "about 4 a week", "about one every 10 days" */
export const perDayWords = (n: number) =>
  n >= 0.95
    ? `about ${n % 1 > 0.05 ? n.toFixed(1) : Math.round(n)} a\u00a0day`
    : n * 7 >= 1.5
      ? `about ${Math.round(n * 7)} a\u00a0week`
      : `about one every ${Math.round(1 / Math.max(n, 0.01))}\u00a0days`;
/** One honest line on a target: what it asks for, and where the pace of the last two weeks leads. */
export function targetLine(v: TrackView, pace: { alone: number; days: number }, today: string): string {
  const t = v.target;
  if (!t) return '';
  const left = t.to - v.alone;
  if (left <= 0) return 'You are there. Set the next one when you like.';
  if (today > t.by)
    return `The day has passed with ${count(left, 'problem')} to go. Choose a new day or a smaller number.`;
  const asks = v.perDay
    ? `${count(left, 'problem')} to go: ${perDayWords(v.perDay)}, days off not counted.`
    : `${count(left, 'problem')} to go, and no study day is left before it.`;
  if (!pace.alone)
    return `${asks} Nothing was solved alone here in the last two weeks, so there is no pace to compare yet.`;
  const reach = addDays(today, Math.ceil((left * pace.days) / pace.alone));
  return `${asks} You solved ${pace.alone} in the last two weeks. ${
    reach <= t.by ? 'At that pace you arrive in time.' : `At that pace you arrive on ${shortDate(reach)}.`
  }`;
}
/** The view of a track as if this target were set today, so that its form can say what it asks for. */
export const tryTarget = (def: TrackDef, w: World, parts: Parts, to: number, by: string, today: string): TrackView => {
  const v = trackView(def, w, parts, today),
    set = {
      ...(parts.tracks.get(def.id) || { id: def.id, k: 'track', on: v.on ? 1 : 0 }),
      to,
      by,
      from: today,
      v0: v.alone,
    };
  return trackView(def, w, { ...parts, tracks: new Map(parts.tracks).set(def.id, set) }, today);
};
