import { describe, expect, it } from 'vitest';
import { areasFor, DOMAINS, domainOf, layers, sectors } from '../src/model/parts/domains';

describe('the layers of the star map', () => {
  it('read the area from a star\'s name, then its line, then its goal', () => {
    expect(domainOf({ n: 'Codeforces rating 1400' })).toBe('dsa');
    expect(domainOf({ n: '35 problems solved alone' }, 'An internship')).toBe('dsa'); // its own name comes before its goal's
    expect(domainOf({ n: 'Finish the Kaggle course' })).toBe('ai');
    expect(domainOf({ n: 'Three merged pull requests' })).toBe('dev');
    expect(domainOf({ n: 'Operating Systems exam' })).toBe('sys');
    expect(domainOf({ n: 'Probability and Statistics' })).toBe('math');
    expect(domainOf({ n: 'Summer internship' })).toBe('career');
    expect(domainOf({ n: 'Step 3', line: 'g1|yes:USACO' })).toBe('dsa');
    expect(domainOf({ n: 'Step 3' }, 'GSoC 2027')).toBe('dev');
  });
  it('a star that matches nothing is Other, never a guess', () => {
    expect(domainOf({ n: 'Read every day' })).toBe('other');
    expect(domainOf({ n: 'Learn the accordion' })).toBe('other');
  });
  it('count stars and lit stars per area, in a fixed order, leaving ideas out', () => {
    const l = layers([
      { id: 'a', n: 'Codeforces 1200', is: 'done' },
      { id: 'b', n: 'Codeforces 1400', is: 'later' },
      { id: 'c', n: 'Summer internship', is: 'later' },
      { id: 'd', n: 'Read every day', is: 'next' },
      { id: 'e', n: 'ML course', is: 'later', seed: true },
    ]);
    expect(l).toEqual([
      { id: 'dsa', n: 'DSA and contests', all: 2, lit: 1 },
      { id: 'career', n: 'Career', all: 1, lit: 0 },
      { id: 'other', n: 'Other', all: 1, lit: 0 },
    ]);
  });

  it('an area set by the student wins over the words; an unknown one is ignored', () => {
    expect(domainOf({ n: 'Codeforces rating 1400', area: 'career' })).toBe('career');
    expect(domainOf({ n: 'Learn the accordion', area: 'other' })).toBe('other');
    expect(domainOf({ n: 'Codeforces rating 1400', area: 'made-up' })).toBe('dsa');
  });
  it('electronics and hardware for ECE, IoT and robotics; security under Systems', () => {
    expect(domainOf({ n: 'VLSI design course' })).toBe('hw');
    expect(domainOf({ n: 'Arduino line follower' })).toBe('hw');
    expect(domainOf({ n: 'Digital Design end-sem' })).toBe('hw');
    expect(domainOf({ n: 'First CTF solved' })).toBe('sys');
    expect(areasFor('ecs')[0]).toBe('hw');
    expect(areasFor('dsai')[0]).toBe('ai');
    expect(areasFor('cy')[0]).toBe('sys');
    expect(areasFor('cse')).not.toContain('hw');
  });
  it('every area has first steps to offer', () => {
    for (const d of DOMAINS) expect(d.first.length).toBeGreaterThanOrEqual(3);
  });
  it('the ring: each area a slice the size of its share, filled as far as it is lit', () => {
    const s = sectors([
      { id: 'dsa', n: '', all: 3, lit: 3 },
      { id: 'ai', n: '', all: 1, lit: 0 },
    ]);
    expect(s).toEqual([
      { id: 'dsa', a: 0, b: 270, lit: 1 },
      { id: 'ai', a: 270, b: 360, lit: 0 },
    ]);
    expect(sectors([])).toEqual([]);
  });
});
