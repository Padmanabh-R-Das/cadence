import { describe, expect, it } from 'vitest';
import { isJunk, parse } from '../src/model/parse';
const T = '2026-12-24',
  S = [
    { id: 'ds', k: 'sub', n: 'Data Structures', sh: 'DS', c: 0, cr: 3, hard: 2, o: 0 },
    { id: 'db', k: 'sub', n: 'Databases', sh: 'DBMS', c: 1, cr: 3, hard: 2, o: 1 },
    { id: 'ma', k: 'sub', n: 'Mathematics', sh: 'MATHS', c: 1, cr: 3, hard: 2, o: 1 },
    { id: 'os', k: 'sub', n: 'Operating Systems', sh: 'OS', c: 1, cr: 3, hard: 2, o: 1 },
  ];
const p = (t: string) => {
  const x = parse(t, T, S);
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => v !== null && k !== 'sure'));
};
describe('one line, understood', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['DBMS lab Friday 5pm', { kind: 'event', n: 'DBMS lab', s: 'db', d: '2026-12-25', a: '17:00' }],
    ['maths exam 12 jan 10am', { kind: 'exam', n: 'Maths exam', s: 'ma', d: '2027-01-12', a: '10:00' }],
    ['read chapter 3 45m tomorrow', { kind: 'task', n: 'Read chapter 3', d: '2026-12-25', m: 45 }],
    ['busy tomorrow 4-6pm', { kind: 'busy', n: 'Busy', d: '2026-12-25', a: '16:00', b: '18:00' }],
    ['off sunday', { kind: 'off', d: '2026-12-27' }],
    ['day off tomorrow', { kind: 'off', d: '2026-12-25' }],
    ['gym every day 6am 1h', { kind: 'busy', n: 'Gym', a: '06:00', b: '07:00', m: 60, rep: [0, 1, 2, 3, 4, 5, 6] }],
    ['DS quiz on 5/1', { kind: 'exam', n: 'DS quiz', s: 'ds', d: '2027-01-05' }],
    ['submit OS assignment by 30 Dec', { kind: 'task', n: 'Submit OS assignment', s: 'os', d: '2026-12-30' }],
    ['revise arrays every mon and thu 30 min', { kind: 'task', n: 'Revise arrays', m: 30, rep: [1, 4] }],
    ['hackathon jan 16 9:30 am', { kind: 'event', n: 'Hackathon', d: '2027-01-16', a: '09:30' }],
    ['call home at 8', { kind: 'task', n: 'Call home', a: '08:00' }],
    ['class 2 to 4 tomorrow', { kind: 'busy', n: 'Class', d: '2026-12-25', a: '14:00', b: '16:00' }],
    ['project report in 10 days 3 hours', { kind: 'task', n: 'Project report', d: '2027-01-03', m: 180 }],
    ['end sem data structures 26 January', { kind: 'exam', s: 'ds', d: '2027-01-26' }],
    ['thursday viva', { kind: 'exam', n: 'Viva', d: '2026-12-31' }],
    ['sick today', { kind: 'off', d: T }],
    ['wedding saturday 11am to 9pm', { kind: 'busy', n: 'Wedding', d: '2026-12-26', a: '11:00', b: '21:00' }],
    ['learn react', { kind: 'task', n: 'Learn react' }],
    ['31 feb exam', { kind: 'task' }],
    ['fest 8-10 jan cant study', { kind: 'off', d: '2027-01-08', to: '2027-01-10' }],
    ['going home 28 dec to 3 jan', { kind: 'off', d: '2026-12-28', to: '2027-01-03' }],
    ['hackathon jan 16 to 17', { kind: 'event', n: 'Hackathon', d: '2027-01-16', to: '2027-01-17' }],
    ['DBMS lab record friday', { kind: 'task', n: 'DBMS lab record', d: '2026-12-25' }],
    ['math quiz 12 jan', { kind: 'exam', s: 'ma', d: '2027-01-12' }],
  ];
  for (const [t, want] of cases) it(t, () => expect(p(t)).toMatchObject(want));
});
it('turns away junk', () => {
  for (const t of ['asdfgh', 'x', 'https://spam.example', 'aaaaaaaa', '!!!!', 'qwrtplk'])
    expect([t, isJunk(t)]).toEqual([t, true]);
  for (const t of ['DBMS lab', 'प्रोजेक्ट', 'gym', 'NLP', 'OS']) expect([t, isJunk(t)]).toEqual([t, false]);
});

describe('hours after a date, and a stretch of exams', () => {
  it('reads "9 jan 9 to 12" as hours on one day', () => {
    const x = p('maths exam 9 jan 9 to 12');
    expect(x.d).toBe('2027-01-09');
    expect(x.a).toBe('09:00');
  });
  it('never turns mid sems into days off', () => {
    expect(p('mid sems 4 to 9 jan').kind).not.toBe('off');
  });
});
