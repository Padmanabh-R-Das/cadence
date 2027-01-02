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
  pause as stopClock,
  prepare,
  quizFor,
  show,
  start,
  view,
  type View,
} from '../data/session';
import { say } from './kit';
import { after } from '../data/after';
import { backDay } from '../model/parts/answers';
import { markOf } from '../model/parts/practice';
import { ready, toast, today, world } from '../data/store';
import { SAID } from './practice-bits';
import { clock as at, near } from '../model/dates';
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
/** Stops the clock. A practice problem is then asked about, right there, unless the student says they never got to it. */
export function pause(minutes?: number) {
  const r = running.value;
  stopClock(minutes);
  if (r && (r.kind === 'code' || r.kind === 'again') && r.ref?.[0] && minutes !== 0)
    after.value = { ask: 'how', row: r };
}
export const begin = (r: Row) => {
  after.value = null;
  start(r);
  // the clock opens one picture later: writing the session and building the clock in one go held a cheap phone too long
  if (typeof requestAnimationFrame !== 'function') large.value = true;
  else requestAnimationFrame(() => setTimeout(() => (large.value = !!clock.value)));
};
/** The one question at the end. With what was shown, it decides when this comes back, and the student is told. */
export function close(r: Row, w: Word, minutes?: number) {
  const c = end(r, { word: w, whole: r.kind === 'task' && w !== 'not', minutes }),
    rest = r.kind === 'task' && !c.closed ? restOf(r) : null,
    // "The rest is planned" alone leaves the student looking for it: say where it went
    text = rest ? `Not finished. The rest is planned ${rest.when}.` : practised(r) || c.say;
  if (text) toast.value = toast.value ? { ...toast.value, text } : null;
  if (text && !toast.value) say(text);
}

/** The answer in words, with the day the problem returns. */
function practised(r: Row) {
  const key = (r.kind === 'code' || r.kind === 'again') && r.ref?.[0],
    p = key ? world.value.probs.get(key) : undefined;
  if (!p || p.d !== today.value) return '';
  return `${SAID[markOf(p)]}: ${p.n2 || key}. ${p.nx ? `Comes back ${backDay(p.nx, today.value)}.` : 'It is yours now.'}`;
}
/** The task a row of today belongs to. A finished row keeps only its key ("task:<id>:<part>"), not the task's id. */
const taskOf = (r: Row) => {
  if (r.kind !== 'task') return null;
  const id = r.ref?.[0] || r.key.split(':')[1];
  return world.value.tasks.find((t) => t.id === id) || null;
};
/** What is left of a task that was worked on and isn't finished: where the plan has put the rest, if anywhere. */
export function restOf(r: Row) {
  const t = taskOf(r);
  if (!t || t.d || t.rep?.length) return null;
  const days = plan.value.days;
  for (let i = 0; i < days.length; i++) {
    const x = days[i].rows.find((y) => y.type === 'session' && !y.done && y.kind === 'task' && y.ref?.[0] === t.id);
    if (x)
      return {
        t,
        row: x,
        today: i === 0,
        when: i === 0 ? `today at ${at(x.a)}` : `${near(days[i].d, days[0].d)}${x.a >= 0 ? ` at ${at(x.a)}` : ''}`,
      };
  }
  return { t, row: null, today: false, when: 'later' };
}
/**
 * Go on with the rest of a task now. Its clock starts at once, on the row the plan has for it today, or else on a row made
 * for it here: the plan may have put the rest on another day, or have no room left today, and the student still wants to
 * work on it now. A running clock always has its place in the plan, so the rest of today moves around it.
 */
export function goOn(r: Row) {
  const rest = restOf(r);
  if (!rest) return;
  const t = rest.t,
    planned = rest.today ? rest.row : null;
  if (planned) return begin(planned);
  const done = Math.max(0, Math.round(t.x || 0)),
    left = Math.max(5, t.m - done),
    m = Math.min(left, world.value.me.len || 45),
    now = new Date(),
    a = now.getHours() * 60 + now.getMinutes();
  begin({
    key: `task:${t.id}:${done}`,
    type: 'session',
    a,
    b: a + m,
    n: t.n,
    s: t.s || null,
    kind: 'task',
    ref: [t.id],
    how: t.note || t.steps?.[0] || '',
    url: t.url,
  });
}
/** The questions for today's and tomorrow's topics are fetched while there is a connection. */
effect(() => {
  if (!ready.value || !world.value.me.made) return;
  const rows = plan.value.days.slice(0, 2).flatMap((d) => d.rows);
  queueMicrotask(() => void prepare(rows));
});
export { addStep, clock, more, quizFor, show };
