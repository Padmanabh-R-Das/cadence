// The day's close: once the last block is over, or at night with nothing left, Today shows what the day became, as the same
// two rings as the clock of an hour: the time that was worked, and the work that was shown. Nothing is marked or scored.
import { shownPart, worked } from './parts/log';
import type { Row } from './planner';
import type { Step } from './steps';
import type { World } from './types';

/** From this minute on, a day with nothing left is over even if nothing was worked. Minutes past midnight count on (>= 1440). */
const NIGHT = 20 * 60;
export interface DayClose {
  /** minutes worked, as the Log counts them, and the minutes the day was planned for when it began */
  worked: number;
  planned: number;
  /** one piece for each step of today's work: 0 not done, 1 on the student's word, 2 shown */
  pieces: Step[];
}
/** null while the day is still open. rows: today's rows of the plan. */
export function dayClose(w: World, today: string, minute: number, rows: Row[], off: boolean): DayClose | null {
  if (rows.some((r) => r.type === 'session' && !r.done)) return null;
  if (!w.subs.length && !rows.length && !w.tasks.length) return null; // nothing was ever planned: the first steps come first
  const did = worked(w).filter((x) => x.d === today),
    m = did.reduce((a, x) => a + x.m, 0);
  if (!did.length && (off || minute < NIGHT)) return null;
  const plan = (w.days.get(today)?.pa || []).reduce((a, x) => {
    const [from, to] = x.split('|').slice(-2).map(Number);
    return a + (to > from ? to - from : 0);
  }, 0);
  const pieces = did.flatMap((x, i) => {
    const s = typeof x.sh === 'string' && x.sh ? [...x.sh] : [shownPart(x, w) >= 1 ? '2' : x.t === 'open' ? '0' : '1'];
    return s.map((c, j) => ({ id: `${i}.${j}`, n: x.n, st: (c === '2' ? 2 : c === '1' ? 1 : 0) as 0 | 1 | 2 }) as Step);
  });
  return { worked: m, planned: Math.max(1, plan, m), pieces };
}
