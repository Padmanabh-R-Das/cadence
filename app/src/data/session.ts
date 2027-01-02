// The session that is running, for the screens: what to show, and one function for each thing a student can do in it.
// The rules are in src/model (steps.ts, run.ts, show.ts). Here they meet the stored data. One action is one write.

import { computed } from '@preact/signals';
import { arrived, bankOf, ready } from '../content/checks';
import { minuteOf, up5 } from '../model/dates';
import type { Row } from '../model/planner';
import { pickQuiz, type Asked } from '../model/quiz';
import {
  addTime as addMinutes,
  clockOf,
  editStep,
  endRun,
  handIn,
  moreTime,
  pauseRun,
  startRun,
  stepsNow,
  timeTargets,
  type End,
  type Here,
  type Proof,
} from '../model/run';
import { notebook, openSlips, type Closed, type Known, type Slip } from '../model/show';
import { offers, progress, workOf, type Edit, type Progress, type Session, type Step } from '../model/steps';
import type { Item } from '../model/types';
import type { How } from '../model/parts/practice';
import { solved } from './actions';
import { offerLine } from './after';
import { buckets, change, newId, tick, today, world } from './store';

/** Every session's item, also closed and deleted ones: the rules sort them out. */
export const sessions = computed(() =>
  Object.keys(buckets.value)
    .filter((b) => b.startsWith('log-'))
    .flatMap(
      (b) => Object.values(buckets.value[b]).filter((x) => x.k === 'ses' && typeof x.key === 'string') as Session[],
    ),
);
/** The mistakes of topics that are still there. */
export const slips = computed(() => {
  const tops = new Set(world.value.tops.map((t) => t.id));
  return Object.values(buckets.value.study || {}).filter(
    (x: Item) => x.k === 'slip' && !x.del && tops.has(String(x.t)) && Array.isArray(x.seen) && Array.isArray(x.q),
  ) as Slip[];
});
export const mistakes = computed(() => notebook(slips.value));
/** Mistakes that the code check has seen more than once, read from the repository's own record: "mistake|day|file". */
const habits = computed(() => {
  const seen = new Map<string, number>();
  for (const x of Object.values(buckets.value.setup || {}))
    if (x.k === 'repo' && !x.del && Array.isArray(x.ms))
      for (const m of x.ms) {
        const n = String(m).split('|')[0];
        seen.set(n, (seen.get(n) || 0) + 1);
      }
  return [...seen]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .map(([n]) => n);
});

function here(ms = Date.now()): Here {
  void arrived.value; // when questions arrive, whatever was made from them is made again
  return {
    w: world.value,
    today: today.value,
    bank: bankOf(world.value),
    slips: slips.value,
    habits: habits.value,
    all: sessions.value,
    ms,
  };
}
const nowMin = () => minuteOf(new Date(), world.value.me.flip);
const anchor = () => up5(nowMin());

/** Loads the questions for the rows of a day, so that they are there when a session starts, also without a connection. */
export const prepare = (rows: Row[]) =>
  ready(
    world.value,
    rows.flatMap((r) => r.ref || []),
  );

export interface View {
  steps: Step[];
  /** suggested steps that were left out: `edit(row, { do: 'back', id })` brings one back */
  out: Step[];
  progress: Progress;
  /** steps this student often adds to this kind of work */
  offers: string[];
}
export function view(r: Row): View {
  const { steps, out } = stepsNow(here(), r);
  return { steps, out, progress: progress(steps, out), offers: offers(sessions.value, workOf(r, world.value), steps) };
}
/** The running clock, or null. It follows `tick`, so nothing is written while it runs. */
export const clock = computed(() => clockOf(here(tick.value)));

export function start(r: Row) {
  change(startRun(here(), r, anchor()));
  tick.value = Date.now();
}
/** Stops the clock and keeps the minutes. `minutes` is the student's answer when the clock was forgotten. */
export const pause = (minutes?: number) => change(pauseRun(here(), anchor(), minutes));
export const more = (m = 10) => change(moreTime(here(), m));
/** Minutes worked without the clock, told afterwards, on the work the student picks, and from when if known. */
export const addTime = (d: string, key: string, m: number, from?: number | null) =>
  change(addMinutes(here(), d, key, m, from), `${Math.round(m)} min added. The rest of the plan moves with it`);
/** What such minutes can go on that day. */
export const targetsOn = (d: string) => timeTargets(world.value, d);

const SAID: Partial<Record<Edit['do'], string>> = { remove: 'Step left out', rename: 'Step changed' };
/** Marks, renames, moves, removes or brings back a step. */
export const edit = (r: Row, e: Edit) => change(editStep(here(), r, e), SAID[e.do] || '');
export const addStep = (r: Row, n: string) => edit(r, { do: 'add', id: newId('my-'), n });

/** The questions of a quiz step. The same ones come after a reload, and on another device. */
export function quizFor(r: Row, stepId: string): Asked[] {
  const h = here(),
    { steps, ses } = stepsNow(h, r),
    t = steps.find((s) => s.id === stepId)?.t,
    b = t && h.bank(t),
    top = h.w.tops.find((x) => x.id === t) as Known | undefined;
  return b && top
    ? pickQuiz(
        b.q,
        top.qs,
        `${top.id}|${ses?.d || h.today}|${r.key}`,
        openSlips(h.slips, top.id).map((s) => s.n),
      )
    : [];
}
/** Shows a step. The answer says whether it was enough, and why not. */
export function show(r: Row, stepId: string, p: Proof) {
  const { changes, look } = handIn(here(), r, stepId, p);
  change(changes);
  return look;
}
/** Finishes a row and says what follows from it. Undo takes everything back at once. */
export function end(r: Row, e: End): Closed {
  const done = endRun(here(), r, e, nowMin(), anchor());
  const key = (r.kind === 'code' || r.kind === 'again') && r.ref?.[0],
    n = r.n.replace(/^Solve again: /, ''),
    how: How | null = !key || !e.word ? null : e.team ? 'team' : e.word === 'not' ? 'no' : e.word;
  if (key && how) done.changes.push(solved(key, n, r.url || null, how));
  change(done.changes, (done.closed ? 'Done: ' : 'Kept: ') + r.n);
  if (key && how) offerLine({ key, n }, how);
  return done;
}
