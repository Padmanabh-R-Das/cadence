import { describe, expect, it } from 'vitest';
import { colleges, findCollege, rowsOf, semester } from '../src/content/colleges';
import { subjectChanges } from '../src/data/actions';

const NOW = '2026-12-25';
describe('official lists', () => {
  it('are found by the names students use', () => {
    const id = (q: string) => findCollege(q).map((c) => c.id);
    expect([
      id('vtu'),
      id('Anna Univ'),
      id('jntu hyd'),
      id('wbut'),
      id('iiit dharwad'),
      id('IIT Bombay'),
      id('x'),
    ]).toEqual([['vtu'], ['anna'], ['jntuh'], ['makaut'], ['iiitdwd'], [], []]);
  });
  it('every semester of every college loads, and nothing is unsaid or lost', async () => {
    for (const c of colleges)
      for (const [b, x] of Object.entries(c.branches))
        for (const n of x.sems) {
          const s = await semester(c.id, b, n, NOW);
          expect(s.college).toBe(c.id);
          expect(s.sources.every((y) => /^https:\/\//.test(y.url))).toBe(true);
          expect(s.subjects.length).toBeGreaterThan(0);
          for (const o of s.subjects) {
            if (o.from !== 'official') expect(o.say).not.toBe('');
            if (o.from === 'none') expect(o.topics).toEqual([]);
            else expect(o.topics.length).toBeGreaterThan(0);
            expect(o.topics.flatMap((t) => t[3] || [])).toEqual(o.units.flatMap((u) => u.topics)); // every official line is inside
            for (const [t, m] of o.topics)
              expect([t.length > 1 && t.length <= 90, m >= 1 && m <= 3]).toEqual([true, true]);
            expect(o.topics.reduce((k, t) => k + t[1], 0)).toBeLessThanOrEqual(50);
          }
          expect(JSON.stringify(s).match(/undefined|\u2014|\u2192/)).toBe(null);
        }
  });
  it('say for whom they hold', async () => {
    const third = await semester('vtu', 'cse', 3, NOW),
      fifth = await semester('vtu', 'cse', 5, NOW),
      home = await semester('iiitdwd', 'dsai', 1, NOW);
    expect([third.sure, third.scheme, third.subjects.find((s) => s.n === 'Operating Systems')?.from]).toEqual([
      true,
      '2025 scheme',
      'official',
    ]);
    expect(fifth.sure).toBe(false);
    expect(fifth.say).toContain(
      'It is for students who joined in 2025 or later, and semester 5 now usually means 2024.',
    );
    expect(home.sure).toBe(false);
    expect(home.say).toContain('The college gives the subjects of this semester, but not their topics.');
  });
  it('fall back in the open: a common list, or an honest nothing', async () => {
    const ece = await semester('vtu', 'it', 3, NOW),
      none = await semester(null, 'cse', 3, NOW),
      last = await semester('makaut', 'cse', 8, NOW);
    expect([ece.college, none.college, last.college]).toEqual([null, null, null]);
    expect(ece.say).toMatch(/^For VTU, Cadence has the official list of Computer Science and Engineering only\./);
    expect(none.subjects.every((s) => s.from !== 'official')).toBe(true);
    const lab = (await semester('vtu', 'cse', 3, NOW)).subjects.find((s) => s.kind === 'lab')!;
    expect([lab.from, lab.topics]).toEqual(['none', []]);
  });
  it('become topics that keep their unit and their lines', async () => {
    const o = (await semester('jntuh', 'cse', 3, NOW)).subjects.find((s) => s.n === 'Database Management Systems')!;
    const l = subjectChanges(o.n, o.topics, { order: 0, colour: 0, cr: o.cr || 3, from: o.from, code: o.code });
    expect(l[0].f).toMatchObject({ k: 'sub', lst: 'official', code: o.code });
    expect(l[1].f.un).toBe(o.units[0].n);
    expect(l[1].f.in).toEqual(o.topics[0][3]);
  });
  it('neighbours go together, four or so in a session', () => {
    const [row] = rowsOf([{ n: 'Unit 1', topics: ['Trees', 'Graphs', 'Hashing'] }], 4);
    expect(row).toEqual(['Trees, Graphs, Hashing', 3, 'Unit 1', ['Trees', 'Graphs', 'Hashing']]);
  });
});
