import { describe, expect, it } from 'vitest';
import type { Catalog } from '../src/content/catalog';
import json from '../src/content/catalog.json';
import { addDays } from '../src/model/dates';
import type { Star } from '../src/model/parts/stars';
import type { Goal, Parts } from '../src/model/parts/types';
import { minutesByArea, notNow, readIncome, verdicts } from '../src/model/parts/verdicts';
import type { Did, Subject, Task, World } from '../src/model/types';
import { mk } from './make';

const T = '2027-01-01';
const step = (id: string, n: string, o: Partial<Star> = {}): Star => ({
  id, k: 'mile', n, by: addDays(T, 60), is: 'next', part: 0, line: id, g: 'g', needs: [], own: false, ...o,
}); // prettier-ignore
const goal = (n: string, o: Partial<Goal> = {}) => ({ id: 'g', k: 'goal', n, by: '2030-05-01', ...o }) as Goal;
const parts = (goals: Goal[]) => ({ goals, miles: [], rungs: [], ladders: [] }) as unknown as Parts;
const check = (g: Goal, stars: Star[] = [], w: World = mk(), today = T) =>
  verdicts(w, parts([g]), stars, today, json as unknown as Catalog);
const rules = (...a: Parameters<typeof check>) => check(...a).map((v) => v.id.split('|')[0]);
const dsa = step('a', 'Arrays and binary search');

describe('a step after its goal', () => {
  it('fires, and offers the day before the goal', () => {
    const [v] = check(goal('Learn Rust', { by: '2027-02-01' }), [step('a', 'Rust book', { by: '2027-03-01' })]);
    expect([v.id, v.level, v.fix?.kind, v.fix?.step, v.fix?.to]).toEqual(['after|g', 'off', 'move', 'a', '2027-01-31']);
  });
  it('does not when the step is in time or done', () => {
    const g = goal('Learn Rust', { by: '2027-02-01' });
    expect(rules(g, [step('a', 'Rust book', { by: '2027-02-01' })])).toEqual([]);
    expect(rules(g, [step('a', 'Rust book', { by: '2027-03-01', is: 'done' })])).toEqual([]);
  });
});

describe('a pace that is too slow', () => {
  const done = (id: string) => step(id, 'Rust ' + id, { is: 'done', on: T });
  const left = [1, 2, 3, 4].map((i) => step('l' + i, 'Rust ' + i, { by: null }));
  it('fires more than two weeks late, as the student’s own data', () => {
    const [v] = check(goal('Learn Rust', { by: '2027-02-01' }), [done('a'), done('b'), ...left]);
    expect([v.id, v.level, v.src]).toEqual(['slow|g', 'risk', null]);
    expect(v.why).toContain('your own last six weeks');
  });
  it('does not in time, or without a pace', () => {
    expect(rules(goal('Learn Rust', { by: '2028-01-01' }), [done('a'), done('b'), ...left])).toEqual([]);
    expect(rules(goal('Learn Rust', { by: '2027-02-01' }), [done('a'), ...left])).toEqual([]);
  });
});

describe('missed steps', () => {
  const miss = (id: string) => step(id, 'Rust ' + id, { is: 'missed', by: '2026-12-01' });
  it('fire from two on', () => {
    expect(rules(goal('Learn Rust'), [miss('a'), miss('b')])).toEqual(['missed']);
    expect(rules(goal('Learn Rust'), [miss('a'), step('b', 'Rust more')])).toEqual([]);
  });
});

describe('time going elsewhere', () => {
  const task = (id: string, n: string, o: Partial<Task> = {}) => ({ id, k: 'task', n, m: 60, ...o }) as Task,
    did = (id: string, m: number) => ({ id: 'd' + id, k: 'did', d: '2026-12-20', key: 'task:' + id, n: id, m, a: '', t: 'task' }) as Did,
    world = (web: number, own: number) =>
      mk({ tasks: [task('w', 'Build a React website'), task('m', 'Arrays and graphs')], did: [did('w', web), did('m', own)] }),
    g = goal('Crack the contests');
  it('fires when most goes where no goal needs it, and names that area and the next step', () => {
    const [v] = check(g, [dsa], world(600, 60));
    expect([v.id, v.level]).toEqual(['elsewhere|g', 'off']);
    expect(v.say).toContain('Software');
    expect(v.lead).toContain(dsa.n);
  });
  it('does not with under ten hours, or with a fifth on the road', () => {
    expect(rules(g, [dsa], world(500, 0))).toEqual([]);
    expect(rules(g, [dsa], world(600, 300))).toEqual([]);
  });
  it('leaves out course subjects, and reads a linked task from its step', () => {
    const w = mk({
      subs: [{ id: 's', n: 'Web Technology', sh: 'WT' } as Subject],
      tasks: [task('w', 'React assignment', { s: 's' }), task('m', 'Evening sitting', { way: 'a' })],
      did: [did('w', 900), did('m', 30)],
    });
    expect([...minutesByArea({ w, parts: parts([g]), stars: [dsa], today: T })]).toEqual([['algo', 30]]);
  });
});

