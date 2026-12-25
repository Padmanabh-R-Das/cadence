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
