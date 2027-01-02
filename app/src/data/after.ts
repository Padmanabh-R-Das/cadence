// The one thing still open after a practice result, wherever it was given: either "how did it go?" after a session was only
// stopped, or the offer of one line on what went wrong. It is not stored: left alone it simply goes.
import { signal } from '@preact/signals';
import type { Row } from '../model/planner';
import type { How } from '../model/parts/practice';

export type After = { ask: 'how'; row: Row } | { ask: 'line'; x: { key: string; n: string }; how: How };
export const after = signal<After | null>(null);
/** A problem solved with help, or not yet, has something to learn from: one line is offered, once. */
export const offerLine = (x: { key: string; n: string }, how: How) =>
  (after.value = how === 'help' || how === 'no' ? { ask: 'line', x: { key: x.key, n: x.n }, how } : null);
