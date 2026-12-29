// "Stop for now" keeps the minutes, and the Log shows them while the work is still open.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as A from '../src/data/actions';
import { parts } from '../src/data/parts';
import { plan } from '../src/data/plan';
import * as R from '../src/data/session';
import * as S from '../src/data/store';
import { lookUp } from '../src/model/parts/log';

const START = new Date(2027, 0, 18, 8, 0).getTime(); // a Monday morning
const go = (min: number) => {
  vi.setSystemTime(Date.now() + min * 6e4);
  S.tick.value = Date.now();
};
const first = () => plan.value.days[0].rows.filter((r) => r.type === 'session' && !r.done)[0];
const log = (d: string) => lookUp(S.world.value, parts.value, d, S.today.value);
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  S.buckets.value = {};
  S.history.value = [];
  if (!S.ready.value) await S.open('guest');
  S.tick.value = Date.now();
  S.change([{ b: 'setup', id: 'me', f: { k: 'me', made: S.today.value, win: ['06:00-23:00'], winOff: ['06:00-23:00'], cap: 180, capOff: 180, practice: 'off' } }]); // prettier-ignore
  A.addSubject('Operating Systems', [['Deadlocks', 2], ['Threads', 1]]); // prettier-ignore
  A.beginDay(plan.value);
});
afterEach(() => vi.useRealTimers());

it('shows a stopped sitting in the Log, with its minutes and the time it stopped', () => {
  const r = first(),
    d = S.today.value;
  R.start(r);
  go(45);
  R.pause();
  const x = log(d);
  expect(x.minutes).toBe(45);
  expect(x.items).toEqual([expect.objectContaining({ key: r.key, m: 45, open: true, at: '08:45' })]);
  expect(x.items[0].n).not.toBe('Work stopped for now');
});
it('counts each sitting once, also when the work is finished later the same day', () => {
  const r = first(),
    d = S.today.value;
  R.start(r);
  go(30);
  R.pause();
  go(60);
  R.start(first());
  go(20);
  R.end(first(), { word: 'not' });
  const x = log(d);
  expect(x.minutes).toBe(50);
  expect(x.items.filter((y) => y.key === r.key)).toHaveLength(1);
  expect(x.items[0].open).toBe(false);
});
it('takes minutes worked on without the clock, and the rest of the plan shrinks with them', () => {
  const r = first(),
    d = S.today.value;
  R.start(r);
  go(45);
  R.pause();
  const left = first().b - first().a;
  R.addTime(d, r.key, 35);
  expect(log(d).minutes).toBe(80);
  expect(log(d).items[0]).toMatchObject({ m: 80, open: true });
  expect(first().b - first().a).toBeLessThanOrEqual(Math.max(10, left - 35));
  // finished work keeps its own record and takes no added time
  R.start(first());
  go(5);
  R.end(first(), { word: 'not' });
  const before = log(d).minutes;
  R.addTime(d, r.key, 20);
  expect(log(d).minutes).toBe(before);
});
it('the row says how much was done, today and on the next day, until it is finished', () => {
  const r = first();
  R.start(r);
  go(45);
  R.pause();
  const now = plan.value.days[0].rows.find((x) => x.key === r.key)!;
  expect(now.sp).toBe(45);
  go(24 * 60);
  A.beginDay(plan.value);
  const next = plan.value.days[0].rows.find((x) => x.key === r.key);
  expect(next?.sp).toBe(45);
});
