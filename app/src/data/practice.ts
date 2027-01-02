// Practice for the screens: what is offered today, and one function for each answer. The rules are in src/model/parts/practice.ts.

import { computed } from '@preact/signals';
import { hhmm } from '../model/dates';
import { allNotes, codeNotes, ownNotes, topicNotes } from '../model/parts/notebook';
import { answerOn, corrected, notStarted, wordOf, withdrawn } from '../model/parts/answers';
import {
  answer,
  comingBack,
  markOf,
  practiceToday,
  takeBack,
  trackViews,
  weakSteps,
  type How,
  type Prob,
  practiceMinutes,
} from '../model/parts/practice';
import { spentOn } from '../model/planner';
import { logOf } from '../model/parts/shared';
import type { Change } from '../model/types';
import { setMe } from './actions';
import { offerLine } from './after';
import { parts, tracks } from './parts';
import { minute, plan } from './plan';
import { end, mistakes, sessions } from './session';
import { change, today, world } from './store';

/** Minutes a day the student wants to fill with problems. */
export const minutesADay = computed(() => practiceMinutes(world.value.me));
export const setMinutes = (m: number) => setMe({ ptime: m }, 'Changed');
export const views = computed(() => trackViews(tracks.value, world.value, parts.value, today.value));
export const todays = computed(() =>
  practiceToday(tracks.value, world.value, parts.value, today.value, minutesADay.value),
);
export const back = computed(() => comingBack(tracks.value, world.value, today.value));
export const weak = computed(() => weakSteps(tracks.value, world.value));
export const notes = computed(() =>
  allNotes(topicNotes(mistakes.value, world.value), codeNotes(parts.value.repo), ownNotes(parts.value.wrongs)),
);

/** Is this day's coding practice already written down? One line a day is enough: more would take room from the subjects. */
const hasDay = () => world.value.did.some((x) => x.d === today.value && (x.t === 'code' || x.t === 'again'));

/**
 * How it went: the one place an answer is written outside a running clock. The problem's record, the day's line (which is
 * what Today shows as done and the Log counts) and, on a second answer, the correction of both are one change.
 */
export function mark(x: Pick<Prob, 'key' | 'n' | 'url'> & { lv?: string }, how: How, file?: string, out?: boolean) {
  const rows = plan.value.days[0].rows.filter(
      (r) => (r.kind === 'code' || r.kind === 'again') && (r.ref?.[0] || r.key.slice(r.key.indexOf(':') + 1)) === x.key,
    ),
    running = rows.find((r) => r.running);
  // its clock is running: this answer ends it
  if (running) {
    end(running, { word: how === 'no' ? 'not' : how === 'alone' ? 'alone' : 'help', team: how === 'team' });
    return;
  }
  const w = world.value,
    t = today.value,
    a = answer(w, x, how, t, file),
    fixed = corrected(w, x.key, t, how),
    old = markOf(w.probs.get(x.key)),
    again = old !== 'new' && old !== 'skip',
    // a row of today's plan for this problem: it is the one that shows as done
    row = rows.find((r) => !r.done),
    kind = row?.kind || (again ? 'again' : 'code'),
    key = row?.key || `${kind}:${x.key}`,
    sat = spentOn(w.days.get(t), key),
    // one line a day is that day's practice in the plan: more would take room from the subjects
    line = !fixed.length && (row || sat || !hasDay()),
    day: Change[] = line
      ? [
          {
            b: logOf(t),
            id: `${t}:${key}`,
            f: {
              k: 'did',
              d: t,
              key,
              n: kind === 'again' ? `Solve again: ${x.n}` : x.n,
              s: null,
              // no time is made up: only what a clock kept for it
              m: sat,
              a: hhmm(minute.value),
              t: kind,
              w: wordOf(how),
              cl: how === 'no' ? null : 1,
              q: 1,
              del: null,
            },
          },
        ]
      : fixed;
  // work done outside Cadence, told in Practice: the next one like it is checked (answers.ts)
  a.changes[0].f.out = out ? 1 : null;
  const said = answerOn(w, x.key, t);
  change([...a.changes, ...day], a.say);
  // the line is offered with a new answer, not when the same one is said again
  if (said !== how) offerLine(x, how);
}
/** Takes the last answer back, also after the message with Undo has gone. */
export function unmark(key: string) {
  const a = takeBack(world.value, key),
    d = world.value.probs.get(key)?.d;
  if (!a.changes.length) return;
  change([...a.changes, ...(d ? withdrawn(world.value, key, d, clocked(d)) : [])], a.say);
}
/** A problem started from its list, on a day whose plan doesn't hold it, is written into that plan: it keeps its name. */
export function planAlso(key: string, n: string) {
  const d = today.value,
    pl = world.value.days.get(d)?.pl;
  if (pl && !pl.some((x) => x.startsWith(key + '|')))
    change([{ b: logOf(d), id: d, f: { pl: [...pl, `${key}|${n}`.slice(0, 160)] } }]);
}
/** Back to "not started", with the minutes the answer put into the Log. */
export const reset = (key: string, n: string) =>
  change(notStarted(world.value, key, clocked(world.value.probs.get(key)?.d || '')), `Not started: ${n}`);
/** The rows of a day on which a clock ran: their minutes were worked, however short. */
const clocked = (d: string) => new Set(sessions.value.filter((s) => s.d === d && s.m).map((s) => s.key));
