import { expect, it } from 'vitest';
import { dayClose } from '../src/model/close';
import type { Row } from '../src/model/planner';
import type { World } from '../src/model/types';

const world = (did: object[] = []) => ({ subs: [{ id: 's' }], tasks: [], did, days: new Map(), probs: new Map() }) as unknown as World; // prettier-ignore
const row = (done: boolean) => ({ type: 'session', done, a: 600, b: 645, key: 'top:x', n: 'x' }) as unknown as Row;
const did = { id: '1', d: '2027-01-01', key: 'top:x', n: 'x', m: 40, sh: '210' };

it('stays open while a block is left', () => {
  expect(dayClose(world([did]), '2027-01-01', 1300, [row(false)], false)).toBe(null);
});
it('closes after the last block, with the time and one piece for each step', () => {
  const c = dayClose(world([did]), '2027-01-01', 900, [row(true)], false)!;
  expect(c.worked).toBe(40);
  expect(c.pieces.map((x) => x.st)).toEqual([2, 1, 0]);
});
it('closes at night with nothing left, and not before', () => {
  expect(dayClose(world(), '2027-01-01', 900, [], false)).toBe(null);
  expect(dayClose(world(), '2027-01-01', 22 * 60, [], false)?.pieces).toEqual([]);
  expect(dayClose(world(), '2027-01-01', 22 * 60, [], true)).toBe(null);
});
