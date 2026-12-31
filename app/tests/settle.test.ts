// Settling in: one small thing a day for the first week, done by the student's word or seen in the data, and put away for good.
import { expect, it } from 'vitest';
import { addDays } from '../src/model/dates';
import { settleDay, settleNow } from '../src/model/parts/settle';
import type { World } from '../src/model/types';

const made = '2027-01-18';
const w = (me: Record<string, unknown> = {}, o: Partial<World> = {}) =>
  ({ me: { made, ...me }, did: [], dated: [], goals: [], probs: new Map(), ...o }) as unknown as World;

it('counts the days from the day the plan was made, and stops after seven', () => {
  expect(settleDay(w(), made)).toBe(1);
  expect(settleDay(w(), addDays(made, 6))).toBe(7);
  expect(settleDay(w(), addDays(made, 7))).toBe(0);
  expect(settleDay(w(), addDays(made, -1))).toBe(0);
});
it('shows the first thing not yet done, so a missed day is not lost', () => {
  expect(settleNow(w(), made)!.id).toBe('s1');
  expect(settleNow(w({ stl: ['s1'] }), addDays(made, 2))!.id).toBe('s2');
  // an exam in the plan settles day 3 by itself
  const exam = { k: 'exam', d: '2027-02-01', st: null };
  expect(settleNow(w({ stl: ['s1', 's2'] }, { dated: [exam] } as never), addDays(made, 2))).toBeNull();
});
it('a finished sitting settles day 1 by itself, and Put away ends it for good', () => {
  expect(settleNow(w({}, { did: [{ d: made }] } as never), made)).toBeNull();
  expect(settleNow(w({ stlOff: 1 }), made)).toBeNull();
});
it('day one shows six parts; the rest arrive through the week, and a student who chose their own parts gets those', async () => {
  const { partsOn, CORE } = await import('../src/model/parts/settle');
  expect([...partsOn(w(), made)!].sort()).toEqual([...CORE].sort());
  expect(partsOn(w(), addDays(made, 2))!.has('poc')).toBe(true); // day 3 has what day 2 brought
  expect(partsOn(w(), addDays(made, 2))!.has('fill')).toBe(false);
  expect(partsOn(w(), addDays(made, 7))).toBeNull(); // after the week: all
  expect(partsOn(w({ hid: [] }), made)).toBeNull();
});
