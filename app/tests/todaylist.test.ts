// Today shows each piece of work once, and work stopped for now is never shown as done.
import { expect, it } from 'vitest';
import type { Row } from '../src/model/planner';
import { doneState, oneRowEach } from '../src/model/todaylist';

const row = (key: string, a: number, b: number, done = true, kind = 'task') =>
  ({ key, type: 'session', a, b, n: 'Lab record', kind, done }) as unknown as Row;

it('two sittings of one task make one row, with the minutes added', () => {
  const l = oneRowEach([row('task:k1:0', 600, 620), row('task:k1:20', 700, 701), row('learn:t1', 720, 765, false, 'learn')]);
  expect(l).toHaveLength(2);
  expect(l[0].dm).toBe(21);
  expect(l[0].sits).toBe(2);
  expect(l[1].key).toBe('learn:t1');
});
it('different work stays on its own rows', () => {
  expect(oneRowEach([row('task:k1:0', 600, 620), row('task:k2:0', 630, 650)])).toHaveLength(2);
});
it('a task stopped with a rest still planned is "stopped", not "done"', () => {
  const r = row('task:k1', 600, 620);
  expect(doneState(r, true)).toBe('part');
  expect(doneState(r, false)).toBe('done');
  expect(doneState(row('task:k1', 600, 620, false), true)).toBe('open');
  expect(doneState(row('learn:t', 600, 620, true, 'learn'), true)).toBe('done');
});
