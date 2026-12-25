// Where the words of the road stand. A word never covers the line, a bead or another word; one that finds no place is left
// out of the drawing, and is still found in the lists below it.

export interface Mark {
  id: string;
  x: number;
  /** half the size of its bead */
  r: number;
  title: string;
  sub: string;
  side: 'up' | 'down';
  /** the smallest is placed first */
  pri: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Placed extends Box {
  id: string;
  title: string[];
  sub: string[];
  /** from the bead to words that stand further away: its start and its end */
  lead: [number, number] | null;
}
export type Measure = (text: string, bold: boolean) => number;

/** Breaks a text into at most two lines of about the same length. Null when it doesn't fit into them. */
export function broken(text: string, max: number, bold: boolean, size: Measure): string[] | null {
  if (!text) return [];
  if (size(text, bold) <= max) return [text];
  const w = text.split(' ');
  let best: string[] | null = null,
    least = Infinity;
  for (let i = 1; i < w.length; i++) {
    const l = [w.slice(0, i).join(' '), w.slice(i).join(' ')],
      most = Math.max(...l.map((x) => size(x, bold)));
    if (most <= max && most < least) [best, least] = [l, most];
  }
  return best;
}
/** Cuts a text that is too long even for two lines, at the end of a word. */
export function fitted(text: string, max: number, bold: boolean, size: Measure): string[] {
  const w = text.split(' ');
  for (let n = w.length; n > 0; n--) {
    const t = w.slice(0, n).join(' ') + (n < w.length ? '…' : ''),
      l = broken(t.replace(/[,;:]?…$/, '…'), max, bold, size);
    if (l) return l;
  }
  return [];
}
const PAD = 7;
const LINE = [20, 18];
const cross = (a: Box, b: Box, gap = 0) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

export function place(
  marks: Mark[],
  o: {
    w: number;
    h: number;
    most: number;
    y: (x: number) => number;
    taken: Box[];
    under?: (x: number) => number;
    size: Measure;
  },
): Placed[] {
  const out: Placed[] = [],
    beads = marks.map((m) => ({ id: m.id, x: m.x - m.r, y: o.y(m.x) - m.r, w: 2 * m.r, h: 2 * m.r }));
  const line = (x0: number, x1: number, low: boolean) => {
    const at = (x: number) => (low ? o.y(x) + (o.under?.(x) || 0) : o.y(x)),
      l: number[] = [];
    for (let x = x0; x <= x1; x += 6) l.push(at(x));
    return (low ? Math.max : Math.min)(...l, at(x1));
  };
  for (const m of [...marks].sort((a, b) => a.pri - b.pri || a.x - b.x)) {
    const title = fitted(m.title, o.most, true, o.size),
      sub = fitted(m.sub, o.most, false, o.size),
      w = Math.ceil(Math.max(...title.map((t) => o.size(t, true)), ...sub.map((t) => o.size(t, false)), 30)) + 2 * PAD,
      h = title.length * LINE[0] + sub.length * LINE[1] + 6;
    let best: Placed | null = null;
    for (const step of [0, 1, 2, 3, 4])
      for (const side of [m.side, m.side === 'up' ? 'down' : 'up'] as const)
        for (const shift of [0, -0.25, 0.25, -0.42, 0.42]) {
          if (best) break;
          const x = Math.max(0, Math.min(o.w - w, m.x - w / 2 + shift * w));
          if (m.x < x + 4 || m.x > x + w - 4) continue;
          const y =
            side === 'down'
              ? Math.max(line(x, x + w, true) + 7, o.y(m.x) + m.r + 3) + step * 30
              : Math.min(line(x, x + w, false) - 9, o.y(m.x) - m.r - 3) - h - step * 30;
          const b = { x, y, w, h };
          if (y < 0 || y + h > o.h) continue;
          const lead: [number, number] | null = !step
              ? null
              : side === 'down'
                ? [o.y(m.x) + m.r + 2, y]
                : [y + h, o.y(m.x) - m.r - 2],
            stick = lead && { x: m.x - 2, y: lead[0], w: 4, h: lead[1] - lead[0] };
          if (
            o.taken.some((t) => cross(b, t, 6) || (stick && cross(stick, t))) ||
            out.some(
              (t) =>
                cross(b, t, 4) ||
                (stick && cross(stick, t, 3)) ||
                (t.lead &&
                  cross(
                    b,
                    { x: marks.find((k) => k.id === t.id)!.x - 2, y: t.lead[0], w: 4, h: t.lead[1] - t.lead[0] },
                    3,
                  )),
            ) ||
            beads.some((t) => t.id !== m.id && (cross(b, t, 1) || (stick && cross(stick, t, 2))))
          )
            continue;
          best = { id: m.id, title, sub, lead, ...b };
        }
    if (best) out.push(best);
  }
  return out;
}
/** Stretches that run at the same time lie beside each other. At most three, more than that share the last. */
export function lanes(l: { at: number; to: number }[]): number[] {
  const end: number[] = [];
  return l.map((x) => {
    let i = end.findIndex((e) => e <= x.at + 0.0005);
    if (i < 0) i = Math.min(2, end.length);
    end[i] = Math.max(end[i] || 0, x.to);
    return i;
  });
}
