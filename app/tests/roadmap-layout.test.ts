import { describe, expect, it } from 'vitest';
import { linesOf, metro, type Road } from '../src/model/parts/metro';
import type { Star } from '../src/model/parts/stars';
import { lay, levelOf, LEVELS, shows, ticks, type When } from '../src/model/parts/timeline';

const star = (id: string, needs: string[] = [], n = id, k: Star['k'] = 'mile'): Star => ({
  id, n, k, needs, by: `2027-0${(id.length % 8) + 1}-10`, is: 'later', part: 0, line: id, g: '', own: false,
}); // prettier-ignore
const long = 'Selected in Google Summer of Code with an open source organisation, Donaudampfschifffahrtsgesellschaftskapitän';
const roads: Road[] = [
  {
    id: 'a', n: '₹10,000 saved by December', goal: star('ga', ['a4', 'a5', 'a6'], '₹10,000 saved by December', 'goal'),
    stars: [star('a1'), star('a2', ['a1']), star('a3', ['a1']), star('a4', ['a2', 'a3']), star('a5', ['a1'], long), star('a6'), star('a7', ['a6'])],
  },
  { id: 'b', n: long, goal: star('gb', ['b2', 'a2'], long, 'goal'), stars: [star('b1', ['a6']), star('b2', ['b1']), star('b3')] },
  { id: 'c', n: 'Empty', goal: star('gc', [], 'Empty', 'goal'), stars: [] },
]; // prettier-ignore
const sides = [{ road: 'a', after: 'a1', id: 'side:x', n: 'Competitive programming' }];

describe('the map as a metro map', () => {
  for (const cw of [140, 184]) {
    const m = metro(roads, sides, [['a2', 'b1']], { cw, head: cw * 2 });
    it(`draws every station once, and no name covers another (column ${cw})`, () => {
      expect(m.stations.map((s) => s.id).sort()).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'b1', 'b2', 'b3', 'ga', 'gb', 'gc', 'side:x']);
      for (const a of m.stations)
        for (const b of m.stations)
          if (a !== b) {
            const p = a.box,
              q = b.box;
            expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h, `${a.id} ${b.id}`).toBe(false);
          }
    });
    it(`runs no line through a name (column ${cw})`, () => {
      for (const e of m.edges)
        e.pts.slice(1).forEach((to, i) => {
          const at = e.pts[i],
            [x0, x1] = [Math.min(at[0], to[0]), Math.max(at[0], to[0])],
            [y0, y1] = [Math.min(at[1], to[1]), Math.max(at[1], to[1])];
          for (const s of m.stations) {
            const b = s.box;
            expect(x0 < b.x + b.w && x1 > b.x && y0 < b.y + b.h && y1 > b.y, `${e.a}>${e.b} over ${s.id}`).toBe(false);
          }
        });
    });
    it('gives a long name all the height it needs', () => {
      const s = m.stations.find((x) => x.id === 'gb')!;
      expect(s.box.h).toBeGreaterThanOrEqual(linesOf(long, s.box.w, 8) * 16);
    });
  }
  it('branches where two steps wait for one, and merges them again', () => {
    const m = metro(roads, sides, [], { cw: 160, head: 300 }),
      at = (id: string) => m.stations.find((s) => s.id === id)!;
    expect(at('a2').col).toBe(at('a3').col);
    expect(at('a2').row).not.toBe(at('a3').row);
    expect(m.edges.filter((e) => e.b === 'a4').map((e) => e.kind).sort()).toEqual(['line', 'merge']);
    expect(at('ga').col).toBeGreaterThan(at('a4').col);
    expect(m.edges.find((e) => e.b === 'side:x')!.kind).toBe('side');
  });
});

describe('the timeline', () => {
  const items: When[] = [
    { id: 'g', lane: 'a', d: '2028-05-01', k: 'goal', n: long },
    { id: 'm', lane: 'a', d: '2027-02-01', k: 'mile', n: 'Ship' },
    { id: 'r', lane: 'a', d: '2027-02-02', k: 'rung', n: 'Step' },
    ...Array.from({ length: 30 }, (_, i): When => ({ id: 't' + i, lane: 'a', d: '2027-01-10', k: 'task', n: 'Page ' + i })),
  ];
  it('shows more the closer it is', () => {
    const at = (ppd: number) => new Set(lay(items, '2027-01-02', ppd, () => 0, 240).cards.flatMap((c) => c.items.map((x) => x.k)));
    expect([...at(0.5)]).toEqual(['goal']);
    expect(at(1.6).has('mile')).toBe(true);
    expect(at(1.6).has('rung')).toBe(false);
    expect(at(5).has('rung')).toBe(true);
    expect(at(5).has('task')).toBe(false);
    expect(at(16).has('task')).toBe(true);
    expect(shows('task', 16)).toBe(true);
    expect(LEVELS.map((l) => levelOf(l.ppd))).toEqual(LEVELS.map((l) => l.n));
  });
  it('lays no card over another, and folds a crowd into one', () => {
    for (const { ppd } of LEVELS) {
      const { cards } = lay(items, '2027-01-02', ppd, () => 0, 240);
      cards.slice(1).forEach((c, i) => expect(c.y).toBeGreaterThanOrEqual(cards[i].y + cards[i].h));
      expect(cards.flatMap((c) => c.items).length).toBe(items.filter((x) => shows(x.k, ppd)).length);
    }
    expect(lay(items, '2027-01-02', 16, () => 0, 240).cards.some((c) => c.items.length > 1)).toBe(true);
  });
  it('marks years, months, weeks and days by the zoom, only where asked', () => {
    const kinds = (ppd: number) => new Set(ticks('2026-12-01', ppd, 0, 40 * ppd + 28).map((t) => t.k));
    expect([...kinds(0.5)]).toEqual(['year']);
    expect([...kinds(5)].sort()).toEqual(['month', 'week', 'year']);
    expect(kinds(56).has('day')).toBe(true);
    expect(ticks('2026-01-01', 56, 0, 600).length).toBeLessThan(20);
  });
});
