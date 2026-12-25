import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bankOf, bankSubjects, matchTitle, matchTopic } from '../src/content/checks';
import type { BankTopic } from '../src/model/quiz';
import { mk } from './make';

const list = JSON.parse(readFileSync('public/checks/list.json', 'utf8')) as Record<string, string>,
  all = Object.keys(list),
  bank = (s: string): BankTopic[] => JSON.parse(readFileSync('public/checks/' + list[s].split('?')[0], 'utf8'));

/** What students write, and the start of the bank topic it means. An empty text: no honest match. */
const SAID: Record<string, [string, string][]> = {
  'Data Structures': [
    ['Trees', 'Trees:'], ['Binary trees', 'Trees:'], ['BST', 'Binary search'], ['AVL trees', 'Balanced'], ['Graph Traversals (BFS/DFS)', 'Graphs'],
    ['Sorting algorithms', 'Comparison'], ['Linked List', 'Singly'], ['Stack', 'Stacks'], ['Queue', 'Queues'], ['Priority Queue', 'Heaps'],
    ['B+ Trees', 'B-trees'], ['Complexity analysis', 'Time and'], ['Red black trees', ''], ['Dijkstra', ''], ['Stacks & Queues', ''], ['Dynamic programming', ''],
  ],
  Databases: [
    ['ER Diagrams', 'Entity'], ['Normalization (1NF, 2NF, 3NF, BCNF)', 'Normal forms'], ['Joins', 'SQL: joins'], ['ACID', 'Transactions'],
    ['Selection and projection', 'Relational algebra'], ['Functional dependency', 'Functional'], ['Query optimization', 'Query'], ['Introduction to DBMS', ''], ['NoSQL', ''], ['Football', ''],
  ],
  'Operating Systems': [
    ['Process scheduling', 'CPU'], ['Bankers algorithm', 'Deadlock avoidance'], ['Paging and segmentation', 'Paging'], ['Semaphores', 'Critical'],
    ['Page replacement algorithms', 'Virtual'], ['Memory management', 'Memory'], ['Inter process communication', 'Inter'], ['Introduction', ''],
  ],
  'Theory of Computation': [['DFA', 'Deterministic'], ['CFG', 'Context-free grammars'], ['PDA', 'Pushdown'], ['P vs NP', 'Chomsky hierarchy'], ['Moore and Mealy machines', '']],
  'Machine Learning': [['SVM', 'Support'], ['KNN', 'K-nearest'], ['PCA', 'Principal'], ['Random Forest', 'Bagging'], ['Linear Regression', 'Linear']],
  'Computer Networks': [['CRC', 'Framing'], ['TCP', 'UDP'], ['OSI model', 'OSI'], ['Subnetting', 'IPv4'], ['CSMA/CD', 'Medium'], ['Bluetooth', '']],
}; // prettier-ignore

