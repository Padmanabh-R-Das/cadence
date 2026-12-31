// A date Cadence only guessed is never said as a fact.
import { expect, it } from 'vitest';
import { dateSaid, guessMark } from '../src/model/dates';

const T = '2027-01-01';
it('a set date is said plainly', () => {
  expect(dateSaid(T, '2027-02-22').replace(/\u00a0/g, ' ')).toBe('in 52 days');
  expect(dateSaid(T, T)).toBe('today');
  expect(guessMark(0)).toBe('');
});
it('a guessed date says it is a guess', () => {
  expect(dateSaid(T, '2027-02-22', 1).replace(/\u00a0/g, ' ')).toBe('in about 52 days, if the guessed date holds');
  expect(dateSaid(T, '2027-01-02', 1)).toBe('tomorrow, if the guessed date holds');
  expect(guessMark(1)).toBe(', a guess');
});

it('a date field says the real distance, either way', async () => {
  const { howFar, dateWords } = await import('../src/model/dates');
  const n = (s: string) => s.replace(/\u00a0/g, ' ');
  expect(n(howFar('2026-12-31', '2026-12-01'))).toBe('30 days ago');
  expect(howFar('2026-12-31', '2026-12-30')).toBe('yesterday');
  expect(howFar('2026-12-31', '2026-12-31')).toBe('today');
  expect(n(howFar('2026-12-31', '2027-02-22'))).toBe('in 53 days');
  expect(n(dateWords('2026-12-31', '2027-02-22'))).toBe('Mon 22 Feb 2027, in 53 days');
  expect(n(dateWords('2026-12-31', '2026-12-01'))).toBe('Tue 1 Dec 2026, 30 days ago');
});
