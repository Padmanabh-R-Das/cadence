// Fixed weekly blocks that lie on top of each other: a class at 10:00-10:30 and another "not free" block at 10:15-10:45.
// Nothing is wrong with the plan (study simply avoids both), but the student likely typed one of them wrongly, so it is said.
import { mins } from './dates';
import type { Busy } from './types';

export interface Clash {
  a: Busy;
  b: Busy;
  /** the weekdays both stand on, 0 is Sunday */
  days: number[];
  /** the minutes they share */
  from: number;
  to: number;
}
const span = (x: Busy): [number, number] => {
  const a = mins(x.a),
    b = mins(x.b);
  return [a, b <= a ? b + 1440 : b];
};
/** Pairs of blocks that share a weekday and some minutes. Pairs the student said to keep are left out ("id|id"). */
export function clashes(l: Busy[], kept: string[] = []): Clash[] {
  const out: Clash[] = [];
  for (let i = 0; i < l.length; i++)
    for (let j = i + 1; j < l.length; j++) {
      const x = l[i],
        y = l[j],
        days = x.days.filter((d) => y.days.includes(d));
      if (!days.length || kept.includes(pairId(x, y))) continue;
      const [a1, b1] = span(x),
        [a2, b2] = span(y),
        from = Math.max(a1, a2),
        to = Math.min(b1, b2);
      if (to > from) out.push({ a: x, b: y, days, from, to });
    }
  return out;
}
export const pairId = (x: Busy, y: Busy) => [x.id, y.id].sort().join('|');
/** One block that covers both, when they stand on the same days: what "Merge" writes. */
export function merged(c: Clash): { a: string; b: string } | null {
  const same = c.a.days.length === c.b.days.length && c.a.days.every((d) => c.b.days.includes(d));
  if (!same) return null;
  const [a1, b1] = span(c.a),
    [a2, b2] = span(c.b),
    hhmm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { a: hhmm(Math.min(a1, a2)), b: hhmm(Math.max(b1, b2)) };
}
