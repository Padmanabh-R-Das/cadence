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
export function fold(on: boolean) {
  folded.value = on;
  try {
    localStorage.setItem('cadence-side', on ? 'small' : 'full');
  } catch {
    /* fine */
  }
}
/** What is left for the page itself. While the large clock runs, the column is folded. */
export const room = (clock = false) => {
  const { w } = view.value;
  return w < DESK ? w : w - (folded.value || clock ? FOLDED : FULL);
};
