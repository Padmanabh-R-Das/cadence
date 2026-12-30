// A task stopped with "Not yet" isn't finished: the student is told where its rest went, and can go on with it today.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { plan } from '../src/data/plan';
import * as R from '../src/data/session';
import * as S from '../src/data/store';
import { close, goOn, restOf } from '../src/ui/live';

const START = new Date(2027, 0, 18, 20, 0).getTime(); // a Monday evening
const go = (min: number) => {
  vi.setSystemTime(Date.now() + min * 6e4);
  S.tick.value = Date.now();
};
const open = (i = 0) => plan.value.days[i].rows.filter((r) => r.kind === 'task' && !r.done);
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  S.buckets.value = {};
  S.history.value = [];
  if (!S.ready.value) await S.open('guest');
  S.tick.value = Date.now();
  S.change([{ b: 'setup', id: 'me', f: { k: 'me', made: '2027-01-10', win: ['06:00-23:00'], winOff: ['06:00-23:00'], cap: 180, capOff: 180, practice: 'off' } }]); // prettier-ignore
  S.change([{ b: 'tasks', id: 'kt', f: { k: 'task', n: 'DeepLense fix', m: 83 } }]);
});
afterEach(() => vi.useRealTimers());

it('says where the rest went, and goes on with it today', () => {
  const r = open()[0];
  R.start(r);
  go(38);
  close(r, 'not');
  const kept = plan.value.days[0].rows.find((x) => x.done && x.key === r.key)!;
  expect(open()).toEqual([]); // the plan shares an undated task over the days: the rest is tomorrow
  const rest = restOf(kept)!;
  expect(rest.today).toBe(false);
  expect(rest.when).toMatch(/^tomorrow/i);
  expect(S.toast.value?.text || '').toContain('The rest is planned tomorrow');
  goOn(kept);
  const now = open()[0];
  expect(now?.ref).toEqual(['kt']);
  expect(R.clock.value?.key).toBe(now.key); // its clock runs
  expect(S.world.value.tasks.find((t) => t.id === 'kt')?.pd).toBeFalsy(); // started now, not pinned to a day
});
it('a finished task has no rest', () => {
  const r = open()[0];
  R.start(r);
  go(20);
  close(r, 'alone');
  expect(restOf(plan.value.days[0].rows.find((x) => x.done)!)).toBeNull();
});

it('goes on with the rest even when today has no room left for it', () => {
  S.change([{ b: 'setup', id: 'me', f: { win: ['06:00-20:45'], winOff: ['06:00-20:45'] } }]);
  const r = open()[0];
  R.start(r);
  go(38);
  close(r, 'not');
  const kept = plan.value.days[0].rows.find((x) => x.done && x.key === r.key)!;
  expect(open()).toEqual([]); // no hour of today is left for it
  goOn(kept);
  expect(R.clock.value?.key).toMatch(/^task:kt:/); // its clock runs all the same
  const now = open()[0];
  expect(now?.ref).toEqual(['kt']); // and the plan holds it now
  expect(S.world.value.tasks.find((t) => t.id === 'kt')?.pd).toBeFalsy(); // nothing else was moved
});
