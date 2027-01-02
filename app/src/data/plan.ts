// Keeps the plan current: it is worked out again whenever the data or the time of day changes.
import { computed, effect, signal } from '@preact/signals';
import { gap, minuteOf } from '../model/dates';
import { minutesFor, nextProblems, openUrl } from '../model/parts/practice';
import { honour } from '../model/parts/week';
import { movedNow, newsOf, tell, type Told } from '../model/day';
import { makePlan, sayTight } from '../model/planner';
import { beginDay, reanchor } from './actions';
import { state } from './account';
import { read, write } from './local';
import { loadTracks, parts, tracks } from './parts';
import { GUEST, hasPlan, ready, tick, today, uid, world } from './store';

export const minute = computed(() => minuteOf(new Date(tick.value), world.value.me.flip));
/** Problems not solved yet, in the order the Practice section offers them: every track that is on, from the step the student chose. */
export const problems = computed(() => {
  const l = nextProblems(tracks.value, world.value, parts.value, today.value).map((x) => ({
    key: x.key,
    n: x.n,
    url: openUrl(x),
    m: x.m,
  }));
  // one that was started from its list, while it isn't among the next ones: its clock page needs its name and link too
  const key = world.value.days.get(today.value)?.ri?.match(/^(?:code|again):(.+)$/)?.[1];
  if (key && !l.some((x) => x.key === key)) {
    const x = tracks.value.flatMap((d) => d.steps.flatMap((s) => s.list)).find((y) => y.key === key);
    if (x) l.push({ key, n: x.n, url: openUrl(x), m: minutesFor(x.lv) });
  }
  return l;
});
/** The student with cancelled classes left out and a lighter or fuller week taken in. Every plan is made from this. */
export const planned = computed(() => honour(world.value, today.value));
export const plan = computed(() =>
  sayTight(makePlan(planned.value, { today: today.value, minute: minute.value, ms: tick.value }, problems.value)),
);
/** What is no longer at its place, as it stands now: it changes with the plan, and goes when the work is done. */
export const moved = computed(() =>
  ready.value && hasPlan.value
    ? movedNow(world.value, plan.value, { today: today.value, minute: minute.value, ms: tick.value })
    : [],
);
/** What this device has told already. Null until it has been read. */
const told = signal<Told | null>(null);
/** The moves that are still news on Today. */
export const movedNews = computed(() => (told.value ? newsOf(moved.value, told.value, tick.value) : []));
const keepTold = (x: Told) => {
  if (x === told.value) return;
  told.value = x;
  void write(uid.value + ':told', x);
};
/** The student read it: it stands on "What changed" from here on, and only a new move is said again. */
export const readMoves = () => told.value && keepTold(tell(moved.value, told.value, tick.value, true));
let toldOf = '';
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
  effect(() => {
    const who = uid.value;
    if (!ready.value) return;
    if (toldOf !== who) {
      toldOf = who;
      told.value = null;
      void read<Told>(who + ':told').then((x) => {
        if (uid.value === who) told.value = x || {};
      });
    } else if (told.value && hasPlan.value && !waitForCloud()) {
      const next = tell(moved.value, told.value, tick.value);
      if (next !== told.value) queueMicrotask(() => keepTold(next));
    }
  });
  return effect(() => {
    if (!ready.value || !hasPlan.value || waitForCloud()) return;
    const p = plan.value,
      day = world.value.days.get(p.today),
      m = minute.value;
    if (movedFor !== p.today) {
      movedFor = p.today;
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
