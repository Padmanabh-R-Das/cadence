import { describe, expect, it } from 'vitest';
import catalog from '../src/content/catalog.json';
import { CATALOG_INDEX } from '../src/content/catalog-index';
import { areaName, areaOk, areasFor, DOMAINS, domainOf, layers, sectors } from '../src/model/parts/domains';

describe('the layers of the star map', () => {
  it('read the area from a star\'s name, then its line, then its goal', () => {
    expect(domainOf({ n: 'Codeforces rating 1400' })).toBe('algo');
    expect(domainOf({ n: '35 problems solved alone' }, 'An internship')).toBe('algo'); // its own name comes before its goal's
    expect(domainOf({ n: 'Finish the Kaggle course' })).toBe('data');
    expect(domainOf({ n: 'Three merged pull requests' })).toBe('oss');
    expect(domainOf({ n: 'Operating Systems exam' })).toBe('systems');
    expect(domainOf({ n: 'Probability and Statistics' })).toBe('math');
    expect(domainOf({ n: 'Summer internship' })).toBe('career');
    expect(domainOf({ n: 'Step 3', line: 'g1|yes:USACO' })).toBe('algo');
    expect(domainOf({ n: 'Step 3' }, 'GSoC 2027')).toBe('oss');
  });
  it('a star that matches nothing is Other, never a guess', () => {
    expect(domainOf({ n: 'Read every day' })).toBe('other');
    // the areas of the second batch take their own words from the broad ones
    expect(domainOf({ n: 'Docker and Kubernetes basics' })).toBe('cloud');
    expect(domainOf({ n: 'CUDA kernels for matrix multiply' })).toBe('pdc');
    expect(domainOf({ n: 'Write a compiler for a small language' })).toBe('pl');
    expect(domainOf({ n: 'Figma prototype and usability test' })).toBe('hci');
    expect(domainOf({ n: 'Computer organisation exam' })).toBe('arch');
    expect(domainOf({ n: 'A small game in Godot' })).toBe('gfx');
    expect(domainOf({ n: 'Operating Systems exam' })).toBe('systems');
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
      { id: 'algo', n: 'DSA and contests', all: 2, lit: 1 },
      { id: 'career', n: 'Career', all: 1, lit: 0 },
      { id: 'other', n: 'Other', all: 1, lit: 0 },
    ]);
  });

  it('an area set by the student wins over the words; an unknown one is ignored', () => {
    expect(domainOf({ n: 'Codeforces rating 1400', area: 'career' })).toBe('career');
    expect(domainOf({ n: 'Learn the accordion', area: 'other' })).toBe('other');
    expect(domainOf({ n: 'Codeforces rating 1400', area: 'made-up' })).toBe('algo');
  });
  it('electronics and hardware for ECE, IoT and robotics; security under Security', () => {
    expect(domainOf({ n: 'VLSI design course' })).toBe('hw');
    expect(domainOf({ n: 'Arduino line follower' })).toBe('hw');
    expect(domainOf({ n: 'Digital Design end-sem' })).toBe('hw');
    expect(domainOf({ n: 'First CTF solved' })).toBe('sec');
    expect(areasFor('ecs')[0]).toBe('hw');
    expect(areasFor('dsai')[0]).toBe('ai');
    expect(areasFor('cy')[0]).toBe('sec');
    expect(areasFor('cse').slice(0, 2)).toEqual(['algo', 'dev']);
    expect(areasFor('dsai').slice(0, 3)).toEqual(['ai', 'data', 'math']);
    for (const b of ['ecs', 'dsai', 'cy', 'cse']) expect([...areasFor(b)].sort()).toEqual(DOMAINS.map((d) => d.id).sort());
    expect(areasFor('cse').at(-1)).toBe('hw');
  });
  it('stars saved under the old ids keep their area', () => {
    expect(domainOf({ n: 'Read every day', area: 'dsa' })).toBe('algo');
    expect(domainOf({ n: 'Read every day', area: 'sys' })).toBe('systems');
    expect(areaOk('dsa') && areaOk('sys')).toBe(true);
    expect(areaName('sys')).toBe('Systems');
  });
  it('tells the narrower areas from the broad ones', () => {
    expect(domainOf({ n: 'Model answers for maths' })).toBe('math');
    expect(domainOf({ n: 'GSoC proposal' })).toBe('oss');
    expect(domainOf({ n: 'WorldQuant BRAIN alpha' })).toBe('quant');
    expect(domainOf({ n: 'Kaggle notebook' })).toBe('data');
    expect(domainOf({ n: 'Codeforces rating 1400' })).toBe('algo');
    expect(domainOf({ n: 'Machine learning algorithms' })).toBe('ai');
  });
  it('the index has every area and path of the catalog, each with dated first steps', () => {
    expect(CATALOG_INDEX.map((a) => a.id)).toEqual(catalog.areas.map((a) => a.id));
    catalog.areas.forEach((a, i) => {
      expect(CATALOG_INDEX[i].paths.map((p) => p.id)).toEqual(a.paths.map((p) => p.id));
      for (const p of CATALOG_INDEX[i].paths) {
        expect(p.first.length).toBeGreaterThanOrEqual(3);
        p.first.forEach(([, days], j) => expect(days).toBeGreaterThan(j ? p.first[j - 1][1] : 0));
      }
    });
  });
  it('every area has first steps to offer', () => {
    for (const d of DOMAINS) expect(d.first.length).toBeGreaterThanOrEqual(3);
  });
  it('the ring: each area a slice the size of its share, filled as far as it is lit', () => {
    const s = sectors([
      { id: 'algo', n: '', all: 3, lit: 3 },
      { id: 'ai', n: '', all: 1, lit: 0 },
    ]);
    expect(s).toEqual([
      { id: 'algo', a: 0, b: 270, lit: 1 },
      { id: 'ai', a: 270, b: 360, lit: 0 },
    ]);
    expect(sectors([])).toEqual([]);
  });
});

describe('free courses and sheets on catalog steps', () => {
  it('are safe https links with a publisher, and the CP path has its rating ladder', () => {
    for (const a of catalog.areas)
      for (const p of a.paths)
        for (const s of p.steps as { reads?: { t: string; url: string; org: string }[] }[])
          for (const r of s.reads || []) {
            expect(r.url).toMatch(/^https:\/\/[^\s"'<>]+$/);
            expect(r.t.length && r.org.length).toBeTruthy();
          }
    const cp = catalog.areas.find((a) => a.id === 'algo')!.paths.find((p) => p.id === 'cp')!;
    expect(cp.steps.map((s) => s.n).slice(0, 2)).toEqual(['Contest basics', 'Rating ladder']);
  });
});

describe('A2Z steps point to their use in contests', () => {
  it('the steps that have a CP use name a USACO Guide part, and linked lists and tries have none', async () => {
    const { A2Z_TRACK } = await import('../src/content/tracks');
    const use = A2Z_TRACK.steps.map((s) => s.use || '');
    expect(use.filter(Boolean).every((u) => u.includes('USACO Guide'))).toBe(true);
    expect(A2Z_TRACK.steps.find((s) => s.n === 'Linked-List')?.use).toBeUndefined();
    expect(A2Z_TRACK.steps.find((s) => s.n === 'Graphs')?.use).toMatch(/Dijkstra/);
  });
});
