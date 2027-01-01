import { describe, expect, it } from 'vitest';
import { addDays } from '../src/model/dates';
import { etaOfMile, fitDays, forecast } from '../src/model/parts/pace';
import type { Star } from '../src/model/parts/stars';
import type { Mile } from '../src/model/parts/types';
import type { MileView } from '../src/model/parts/roadmap';

const T = '2027-03-01';
const step = (id: string, on: number | null, o: Partial<Star> = {}): Star => ({
  id, k: 'mile', n: id, by: addDays(T, 60), is: on === null ? 'next' : 'done', part: 0, on: on === null ? null : addDays(T, on),
  line: id, g: 'g', needs: [], own: false, ...o,
}); // prettier-ignore

describe('the pace of a goal', () => {
  it('says none with fewer than two reaches in six weeks, and invents nothing', () => {
    const f = forecast({ id: 'g', by: addDays(T, 90) }, [step('a', -3), step('b', -50), step('c', null)], T);
    expect([f.rate, f.eta, f.late]).toEqual([null, null, 0]);
    expect(f.basis).toBe('Not enough done yet to see a pace.');
  });
  it('counts the reaches of the last 42 days and draws the rest from them', () => {
    const l = [step('a', 0), step('b', -41), step('c', -42), step('d', null), step('e', null)],
      f = forecast({ id: 'g', by: addDays(T, 90) }, l, T);
    // two reaches in six weeks: one every three weeks, so two left take six weeks
    expect(f.rate).toBeCloseTo(1 / 3);
    expect([f.left, f.eta, f.late]).toEqual([2, addDays(T, 42), 0]);
    expect(f.basis).toContain('before your date');
  });
  it('says how late it arrives', () => {
    const f = forecast({ id: 'g', by: addDays(T, 14) }, [step('a', 0), step('b', -1), step('c', null)], T);
    expect(f.late).toBe(7);
    expect(f.basis).toContain('1 week'.slice(2));
    expect(f.basis).toContain('after your date');
  });
  it('says nothing once no step is left, and ignores other goals and ideas', () => {
    expect(forecast({ id: 'g' }, [step('a', 0), step('x', null, { g: 'other' }), step('y', null, { seed: true })], T).basis).toBe('');
  });
});

describe('when a number arrives', () => {
  const mile = (vs: string[]) => ({ id: 'm', src: 'typed', vs }) as unknown as Mile,
    view = { state: 'open', have: 60, to: 100 } as MileView;
  it('follows the last four weeks', () => {
    expect(etaOfMile(mile([`${addDays(T, -20)}|40`, `${T}|60`]), view, T)).toBe(addDays(T, 40));
  });
  it('says nothing with one value, old values, or none toward the number', () => {
    expect(etaOfMile(mile([`${T}|60`]), view, T)).toBeNull();
    expect(etaOfMile(mile([`${addDays(T, -60)}|40`, `${T}|60`]), view, T)).toBeNull();
    expect(etaOfMile(mile([`${addDays(T, -9)}|70`, `${T}|60`]), view, T)).toBeNull();
  });
});

describe('a path fitted before a day', () => {
  it('draws the steps closer only when they would pass it', () => {
    const l: [string, number][] = [['a', 10], ['b', 100]];
    expect(fitDays(l, T)).toBe(l);
    expect(fitDays(l, T, addDays(T, 200))).toBe(l);
    expect(fitDays(l, T, addDays(T, 51))).toEqual([['a', 5], ['b', 50]]);
  });
});
