// The Add box can mark a due date as the student's own target (B4), not only the task's own sheet.
import { beforeEach, expect, it, vi } from 'vitest';
import * as A from '../src/data/actions';
import * as S from '../src/data/store';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 18, 8, 0));
  S.buckets.value = {};
  S.history.value = [];
  if (!S.ready.value) await S.open('guest');
  S.tick.value = Date.now();
});
const base = { kind: 'task' as const, s: null, to: null, a: null, b: null, m: 45, rep: null, sure: true };
it('a task added as my own target keeps that mark; a real deadline has none', () => {
  A.addParsed({ ...base, n: 'Sample target task', d: '2027-01-25', own: true });
  A.addParsed({ ...base, n: 'Sample real deadline', d: '2027-01-25' });
  const t = (n: string) => S.world.value.tasks.find((x) => x.n === n)!;
  expect(t('Sample target task').own).toBe(1);
  expect(t('Sample target task').due).toBe('2027-01-25');
  expect(t('Sample real deadline').own).toBeFalsy();
});
it('without a date, or on a weekly task, there is nothing to mark', () => {
  A.addParsed({ ...base, n: 'Sample no date', d: null, own: true });
  A.addParsed({ ...base, n: 'Sample weekly', d: null, rep: [1], own: true });
  for (const n of ['Sample no date', 'Sample weekly']) expect(S.world.value.tasks.find((x) => x.n === n)!.own).toBeFalsy();
});
