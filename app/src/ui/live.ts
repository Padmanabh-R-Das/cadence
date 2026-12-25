// The hour that is being worked on, as the screens see it. The rules are in the model, the actions in data/session.ts.
import { computed, effect, signal } from '@preact/signals';
import { bankOf as banks } from '../content/checks';
import { plan } from '../data/plan';
import {
  addStep,
  clock,
  edit,
  end,
  more,
  pause,
  prepare,
  quizFor,
  show,
  start,
  view,
  type View,
} from '../data/session';
import { say } from './kit';
import { ready, toast, world } from '../data/store';
import type { Row } from '../model/planner';
import type { Word } from '../model/show';
import type { Step } from '../model/steps';

export type StepView = Step;
/** Is the clock of the hour on the whole screen, or is it small in the corner? */
export const large = signal(false);
/** The row that runs. Work begun before midnight, or that the plan has moved since, still has its clock. */
export const running = computed<Row | null>(() => {
  const c = clock.value;
  if (!c) return null;
  for (const d of plan.value.days) {
    const r = d.rows.find((x) => x.key === c.key);
    if (r) return r;
  }
  return null;
});
/** The second hand. Its own signal: the plan is worked out again each quarter of a minute, not each second. */
export const sec = signal(Date.now());
setInterval(() => {
  if (running.value && document.visibilityState === 'visible') sec.value = Date.now();
}, 1000);
export const spent = computed(() => {
  const c = clock.value;
  return c ? Math.max(0, Math.round((Math.max(sec.value, Date.now()) - c.since) / 1000)) : 0;
});
/** Seconds this sitting is meant to take. */
export const planned = (r: Row) => (clock.value?.key === r.key ? clock.value.planned : r.b - r.a) * 60;
/** Minutes from earlier sittings of the same work. */
export const before = computed(() => clock.value?.before || 0);
export const viewOf = (r: Row): View => view(r);
export const stepsOf = (r: Row): Step[] => view(r).steps;
export const setLevel = (r: Row, id: string, st: 0 | 1 | 2) => edit(r, { do: 'mark', id, st });
export const renameStep = (r: Row, id: string, n: string) => edit(r, { do: 'rename', id, n });
export const removeStep = (r: Row, id: string) => edit(r, { do: 'remove', id });
export const bringBack = (r: Row, id: string) => edit(r, { do: 'back', id });
export const moveStep = (r: Row, id: string, to: number) => edit(r, { do: 'move', id, to });
export const mustOf = (t?: string) => (t && banks(world.value)(t)?.must) || [];
export const begin = (r: Row) => {
  start(r);
  large.value = true;
};
/** The one question at the end. With what was shown, it decides when this comes back, and the student is told. */
export function close(r: Row, w: Word, minutes?: number) {
  const c = end(r, { word: w, whole: r.kind === 'task' && w !== 'not', minutes });
  if (c.say) toast.value = toast.value ? { ...toast.value, text: c.say } : null;
  if (c.say && !toast.value) say(c.say);
}
/** The questions for today's and tomorrow's topics are fetched while there is a connection. */
effect(() => {
  if (!ready.value || !world.value.me.made) return;
  const rows = plan.value.days.slice(0, 2).flatMap((d) => d.rows);
  queueMicrotask(() => void prepare(rows));
});
export { addStep, clock, more, pause, quizFor, show };
