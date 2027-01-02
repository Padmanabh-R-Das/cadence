// The sky behind Cadence: four colours for the hour, a glow at the foot, stars at night and the sun or moon. The stops are the
// sky of the first Cadence; the light look stays light and the dark look dark. public/theme.js keeps a small copy of skyAt and
// skyCss for the picture before first paint (tests/sky.test.ts holds the two together).
type Stop = [number, string, string, string, string];
export const LIGHT: Stop[] = [
  [0, '#a9b6e2', '#c6cdec', '#e3dcee', '#f1e3ea'], [5, '#a3b5e6', '#d3d2ee', '#f6dcd6', '#ffd9b4'],
  [7, '#8fb6f0', '#bfd6fa', '#fbe6cd', '#ffe0a4'], [11, '#86b2f2', '#b4d1fb', '#e2edfd', '#fff1cf'],
  [15, '#8ab2f0', '#bcd4f9', '#efe6dc', '#ffe6b2'], [18, '#93a9e4', '#ddc9e0', '#fbd3b2', '#ffc583'],
  [20, '#a2ade0', '#cfc6e4', '#efd2d3', '#f8cdb0'], [24, '#a9b6e2', '#c6cdec', '#e3dcee', '#f1e3ea'],
]; // prettier-ignore
export const DARK: Stop[] = [
  [0, '#05070f', '#0c1127', '#151b3a', '#1d2450'], [5, '#080b1a', '#141a3e', '#3a2f5c', '#7a4a5e'],
  [7, '#0a1024', '#1a2553', '#3f3d72', '#96664f'], [11, '#0b1430', '#1a2f63', '#2b4a86', '#4a628f'],
  [15, '#0a122b', '#1b2a5b', '#33427a', '#7a5d63'], [18, '#080c1d', '#1a1f4a', '#4a2f5f', '#a45a4a'],
  [20, '#060914', '#121735', '#2a2450', '#54325a'], [24, '#05070f', '#0c1127', '#151b3a', '#1d2450'],
]; // prettier-ignore
const day = (h: number) => ((h % 24) + 24) % 24;
export function mix(a: string, b: string, f: number) {
  let s = '#';
  for (const i of [1, 3, 5]) {
    const x = parseInt(a.slice(i, i + 2), 16),
      y = parseInt(b.slice(i, i + 2), 16);
    s += Math.round(x + (y - x) * f)
      .toString(16)
      .padStart(2, '0');
  }
  return s;
}
/** Top, middle, low and the sun's colour at a minute of the day. */
export function skyAt(minuteOfDay: number, dark: boolean): [string, string, string, string] {
  const h = day(minuteOfDay / 60),
    S = dark ? DARK : LIGHT,
    i = S.findIndex((s) => s[0] > h),
    a = S[i - 1],
    b = S[i],
    f = (h - a[0]) / (b[0] - a[0]);
  return [mix(a[1], b[1], f), mix(a[2], b[2], f), mix(a[3], b[3], f), mix(a[4], b[4], f)];
}
/** The gradient's four colours and the strength of the glow. At night the foot is held back halfway towards the low colour:
 *  in its full warmth the pale words of the dark look fell under 4.5 to 1 there. */
