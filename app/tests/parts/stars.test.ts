import { expect, it } from 'vitest';
import type { GoalView, LadderView, MileView } from '../../src/model/parts/roadmap';
import { ahead, behind, starsOf } from '../../src/model/parts/stars';
import type { Parts } from '../../src/model/parts/types';

const mile = (id: string, by: string, x: Partial<MileView> = {}) =>
  ({ id, n: id, goal: 'g', src: 'practice', unit: '', by, state: 'open', part: 0, ...x }) as MileView;
const goal = { id: 'g', n: 'A job', by: '2028-07-31', reached: null, part: 0 } as GoalView;
const make = (miles: MileView[], ladders: LadderView[] = [], raw: { id: string; ref?: string; pq?: string[] }[] = []) =>
  starsOf([goal], miles, ladders, { miles: raw, rungs: [], goals: [], phases: [] } as unknown as Parts);
const by = (l: ReturnType<typeof make>, id: string) => l.find((x) => x.id === id)!;

it('grows one number from milestone to milestone, and the goal waits for the last', () => {
  const l = make([mile('b100', '2027-04-29'), mile('a60', '2027-01-17', { state: 'done' })]);
  expect([by(l, 'a60').needs, by(l, 'b100').needs, by(l, 'g').needs]).toEqual([[], ['a60'], ['b100']]);
  expect([by(l, 'a60').is, by(l, 'b100').is, by(l, 'g').is]).toEqual(['done', 'next', 'later']);
});
it('lets the student say what comes first, and never goes in a circle', () => {
  const l = make([mile('a', '2027-01-01', { src: 'yes' }), mile('b', '2027-02-01', { src: 'yes' })], [], [{ id: 'a', pq: ['b'] }, { id: 'b', pq: ['a', 'gone'] }]);
  const both = [by(l, 'a').needs.length, by(l, 'b').needs.length];
  expect(both.sort()).toEqual([0, 1]);
  for (const s of l) expect(behind(l, s.id).has(s.id)).toBe(false);
}); // prettier-ignore
it('makes one star of a ladder step that is a milestone too', () => {
  const ladder = { id: 'cp', rungs: [{ id: 'r0', n: 'Set up', is: 'done', by: null }, { id: 'r1', n: 'USACO Bronze', is: 'now', by: null }, { id: 'r2', n: 'USACO Gold', is: 'ahead', by: null }] } as unknown as LadderView;
  const l = make([mile('m', '2027-02-14', { src: 'yes', n: 'USACO Bronze done' })], [ladder]);
  expect(l.map((x) => x.id).sort()).toEqual(['g', 'm', 'r0', 'r2']);
  expect([by(l, 'm').needs, by(l, 'r2').needs]).toEqual([['r0'], ['m']]);
  expect([...ahead(l, 'r0')].sort()).toEqual(['g', 'm', 'r2']);
}); // prettier-ignore
