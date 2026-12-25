import { expect, it, vi } from 'vitest';
import * as S from '../src/data/store';

vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 18, 10) });
S.tick.value = Date.now();
const { changes, fromAI, looked } = await import('../src/data/changes');
const rest = () => new Promise((r) => setTimeout(r, 30));

it('keeps apart what the student, their AI and another device changed, and takes each back alone', async () => {
  await S.open('u1');
  S.change([
    { b: 'setup', id: 'me', f: { k: 'me', made: '2027-01-10' } },
    { b: 'tasks', id: 'a', f: { k: 'task', n: 'Lab record', m: 45 } },
    { b: 'tasks', id: 'b', f: { k: 'task', n: 'Resume', m: 45 } },
  ]);
  await rest();
  looked();
  vi.setSystemTime(Date.now() + 60000);
  fromAI(
    [
      { say: 'Move "Lab record" to tomorrow', changes: [{ b: 'tasks', id: 'a', f: { pd: '2027-01-19' } }] },
      { say: 'Add "Mock test"', changes: [{ b: 'tasks', id: 'c', f: { k: 'task', n: 'Mock test', m: 60 } }] },
    ],
    'Changed by your AI',
    ['Finished the record'],
  );
  S.change([{ b: 'tasks', id: 'b', f: { m: 90 } }], 'Saved');
  S.receive('tasks', {
    ...S.buckets.value.tasks,
    b: { ...S.buckets.value.tasks.b, due: '2027-01-25', u: Date.now() + 5 },
  });
  S.tick.value = Date.now() + 1000;
  const l = changes.value;
  expect(l.map((x) => x.who).sort()).toEqual(['ai', 'ai', 'device', 'you']);
  expect(l.every((x) => x.fresh)).toBe(true);
  expect(l.find((x) => x.who === 'device')!.n).toContain('Resume: due');
  l.find((x) => x.n.startsWith('Moved'))!.flip!();
  expect(S.world.value.tasks.map((t) => [t.id, t.pd || null])).toEqual(expect.arrayContaining([['a', null], ['c', null]])); // prettier-ignore
  changes.value.find((x) => x.who === 'device')!.flip!();
  expect(S.world.value.tasks.find((t) => t.id === 'b')).toMatchObject({ m: 90 });
  expect(S.world.value.tasks.find((t) => t.id === 'b')!.due).toBeUndefined();
  looked();
  expect(changes.value.some((x) => x.who === 'device' || (x.fresh && x.who === 'ai'))).toBe(false);
});
