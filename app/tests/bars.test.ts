import { expect, it } from 'vitest';
import { headAway } from '../src/model/bars';

it('puts the head away when reading on, and brings it back when turning back', () => {
  expect(headAway(false, 100, 140)).toBe(true);
  expect(headAway(true, 140, 110)).toBe(false);
  expect(headAway(true, 140, 143)).toBe(true); // a tremble changes nothing
  expect(headAway(true, 140, 20)).toBe(false); // at the top it is there
  expect(headAway(false, 0, 900)).toBe(false); // the app finding a place again is not reading on
});
