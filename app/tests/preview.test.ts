// The sky follows where the wheel stands, not whether a hand holds it; and the sun and moon move without a jump in sight.
import { describe, expect, it } from 'vitest';
import { arcX, clearOf, orbs, pastNeedle, shownMinute } from '../src/model/sky';

const NOW = 600;

describe('the hour the sky shows', () => {
  const at = (have: number, want: number, held = false, still = false) => shownMinute(NOW, have, want, held, still);
  it('is the hour under the needle during a turn, and stays there after letting go', () => {
    expect(at(120, 120, true)).toBe(720);
    expect(at(120, 120)).toBe(720);
    expect(at(-90, -90)).toBe(510);
  });
  it('follows the wheel, not where it is going: on the way out and on the way back', () => {
    expect(at(30, 120)).toBe(630); // still running on
    expect(at(60, 0)).toBe(660); // "Back to now" was tapped, the wheel is on its way
    expect(at(0.4, 0)).toBe(null);
    expect(at(0, 0)).toBe(null);
    expect(at(0, 0, true)).toBe(null); // held, but turned back to now
  });
  it('with motion turned off changes once on letting go, and stays until the wheel is back', () => {
    expect(at(120, 120, true, true)).toBeUndefined();
    expect(at(0, 0, true, true)).toBeUndefined();
    expect(at(120, 120, false, true)).toBe(720);
    expect(at(120, 0, false, true)).toBe(null);
  });
});

describe('the sun and the moon', () => {
  it('have the sun alone by day and the moon alone by night', () => {
    expect([orbs(12).sun.a, orbs(12).moon.a]).toEqual([1, 0]);
    expect([orbs(23).sun.a, orbs(23).moon.a]).toEqual([0, 1]);
  });
  it('fade into each other at dawn and dusk, each where it stands', () => {
    for (const h of [5.5, 19]) {
      expect(orbs(h).sun.a).toBeCloseTo(0.5);
      expect(orbs(h).moon.a).toBeCloseTo(0.5);
    }
    expect(orbs(18.99).sun.t).toBeCloseTo(1, 2);
    expect(orbs(18.99).moon.t).toBe(0);
    expect(orbs(5.6).moon.t).toBe(1);
  });
  it('never jump in sight, at any minute of two days', () => {
    const seen = (h: number) => {
      const o = orbs(h);
      return [o.sun, o.moon].map((b) => ({ x: arcX(b.t, 0, 1000, 500, 68), a: b.a * pastNeedle(b.t, 0, 1000, 500, 68) }));
    };
    let was = seen(0);
    for (let m = 1; m <= 2880; m++) {
      const is = seen(m / 60);
      is.forEach((b, i) => {
        expect(Math.abs(b.a - was[i].a)).toBeLessThan(0.15);
        if (b.a > 0.1 && was[i].a > 0.1) expect(Math.abs(b.x - was[i].x)).toBeLessThan(5);
      });
      was = is;
    }
  });
  it('fade where the names of the next blocks stand', () => {
    const words = [{ x: 100, y: 100, w: 180, h: 60 }];
    expect(clearOf(400, 30, 17, words)).toBe(1);
    expect(clearOf(150, 120, 17, words)).toBeCloseTo(0.12);
    const near = clearOf(150, 70, 17, words);
    expect(near).toBeGreaterThan(0.12);
    expect(near).toBeLessThan(1);
    expect(clearOf(150, 120, 17, [])).toBe(1);
  });
});