function paint(minuteOfDay: number, dark: boolean) {
  const [a, b, c, d] = skyAt(minuteOfDay, dark);
  return { stops: [a, b, c, dark ? mix(c, d, 0.45) : d], glow: d, alpha: dark ? '40' : 'cc' };
}
/** The whole backdrop as one CSS background: the warm glow at the foot over the gradient. */
export function skyCss(minuteOfDay: number, dark: boolean) {
  const { stops: [a, b, c, d], glow, alpha } = paint(minuteOfDay, dark); // prettier-ignore
  return `radial-gradient(60% 25% at 50% 90%, ${glow}${alpha}, transparent), linear-gradient(180deg, ${a} 0%, ${b} 34%, ${c} 72%, ${d} 100%)`;
}
/** The colour of the backdrop at a share y of its height, in the middle of its width, where the glow is strongest. */
export function colourAt(minuteOfDay: number, dark: boolean, y: number) {
  const { stops, glow, alpha } = paint(minuteOfDay, dark),
    at = [0, 0.34, 0.72, 1],
    i = y <= 0.34 ? 1 : y <= 0.72 ? 2 : 3,
    under = mix(stops[i - 1], stops[i], (y - at[i - 1]) / (at[i] - at[i - 1]));
  return mix(under, glow, (parseInt(alpha, 16) / 255) * Math.max(0, 1 - Math.abs(y - 0.9) / 0.25));
}
/** 0 by day, 1 at night, with a slow change in the morning and the evening. */
export function nightOf(hour: number) {
  const h = day(hour);
  return h >= 7 && h <= 18 ? 0 : h > 18 && h < 20.5 ? (h - 18) / 2.5 : h > 4.5 && h < 7 ? (7 - h) / 2.5 : 1;
}
/** Where the sun (5:30 to 19:00) or the moon stands on its arc, across a width w, its highest point at `top`. */
export function orbAt(hour: number, w: number, top: number) {
  const h = day(hour),
    up = h >= 5.5 && h <= 19,
    t = up ? (h - 5.5) / 13.5 : day(h - 19) / 10.5;
  return { x: w * (0.08 + 0.84 * t), y: top + 44 * (1 - Math.sin(Math.PI * t)), up };
}
/** The arc laid between lo and hi, stepping over a gap around `needle`: the sun is never behind the red needle. */
export function orbX(hour: number, lo: number, hi: number, needle: number | null, gap: number) {
  return arcX(orbAt(hour, 1, 0).x / 0.84 - 0.08 / 0.84, lo, hi, needle, gap);
}
/** The same for a share t (0 to 1) of the way along the arc. */
export function arcX(t: number, lo: number, hi: number, needle: number | null, gap: number) {
  if (needle === null) return lo + (hi - lo) * t;
  const x = lo + (hi - lo - 2 * gap) * t;
  return x > needle - gap ? x + 2 * gap : x;
}
const unit = (x: number) => Math.max(0, Math.min(1, x));
/** Half an hour around 5:30 and 19:00, in which the sun and the moon change places by fading. */
const DUSK = 0.5;
/**
 * The sun and the moon at any hour, each on its own arc: `t` is how far along it (0 to 1) and `a` how strongly it shows.
 * Around 5:30 and 19:00 one fades out where it set while the other fades in where it rises, so neither ever jumps across
 * the sky in sight.
 */
export function orbs(hour: number) {
  const h = day(hour),
    sun = unit(0.5 + (h - 5.5) / DUSK) * unit(0.5 + (19 - h) / DUSK),
    // hours since the moon rose; the hour or so before its rise counts backwards
    since = day(h - 19) > 17 ? day(h - 19) - 24 : day(h - 19);
  return { sun: { t: unit((h - 5.5) / 13.5), a: sun }, moon: { t: unit(since / 10.5), a: 1 - sun } };
}
/** The sun steps over the needle (`arcX`). It is faded out while it does, so the step is never seen. */
export function pastNeedle(t: number, lo: number, hi: number, needle: number | null, gap: number) {
  if (needle === null || hi - lo <= 2 * gap) return 1;
  return unit(Math.abs(t - (needle - gap - lo) / (hi - lo - 2 * gap)) / 0.015);
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** How strongly a sun or moon of radius r at (x, y) shows beside words: faint where it would lie on them. */
export function clearOf(x: number, y: number, r: number, words: Box[]) {
  let a = 1;
  for (const b of words) {
    const d = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)) - r;
    a = Math.min(a, 0.12 + 0.88 * unit(d / 28));
  }
  return a;
}
/**
 * The minute whose sky and row are shown for a wheel turned `have` minutes away from now and on its way to `want`. It goes
 * by where the wheel stands, not by whether a hand holds it: away from now it is the hour under the needle, during a turn,
 * after letting go and on the way back. null: the present. With motion turned off (`still`) nothing follows a hand that
 * holds the wheel (undefined: leave it as it is), and the change comes once, on letting go.
 */
export function shownMinute(now: number, have: number, want: number, held: boolean, still: boolean): number | null | undefined {
  if (still && held) return undefined;
  const off = still ? want : have;
  // ten minutes at a time: the day's row need not be told more often
  return !want && Math.abs(off) < 0.5 ? null : Math.round((now + off) / 10) * 10;
}
/** A number from 0 to 1 that is always the same for n, and in no order: stars placed by a step stood in dotted lines. */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export function stars(w: number, h: number, count: number) {
  return Array.from({ length: count }, (_, n) => ({
    x: Math.round(rnd(n) * w),
    y: Math.round(Math.pow(rnd(n + 97), 1.4) * h * 0.5 + 8),
    size: rnd(n + 31) > 0.86 ? 3 : 2,
    light: 0.25 + rnd(n + 7) * 0.6,
  }));
}
