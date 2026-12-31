import { partsOf } from '../src/model/taskparts';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchTopic } from '../src/content/checks';
import type { Row } from '../src/model/planner';
import type { BankTopic } from '../src/model/quiz';
import type { Slip } from '../src/model/show';
import {
  edited,
  kindOf,
  offers,
  progress,
  sortOf,
  stepsFor,
  stepsOf,
  type About,
  type Session,
  type Step,
} from '../src/model/steps';
import type { World } from '../src/model/types';
import { mk } from './make';

const T = '2027-01-18'; // a Monday
const list = JSON.parse(readFileSync('public/checks/list.json', 'utf8')) as Record<string, string>,
  banks = new Map<string, BankTopic[]>();
const bank = (s: string) => {
  if (!banks.has(s)) banks.set(s, JSON.parse(readFileSync('public/checks/' + list[s].split('?')[0], 'utf8')));
  return banks.get(s)!;
};
// prettier-ignore
const SUBS = [['db', 'Databases', 'Gate Smashers DBMS playlist|https://www.youtube.com/x'], ['ds', 'Data Structures', 'Striver’s A2Z videos|https://www.youtube.com/y'],
  ['pr', 'Probability', 'Ross, A First Course in Probability (book)'], ['os', 'Operating Systems', null], ['phy', 'Physics', null], ['mgt', 'Business Ethics', null], ['py', 'Python', null]];
const old = (d: string, f = {}) => ({ d, fd: d, ld: d, r: 1, st: 2, ...f });
// prettier-ignore
const TOPS: [string, string, string, number, object][] = [
  ['db1', 'db', 'Relational algebra', 1, {}], ['db2', 'db', 'Normalization (1NF, 2NF, 3NF, BCNF)', 2, {}], ['db3', 'db', 'Transactions and ACID', 2, { x: 1, fd: '2027-01-14', ld: '2027-01-14' }],
  ['db4', 'db', 'Joins', 1, old('2027-01-10', { pf: 1, sure: 60 })], ['db5', 'db', 'Functional dependency', 1, old('2026-12-20', { st: 1, sure: 30, pf: 0 })],
  ['ds1', 'ds', 'AVL trees', 1, {}], ['ds2', 'ds', 'Singly linked lists', 1, old('2027-01-05', { ld: '2027-01-16', lw: 'help', sure: 50 })], ['ds3', 'ds', 'Red black trees', 1, {}],
  ['pr1', 'pr', 'Bayes theorem', 1, {}], ['pr2', 'pr', 'Poisson', 1, { ms: 1, fd: '2027-01-12', ld: '2027-01-12', st: 1 }],
  ['os1', 'os', 'Deadlocks', 1, old('2027-01-11', { st: 1, sure: 20 })], ['os2', 'os', 'CPU Scheduling', 1, old('2027-01-09', { sure: 60 })], ['os3', 'os', 'Paging and segmentation', 1, old('2027-01-08', { sure: 45 })],
  ['ph1', 'phy', 'Lasers', 1, {}], ['mg1', 'mgt', 'Whistleblowing', 1, {}], ['mg2', 'mgt', 'Corporate governance', 1, old('2027-01-01', { st: 1 })], ['py1', 'py', 'File handling', 1, {}],
];
const slip = (t: string, s: string, n: string): Slip => ({
  id: t + n,
  k: 'slip',
  n,
  s,
  t,
  seen: ['2027-01-10'],
  q: ['x'],
});
function world(): World {
  return mk({
    subs: SUBS.map(([id, n, src], o) => ({ id, k: 'sub', n, src, sh: id, c: 0, cr: 3, hard: 2, o })) as World['subs'],
    tops: TOPS.map(([id, s, n, m, f], o) => ({ id, k: 'top', s, n, m, o, ...f })),
    dated: [
      { id: 'e1', k: 'exam', n: 'DBMS mid sem', s: 'db', d: '2027-02-10', a: '10:00', b: '13:00' },
      { id: 'e2', k: 'exam', n: 'OS end sem', s: 'os', d: '2027-01-30' },
    ],
    probs: new Map([
      ['lc-two-sum', { id: 'lc-two-sum', k: 'p', st: 'help', d: '2027-01-15', n: 1, nx: T, n2: 'Two Sum' }],
    ]),
    did: [
      {
        id: 'x',
        k: 'did',
        d: '2027-01-14',
        key: 'top:db3#0',
        n: '',
        m: 45,
        a: '20:00',
        t: 'learn',
        nt: 'why isolation needs locks',
      },
      {
        id: 'y',
        k: 'did',
        d: '2027-01-17',
        key: 'task:shop:0',
        n: '',
        m: 45,
        a: '20:00',
        t: 'task',
        nt: 'login page works, cart not begun',
      },
    ],
  });
}
const about = (w = world()): About => ({
  w,
  today: T,
  bank: (id) => {
    const t = w.tops.find((x) => x.id === id)!,
      s = w.subs.find((x) => x.id === t.s)!;
    return list[s.n] ? matchTopic(t.n, bank(s.n)) : null;
  },
  slips: [
    slip('db4', 'db', 'Left join drops unmatched rows'),
    slip('os2', 'os', 'Took waiting time for turnaround time'),
  ],
  habits: ['loop runs one step too far'],
});
const row = (kind: string, ref: string[], m = 45, n = '', key = 'k') =>
  ({ key, type: 'session', a: 0, b: m, n, kind, ref }) as Row;