describe('a goal with no steps', () => {
  it('fires with the catalog path that fits its words', () => {
    const [v] = check(goal('Learn machine learning'));
    expect([v.id, v.fix?.kind, v.fix?.area]).toEqual(['empty|g', 'path', 'ai']);
  });
  it('offers all areas when no word fits, and not once a step is there', () => {
    expect(check(goal('Speak with confidence'))[0].fix).toEqual({ label: 'Look through all areas', kind: 'path' });
    expect(rules(goal('Speak with confidence'), [step('a', 'Join a circle')])).toEqual([]);
  });
});

describe('GSoC', () => {
  const g = goal('Selected in GSoC 2027', { by: '2027-04-30' });
  it('fires without contributions or a proposal before 15 March', () => {
    const [v] = check(g, [step('a', 'Learn Git')]);
    expect([v.id, v.level, v.src?.url]).toEqual(['gsoc|g', 'off', 'https://developers.google.com/open-source/gsoc/timeline']);
    expect([v.fix?.area, v.fix?.path, v.fix?.before]).toEqual(['oss', 'gsoc', '2027-03-15']);
    expect(rules(g, [step('a', 'Contribute before applying', { by: '2027-03-20' })])).toContain('gsoc');
  });
  it('does not with one in time', () => {
    for (const n of ['Contribute before applying', 'First PR merged', 'Write the proposal'])
      expect(rules(g, [step('a', n, { by: '2027-03-01' })])).not.toContain('gsoc');
  });
  it('says for a later year that the dates are from 2027', () => {
    expect(check(goal('GSoC 2028', { by: '2028-04-01' }))[0].why).toContain('may change for 2028');
    expect(rules(goal('GSoC 2026', { by: '2027-04-01' }), [step('a', 'Git')])).toEqual([]);
  });
});

describe('the pay a goal names', () => {
  it('is read as lakh a year', () => {
    expect(readIncome('₹2 lakh a month in hand')).toEqual({ lakh: 24, monthly: true });
    expect(readIncome('30 LPA')).toEqual({ lakh: 30, monthly: false });
    expect(readIncome('Rs 50000 per month')).toEqual({ lakh: 6, monthly: true });
    expect(readIncome('₹2,00,000 a month by 2030')?.lakh).toBe(24);
    expect(readIncome('CTC of 25 lakh')?.lakh).toBe(25);
  });
  it('is nothing when no pay or no period is said', () => {
    for (const n of ['Earn my first ₹5,000', 'Earn ₹5,000 in a month', 'Finish DSA in 2 months', 'Selected in GSoC 2027'])
      expect(readIncome(n)).toBeNull();
  });
  it('fires above most medians, with its sources and the quant road', () => {
    const [v] = check(goal('₹2 lakh a month in hand'), [step('a', 'One sellable skill')]);
    expect([v.id, v.level, v.fix?.path]).toEqual(['income|g', 'risk', 'dev']);
    expect(v.say).toContain('₹24 lakh a year is above the median of every institute listed except IIIT Hyderabad');
    expect(v.why).toContain('CTC of more than ₹24 lakh');
    expect([v.src?.org, ...v.more!.map((s) => s.org)]).toEqual(['IIIT Dharwad / NIRF', 'Optiver', 'Goldman Sachs']);
  });
  it('does not at a usual pay, or once a quant step is on the road', () => {
    expect(rules(goal('12 LPA'), [step('a', 'Resume')])).toEqual([]);
    expect(rules(goal('30 LPA'), [step('a', 'C++ deeply', { area: 'quant' })])).toEqual([]);
  });
});

describe('an internship without DSA', () => {
  it('fires with the DSA path and its source', () => {
    const [v] = check(goal('An internship by June 2028'), [step('a', 'One-page resume')]);
    expect([v.id, v.level, v.fix?.path, v.src?.org]).toEqual(['dsa|g', 'off', 'dsa', 'Optiver']);
  });
  it('does not once a DSA step is there', () => {
    expect(rules(goal('An internship'), [dsa])).toEqual([]);
  });
});

describe('“Not now”', () => {
  it('hides for 14 days and the check returns', () => {
    const g = goal('₹2 lakh a month'),
      [v] = check(g, [dsa]),
      a = notNow(v, parts([g]), T),
      later = { ...g, ...a.changes[0].f } as Goal;
    expect(later.vz).toEqual([`income|g|${T}`]);
    expect(rules(later, [dsa], mk(), addDays(T, 13))).toEqual([]);
    expect(rules(later, [dsa], mk(), addDays(T, 14))).toEqual(['income']);
  });
  it('says nothing of a reached goal', () => {
    expect(rules(goal('30 LPA', { done: T }))).toEqual([]);
  });
});
