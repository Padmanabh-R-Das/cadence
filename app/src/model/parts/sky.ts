// The star map of the Roadmap: every road is a constellation in its own patch of sky. Its stars stand in the order of what
// has to come first, wound left to right and back again, and end at the goal. Only positions are worked out here, and the
// same roads always give the same sky. Patches never overlap, and no name covers another: every star has a column of its
// own width, and a row is as tall as its longest name.

/** How many lines a name takes in a width, at about `ch` pixels a letter. A long word is broken rather than cut. */
export function linesOf(text: string, width: number, ch = 7): number {
  const max = Math.max(4, Math.floor(width / ch));
  let lines = 1,
    at = 0;
  for (let w of text.split(/\s+/).filter(Boolean)) {
    if (at && at + 1 + w.length <= max) {
      at += 1 + w.length;
      continue;
    }
    if (at) lines++;
    while (w.length > max) {
      lines++;
      w = w.slice(max);
    }
    at = w.length;
  }
  return lines;
}

export interface SkyStar {
  id: string;
  n: string;
  by: string | null;
  needs: string[];
}
export interface Con {
  id: string;
  n: string;
  stars: SkyStar[];
  goal?: SkyStar;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Placed {
  id: string;
  con: string;
  goal: boolean;
  /** the middle of the star */
  x: number;
  y: number;
  /** where its name stands */
  name: Box;
}
export interface Patch extends Box {
  id: string;
  n: string;
  /** the height of the constellation's own name, at the top of the patch */
  head: number;
}
export interface Sky {
  w: number;
  h: number;
  patches: Patch[];
  stars: Placed[];
  /** from what comes first to what it opens */
  lines: { a: string; b: string }[];
}

/** From the middle of a star down to its name, and the height of one line of a name. */
export const NAME_TOP = 16,
  LINE = 17,
  GOAL_LINE = 19;
const GAP = 20,
  EDGE = 8;

/** A small number from a name, the same every time: the stars of a constellation don't stand on a ruled grid. */
const wobble = (id: string, by: number) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % (2 * by + 1)) - by;
};

/** The stars in an order in which nothing stands before what it waits for, and a chain stays together. */
export function inOrder(l: SkyStar[]): SkyStar[] {
  const by = new Map(l.map((s) => [s.id, s])),
    left = new Map(l.map((s) => [s.id, s.needs.filter((x) => by.has(x) && x !== s.id).length])),
    opens = new Map<string, SkyStar[]>(),
    later = (a: SkyStar, b: SkyStar) => (b.by || '9').localeCompare(a.by || '9') || b.id.localeCompare(a.id);
  for (const s of l) for (const x of s.needs) opens.set(x, [...(opens.get(x) || []), s]);
  // the top of the pile goes next, so what a star has just opened follows it
  const pile = l.filter((s) => !left.get(s.id)).sort(later),
    out: SkyStar[] = [];
  while (pile.length) {
    const s = pile.pop()!;
    out.push(s);
    for (const x of [...(opens.get(s.id) || [])].sort(later)) {
      left.set(x.id, left.get(x.id)! - 1);
      if (!left.get(x.id)) pile.push(x);
    }
  }
  // a circle, which should not happen: nothing is lost
  return out.length < l.length ? [...out, ...l.filter((s) => !out.includes(s))] : out;
}

/** `width` is the room on the screen. */
export function sky(cons: Con[], width: number): Sky {
  const sx = width < 560 ? 136 : 164,
    most = Math.max(2, Math.floor((width - 2 * EDGE) / sx));
  const drawn = cons.map((c) => {
    const order = [...inOrder(c.stars), ...(c.goal ? [c.goal] : [])],
      cols = Math.max(1, Math.min(most, Math.ceil(Math.sqrt(order.length * 1.7)))),
      w = cols * sx,
      head = linesOf(c.n, w - 16, 8.4) * 20 + 30,
      stars: Placed[] = [];
    let y = head + 46;
    for (let r = 0; r * cols < order.length; r++) {
      let tall = 0;
      order.slice(r * cols, (r + 1) * cols).forEach((s, i) => {
        const col = r % 2 ? cols - 1 - i : i,
          goal = s === c.goal,
          nw = sx - 24,
          h = linesOf(s.n, nw, goal ? 9.4 : 7.4) * (goal ? GOAL_LINE : LINE),
          x = col * sx + sx / 2 + wobble(s.id, 7),
          at = y + (col % 2 ? 22 : -22) + wobble(s.id + '~', 4);
        stars.push({ id: s.id, con: c.id, goal, x, y: at, name: { x: x - nw / 2, y: at + NAME_TOP, w: nw, h } });
        tall = Math.max(tall, h);
      });
      y += tall + NAME_TOP + 38;
    }
    return { id: c.id, n: c.n, w, h: y, head, stars };
  });
  // patches side by side while they fit, each row of them in the middle
  const W = Math.max(width, ...drawn.map((d) => d.w + 2 * EDGE)),
    rows: (typeof drawn)[] = [];
  let used = 0;
  for (const d of drawn) {
    if (!rows.length || used + GAP + d.w > W - 2 * EDGE) {
      rows.push([d]);
      used = d.w;
    } else {
      rows[rows.length - 1].push(d);
      used += GAP + d.w;
    }
  }
  const patches: Patch[] = [],
    stars: Placed[] = [];
  let y = EDGE;
  for (const [i, row] of rows.entries()) {
    // not in a straight column: each row leans a little to one side, as far as there is room
    const free = W - row.reduce((n, d) => n + d.w, 0) - GAP * (row.length - 1);
    let x = free / 2 + (i % 2 ? 1 : -1) * Math.max(0, Math.min(100, free / 2 - EDGE));
    for (const d of row) {
      patches.push({ id: d.id, n: d.n, x, y, w: d.w, h: d.h, head: d.head });
      for (const s of d.stars) stars.push({ ...s, x: s.x + x, y: s.y + y, name: { ...s.name, x: s.name.x + x, y: s.name.y + y } }); // prettier-ignore
      x += d.w + GAP;
    }
    y += Math.max(...row.map((d) => d.h)) + GAP;
  }
  const there = new Set(stars.map((s) => s.id)),
    lines = cons.flatMap((c) =>
      [...c.stars, ...(c.goal ? [c.goal] : [])].flatMap((s) =>
        s.needs.filter((a) => a !== s.id && there.has(a)).map((a) => ({ a, b: s.id })),
      ),
    );
  return { w: W, h: rows.length ? y - GAP + EDGE : 0, patches, stars, lines };
}
