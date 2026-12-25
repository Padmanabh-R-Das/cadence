import { describe, expect, it } from 'vitest';
import { allSubjects, branch, callsOf, listFor, searchSubjects, subjectsFor, topicsOf } from '../src/content';
import { findBranch } from '../src/content';

describe('subjects as students write them', () => {
  const cases: [string, string][] = [
    ['DSA', 'Data Structures'],
    ['DS', 'Data Structures'],
    ['Data Structures & Algorithms', 'Data Structures'],
    ['Data Structures using C', 'Data Structures'],
    ['data structres', 'Data Structures'],
    ['DAA', 'Algorithms'],
    ['Design and Analysis of Algorithms', 'Algorithms'],
    ['COA', 'Computer Organisation'],
    ['Computer Organization and Architecture', 'Computer Organisation'],
    ['DBMS', 'Databases'],
    ['Database Management Systems', 'Databases'],
    ['CS301 Database Management System', 'Databases'],
    ['OS', 'Operating Systems'],
    ['operating system', 'Operating Systems'],
    ['CN', 'Computer Networks'],
    ['Data Communication and Computer Networks', 'Computer Networks'],
    ['Maths 1', 'Engineering Maths 1'],
    ['maths-1', 'Engineering Maths 1'],
    ['M1', 'Engineering Maths 1'],
    ['M-2', 'Engineering Maths 2'],
    ['Engineering Mathematics II', 'Engineering Maths 2'],
    ['Engg. Maths - III', 'Engineering Maths 3'],
    ['Mathematics IV', 'Engineering Maths 4'],
    ['Maths', 'Mathematics'],
    ['BEEE', 'Basic Electrical and Electronics'],
    ['BEE', 'Basic Electrical and Electronics'],
    ['Basic Electrical Engineering', 'Basic Electrical and Electronics'],
    ['PPS', 'Programming'],
    ['PSP', 'Programming'],
    ['Programming for Problem Solving', 'Programming'],
    ['OOPs', 'Object-Oriented Programming'],
    ['OOP', 'Object-Oriented Programming'],
    ['Object Oriented Programming with Java', 'Object-Oriented Programming'],
    ['TOC', 'Theory of Computation'],
    ['FLAT', 'Theory of Computation'],
    ['Applied Probability', 'Probability'],
    ['Digital Design', 'Digital Design'],
    ['Digital Electronics', 'Digital Logic'],
    ['DLD', 'Digital Logic'],
    ['Engineering Physics', 'Physics'],
    ['Engg Physics', 'Physics'],
    ['Engineering Chemistry', 'Engineering Chemistry'],
    ['EVS', 'Environmental Studies'],
    ['Environmental Science', 'Environmental Studies'],
    ['SE', 'Software Engineering'],
    ['CD', 'Compiler Design'],
    ['AI', 'Artificial Intelligence'],
    ['ML', 'Machine Learning'],
    ['Introduction to Machine Learning', 'Machine Learning'],
    ['Fundamentals of Data Science', 'Data Science Basics'],
    ['IoT', 'Sensors and IoT'],
    ['Web Technologies', 'Web Development'],
    ['MPMC', 'Microprocessors'],
    ['P&S', 'Probability and Statistics'],
    ['Discrete Mathematics', 'Discrete Maths'],
    ['Engineering Drawing', 'Engineering Graphics'],
    ['UHV', 'Human Values'],
    ['Optimization Techniques', 'Optimisation'],
    ['Data Visualization', 'Data Visualisation'],
  ];
  for (const [typed, list] of cases)
    it(`${typed} is ${list}`, () => {
      expect(listFor(typed).from).toBe(list);
      expect(topicsOf(typed).length).toBeGreaterThan(5);
    });
  it('says when colleges differ', () => {
    expect(listFor('Maths 1').sure).toBe(false);
    expect(listFor('Maths 1').say).toMatch(/check it against yours/);
    expect(listFor('DSA').sure).toBe(false);
    expect(listFor('Operating Systems')).toMatchObject({ sure: true, say: '' });
  });
  it('asks when a name means two things, and loads neither', () => {
    const x = listFor('DM');
    expect([x.from, x.topics, x.maybe]).toEqual([null, [], ['Discrete Maths', 'Data Mining']]);
    expect(x.say).toBe('DM can mean Discrete Maths or Data Mining. Choose one, or paste your own topics.');
  });
  it('offers nothing false', () => {
    for (const n of [
      'Vedic Astrology',
      'Thermodynamics',
      'Fluid Mechanics',
      'Game Theory',
      'French',
      'Sociology',
      'NCC',
      'Yoga',
      'Advanced Data Structures',
      'Soft Computing',
      'Image Processing',
      'xyz',
    ])
      expect([n, topicsOf(n), listFor(n).from]).toEqual([n, [], null]);
    expect(listFor('Soft Computing').say).toMatch(/^There is no ready list for Soft Computing/);
  });
  it("doesn't take a longer name for the subject inside it", () => {
    const x = listFor('Deep Learning for Healthcare');
    expect([x.from, x.maybe]).toEqual([null, ['Deep Learning']]);
  });
  it('knows that a lab is not its theory', () => {
    const x = listFor('DBMS Lab');
    expect([x.from, x.topics, x.maybe]).toEqual([null, [], ['Databases']]);
    expect(x.say).toMatch(/experiments/);
  });
  it('an empty name finds nothing', () => expect(listFor('  ')).toMatchObject({ from: null, topics: [], say: '' }));
  it('finds a list while the name is being typed', () => {
    expect(searchSubjects('dsa')[0]).toBe('Data Structures');
    expect(searchSubjects('mach')[0]).toBe('Machine Learning');
    expect(searchSubjects('x')).toEqual([]);
  });
  it('knows what else a subject is called', () => expect(callsOf('Database Management Systems')).toContain('dbms'));
});

it('every subject of every branch comes with topics', () => {
  const bare = /^(Project|Final Year Project|Major Project|Seminar|Thesis|Elective)$/;
  const missing = new Set<string>();
  for (const b of findBranch('b').concat(findBranch('computer'), findBranch('data')))
    for (const y of branch(b.id)!.years) for (const n of y) if (!bare.test(n) && !topicsOf(n).length) missing.add(n);
  expect([...missing]).toEqual([]);
  expect(subjectsFor('cse', 1).likely.every((n) => topicsOf(n).length > 0)).toBe(true);
});
it('every list has short, unique topics', () => {
  for (const n of allSubjects) {
    const l = topicsOf(n);
    expect([n, listFor(n).from]).toEqual([n, n]);
    expect(new Set(l.map(([t]) => t)).size).toBe(l.length);
    for (const [t, m] of l) expect(t.length <= 44 && m >= 1 && m <= 3).toBe(true);
  }
});
