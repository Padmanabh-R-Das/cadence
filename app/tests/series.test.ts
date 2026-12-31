// Work that comes in order stays in order: what a task needs is placed first.
import { expect, it } from 'vitest';
import { makePlan } from '../src/model/planner';
import { needsOf, stemOf } from '../src/model/series';
import type { Task } from '../src/model/types';
import { mk } from './small';

const T = '2027-01-23'; // a Saturday
const task = (id: string, n: string, f: Partial<Task> = {}) => ({ id, k: 'task', n, m: 40, due: '2027-01-26', ...f }) as Task;
const order = (tasks: Task[]) => {
  const w = mk({ tasks } as never, { cap: 300, capOff: 300, len: 40, winOff: ['10:00-13:00'], made: T, practice: 'off' });
  return makePlan(w, { today: T, minute: 6 * 60, ms: 0 })
    .days.slice(0, 4)
    .flatMap((d) => d.rows.filter((r) => r.kind === 'task').map((r) => `${d.d} ${r.a} ${r.n}`));
};

it('a series keeps its order: the basics before what builds on them', () => {
  expect(stemOf('C++ Basics whiteboard: skeleton')).toBe('c++');
  const l = order([task('a', 'C++ STL videos'), task('b', 'C++ Basics whiteboard: skeleton, output, input'), task('c', 'DSA arrays')]);
  const i = (n: string) => l.findIndex((x) => x.includes(n));
  expect(i('C++ Basics')).toBeGreaterThanOrEqual(0);
  expect(i('C++ Basics')).toBeLessThan(i('C++ STL'));
});
it('a task the student says needs another never comes before it', () => {
  const l = order([task('a', 'Write the report', { nd: ['b'] }), task('b', 'Run the experiment')]);
  expect(l.findIndex((x) => x.includes('Run the experiment'))).toBeLessThan(l.findIndex((x) => x.includes('Write the report')));
  expect(needsOf([task('a', 'Write the report', { nd: ['b'] }), task('b', 'Run the experiment')]).get('a')).toEqual(new Set(['b']));
});
it('two blocks never touch: the planner keeps a break between them', () => {
  const w = mk({ tasks: [task('a', 'One'), task('b', 'Two'), task('c', 'Three')] } as never, { cap: 300, capOff: 300, len: 40, winOff: ['10:00-13:00'], made: T, practice: 'off' });
  const rows = makePlan(w, { today: T, minute: 6 * 60, ms: 0 }).days[0].rows.filter((r) => r.type === 'session');
  for (let i = 1; i < rows.length; i++) expect(rows[i].a - rows[i - 1].b).toBeGreaterThanOrEqual(5);
});
it('the break between blocks follows the setting in Study times', () => {
  const gaps = (brk?: string) => {
    const w = mk({ tasks: [task('a', 'One'), task('b', 'Two'), task('c', 'Three')] } as never, { cap: 300, capOff: 300, len: 40, winOff: ['10:00-13:00'], made: T, practice: 'off', ...(brk ? { brk } : {}) } as never);
    const r = makePlan(w, { today: T, minute: 6 * 60, ms: 0 }).days[0].rows.filter((x) => x.type === 'session');
    return r.slice(1).map((x, i) => x.a - r[i].b);
  };
  expect(gaps()).toEqual([10, 10]);
  expect(gaps('short')).toEqual([5, 5]);
  expect(gaps('none')).toEqual([0, 0]);
});
