import { describe, expect, it } from 'vitest';
import { inOrder, linesOf, sky, type Con, type SkyStar } from '../src/model/parts/sky';
import { byMonth, chips, daysIn, pack, span, ticks, type When } from '../src/model/parts/timeline';

const star = (id: string, needs: string[] = [], n = id): SkyStar => ({ id, n, needs, by: `2027-0${(id.length % 8) + 1}-10` });
const long = 'Selected in Google Summer of Code with an open source organisation, Donaudampfschifffahrtsgesellschaftskapitän';
const cons: Con[] = [
  {
    id: 'a', n: '₹10,000 saved by December', goal: star('ga', ['a4', 'a5', 'a6'], '₹10,000 saved by December'),
    stars: [star('a1'), star('a2', ['a1']), star('a3', ['a1']), star('a4', ['a2', 'a3']), star('a5', ['a1'], long), star('a6'), star('a7', ['a6'])],
  },
  { id: 'b', n: long, goal: star('gb', ['b2', 'a2'], long), stars: [star('b1', ['a6'], long), star('b2', ['b1']), star('b3', [], long)] },
  { id: 'c', n: 'Empty', goal: star('gc', [], 'Empty'), stars: [] },
  { id: 'd', n: 'Long road', stars: Array.from({ length: 23 }, (_, i) => star('d' + i, i ? ['d' + (i - 1)] : [], i % 3 ? 'Step ' + i : long)) },
]; // prettier-ignore
type R = { x: number; y: number; w: number; h: number };
const over = (p: R, q: R) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

describe('the star map', () => {
  for (const width of [296, 366, 800, 1100]) {
    const m = sky(cons, width);
    it(`draws every star once, and no name covers a name or a star (width ${width})`, () => {
      expect(m.stars.map((s) => s.id).sort()).toEqual(cons.flatMap((c) => [...c.stars, ...(c.goal ? [c.goal] : [])].map((s) => s.id)).sort()); // prettier-ignore
      for (const a of m.stars)
        for (const b of m.stars)
          if (a !== b) {
            const dot = { x: b.x - 10, y: b.y - 10, w: 20, h: 20 };
            expect(over(a.name, b.name) || over(a.name, dot), `${a.id} ${b.id}`).toBe(false);
          }
    });
    it(`keeps constellations apart, each star inside its own, and fits the width (width ${width})`, () => {
      for (const a of m.patches) for (const b of m.patches) if (a !== b) expect(over(a, b)).toBe(false);
      for (const s of m.stars) {
        const c = m.patches.find((x) => x.id === s.con)!;
        expect(s.name.x >= c.x && s.name.x + s.name.w <= c.x + c.w && s.y - 10 >= c.y + c.head).toBe(true);
        expect(s.name.y + s.name.h).toBeLessThanOrEqual(c.y + c.h);
      }
      // on a phone it is as wide as the screen; wider screens may see it a little smaller
      if (width < 560) expect(m.w).toBe(width);
      else expect(m.w).toBeLessThanOrEqual(Math.max(width * 1.6, 680));
    });
  }
  it('stands them side by side where there is room, so that all can be seen at once', () => {
    const three = [6, 10, 6].map((n, i): Con => ({ id: 'c' + i, n: 'Road ' + i, stars: Array.from({ length: n }, (_, j) => star(`${i}-${j}`, j ? [`${i}-${j - 1}`] : [])) })); // prettier-ignore
    const m = sky(three, 806, 648);
    expect(new Set(m.patches.map((p) => Math.round(p.x))).size).toBeGreaterThan(1);
    expect(Math.min(1, 806 / m.w, 648 / m.h)).toBeGreaterThanOrEqual(0.7);
  });
  it('is the same sky every time', () => expect(sky(cons, 700)).toEqual(sky(cons, 700)));
  it('joins what comes first to what it opens, and ends at the goal', () => {
    const m = sky(cons, 800);
    expect(m.lines).toContainEqual({ a: 'a1', b: 'a2' });
    expect(m.lines).toContainEqual({ a: 'a4', b: 'ga' });
    expect(m.stars.filter((s) => s.con === 'a').pop()!.goal).toBe(true);
    const order = inOrder(cons[0].stars).map((s) => s.id);
    for (const s of cons[0].stars) for (const n of s.needs) expect(order.indexOf(n)).toBeLessThan(order.indexOf(s.id));
    expect(inOrder([star('x', ['y']), star('y', ['x'])])).toHaveLength(2);
    expect(linesOf('a'.repeat(30), 70)).toBe(3);
  });
});

describe('the timeline', () => {
  const items: When[] = [
    { id: 'g', lane: 'a', d: '2028-05-01', k: 'goal', n: 'Goal' },
    { id: 'm', lane: 'a', d: '2027-02-01', k: 'mile', n: 'Ship' },
    { id: 'r', lane: 'a', d: '2027-02-20', k: 'rung', n: 'Step' },
    { id: 'u', lane: 'a', d: null, k: 'rung', n: 'Some day' },
  ];
  it('runs from before the first day to after the last', () => {
    const s = span(items, '2027-01-02', { from: '2026-08-01', to: '2030-05-31' });
    expect(s.from < '2026-08-01' && s.to > '2030-05-31').toBe(true);
  });
  it('sets the scale by the choice of how close', () => {
    expect([daysIn(1, 1400), daysIn(4, 1400), daysIn(14, 1400)]).toEqual([1400, 365, 91]);
  });
  it('writes every month where there is room, and fewer where not, always with the years', () => {
    const wide = ticks('2026-12-20', '2028-02-01', 3);
    expect(wide[0]).toEqual({ d: '2027-01-01', x: 36, year: true });
    expect(wide).toHaveLength(14);
    expect(ticks('2026-12-20', '2028-02-01', 0.4).map((t) => t.d.slice(5, 7))).toEqual(['01', '04', '07', '10', '01']);
    expect(ticks('2026-12-20', '2028-02-01', 0.2).filter((t) => t.year)).toHaveLength(2);
  });
  it('puts marks that are close in time into rows of their own', () => {
    const l = [{ a: 0, b: 140 }, { a: 50, b: 190 }, { a: 150, b: 290 }, { a: 20, b: 160 }]; // prettier-ignore
    const r = pack(l);
    expect(r).toEqual([0, 2, 0, 1]);
    l.forEach((p, i) => l.forEach((q, j) => i !== j && r[i] === r[j] && expect(p.a >= q.b || q.a >= p.b).toBe(true)));
  });
  it('stops at three rows, keeps what comes first in them, and gathers the rest', () => {
    const l = Array.from({ length: 6 }, (_, i) => ({ a: i * 10, b: i * 10 + 140 }));
    expect(pack(l, 6, 3)).toEqual([0, 1, 2, -1, -1, -1]);
    expect(pack([...l.slice(0, 5), { ...l[5], first: true }], 6, 3)).toEqual([1, 2, -1, -1, -1, 0]);
    expect(chips([30, 40, 200, 35], 60)).toEqual([{ x: 30, of: [0, 3, 1] }, { x: 200, of: [2] }]); // prettier-ignore
  });
  it('lists month by month, and keeps what has no day', () => {
    const { months, undated } = byMonth(items);
    expect(months.map((m) => [m.m, m.items.map((x) => x.id)])).toEqual([['2027-02', ['m', 'r']], ['2028-05', ['g']]]); // prettier-ignore
    expect(undated.map((x) => x.id)).toEqual(['u']);
  });
});
