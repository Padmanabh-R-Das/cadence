// Two fixed weekly blocks on top of each other are found, and kept pairs are left alone.
import { expect, it } from 'vitest';
import { clashes, merged, pairId } from '../src/model/clash';
import type { Busy } from '../src/model/types';

const b = (id: string, a: string, z: string, days = [1, 3]) => ({ id, n: id, a, b: z, days, t: 'busy' }) as Busy;

it('finds two blocks that share a day and some minutes', () => {
  const l = clashes([b('x', '10:00', '10:30'), b('y', '10:15', '10:45', [3, 5]), b('z', '11:00', '12:00')]);
  expect(l).toHaveLength(1);
  expect([l[0].a.id, l[0].b.id, l[0].days, l[0].from, l[0].to]).toEqual(['x', 'y', [3], 615, 630]);
});
it('blocks that only touch, or stand on other days, are fine', () => {
  expect(clashes([b('x', '10:00', '10:30'), b('y', '10:30', '11:00')])).toEqual([]);
  expect(clashes([b('x', '10:00', '10:30', [1]), b('y', '10:15', '11:00', [2])])).toEqual([]);
});
it('a block past midnight clashes with one after it', () => {
  expect(clashes([b('x', '23:00', '01:00'), b('y', '23:30', '23:45')])).toHaveLength(1);
});
it('a pair the student kept is not said again', () => {
  const x = b('x', '10:00', '10:30'), y = b('y', '10:15', '10:45');
  expect(clashes([x, y], [pairId(x, y)])).toEqual([]);
});
it('merge covers both, only when they stand on the same days', () => {
  expect(merged(clashes([b('x', '10:00', '10:30'), b('y', '10:15', '10:45')])[0])).toEqual({ a: '10:00', b: '10:45' });
  expect(merged(clashes([b('x', '10:00', '10:30'), b('y', '10:15', '10:45', [3])])[0])).toBe(null);
});
