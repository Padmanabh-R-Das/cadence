import { describe, expect, it } from 'vitest';
import { makePlan } from '../src/model/planner';
import type { Task, World } from '../src/model/types';
import { mk } from './small';

const T = '2027-01-18'; // a Monday
const walk = (pt: string | null, m = 45): World =>
  mk(
    { tasks: [{ id: 'k', k: 'task', n: 'Timed session', m, rep: [1], pt }] as Task[] },
    { win: ['06:00-22:00'], flip: '03:00' },
  );
const at = (w: World, minute: number, day = 0) => {
  const d = makePlan(w, { today: T, minute, ms: 0 }).days[day];
  return d.rows.filter((r) => r.type === 'session' && r.key.startsWith('task:k:'));
};

describe('the hour of a weekly task', () => {
  it('holds while it is ahead', () => expect(at(walk('20:00'), 15 * 60)[0]).toMatchObject({ a: 1200, b: 1245 }));
  it('holds while its time is running', () => expect(at(walk('15:00'), 15 * 60 + 20)[0].a).toBe(900));
  it('lets go once it has gone by, and says so', () => {
    const [r, ...more] = at(walk('13:00'), 15 * 60);
    expect(more).toEqual([]);
    expect(r.a).toBeGreaterThanOrEqual(15 * 60);
    expect(r.b - r.a).toBe(45);
    expect(r.why).toMatch(/gone by/);
  });
  it('is at its hour again a week later', () => expect(at(walk('13:00'), 15 * 60, 7)[0]).toMatchObject({ a: 780 }));
  it('without an hour it takes a free place, as before', () => {
    const [r] = at(walk(null), 15 * 60);
    expect(r.a).toBeGreaterThanOrEqual(15 * 60);
    expect(r.why).not.toMatch(/gone by/);
  });
  it('an hour after midnight still belongs to the evening before', () =>
    expect(at(walk('00:30'), 15 * 60)[0].a).toBe(1470));
}); // prettier-ignore