const on = (kind: string, ref: string[], m = 45, n = '', key = 'k') => stepsFor(row(kind, ref, m, n, key), about());
function task(n: string, m = 45, f: object = {}, done = 0, id = 'k1') {
  const w = world();
  w.tasks = [{ id, k: 'task', n, m, ...f }];
  return stepsFor(row('task', [id], m, n, `task:${id}:${done}`), about(w));
}
const text = (l: Step[]) => l.map((s) => `${s.n} | ${s.how}`).join('\n');
const ids = (l: Step[]) => l.map((s) => s.id).join(' ');

/** What the table is made of: 56 tasks a student may have, with the sort of work that Cadence should see in it. */
// prettier-ignore
const TASKS: [string, string, number, object?, number?][] = [
  ['slides', 'prepare slides for DBMS seminar', 45, { s: 'db' }], ['record', 'finish lab 4 record', 45, { s: 'phy', due: '2027-01-20' }], ['record', 'OS lab record', 30, { s: 'os' }],
  ['article', 'read research paper', 45], ['assignment', 'DBMS assignment 2', 45, { m: 120, due: '2027-01-21' }], ['assignment', 'DBMS assignment 2', 45, { m: 120, due: '2027-01-21' }, 80],
  ['assignment', 'Maths assignment', 60, { due: '2027-01-19' }], ['handin', 'Submit assignment', 15, { due: T }], ['problems', 'solve 20 questions of Bayes theorem', 45, { s: 'pr' }],
  ['problems', 'Solve 60 aptitude questions', 45, { m: 135 }], ['prepare', 'prepare for OS quiz', 45, { s: 'os' }], ['prepare', 'study for ethics test', 45],
  ['project', 'E-commerce website project', 45, { m: 300 }], ['bug', 'fix login bug', 45], ['errand', 'buy graph sheets', 10], ['print', 'print assignment 3', 10],
  ['message', 'call the hostel office about the room', 10], ['message', 'email professor about internship', 15], ['form', 'fill scholarship form', 25, { due: '2027-01-22' }],
  ['pay', 'pay mess fee', 10, { due: '2027-01-19' }], ['form', 'apply for summer internship at ISRO', 30], ['chapter', 'read chapter 4 of Galvin', 45, { s: 'os' }],
  ['chapter', 'newspaper reading', 20, { rep: [1] }], ['other', 'Morning walk', 30, { rep: [1] }], ['watch', 'watch CS50 lecture 3', 60], ['report', 'write blog on Docker', 45],
  ['notes', 'make notes of unit 2', 45, { s: 'mgt' }], ['lab', 'Lab 5: deadlock detection program', 60, { s: 'os' }], ['lab', 'Lab 3: Zener diode', 45, { s: 'phy' }], ['setup', 'install Ubuntu', 45],
  ['resume', 'update resume', 45], ['report', 'mini project report', 45, { m: 180 }], ['meeting', 'team meeting for hackathon', 30], ['viva', 'Data viva preparation', 30],
  ['paper', 'solve previous year paper of DBMS', 90, { s: 'db' }], ['contest', 'Weekly contest 480', 95], ['learn', 'learn guitar chords', 45], ['learn', 'German A1', 45],
  ['report', 'Anchor script for fest', 45], ['other', 'science exhibition model', 90, { m: 200 }], ['other', 'Room cleaning', 30], ['learn', 'learn Docker', 45],
];
const STUDY: [string, Step[]][] = [
  ['new, 45', on('learn', ['db1'])], ['new, 25', on('learn', ['db1'], 25)], ['new, 90', on('learn', ['db1'], 90)], ['part 1', on('learn', ['db2'])], ['part 2', on('learn', ['db3'])],
  ['video, code', on('learn', ['ds1'])], ['no bank', on('learn', ['ds3'])], ['book', on('learn', ['pr1'])], ['failed', on('learn', ['pr2'])], ['no source', on('learn', ['ph1'])], ['nothing known', on('learn', ['mg1'])],
  ['recall, 15', on('recall', ['db4'], 15)], ['recall, 25', on('recall', ['db4'], 25)], ['recall, long ago', on('recall', ['db5'], 15)], ['recall, helped', on('recall', ['ds2'], 25)], ['recall, no bank', on('recall', ['mg2'], 15)],
  ['pack of 3', on('recall', ['db4', 'ds2', 'os1'])], ['pack of 2', on('recall', ['db4', 'mg2'], 30)], ['revise', on('revise', ['os1', 'os3', 'os2'])], ['paper', on('paper', [], 90, 'DBMS mid sem: one timed paper', 'paper:e1')],
  ['new problem', on('code', ['lc-3sum'], 45, '3Sum')], ['short problem', on('code', ['cf-4A'], 25, 'Watermelon')], ['problem again', on('again', ['lc-two-sum'], 25, 'Solve again: Two Sum')],
]; // prettier-ignore

