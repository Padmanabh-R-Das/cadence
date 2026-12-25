// Keeps the plan current: it is worked out again whenever the data or the time of day changes.
import { computed, effect, signal } from '@preact/signals';
import { gap, minuteOf } from '../model/dates';
import { nextProblems, openUrl } from '../model/parts/practice';
import { honour } from '../model/parts/week';
import { movedSince, type Moved } from '../model/day';
import { makePlan } from '../model/planner';
import { beginDay, reanchor } from './actions';
import { state } from './account';
import { loadTracks, parts, tracks } from './parts';
import { GUEST, hasPlan, ready, tick, today, uid, world } from './store';

export const minute = computed(() => minuteOf(new Date(tick.value), world.value.me.flip));
/** Problems not solved yet, in the order the Practice section offers them: every track that is on, from the step the student chose. */
export const problems = computed(() =>
  nextProblems(tracks.value, world.value, parts.value, today.value).map((x) => ({
    key: x.key,
    n: x.n,
    url: openUrl(x),
  })),
);
/** The student with cancelled classes left out and a lighter or fuller week taken in. Every plan is made from this. */
export const planned = computed(() => honour(world.value, today.value));
export const plan = computed(() =>
  makePlan(planned.value, { today: today.value, minute: minute.value, ms: tick.value }, problems.value),
);
/** What moved since the last open day, worked out once a day so that it doesn't change while you read it. */
export const moved = signal<Moved[]>([]);
export const away = signal(0);
let movedFor = '';

/** Another device may have begun this day already. Give its record a few seconds to arrive before starting one here. */
const opened = Date.now();
const waitForCloud = () =>
  uid.value !== GUEST && navigator.onLine && !['synced', 'saving'].includes(state.value) && tick.value - opened < 12000;
/** Starts each day's record, and slides the rest of the day when a session was let go. */
export function keepTime() {
  // the other four tracks are a file of their own: it is only fetched by a student who uses one of them
  effect(() => {
    if (ready.value && [...parts.value.tracks].some(([id, x]) => id !== 'a2z' && x.on)) loadTracks().catch(() => {});
  });
  return effect(() => {
    if (!ready.value || !hasPlan.value || waitForCloud()) return;
    const p = plan.value,
      day = world.value.days.get(p.today),
      m = minute.value;
    if (movedFor !== p.today) {
      movedFor = p.today;
      moved.value = movedSince(world.value, p);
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
