// The wheel grows with the column as it slides, on the same curve as the page's edge, instead of jumping at once.
import { expect, it } from 'vitest';

it('follows the slide of the page from start to end, never back', async () => {
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900, document: { ...globalThis.document, documentElement: { clientWidth: 1440 } } });
  const { along } = await import('../src/ui/size');
  expect(along(0)).toBe(0);
  expect(along(1)).toBe(1);
  let was = 0;
  for (let t = 0.05; t < 1; t += 0.05) {
    const x = along(t);
    expect(x).toBeGreaterThanOrEqual(was);
    was = x;
  }
  // the CSS curve is quick at first: halfway through the time it is most of the way
  expect(along(0.5)).toBeGreaterThan(0.75);
  expect(along(0.5)).toBeLessThan(0.95);
});
