// Time worked on something still open stands on the wheel where it was spent, sitting by sitting, not only as the rest planned later.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as A from '../src/data/actions';
import { plan } from '../src/data/plan';
import * as R from '../src/data/session';
import * as S from '../src/data/store';
import { sittingsOn } from '../src/model/parts/log';
import { blocks } from '../src/ui/wheel';

const START = new Date(2027, 0, 18, 8, 0).getTime(); // a Monday morning
const go = (min: number) => {
  vi.setSystemTime(Date.now() + min * 6e4);
  S.tick.value = Date.now();
};
const first = () => plan.value.days[0].rows.filter((r) => r.type === 'session' && !r.done)[0];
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

it('draws two sittings of stopped work where they were, and the rest still planned', () => {
  const r = first(),
    key = r.key,
    d = S.today.value;
  R.start(r);
  go(40);
  R.pause(); // 8:00 to 8:40
  go(20);
  R.start(first());
  go(74);
  R.pause(); // 9:00 to 10:14
  expect(sittingsOn(S.world.value, d).map((x) => [x.a, x.b, x.done])).toEqual([
    [480, 520, false],
    [540, 614, false],
  ]);
  const mine = blocks().filter((x) => x.r.key.startsWith(key));
  expect(mine.filter((x) => x.r.sat).map((x) => [x.a, x.b])).toEqual([
    [480, 520],
    [540, 614],
  ]);
  expect(mine.some((x) => !x.r.done)).toBe(true); // what is left stays planned
});
it('draws stopped work kept before sittings had hours, ending where it stopped', () => {
  const r = first(),
    d = S.today.value;
  R.start(r);
  go(114);
  R.pause();
  S.change([A.dayChange(d, { sw: null })]);
  expect(S.world.value.days.get(d)?.sw).toBeFalsy(); // as an older record holds it: minutes and the time it stopped
  expect(sittingsOn(S.world.value, d).map((x) => [x.a, x.b])).toEqual([[480, 594]]);
});
it('splits work finished in two sittings into both, without counting it twice', () => {
  const r = first(),
    key = r.key,
    d = S.today.value;
  R.start(r);
  go(30);
  R.pause();
  go(60);
  R.start(first());
  go(20);
  R.end(first(), { word: 'not' });
  const mine = blocks().filter((x) => x.day === 0 && x.r.key.startsWith(key) && x.r.done);
  expect(mine.map((x) => [x.a, x.b])).toEqual([
    [480, 510],
    [570, 590],
  ]);
  expect(mine.every((x) => !x.r.sat)).toBe(true);
  void d;
});
