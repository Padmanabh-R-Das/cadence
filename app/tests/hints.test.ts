import { expect, it } from 'vitest';
import { firstSeen, retired, see } from '../src/model/hints';

it('says a hint for its days, then no more', () => {
  expect(retired(null, '2027-01-10', 3)).toBe(false);
  expect(retired('2027-01-01', '2027-01-01', 3)).toBe(false);
  expect(retired('2027-01-01', '2027-01-03', 3)).toBe(false);
  expect(retired('2027-01-01', '2027-01-04', 3)).toBe(true);
  expect(retired('2027-01-01', '2027-01-07', 7)).toBe(false);
  expect(retired('2027-01-01', '2027-01-08', 7)).toBe(true);
  expect(retired('not a day', '2027-03-01', 3)).toBe(false);
});
it('keeps the first day it was seen on the device', () => {
  const shelf = () => localStorage;
  localStorage.clear();
  see(shelf, 'swipe', '2027-01-01');
  see(shelf, 'swipe', '2027-01-09');
  expect(firstSeen(shelf, 'swipe')).toBe('2027-01-01');
  expect(firstSeen(shelf, 'rings')).toBe(null);
});
it('keeps the line where the device remembers nothing', () => {
  const none = () => {
    throw new Error('private mode');
  };
  see(none, 'swipe', '2027-01-01');
  expect(retired(firstSeen(none, 'swipe'), '2027-02-01', 3)).toBe(false);
});
