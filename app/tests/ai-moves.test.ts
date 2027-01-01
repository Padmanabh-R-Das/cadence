// An AI can give a task a new hour without losing it (A6), rename a goal and remove a finding (A7). Each is one change with an Undo.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as A from '../src/data/actions';
import { more } from '../src/data/more';
import { parts } from '../src/data/parts';
import { plan } from '../src/data/plan';
import * as R from '../src/data/session';
import * as S from '../src/data/store';
import { readOps } from '../src/model/ops';
import { planText } from '../src/model/parts/plantext';

const START = new Date(2027, 0, 18, 8, 0).getTime();
const go = (min: number) => {
  vi.setSystemTime(Date.now() + min * 6e4);
  S.tick.value = Date.now();
};
const apply = (ops: unknown[]) => {
  const r = readOps(ops);
  expect(r.bad).toEqual([]);
  return S.change(r.ok.flatMap((x) => x.changes), r.ok.map((x) => x.say).join('; '));
};
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  S.buckets.value = {};
  S.history.value = [];
  if (!S.ready.value) await S.open('guest');
  S.tick.value = Date.now();
  S.change([{ b: 'setup', id: 'me', f: { k: 'me', made: S.today.value, win: ['06:00-23:00'], winOff: ['06:00-23:00'], cap: 300, capOff: 300, practice: 'off' } }]); // prettier-ignore
  S.change([{ b: 'tasks', id: 'tk3', f: { k: 'task', n: 'Lab record', m: 60, pd: S.today.value, steps: ['Write the aim', 'Draw the circuit', 'Write the result'] } }]); // prettier-ignore
  A.beginDay(plan.value);
});
afterEach(() => vi.useRealTimers());
const row = () => plan.value.days[0].rows.find((r) => r.type === 'session' && r.ref?.[0] === 'tk3')!;

it('move_task with "at" keeps the task, its steps and its worked time, and plans it at that hour', () => {
  R.start(row());
  go(20);
  R.pause();
  const before = row().sp;
  apply([{ do: 'move_task', id: 'tk3', at: '16:30' }]);
  const t = S.world.value.tasks.find((x) => x.id === 'tk3')!;
  expect(t.pt).toBe('16:30');
  expect(t.steps).toEqual(['Write the aim', 'Draw the circuit', 'Write the result']);
  expect(row().sp).toBe(before);
  expect(row().a).toBe(16 * 60 + 30);
  // "at": "" takes the fixed time away again
  apply([{ do: 'move_task', id: 'tk3', at: '' }]);
  expect(S.world.value.tasks.find((x) => x.id === 'tk3')!.pt).toBeFalsy();
});
it('refuses a time that is not HH:MM', () => {
  expect(readOps([{ do: 'move_task', id: 'tk3', at: '4 pm' }]).bad.length).toBe(1);
});
it('rename_goal and remove_finding are one change each, and Undo brings them back', () => {
  const d = S.today.value;
  S.change([
    { b: 'setup', id: 'g1', f: { k: 'goal', n: 'Internship by summer', by: '2027-05-01', o: 0 } },
    { b: 'log-' + d.slice(0, 7), id: 'fd1', f: { k: 'find', d, n: 'A wrong finding' } },
  ]);
  const text = planText(S.world.value, plan.value, parts.value, 8 * 60, { reach: 'all', ai: true, finds: more.value.finds });
  expect(text).toContain('[id g1]');
  expect(text).toContain('[id fd1]');
  const a = apply([{ do: 'rename_goal', id: 'g1', title: 'Paid internship by May' }]);
  expect(S.world.value.goals.find((g) => g.id === 'g1')!.n).toBe('Paid internship by May');
  const b = apply([{ do: 'remove_finding', id: 'fd1' }]);
  expect(more.value.finds.some((x) => x.id === 'fd1')).toBe(false);
  S.undo(b);
  expect(more.value.finds.some((x) => x.id === 'fd1')).toBe(true);
  S.undo(a);
  expect(S.world.value.goals.find((g) => g.id === 'g1')!.n).toBe('Internship by summer');
});
it('replace_finding greys the old finding under the new one, and Undo takes it back', () => {
  const d = S.today.value;
  S.change([
    { b: 'log-' + d.slice(0, 7), id: 'fd8', f: { k: 'find', d, n: 'Applications close 10 Jan' } },
    { b: 'log-' + d.slice(0, 7), id: 'fd9', f: { k: 'find', d, n: 'Applications close 20 Jan, corrected' } },
  ]);
  expect(readOps([{ do: 'replace_finding', id: 'fd8', by: 'fd8' }]).bad.length).toBe(1);
  const a = apply([{ do: 'replace_finding', id: 'fd8', by: 'fd9' }]);
  expect(more.value.finds.find((x) => x.id === 'fd8')!.rb).toBe('fd9');
  const text = planText(S.world.value, plan.value, parts.value, 8 * 60, { reach: 'all', ai: true, finds: more.value.finds });
  expect(text).toContain('(replaced by fd9)');
  S.undo(a);
  expect(more.value.finds.find((x) => x.id === 'fd8')!.rb ?? null).toBe(null);
});
it('add_task and move_task take "needs", and the plan keeps that order', () => {
  S.change([{ b: 'tasks', id: 'tk-exp', f: { k: 'task', n: 'Run the experiment', m: 40 } }]);
  apply([{ do: 'add_task', title: 'Write the lab report', minutes: 40, needs: ['tk-exp', 'nope'] }]);
  const rep = S.world.value.tasks.find((t) => t.n === 'Write the lab report')!;
  expect(rep.nd).toEqual(['tk-exp']); // an id that is no open task is left out
  const b = apply([{ do: 'move_task', id: rep.id, needs: [] }]);
  expect(S.world.value.tasks.find((t) => t.id === rep.id)!.nd ?? null).toBe(null);
  S.undo(b);
  expect(S.world.value.tasks.find((t) => t.id === rep.id)!.nd).toEqual(['tk-exp']);
});

