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

/** A name takes two lines at most; the whole of it is in the star's card. */
export const NAME_LINES = 2;

interface Drawn {
  id: string;
  n: string;
  w: number;
  h: number;
  head: number;
  stars: Placed[];
}
/** One constellation by itself, at most `most` stars wide. */
function draw(c: Con, most: number, sx: number): Drawn {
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
        h = Math.min(NAME_LINES, linesOf(s.n, nw, goal ? 9.4 : 7.4)) * (goal ? GOAL_LINE : LINE),
        x = col * sx + sx / 2 + wobble(s.id, 7),
        at = y + (col % 2 ? 22 : -22) + wobble(s.id + '~', 4);
      stars.push({ id: s.id, con: c.id, goal, x, y: at, name: { x: x - nw / 2, y: at + NAME_TOP, w: nw, h } });
      tall = Math.max(tall, h);
    });
    y += tall + NAME_TOP + 38;
  }
  return { id: c.id, n: c.n, w, h: y, head, stars };
}
/** Each constellation goes as high as it can, then as far left: columns form by themselves, and nothing overlaps. */
function pack(l: Drawn[], W: number) {
  const at: Box[] = [];
  for (const d of l) {
    let best = { x: EDGE, y: Infinity };
    for (const x of [EDGE, ...at.map((p) => p.x + p.w + GAP)].sort((a, b) => a - b)) {
      if (x + d.w > W - EDGE) continue;
      const y = Math.max(EDGE, ...at.filter((p) => x < p.x + p.w + GAP && p.x < x + d.w + GAP).map((p) => p.y + p.h + GAP));
      if (y < best.y) best = { x, y };
    }
    at.push({ ...best, w: d.w, h: d.h });
  }
  const right = Math.max(0, ...at.map((p) => p.x + p.w)),
    shift = (W - right - EDGE) / 2;
  return { at: at.map((p) => ({ ...p, x: p.x + shift })), h: Math.max(0, ...at.map((p) => p.y + p.h + EDGE)) };
}

/**
 * `width` and `height` are the room on the screen. Of the ways to set the constellations side by side, the one is taken
 * that can be seen whole at the largest size.
 */
export function sky(cons: Con[], width: number, height = 640): Sky {
  const sx = width < 560 ? 136 : 160,
    most = Math.max(2, Math.floor((width - 2 * EDGE) / sx));
  let best: { fit: number; W: number; drawn: Drawn[]; set: ReturnType<typeof pack> } | null = null;
  // on a phone the sky is as wide as the screen; on a wider one it may be drawn larger and seen smaller
  const wider = width < 560 ? [1] : [1, 1.1, 1.2, 1.3, 1.45, 1.6];
  for (let m = Math.min(most, 4); m >= 2; m--) {
    const drawn = cons.map((c) => draw(c, m, sx));
    for (const k of wider) {
      const W = Math.max(Math.round(width * k), ...drawn.map((d) => d.w + 2 * EDGE)),
        set = pack(drawn, W),
        fit = Math.min(1, width / W, width < 560 ? 1 : height / Math.max(1, set.h));
      if (!best || fit > best.fit + 0.001) best = { fit, W, drawn, set };
    }
  }
  const { W, drawn, set } = best!,
    patches: Patch[] = [],
    stars: Placed[] = [];
  drawn.forEach((d, i) => {
    const { x, y } = set.at[i];
    patches.push({ id: d.id, n: d.n, x, y, w: d.w, h: d.h, head: d.head });
    for (const s of d.stars) stars.push({ ...s, x: s.x + x, y: s.y + y, name: { ...s.name, x: s.name.x + x, y: s.name.y + y } }); // prettier-ignore
  });
  const there = new Set(stars.map((s) => s.id)),
    lines = cons.flatMap((c) =>
      [...c.stars, ...(c.goal ? [c.goal] : [])].flatMap((s) =>
        s.needs.filter((a) => a !== s.id && there.has(a)).map((a) => ({ a, b: s.id })),
      ),
    );
  return { w: W, h: set.h, patches, stars, lines };
}
