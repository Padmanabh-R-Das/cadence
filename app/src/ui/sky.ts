// The sky behind the day. It follows the hour, and turns with the wheel: the same hour always has the same light.
// The light look stays bright at every hour and the dark look stays dark, so that words on the sky are always easy to read.
type Stop = [hour: number, top: string, middle: string, low: string, sun: string];
const LIGHT: Stop[] = [
  [0, '#a9b6e2', '#c6cdec', '#e3dcee', '#f1e3ea'],
  [5, '#a3b5e6', '#d3d2ee', '#f6dcd6', '#ffd9b4'],
  [7, '#8fb6f0', '#bfd6fa', '#fbe6cd', '#ffe0a4'],
  [11, '#86b2f2', '#b4d1fb', '#e2edfd', '#fff1cf'],
  [15, '#8ab2f0', '#bcd4f9', '#efe6dc', '#ffe6b2'],
  [18, '#93a9e4', '#ddc9e0', '#fbd3b2', '#ffc583'],
  [20, '#a2ade0', '#cfc6e4', '#efd2d3', '#f8cdb0'],
  [24, '#a9b6e2', '#c6cdec', '#e3dcee', '#f1e3ea'],
];
const DARK: Stop[] = [
  [0, '#05070f', '#0c1127', '#151b3a', '#1d2450'],
  [5, '#080b1a', '#141a3e', '#3a2f5c', '#7a4a5e'],
  [7, '#0a1024', '#1a2553', '#3f3d72', '#96664f'],
  [11, '#0b1430', '#1a2f63', '#2b4a86', '#4a628f'],
  [15, '#0a122b', '#1b2a5b', '#33427a', '#7a5d63'],
  [18, '#080c1d', '#1a1f4a', '#4a2f5f', '#a45a4a'],
  [20, '#060914', '#121735', '#2a2450', '#54325a'],
  [24, '#05070f', '#0c1127', '#151b3a', '#1d2450'],
];
const mix = (a: string, b: string, f: number) =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const x = parseInt(a.slice(i, i + 2), 16),
        y = parseInt(b.slice(i, i + 2), 16);
      return Math.round(x + (y - x) * f)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');
/** The four colours of the sky at a minute of the day. */
export function skyAt(minute: number, dark: boolean): string[] {
  const h = ((((minute / 60) % 24) + 24) % 24) as number,
    S = dark ? DARK : LIGHT,
    i = Math.max(1, S.findIndex((s) => s[0] > h) < 0 ? S.length - 1 : S.findIndex((s) => s[0] > h)),
    [a, b] = [S[i - 1], S[i]],
    f = (h - a[0]) / (b[0] - a[0]);
  return [1, 2, 3, 4].map((k) => mix(a[k] as string, b[k] as string, f));
}
export function paint(el: HTMLElement, minute: number, dark: boolean) {
  skyAt(minute, dark).forEach((c, i) => el.style.setProperty(`--k${i}`, c));
}