describe('the table of tasks', () => {
  const all: [string, number, Step[]][] = [
    ...STUDY.map(([n, l]): [string, number, Step[]] => [n, 0, l]),
    ...TASKS.map(([, n, m, f, done]): [string, number, Step[]] => {
      const w = world();
      w.tasks = [{ id: 'k1', k: 'task', n, m, ...f }];
      return [n, m, stepsFor(row('task', ['k1'], m, n, `task:k1:${done || 0}`), about(w))];
    }),
  ];
  it('sees what sort of work a task is', () => {
    expect(TASKS.map(([, n]) => [n, sortOf(n)])).toEqual(TASKS.map(([s, n]) => [n, s]));
  });
  it('gives two to five steps, and one only where nothing more is known about a short task', () => {
    for (const [n, , l] of all) {
      expect(l.length, n).toBeLessThanOrEqual(5);
      expect(l.length, n).toBeGreaterThanOrEqual(['Morning walk', 'Room cleaning'].includes(n) ? 1 : 2);
      expect(new Set(l.map((s) => s.id)).size, n).toBe(l.length);
      expect(new Set(l.map((s) => s.n)).size, n).toBe(l.length);
    }
    expect(all.length).toBeGreaterThan(60);
  });
  it('stays inside the time there is', () => {
    for (const [n, m, l] of all) {
      const sum = l.reduce((x, s) => x + s.min, 0);
      if (m && sortOf(n) !== 'contest') expect(Math.abs(sum - m), `${n}: ${sum} of ${m}`).toBeLessThanOrEqual(3);
      for (const s of l) expect(s.min).toBeGreaterThan(0);
    }
  });
  it('is written in short, plain lines', () => {
    for (const [n, , l] of all)
      for (const s of l) {
        expect(s.n + s.how, n).not.toMatch(/[—–·]|undefined|null|\s{2}|“”/);
        expect(s.n.length, s.n).toBeLessThanOrEqual(190);
        expect(s.how.length, s.how).toBeLessThanOrEqual(190);
        expect(s.how).not.toBe('');
      }
  });
});

