// Today as a list: one line for each piece of work. Work done in two sittings (or a task done in two of its parts) is one
// line with its minutes added up, while the wheel keeps every sitting where it happened (Lesson 13).
import type { Row } from './planner';

export type ListRow = Row & {
  /** minutes done, added over the sittings */
  dm?: number;
  /** how many sittings went into it */
  sits?: number;
};
/** The work a row is: a task done in parts ("task:k:0", then "task:k:20" for the rest) is still the same task. */
const workOf = (r: Row) => `${r.kind || ''}|${r.key.split('#')[0].split(':').slice(0, 2).join(':')}`;

export function oneRowEach(rows: Row[]): ListRow[] {
  const out: ListRow[] = [],
    seen = new Map<string, ListRow>();
  for (const r of rows) {
    if (r.type !== 'session' || !r.done) {
      out.push(r);
      continue;
    }
    const k = workOf(r),
      had = seen.get(k);
    if (!had) {
      const x: ListRow = { ...r, dm: r.b - r.a, sits: 1 };
      seen.set(k, x);
      out.push(x);
      continue;
    }
    had.dm = (had.dm || 0) + (r.b - r.a);
    had.sits = (had.sits || 1) + 1;
    had.b = Math.max(had.b, r.b);
  }
  return out;
}
/** Done means done. Work stopped with "not yet", that still has a rest planned, is its own state and never shows the done tick. */
export const doneState = (r: Row, rest: boolean): 'open' | 'done' | 'part' =>
  !r.done ? 'open' : r.kind === 'task' && rest ? 'part' : 'done';
