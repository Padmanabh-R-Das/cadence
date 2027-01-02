// Everything the Roadmap reads, worked out once and kept current. The rules are in src/model/parts.
import { computed, signal } from '@preact/signals';
import type { Catalog } from '../content/catalog';
import { verdicts } from '../model/parts/verdicts';
import { branch } from '../content';
import { results } from '../model/parts/results';
import { aimDay, aimPlan, AIMS, takeAim } from '../model/parts/aims';
import { courseYears, goalViews, ladderViews, mileViews, phaseView, road } from '../model/parts/roadmap';
import { parts, tracks } from './parts';
import { branches, starsOf, type Branch, type Star } from '../model/parts/stars';
import { partsOf } from '../model/parts/types';
import { apply } from './merge';
import { buckets, today, world } from './store';
import { sortedWorld, sorting } from '../model/parts/sort';

export const years = computed(() => courseYears(world.value, branch(world.value.me.branch)?.len));
/**
 * Where each task belongs is read from the road's own names, so the road is first drawn from the plan alone, and then
 * again with the tasks in their places. Nothing of the sorting is stored.
 */
const plainMiles = computed(() => mileViews(world.value, parts.value, tracks.value, today.value));
const plainStars = computed(() => {
  const m = plainMiles.value;
  return starsOf(
    goalViews(parts.value, m),
    [...m.missed, ...m.open, ...m.done],
    ladderViews(parts.value, today.value, world.value),
    parts.value,
  );
});
export const sorted = computed(() => sorting(world.value, parts.value, plainStars.value, today.value));
export const roadWorld = computed(() => sortedWorld(world.value, sorted.value));
export const miles = computed(() => mileViews(roadWorld.value, parts.value, tracks.value, today.value));
export const allMiles = computed(() => {
  const m = miles.value;
  return [...m.missed, ...m.open, ...m.done, ...m.parked];
});
export const goals = computed(() => goalViews(parts.value, miles.value));
export const ladders = computed(() => ladderViews(parts.value, today.value, world.value));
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

/** Every star of the student: goals, milestones, steps, and the exams that are coming. */
export const stars = computed((): Star[] => {
  const m = miles.value,
    w = world.value;
  const l = starsOf(goals.value, [...m.missed, ...m.open, ...m.done], ladders.value, parts.value);
  // a ladder step fills with its tasks too
  for (const s of l)
    if (s.k === 'rung' && s.is !== 'done') {
      const mine = roadWorld.value.tasks.filter((t) => t.way === s.id && !t.del);
      if (mine.length) s.part = mine.filter((t) => t.d).length / mine.length;
    }
  return [
    ...l,
    ...w.dated
      .filter((e) => e.k === 'exam' && e.st !== 'skip' && e.d >= today.value)
      .slice(0, 14)
      .map((e): Star => {
        const l = e.s ? w.tops.filter((t) => t.s === e.s).slice(0, e.cov || undefined) : [];
        return { id: e.id, k: 'exam', n: e.n, by: e.d, is: 'next', part: l.length ? l.filter((t) => t.d).length / l.length : 0, line: 'exam|' + e.id, g: 'exams', needs: [], own: false }; // prettier-ignore
      }),
  ];
});
/** The catalog, once a screen has loaded it: a check may name one of its sources. The checks don't wait for it. */
export const catalogNow = signal<Catalog | undefined>(undefined);
/** Where a road will not get the student there, the most serious first. */
export const checks = computed(() => verdicts(world.value, parts.value, stars.value, today.value, catalogNow.value));
const SITES: Record<string, string> = { a2z: 'Striver A2Z', cf: 'Codeforces', lc: 'LeetCode', cses: 'CSES', usaco: 'USACO', nc: 'NeetCode 150' }; // prettier-ignore
const lineName = (phases: { id: string; n: string }[]) => (line: string, l: Star[]) => {
  const k = line.slice(line.indexOf('|') + 1),
    [kind, ref = ''] = k.split(/:(.*)/);
  if (line.startsWith('ladder|')) return '';
  if (kind === 'stage') return phases.find((p) => p.id === ref)?.n || '';
  if (kind === 'practice') return tracks.value.find((t) => t.id === ref)?.n || SITES[ref] || 'Problems solved';
  if (ref.startsWith('cf:')) return SITES.cf;
  return l[0].n.match(/[\p{L}₹][\p{L}\p{N}₹+]*/u)?.[0] || '';
};
/** The student's own map, branch by branch. */
export const map = computed((): Branch[] => {
  const g = goals.value;
  return branches(
    stars.value,
    [
      ...[...g.filter((x) => !x.reached), ...g.filter((x) => x.reached)].map((x) => ({ id: x.id, n: x.n })),
      ...ladders.value.map((x) => ({ id: x.id, n: x.n })),
      { id: 'exams', n: 'Exams ahead' },
      { id: '', n: 'Other steps' },
    ],
    lineName(parts.value.phases),
  );
});
/** Roads that could be taken, drawn for this student with their own dates. Nothing of it is stored until they say so. */
export const seeds = computed((): Branch[] =>
  AIMS.filter((a) => !parts.value.goals.some((g) => g.id === `am-${a.id}-goal`)).flatMap((a) => {
    const w = world.value,
      t = today.value,
      by = aimDay(a.id, w, years.value, t),
      p = aimPlan(a.id, by, w, parts.value, t);
    if (!p) return [];
    const take = takeAim(a.id, by, p.parts.map((x) => x.id), w, parts.value, t), // prettier-ignore
      next = partsOf(apply(buckets.value, take.changes, 1)),
      m = mileViews(w, next, tracks.value, t),
      id = `am-${a.id}-goal`,
      l = starsOf(goalViews(next, m), [...m.missed, ...m.open, ...m.done], [], next).filter((x) => x.g === id);
    return branches(
      l.map((x) => ({ ...x, seed: true })),
      [{ id, n: a.n, seed: true }],
      lineName(next.phases),
    );
  }),
);
