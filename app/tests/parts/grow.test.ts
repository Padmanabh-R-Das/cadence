import { expect, it } from 'vitest';
import { gap } from '../../src/model/dates';
import { grow, plant } from '../../src/model/parts/grow';

const T = '2026-12-26';
it('draws dated, joined steps from a goal in plain words', () => {
  for (const x of ['Learn Rust by June 2027', '9 CGPA this year', 'Codeforces 1400 by December', 'Build my portfolio in 2 months', 'Earn my first ₹5,000', 'Get fit', 'Crack JEE in 90 days']) {
    const g = grow(x, T)!;
    expect(g, x).toBeTruthy();
    expect(gap(T, g.by), x).toBeGreaterThan(0);
    let k = 0;
    const a = plant(g, (p) => p + k++, T, 0),
      m = a.changes.filter((c) => c.f.k === 'mile');
    expect(m.length, x).toBe(g.steps.length);
    for (const [i, c] of m.entries()) {
      expect(String(c.f.by) > T && String(c.f.by) <= g.by, x).toBe(true);
      // only an earlier step can come first, so there is never a circle
      const before = m.slice(0, i).map((y) => y.id);
      for (const q of (c.f.pq || []) as string[]) expect(before).toContain(q);
    }
  }
}); // prettier-ignore
it('knows when a ready road fits better, and says nothing to empty words', () => {
  expect(grow('Crack an internship', T)!.aim).toBe('internship');
  expect(grow('  ', T)).toBeNull();
});
