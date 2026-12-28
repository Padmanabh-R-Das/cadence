// What is told on Today about moved work: it follows the plan, and it goes.
import { describe, expect, it } from 'vitest';
import { movedNow, NEWS, newsOf, tell, type Told } from '../src/model/day';
import { A, begin, change, go, keep, now, task, world } from './live';

const T = '2027-01-04',
  two = () =>
    begin(`${T}T15:00`, {
      subs: [],
      me: { cap: 180, win: ['16:00-22:00'], practice: 'off' },
      more: [task('Essay', { m: 45, pd: T, pt: '16:00' }, 'k1'), task('Lab', { m: 45, pd: T, pt: '17:00' }, 'k2')],
    });
const moves = () => movedNow(world.value, keep(), now());

describe('what moved, as the day goes on', () => {
  it('is empty while everything is at its place', () => {
    two();
    expect(moves()).toEqual([]);
  });
  it('names today’s own moves during the day, and forgets them when the work is done', () => {
    two();
    keep();
    go(`${T}T17:40`);
    const l = moves();
    expect(l[0]).toMatchObject({ n: 'Essay', from: { d: T, a: 960 }, why: 'missed' });
    change([{ b: 'tasks', id: 'k1', f: { d: T } }]);
    expect(moves().some((x) => x.n === 'Essay')).toBe(false);
  });
  it('yesterday’s work is told with where it stands now, not where it stood in the morning', () => {
    two();
    keep();
    go('2027-01-05T15:00');
    const a = moves().find((x) => x.n === 'Essay')!;
    A.saveTask('k1', { pd: '2027-01-08', pt: '18:00' });
    const b = moves().find((x) => x.n === 'Essay')!;
    expect(a.to?.d).toBe('2027-01-05');
    expect(b.to).toEqual({ d: '2027-01-08', a: 1080 });
  });
  it('a weekly task that was missed is not said to have moved to next week', () => {
    begin(`${T}T15:00`, { subs: [], me: { cap: 60, win: ['16:00-17:00'], practice: 'off' }, more: [task('Walk', { rep: [1] }, 'k')] });
    keep();
    go(`${T}T21:00`);
    expect(moves()).toEqual([]);
  }); // prettier-ignore
});
describe('news', () => {
  const m = (a: number, d = T) => ({ key: 'task:k1:0', n: 'Essay', from: { d: T, a: 960 }, to: { d, a }, why: 'missed' as const });
  it('goes when it was read, or after two hours, and comes back only for a real change', () => {
    let told: Told = {};
    expect(newsOf([m(1080)], told, 1000).length).toBe(1);
    told = tell([m(1080)], told, 1000);
    expect(tell([m(1085)], told, 9000)).toBe(told); // a few minutes are not news, and nothing is written
    expect(newsOf([m(1085)], told, 1000 + NEWS - 1).length).toBe(1);
    expect(newsOf([m(1085)], told, 1000 + NEWS).length).toBe(0);
    told = tell([m(1080)], told, 2000, true);
    expect(newsOf([m(1080)], told, 2001)).toEqual([]);
    expect(tell([m(1080)], told, 3000)).toBe(told); // read stays read
    expect(newsOf([m(1080, '2027-01-06')], told, 3000).length).toBe(1);
  });
  it('never tells the student what they put off themselves', () =>
    expect(newsOf([{ ...m(1080), why: 'off' }], {}, 1)).toEqual([]));
}); // prettier-ignore