describe('finding the topic a student means', () => {
  it.each(Object.entries(SAID))('%s', (s, l) => {
    const b = bank(s);
    expect(l.map(([said]) => [said, matchTopic(said, b)?.t || ''])).toEqual(
      l.map(([said, start]) => [said, start ? expect.stringMatching(new RegExp('^' + start)) : '']),
    );
  });
  it('finds every topic under its own name, in capitals and without its signs', () => {
    const lost: string[] = [];
    for (const s of all) {
      const b = bank(s);
      for (const t of b)
        if (matchTopic(t.t, b) !== t || matchTopic(t.t.toUpperCase().replace(/[:,']/g, ' '), b) !== t)
          lost.push(`${s}: ${t.t}`);
    }
    expect(lost).toEqual([]);
  });
  it('hardly ever finds something for topics of an unrelated subject', () => {
    const b = bank('Marketing').map((t) => t.t);
    const hits = ['Physics', 'Compiler Design', 'Linear Algebra', 'Genetics', 'Digital Logic'].flatMap((s) =>
      bank(s).filter((t) => matchTitle(t.t, b)),
    );
    expect(hits).toEqual([]);
  });
  it('knows the subject by its name, or by its topics when the name says nothing', () => {
    expect(bankSubjects('DBMS', ['SQL'], all)).toEqual(['Databases']);
    expect(
      bankSubjects(
        'MA165',
        ['Conditional probability', 'Bayes theorem', 'Binomial distribution', 'Joint distributions'],
        all,
      )[0],
    ).toBe('Probability');
    expect(bankSubjects('DSA', ['Arrays', 'Dynamic programming', 'Greedy'], all)).toEqual([
      'Data Structures',
      'Algorithms',
    ]);
    expect(bankSubjects('Ethics', ['Values', 'Duty'], all)).toEqual([]);
  });
});

describe('loading', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** A device: what the browser keeps, and whether there is a connection. */
  function device() {
    const kept = new Map<string, string>(),
      asked: string[] = [],
      net = { on: true };
    const key = (x: unknown) => new URL(typeof x === 'string' ? x : (x as { url: string }).url, 'https://x.y/').href;
    vi.stubGlobal('caches', {
      open: async () => ({
        match: async (u: unknown) => (kept.has(key(u)) ? new Response(kept.get(key(u))) : undefined),
        put: async (u: unknown, r: Response) => void kept.set(key(u), await r.text()),
        keys: async () => [...kept.keys()].map((url) => ({ url })),
        delete: async (u: unknown) => kept.delete(key(u)),
      }),
    });
    vi.stubGlobal('fetch', async (u: string) => {
      if (!net.on) throw new TypeError('offline');
      asked.push(u);
      return new Response(readFileSync('public/' + u.split('?')[0], 'utf8'));
    });
    return { kept, asked, net };
  }
  const w = mk({
    subs: [
      { id: 's', k: 'sub', n: 'DBMS', sh: '', c: 0, cr: 3, hard: 2, o: 0 },
      { id: 'x', k: 'sub', n: 'Ethics', sh: '', c: 1, cr: 3, hard: 2, o: 1 },
    ],
    tops: [
      ['a', 's', 'Joins'],
      ['b', 's', 'Football'],
      ['c', 'x', 'Duty'],
    ].map(([id, s, n], o) => ({ id, k: 'top', s, n, m: 1, o })),
  });
  it('loads one subject at a time, once, and works without a connection after that', async () => {
    const d = device();
    let c = await fresh();
    expect(c.bankOf(w)('a')).toBe(null);
    await c.ready(w, ['a', 'c']);
    expect(d.asked).toEqual(['checks/list.json', 'checks/' + list.Databases]);
    expect(c.bankOf(w)('a')?.t).toMatch(/^SQL: joins/);
    expect([c.bankOf(w)('b'), c.bankOf(w)('c')]).toEqual([null, null]);
    await c.ready(w, ['a']);
    expect(d.asked.length).toBe(2);
    d.net.on = false;
    c = await fresh(); // the app opens again, offline
    await c.ready(w, ['a']);
    expect(c.bankOf(w)('a')?.q.length).toBeGreaterThan(3);
  });
  it('says nothing without a connection the first time, and finds it later', async () => {
    const d = device(),
      c = await fresh();
    d.net.on = false;
    await c.ready(w, ['a']);
    expect(c.bankOf(w)('a')).toBe(null);
    d.net.on = true;
    await c.ready(w, ['a']);
    expect(c.bankOf(w)('a')).not.toBe(null);
  });
  it('takes a corrected file and drops the old one', async () => {
    const d = device();
    d.kept.set('https://x.y/checks/databases.json?old', '[]');
    const c = await fresh();
    await c.ready(w, ['a']);
    expect([...d.kept.keys()].filter((k) => k.includes('databases'))).toEqual(['https://x.y/checks/' + list.Databases]);
  });
  async function fresh() {
    vi.resetModules();
    return import('../src/content/checks');
  }
  it('never throws for a topic it does not know', () => expect(bankOf(w)('nothing')).toBe(null));
});
