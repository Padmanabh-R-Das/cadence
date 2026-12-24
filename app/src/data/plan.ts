// Keeps the plan current: it is worked out again whenever the data or the time of day changes.
import { computed, effect, signal } from '@preact/signals';
import { PROBLEMS } from '../content';
import { gap, minuteOf } from '../model/dates';
import { makePlan, whatMoved } from '../model/planner';
import { beginDay, reanchor } from './actions';
import { state } from './account';
import { GUEST, hasPlan, ready, tick, today, uid, world } from './store';

export const minute = computed(() => minuteOf(new Date(tick.value), world.value.me.flip));
/** Problems not solved yet, starting from the step the student chose. */
export const problems = computed(() => {
  const w = world.value,
    from = Number(w.me.pstep || 1),
    left = PROBLEMS.filter((p) => !w.probs.has(p.key));
  return [...left.filter((p) => p.step >= from), ...left.filter((p) => p.step < from)];
});
export const plan = computed(() =>
  makePlan(world.value, { today: today.value, minute: minute.value, ms: tick.value }, problems.value),
);
/** What moved since the last open day, worked out once a day so that it doesn't change while you read it. */
export const moved = signal<{ n: string; to: string }[]>([]);
export const away = signal(0);
let movedFor = '';

/** Another device may have begun this day already. Give its record a few seconds to arrive before starting one here. */
const opened = Date.now();
const waitForCloud = () =>
  uid.value !== GUEST && navigator.onLine && !['synced', 'saving'].includes(state.value) && tick.value - opened < 12000;
/** Starts each day's record, and slides the rest of the day when a session was let go. */
export function keepTime() {
  return effect(() => {
    if (!ready.value || !hasPlan.value || waitForCloud()) return;
    const p = plan.value,
      day = world.value.days.get(p.today),
      m = minute.value;
    if (movedFor !== p.today) {
      movedFor = p.today;
      moved.value = whatMoved(world.value, p);
      const seen = [...world.value.days.values()]
        .filter((d) => d.pl && d.d < p.today)
        .map((d) => d.d)
        .sort()
        .pop();
      away.value = seen ? gap(seen, p.today) - 1 : 0;
    }
    queueMicrotask(() => {
      if (!day?.pl) {
        beginDay(p);
        return;
      }
      if (day.ri) return;
      const next = p.days[0].rows.find((r) => r.type === 'session' && !r.done && r.a >= (day.an || 0)); // one with a set time that has passed can't be moved: leave it
      if (next && next.b <= m) reanchor();
    });
  });
}
