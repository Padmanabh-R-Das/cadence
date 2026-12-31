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
it('lets the student pick the work the minutes go on, also work the clock never saw, and from when', () => {
  const d = S.today.value,
    [a, b] = plan.value.days[0].rows.filter((r) => r.type === 'session' && !r.done);
  R.start(a);
  go(20);
  R.pause();
  expect(R.targetsOn(d).map((x) => x.key)).toEqual(expect.arrayContaining([a.key, b.key]));
  R.addTime(d, b.key, 30, 6 * 60);
  const x = log(d).items.find((y) => y.key === b.key)!;
  expect(x).toMatchObject({ m: 30, open: true, at: '06:30' });
  expect(log(d).items.find((y) => y.key === a.key)!.m).toBe(20); // the open one keeps its own minutes
});
it('gives time to a task ticked off without the clock, and Today then shows it as done', () => {
  const d = S.today.value;
  S.change([{ b: 'tasks', id: 'tk1', f: { k: 'task', n: 'Read the paper', m: 30, d } }]);
  expect(R.targetsOn(d).some((x) => x.n === 'Read the paper')).toBe(true);
  const key = R.targetsOn(d).find((x) => x.n === 'Read the paper')!.key;
  R.addTime(d, key, 60, 6 * 60);
  expect(plan.value.days[0].rows.some((r) => r.done && r.n === 'Read the paper')).toBe(true);
  expect(log(d).items.find((y) => y.key === key)).toMatchObject({ m: 60, open: false, at: '07:00' });
  expect(R.targetsOn(d).some((x) => x.key === key)).toBe(false);
});
it('a task your AI ticks off stays in Today and in the Log as done', async () => {
  const { readOps } = await import('../src/model/ops');
  const d = S.today.value;
  S.change([{ b: 'tasks', id: 'tk2', f: { k: 'task', n: 'Write the lab record', m: 40, pd: d } }]);
  A.beginDay(plan.value);
  const r = readOps([{ do: 'done_task', id: 'tk2' }]);
  expect(r.ok.length).toBe(1);
  S.change(r.ok.flatMap((x) => x.changes));
  expect(plan.value.days[0].rows.some((x) => x.done && x.n === 'Write the lab record')).toBe(true);
  expect(log(d).items.some((y) => y.n === 'Write the lab record' && !y.open)).toBe(true);
});
