// Everything the Roadmap reads, worked out once and kept current. The rules are in src/model/parts.
import { computed } from '@preact/signals';
import { branch } from '../content';
import { results } from '../model/parts/results';
import { courseYears, goalViews, ladderViews, mileViews, phaseView, road } from '../model/parts/roadmap';
import { parts, tracks } from './parts';
import { today, world } from './store';

export const years = computed(() => courseYears(world.value, branch(world.value.me.branch)?.len));
export const miles = computed(() => mileViews(world.value, parts.value, tracks.value, today.value));
export const allMiles = computed(() => {
  const m = miles.value;
  return [...m.missed, ...m.open, ...m.done, ...m.parked];
});
export const goals = computed(() => goalViews(parts.value, miles.value));
export const ladders = computed(() => ladderViews(parts.value, today.value));
export const theRoad = computed(() => road(world.value, parts.value, years.value, today.value));
export const phases = computed(() =>
  parts.value.phases.map((p) => phaseView(p, world.value, today.value, allMiles.value)),
);
export const moves = computed(() => results(world.value, parts.value, today.value));
/** True while nothing at all stands on the road. */
export const bare = computed(() => {
  const p = parts.value;
  return !p.goals.length && !p.miles.length && !p.phases.length && !p.ladders.length;
});
