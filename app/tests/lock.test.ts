// Locking a plan: sealed items open only with the right code, and nothing is lost on the way there and back.
import { expect, it } from 'vitest';
import { isSealed, keepKey, keyFrom, lockItem, newCode, newSalt, openAll, opens, same, sealAll, takeKey, tidy } from '../src/data/lock';

const plan = {
  setup: { me: { k: 'me', cap: 120, win: ['19:00-22:00'], u: 5 }, g1: { k: 'goal', n: 'An internship by May', by: '2027-05-01', u: 6 } },
  tasks: { k1: { k: 'task', n: 'Lab record', m: 40, steps: ['Write the aim', 'Copy the readings'], u: 7 }, k2: { k: 'task', n: 'Old one', del: 1, u: 1 } },
};

it('a code is six groups of four, and typing it loosely still works', async () => {
  const c = newCode();
  expect(c).toMatch(/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);
  expect(tidy(c.toLowerCase().replace(/-/g, ' '))).toBe(c);
});
it('sealed items hold no plain text, keep their ids, and open again to exactly the same plan', async () => {
  const code = newCode(), salt = newSalt(), k = await keyFrom(code, salt);
  const sealed: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const [b, items] of Object.entries(plan)) sealed[b] = (await sealAll(k, b, items as never)) as never;
  expect(JSON.stringify(sealed)).not.toMatch(/Lab record|internship|19:00/);
  expect(Object.keys(sealed.tasks)).toEqual(['k1', 'k2']);
  expect(isSealed(sealed.tasks.k1)).toBe(true);
  expect((sealed.tasks.k2 as { del?: number }).del).toBe(1); // a deletion stays visible, so old deletions can still be cleaned up
  const back: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const [b, items] of Object.entries(sealed)) back[b] = await openAll(await keyFrom(code, salt), items);
  expect(same(plan as never, back)).toEqual([]);
});
it('a wrong code opens nothing, and the lock item says so before anything is tried', async () => {
  const salt = newSalt(), k = await keyFrom(newCode(), salt), lock = await lockItem(k, salt);
  const wrong = await keyFrom(newCode(), salt);
  expect(await opens(k, lock)).toBe(true);
  expect(await opens(wrong, lock)).toBe(false);
  const s = await sealAll(k, 'tasks', plan.tasks as never);
  await expect(openAll(wrong, s)).rejects.toThrow();
  await expect(openAll(null, s)).rejects.toThrow('locked');
});
it('the key kept on the device opens the plan like the code does', async () => {
  const salt = newSalt(), code = newCode(), k = await keyFrom(code, salt);
  const kept = await takeKey(await keepKey(k));
  const s = await sealAll(k, 'tasks', plan.tasks as never);
  expect(same({ tasks: plan.tasks } as never, { tasks: await openAll(kept, s) })).toEqual([]);
});
it('"same" finds a lost or changed item', () => {
  expect(same(plan as never, { setup: plan.setup } as never)).toEqual(['tasks/k1', 'tasks/k2']);
  expect(same(plan as never, { ...plan, tasks: { ...plan.tasks, k1: { ...plan.tasks.k1, m: 41 } } } as never)).toEqual(['tasks/k1']);
});