it('an AI can say a date is only an own target, and take that back, each with an Undo', () => {
  const r = readOps([{ do: 'add_task', title: 'Read chapter 4', minutes: 40, due: '2027-01-22', own: true }]);
  expect(r.ok[0].changes[0].f).toMatchObject({ due: '2027-01-22', own: 1 });
  expect(readOps([{ do: 'add_task', title: 'Read chapter 5', due: '2027-01-22' }]).ok[0].changes[0].f.own).toBeNull();
  apply([{ do: 'move_task', id: 'tk3', due: '2027-01-21', own: true }]);
  expect(S.world.value.tasks.find((t) => t.id === 'tk3')).toMatchObject({ due: '2027-01-21', own: 1 });
  const m = readOps([{ do: 'move_task', id: 'tk3', own: false }]);
  expect(m.ok[0].say).toBe('Call its date a real deadline');
  const id = apply([{ do: 'move_task', id: 'tk3', own: false }]);
  expect(S.world.value.tasks.find((t) => t.id === 'tk3')!.own ?? null).toBeNull();
  S.undo(id);
  expect(S.world.value.tasks.find((t) => t.id === 'tk3')!.own).toBe(1);
});
it('star_area puts a goal or step under an area of the star map, and Undo takes it back (C2 phase 5)', async () => {
  const { stars } = await import('../src/data/road');
  const { domainOf } = await import('../src/model/parts/domains');
  S.change([
    { b: 'setup', id: 'g2', f: { k: 'goal', n: 'Summer of code', by: '2027-05-01', o: 0 } },
    { b: 'setup', id: 'm2', f: { k: 'mile', n: 'Codeforces 1400', g: 'g2', src: 'yes', to: 1, from: S.today.value, by: '2027-03-01' } },
  ]);
  const area = () => domainOf(stars.value.find((x) => x.id === 'm2')!);
  expect(area()).toBe('algo');
  const a = apply([{ do: 'star_area', title: 'Codeforces 1400', area: 'career' }]);
  expect(area()).toBe('career');
  S.undo(a);
  expect(area()).toBe('algo');
  expect(readOps([{ do: 'star_area', title: 'Codeforces 1400', area: 'cooking' }]).bad.length).toBe(1);
  expect(readOps([{ do: 'star_area', title: 'Nothing like it', area: 'dsa' }]).bad.length).toBe(1);
  // a road's step can carry its area
  apply([{ do: 'road', goal: 'Chip design internship', by: '2027-12-01', steps: [{ title: 'Basics of logic gates', by: '2027-04-01', area: 'hw' }, { title: 'Timing practice', by: '2027-06-01' }] }]);
  const s = stars.value.find((x) => x.n === 'Basics of logic gates')!;
  expect(s.area).toBe('hw');
});
