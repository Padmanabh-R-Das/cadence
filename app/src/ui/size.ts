import { signal } from '@preact/signals';

/** The size of the window. */
export const view = signal({ w: innerWidth, h: innerHeight });
addEventListener('resize', () => (view.value = { w: document.documentElement.clientWidth, h: innerHeight }));

/** From this width on, the parts of Cadence stand in a column on the left. It can be folded to its marks. */
export const DESK = 1120;
const FULL = 244,
  FOLDED = 64;
const kept = () => {
  try {
    return localStorage.getItem('cadence-side') === 'small';
  } catch {
    return false;
  }
};
export const folded = signal(kept());
/** The width the column takes up. */
export const sideW = signal(folded.value ? FOLDED : FULL);
const SLIDE = 300,
  /** the curve of the column's own slide in styles.css */
  CURVE = 'cubic-bezier(.3, .7, .2, 1)';
/**
 * The page is laid out at its new width at once, and what moved is then slid and scaled from where it stood, on the
 * column's own curve. Laying out the page and drawing the wheel anew on every picture of the slide was far too much.
 */
function slideTo(to: number) {
  const moving = () => document.querySelector<HTMLElement>('.stage:not(.on) .wheel') || document.querySelector<HTMLElement>('main'),
    still = typeof document === 'undefined' || !document.querySelector || matchMedia('(prefers-reduced-motion: reduce)').matches,
    a = still ? null : moving()?.getBoundingClientRect();
  sideW.value = to;
  if (!a) return;
  requestAnimationFrame(() => {
    const el = moving(),
      b = el?.getBoundingClientRect();
    if (!el || !b) return;
    const dx = a.left + a.width / 2 - (b.left + b.width / 2),
      go = (x: HTMLElement | null, from: Keyframe) =>
        x?.animate?.([from, { transform: 'none', transformOrigin: from.transformOrigin }], { duration: SLIDE, easing: CURVE });
    if (!el.classList.contains('wheel')) return void go(el, { transform: `translateX(${dx}px)` });
    const deep = el.closest<HTMLElement>('.deep')!,
      d = deep.getBoundingClientRect();
    go(deep, {
      transform: `translateX(${dx}px) scale(${a.width / b.width})`,
      transformOrigin: `${b.left + b.width / 2 - d.left}px ${b.top - d.top}px`,
    });
    for (const x of document.querySelectorAll<HTMLElement>('.stage .mids, .stage .needle')) go(x, { transform: `translateX(${dx}px)` });
  });
}
export function fold(on: boolean) {
  folded.value = on;
  slideTo(on ? FOLDED : FULL);
  try {
    localStorage.setItem('cadence-side', on ? 'small' : 'full');
  } catch {
    /* fine */
  }
}
/** The day's panel beside the wheel on a laptop, in a page `w` wide. */
export const panelWidth = (w: number) => (w < 1000 ? 300 : Math.round(Math.min(440, 340 + Math.max(0, w - 1240) * 0.25)));
/** What is left for the page itself. While the large clock runs, the column is folded. */
export const room = (clock = false) => {
  const { w } = view.value;
  return w < DESK ? w : w - (clock ? FOLDED : sideW.value);
};
