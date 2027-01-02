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
/**
 * The width the column takes up, as it slides. The page's left edge slides with CSS (0.3 s, the curve below), so the wheel,
 * which is drawn from this width, has to grow with it frame by frame; taken at once, the wheel jumped before the page moved.
 */
export const sideW = signal(folded.value ? FOLDED : FULL);
const SLIDE = 300;
/** cubic-bezier(.3, .7, .2, 1), the curve of the slide in styles.css: how far along it is at a share t of the time. */
export function along(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const [x1, y1, x2, y2] = [0.3, 0.7, 0.2, 1],
    b = (a: number, c: number, u: number) => 3 * a * u * (1 - u) ** 2 + 3 * c * u * u * (1 - u) + u ** 3;
  let lo = 0,
    hi = 1,
    u = t;
  for (let i = 0; i < 24; i++) {
    u = (lo + hi) / 2;
    if (b(x1, x2, u) < t) lo = u;
    else hi = u;
  }
  return b(y1, y2, u);
}
let slide = 0;
function slideTo(to: number) {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(slide);
  const from = sideW.value,
    t0 = performance.now(),
    still = typeof requestAnimationFrame !== 'function' || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (still || from === to) return void (sideW.value = to);
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / SLIDE);
    sideW.value = Math.round(from + (to - from) * along(k));
    if (k < 1) slide = requestAnimationFrame(step);
  };
  slide = requestAnimationFrame(step);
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
