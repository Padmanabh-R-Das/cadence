// Geometry of everything round. 0 degrees is straight up, and it runs clockwise.
const rad = (d: number) => (d * Math.PI) / 180;
export const at = (c: number, r: number, deg: number): [number, number] => [
  c + r * Math.sin(rad(deg)),
  c - r * Math.cos(rad(deg)),
];
export function arc(c: number, r: number, a: number, b: number) {
  if (b - a >= 359.9) b = a + 359.9;
  const [x, y] = at(c, r, a),
    [u, v] = at(c, r, b);
  return `M${x.toFixed(2)} ${y.toFixed(2)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`;
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A block on a ring with soft corners: filled, and stroked in the same colour so that the stroke rounds it. Angles in degrees. */
export function block(c: number, r0: number, r1: number, a: number, b: number, soft: number): string {
  const k = Math.min(soft, (r1 - r0) / 2 - 0.05, (((b - a) * Math.PI) / 180) * r0 * 0.48),
    p = (r: number, d: number) => {
      const [x, y] = at(c, r, d);
      return `${x.toFixed(2)} ${y.toFixed(2)}`;
    },
    lo = r0 + k,
    hi = r1 - k,
    da = (k / lo) * (180 / Math.PI),
    db = (k / hi) * (180 / Math.PI),
    big = b - a > 180 ? 1 : 0;
  return `M${p(hi, a + db)}A${hi} ${hi} 0 ${big} 1 ${p(hi, b - db)}L${p(lo, b - da)}A${lo} ${lo} 0 ${big} 0 ${p(lo, a + da)}Z`;
}
export const softOf = (r0: number, r1: number, a: number, b: number, soft: number) =>
  Math.max(0, Math.min(soft, (r1 - r0) / 2 - 0.05, (((b - a) * Math.PI) / 180) * r0 * 0.48));
