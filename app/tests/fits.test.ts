// Real branches, real topic lists: does an ordinary student's semester fit?
import { expect, it } from 'vitest';
import { PROBLEMS, subjectsFor, topicsOf } from '../src/content';
import { addDays } from '../src/model/dates';
import { makePlan, revisionDays } from '../src/model/planner';
import { mk } from './planner.test';
it('an ordinary semester', async () => {
  const T = '2027-01-18',
    out: string[] = [];
  for (const [b, sem] of [
    ['cse', 3],
    ['cse', 4],
    ['cse', 5],
    ['dsai', 1],
    ['dsai', 2],
    ['it', 4],
    ['bca', 3],
  ] as [string, number][])
    for (const cap of [90, 120, 180])
      for (const wk of [5, 8, 12]) {
        const names = subjectsFor(b, sem).likely,
          w = mk(
            {
              subs: names.map((n, i) => ({ id: 's' + i, k: 'sub', n, sh: n, c: i, cr: 3, hard: 2, o: i })),
              tops: names.flatMap((n, i) =>
                topicsOf(n).map(([t, m], j) => ({ id: `s${i}t${j}`, k: 'top', s: 's' + i, n: t, m, o: j })),
              ),
              dated: names.map((n, i) => ({
                id: 'e' + i,
                k: 'exam',
                n,
                s: 's' + i,
                d: addDays(T, wk * 7 + i * 2),
                rv: revisionDays(T, addDays(T, wk * 7 + i * 2)),
              })),
            },
            { cap, capOff: cap * 1.5, win: ['16:00-19:00', '19:00-22:00'], winOff: ['10:00-13:00', '16:00-22:00'] },
          );
        const p = makePlan(w, { today: T, minute: 300, ms: 0 }, PROBLEMS);
        out.push(
          `${b}${sem} ${names.length} subjects, ${cap} min, ${wk} weeks: ${p.fits.filter((f) => f.fits).length}/${p.fits.length} fit, ${p.fits.reduce((n, f) => n + f.left.length, 0)} left out`,
        );
      }
  (await import('node:fs')).writeFileSync('/tmp/fits.txt', out.join('\n'));
  expect(out.length).toBeGreaterThan(0);
});
