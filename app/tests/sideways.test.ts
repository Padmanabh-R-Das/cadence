// A sideways swipe on a touchpad turns the wheel; up and down stay with the page.
import { expect, it } from 'vitest';
import { sideways } from '../src/ui/sideways';

it('turns only on a clearly sideways swipe, ahead for a swipe to the left', () => {
  expect(sideways(0, 40)).toBe(0); // scrolling the page
  expect(sideways(20, 30)).toBe(0); // a slanted scroll is the page's
  expect(sideways(30, 25)).toBe(0); // diagonal
  expect(sideways(0, 0)).toBe(0);
  expect(sideways(40, 2)).toBe(20);
  expect(sideways(-40, 2)).toBe(-20);
  expect(sideways(3, 0, 1)).toBe(0); // a mouse wheel scrolls in lines: never the wheel
  expect(sideways(40, 0, 0, true)).toBe(0); // pinch zoom
});

it('with Shift, a mouse wheel turns it half an hour a notch, in either direction, and plain scrolling stays with the page', () => {
  expect(sideways(0, 100, 0, false, false)).toBe(0); // plain mouse scroll: the page
  expect(sideways(0, 100, 0, false, true)).toBe(30); // Shift + a notch down: ahead
  expect(sideways(0, -100, 0, false, true)).toBe(-30);
  expect(sideways(100, 0, 0, false, true)).toBe(30); // a browser that already made it sideways
  expect(sideways(0, 3, 1, false, true)).toBe(30); // Firefox counts in lines
  expect(sideways(0, 1, 2, false, true)).toBe(30); // or pages
  expect(sideways(0, 8, 0, false, true)).toBe(4); // a touchpad with Shift turns smoothly
  expect(sideways(0, 100, 0, true, true)).toBe(0); // pinch zoom never
});
