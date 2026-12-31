// A tour card points at what the student can see, not at the first match in the page.
import { expect, it } from 'vitest';
import { pick } from '../src/ui/pick';

const el = (name: string, w: number, h: number) => ({ name, getBoundingClientRect: () => ({ width: w, height: h }) });
const page = (...els: ReturnType<typeof el>[]) =>
  ({ querySelectorAll: (q: string) => els.filter((e) => '.' + e.name === q) }) as unknown as Document;

it("on a phone the bar's Add is picked, not the hidden sidebar's", () => {
  const got = pick('.side-add, .add-btn', page(el('side-add', 0, 0), el('add-btn', 64, 40)));
  expect((got as unknown as { name: string }).name).toBe('add-btn');
});
it('on a laptop the first one on screen wins', () => {
  const got = pick('.side-add, .add-btn', page(el('side-add', 200, 40), el('add-btn', 64, 40)));
  expect((got as unknown as { name: string }).name).toBe('side-add');
});
it('nothing on screen gives nothing', () => {
  expect(pick('.x', page(el('x', 0, 0)))).toBeNull();
});
it('the selector written first wins over one earlier in the page', () => {
  const got = pick('.wk-title, .ph-switch', page(el('ph-switch', 300, 40), el('wk-title', 300, 40)));
  expect((got as unknown as { name: string }).name).toBe('wk-title');
});