describe('steps of a topic', () => {
  it('come from the bank, the student’s own source and the time there is', () => {
    const l = on('learn', ['db1']);
    expect(ids(l)).toBe('src do say quiz');
    expect(l[0].n).toMatch(/^Watch “Relational algebra” in Gate Smashers DBMS playlist/);
    expect(l[1].n).toMatch(/student and enrol tables/);
    expect(ids(on('learn', ['db1'], 25))).toBe('src say quiz');
    expect(on('learn', ['db1'], 90)[4].n).toBe(
      'Solve 3 questions on Relational algebra from an old paper for DBMS mid sem',
    );
    expect(on('learn', ['pr1'])[0].n).toMatch(/^Read “Bayes theorem” in Ross/);
    expect(on('learn', ['ph1'])[0].n).toMatch(/^Go through “[^”]+” in your class notes or book/); // the topic reads as a name mid-sentence
  });
  it('know which part of a long topic it is, and begin with what was left open', () => {
    const one = on('learn', ['db2']),
      two = on('learn', ['db3']);
    expect(text(one)).toMatch(/the first half of “Normalization \(/);
    expect(one.some((s) => s.kind === 'quiz')).toBe(false); // the questions are about the whole topic
    expect(two[0].n).toBe('Begin with what you left open: “why isolation needs locks”');
    expect(two.some((s) => s.kind === 'quiz')).toBe(true);
  });
  it('take another way after a session that did not work out', () => {
    expect(on('learn', ['pr2'])[0].n).toMatch(/another explanation than last time, not Ross/);
  });
  it('name the last mistake, and the help that was needed', () => {
    expect(text(on('recall', ['db4'], 15))).toMatch(/Last time: “Left join drops unmatched rows”/);
    expect(text(on('recall', ['ds2'], 25))).toMatch(/Last time you needed help, so do it alone now/);
    expect(text(on('recall', ['db5'], 15))).toMatch(
      /last looked at it 4 weeks ago[\s\S]*So far this rests on your word/,
    );
    expect(text(on('again', ['lc-two-sum'], 25, 'Solve again: Two Sum'))).toMatch(
      /idea that was missing[\s\S]*Submit it on LeetCode/,
    );
    expect(text(on('code', ['lc-3sum'], 45, '3Sum'))).toMatch(/loop runs one step too far/);
  });
  it('never ask questions where the bank has none', () => {
    for (const t of ['ds3', 'mg1']) expect(on('learn', [t]).some((s) => s.kind === 'quiz')).toBe(false);
  });
  it('fit the paper to the real exam', () => {
    expect(on('paper', [], 90, '', 'paper:e1')[0].n).toMatch(/first 60 minutes of an old paper for DBMS mid sem/);
  });
});

describe('steps of a task', () => {
  it('are the student’s own when there are any, the finished ones ticked and without time', () => {
    const steps = ['Draw the ER diagram', 'Write the create table queries', 'Send it to Asha'];
    expect(task('Project', 45, { steps }).map((s) => [s.n, s.kind])).toEqual([
      [steps[0], 'file'],
      [steps[1], 'code'],
      [steps[2], 'send'],
    ]);
    const later = task('Project', 45, { steps, ok: [steps[0]] });
    expect(later.map((s) => [s.n, s.st])).toEqual([
      [steps[0], 1],
      [steps[1], 0],
      [steps[2], 0],
    ]);
    expect(later[0].min).toBe(0);
  });
  it('change from the first sitting to the last', () => {
    const f = { m: 200, due: '2027-01-22' },
      at = (done: number) =>
        ids(
          stepsFor(
            row('task', ['k1'], 45, '', `task:k1:${done}`),
            about(Object.assign(world(), { tasks: [{ id: 'k1', k: 'task', n: 'DBMS assignment 2', ...f }] })),
          ),
        );
    expect([at(0), at(45), at(155)]).toEqual(['list sure stop', 'hard stop', 'hard check send']);
  });
  it('go on where the student stopped', () => {
    const w = world();
    w.tasks = [{ id: 'shop', k: 'task', n: 'E-commerce website project', m: 300 }];
    expect(stepsFor(row('task', ['shop'], 45, '', 'task:shop:45'), about(w))[0].n).toMatch(
      /“login page works, cart not begun”/,
    );
  });
  it('for a quiz take the weakest studied topics, and never one that was not studied', () => {
    expect(
      task('prepare for OS quiz', 45, { s: 'os' })
        .filter((s) => s.kind === 'quiz')
        .map((s) => s.t),
    ).toEqual(['os1', 'os3', 'os2']);
    expect(
      task('prepare for ethics quiz on whistleblowing', 45, { s: 'mgt' }).every(
        (s) => s.t !== 'mg1' || s.kind !== 'quiz',
      ),
    ).toBe(true);
    expect(text(task('prepare for physics quiz', 45, { s: 'phy' }))).not.toMatch(/Lasers/);
  });
  it('for a contest include what comes after it', () => {
    const l = stepsFor(
      { ...row('x', [], 120, 'Codeforces Round 1002'), type: 'fixed', ev: { id: 'c', k: 'contest', n: '', d: T } },
      about(),
    );
    expect(ids(l)).toBe('ready solve after why');
  });
});

describe('changes by the student', () => {
  const fresh = on('learn', ['db1']),
    ses = (f: object = {}): Session => ({ id: 's', k: 'ses', d: T, key: 'k', w: 'learn', ...f });
  const apply = (s: Session, f: Record<string, unknown> | null) => {
    const x = { ...s, ...f } as Session;
    for (const k of Object.keys(x)) if (x[k] == null) delete x[k];
    return x;
  };
  it('add, rename, move, remove and bring back', () => {
    let s = ses();
    const now = () => stepsOf(s, fresh),
      act = (e: Parameters<typeof edited>[1]) => (s = apply(s, edited(now(), e)));
    act({ do: 'add', id: 'my-1', n: '  Solve   the class example ' });
    expect(now()[4]).toMatchObject({ n: 'Solve the class example', own: true, kind: 'marks', st: 0 });
    act({ do: 'move', id: 'my-1', to: 0 });
    act({ do: 'remove', id: 'say' });
    expect(ids(now())).toBe('my-1 src do quiz');
    act({ do: 'mark', id: 'do', st: 2 });
    act({ do: 'rename', id: 'do', n: 'Do three expressions of my own' });
    expect(now()[2]).toMatchObject({ n: 'Do three expressions of my own', st: 0, own: false }); // something else is to be done now
    act({ do: 'back', id: 'say' });
    expect(ids(now())).toBe('my-1 src do say quiz');
  });
  it('leave the last step, and refuse empty names', () => {
    let s = ses();
    for (const id of ['src', 'do', 'say']) s = apply(s, edited(stepsOf(s, fresh), { do: 'remove', id }));
    const l = stepsOf(s, fresh);
    expect(ids(l)).toBe('quiz');
    expect(edited(l, { do: 'remove', id: 'quiz' })).toBe(null);
    expect([
      edited(l, { do: 'add', id: 'u', n: '  ' }),
      edited(l, { do: 'rename', id: 'quiz', n: l[0].n }),
      edited(l, { do: 'move', id: 'quiz', to: 3 }),
    ]).toEqual([null, null, null]);
  });
  it('are counted honestly', () => {
    const s = ses({ x_src: 1, x_do: 1, x_say: 1, s_quiz: 2 }),
      p = progress(stepsOf(s, fresh), fresh.slice(0, 3));
    expect(p).toMatchObject({ of: 1, shown: 1, left: 3, done: 1, proof: 0.25, say: '1 of 1 step shown. 3 left out.' });
    expect(progress(stepsOf(ses({ s_src: 1, s_quiz: 2 }), fresh)).say).toBe('1 of 4 steps shown, 1 on your word.');
  });
  it('are offered again to the same sort of work after the second time', () => {
    const past = (id: string, d: string, n: string, f = {}) => ses({ id, d, c: d, 'n_my-1': n, ...f });
    const all = [
      past('a', '2027-01-10', 'Make 5 flash cards'),
      past('b', '2027-01-12', 'make 5 flash cards'),
      past('c', '2027-01-13', 'Ask Ravi'),
    ];
    expect(offers(all, 'learn', fresh)).toEqual(['make 5 flash cards']);
    expect(offers(all, 'recall', fresh)).toEqual([]);
    expect(offers(all, 'learn', [{ ...fresh[0], n: 'Make 5 flash cards' }])).toEqual([]);
    expect(offers([all[0], { ...all[1], 'x_my-1': 1 }], 'learn', fresh)).toEqual([]);
  });
  it('get a fitting way of being shown', () => {
    const said: [string, string][] = [
      ['Send the PDF to sir', 'send'],
      ['Write a program for BFS', 'code'],
      ['Solve 5 sums', 'marks'],
      ['Draw the circuit diagram', 'file'],
      ['Explain it to Ravi', 'say'],
      ['Read page 40', 'write'],
      ['Drink water', 'tick'],
    ];
    expect(said.map(([n]) => [n, kindOf(n)])).toEqual(said);
  });
});

describe('the parts a task names', () => {
  it('become its steps, said as work', () => {
    expect(partsOf('Open source: LlamaIndex README and CONTRIBUTING, install uv in WSL')).toEqual([
      'Read LlamaIndex README and CONTRIBUTING',
      'Install uv in WSL',
    ]);
    expect(partsOf('read chapter 3 and solve the exercises')).toEqual(['Read chapter 3', 'Solve the exercises']);
    expect(partsOf('salt and pepper')).toEqual([]);
    expect(partsOf('DBMS assignment 2')).toEqual([]);
  });
  it('are used for the task, and an open-source task without parts gets the steps of a contribution', () => {
    expect(task('Open source: LlamaIndex README and CONTRIBUTING, install uv in WSL', 45).map((s) => s.n)).toEqual([
      'Read LlamaIndex README and CONTRIBUTING',
      'Install uv in WSL',
    ]);
    expect(task('Open source contribution to LlamaIndex', 60).map((s) => s.id)).toEqual([
      'read',
      'env',
      'find',
      'fix',
      'pr',
    ]);
  });
});
