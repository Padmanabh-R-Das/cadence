// Where everything on the star map stands. The road is drawn as a metro map: time and order run left to right, every
// line of steps has its own lane, lanes branch from one another and merge again where steps lead to the same thing.
// Only positions are worked out here. Names never overlap by construction: one station to a cell, lines run in the
// channel at a cell's right edge and in the band above its dot, where no name stands.
import type { Star } from './stars';

export interface Road {
  id: string;
  n: string;
  goal?: Star;
  stars: Star[];
  seed?: boolean;
}
/** A path from the catalog that is not on the road yet, offered as a side track of one station. */
export interface Side {
  road: string;
  after: string;
  id: string;
  n: string;
}
export type EdgeKind = 'start' | 'line' | 'merge' | 'shared' | 'side';
export interface Station {
  id: string;
  k: 'star' | 'goal' | 'side';
  n: string;
  road: string;
  col: number;
  row: number;
  /** the middle of its dot */
  x: number;
  y: number;
  /** where its name stands */
  box: { x: number; y: number; w: number; h: number };
}
export interface Edge {
  a: string;
  b: string;
  kind: EdgeKind;
  road: number;
  pts: [number, number][];
}
export interface Head {
  id: string;
  n: string;
  y: number;
  h: number;
}
export interface Metro {
  w: number;
  h: number;
  stations: Station[];
  edges: Edge[];
  heads: Head[];
  /** the line that every road leaves from: where the student stands today */
  trunk: { x: number; y0: number; y1: number };
}
export interface Sizes {
  /** one column */
  cw: number;
  /** the width a road's name may take */
  head: number;
}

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

const TRUNK = 14,
  LEFT = 28,
  DOT = 20;
export const LINE_H = 16;

export function metro(roads: Road[], sides: Side[], shared: [string, string][], size: Sizes): Metro {
  const all = new Map<string, Star>(),
    roadOf = new Map<string, number>();
  roads.forEach((r, i) => {
    for (const s of [...r.stars, ...(r.goal ? [r.goal] : [])]) {
      all.set(s.id, s);
      roadOf.set(s.id, i);
    }
  });
  const needs = (s: Star) => s.needs.filter((x) => all.has(x) && x !== s.id);
  // how far from today: one more than the furthest thing it waits for
  const depth = new Map<string, number>();
  const deep = (id: string, seen = new Set<string>()): number => {
    const had = depth.get(id);
    if (had) return had;
    if (seen.has(id)) return 1;
    seen.add(id);
    const s = all.get(id)!;
    let d = 1 + Math.max(0, ...needs(s).map((x) => deep(x, seen)));
    // a goal is the end of its road
    if (s.k === 'goal') d = Math.max(d, 1 + Math.max(0, ...roads[roadOf.get(id)!].stars.map((x) => deep(x.id, seen))));
    depth.set(id, d);
    return d;
  };
  for (const id of all.keys()) deep(id);

  const cell = new Map<string, { col: number; row: number; road: number }>(),
    parent = new Map<string, string>(),
    tops: { first: number; last: number }[] = [],
    roots: string[] = [],
    by = (a: Star, b: Star) => (a.by || '9').localeCompare(b.by || '9') || a.id.localeCompare(b.id);
  let row = 0,
    cols = 1;
  roads.forEach((r, i) => {
    const mine = new Set(r.stars.map((s) => s.id)),
      kids = new Map<string, Star[]>(),
      first = row,
      heads: Star[] = [];
    // each step hangs on the one thing it waits for that is furthest on; everything else it waits for merges into it
    for (const s of r.stars) {
      const p = needs(s)
        .filter((x) => mine.has(x))
        .sort((a, b) => depth.get(b)! - depth.get(a)! || a.localeCompare(b))[0];
      if (p && depth.get(p)! < depth.get(s.id)!) {
        parent.set(s.id, p);
        kids.set(p, [...(kids.get(p) || []), s]);
      } else heads.push(s);
    }
    const weight = (s: Star): number => 1 + Math.max(0, ...(kids.get(s.id) || []).map(weight));
    const put = (s: Star, at: number) => {
      cell.set(s.id, { col: depth.get(s.id)!, row: at, road: i });
      cols = Math.max(cols, depth.get(s.id)!);
      const next = [...(kids.get(s.id) || [])].sort((a, b) => weight(b) - weight(a) || by(a, b));
      next.forEach((k, j) => put(k, j ? ++row : at));
      // the side tracks of a station branch off below it
      for (const side of sides.filter((x) => x.road === r.id && x.after === s.id)) {
        const col = depth.get(s.id)! + 1;
        cell.set(side.id, { col, row: ++row, road: i });
        parent.set(side.id, s.id);
        cols = Math.max(cols, col);
      }
    };
    heads.sort((a, b) => weight(b) - weight(a) || by(a, b));
    heads.forEach((s, j) => {
      if (j) row++;
      put(s, row);
      if (!needs(s).length) roots.push(s.id);
    });
    if (r.goal) {
      cell.set(r.goal.id, { col: depth.get(r.goal.id)!, row: first, road: i });
      cols = Math.max(cols, depth.get(r.goal.id)!);
      if (!r.stars.length) roots.push(r.goal.id);
    }
    tops.push({ first, last: row });
    row++;
  });

  // a side track is written with a plus before it
  const name = (id: string) => all.get(id)?.n ?? '+ ' + sides.find((x) => x.id === id)!.n,
    wide = size.cw - 22,
    tall: number[] = Array(row).fill(0);
  for (const [id, c] of cell) {
    const goal = all.get(id)?.k === 'goal';
    tall[c.row] = Math.max(tall[c.row], linesOf(name(id), wide, goal ? 8 : 7) * LINE_H + 16);
  }
  // rows from the top down, each road under its own name
  const rowY: number[] = [],
    heads: Head[] = [];
  let y = 0;
  roads.forEach((r, i) => {
    const h = linesOf(r.n, size.head - 96, 8) * 20 + 32;
    heads.push({ id: r.id, n: r.n, y, h });
    y += h;
    for (let k = tops[i].first; k <= tops[i].last; k++) {
      rowY[k] = y;
      y += DOT + 16 + (tall[k] || LINE_H + 16) + 6;
    }
    y += 8;
  });

  const X = (col: number) => LEFT + (col - 1) * size.cw + 11,
    Y = (r: number) => rowY[r] + DOT,
    gx = (col: number) => (col ? LEFT + col * size.cw - 8 : TRUNK),
    band = (r: number) => rowY[r] + 4;
  const stations: Station[] = [...cell].map(([id, c]) => {
    const star = all.get(id),
      h = linesOf(name(id), wide, star?.k === 'goal' ? 8 : 7) * LINE_H + 16;
    return {
      id,
      k: !star ? 'side' : star.k === 'goal' ? 'goal' : 'star',
      n: name(id),
      road: roads[c.road].id,
      col: c.col,
      row: c.row,
      x: X(c.col),
      y: Y(c.row),
      box: { x: X(c.col) - 11, y: Y(c.row) + 14, w: wide, h },
    };
  });
  const clear = (a: { col: number; row: number }, col: number) =>
    ![...cell.values()].some((c) => c.row === a.row && c.col > a.col && c.col < col);
  const edges: Edge[] = [];
  const edge = (a: string, b: string, kind: EdgeKind) => {
    const p = cell.get(a)!,
      q = cell.get(b)!,
      A: [number, number] = [X(p.col), Y(p.row)],
      B: [number, number] = [X(q.col), Y(q.row)];
    let pts: [number, number][];
    if (p.row === q.row && q.col > p.col && clear(p, q.col)) pts = [A, B];
    else if (kind === 'line' || kind === 'side') pts = [A, [gx(p.col), A[1]], [gx(p.col), B[1]], B];
    else if (q.col > p.col && clear(p, q.col)) pts = [A, [gx(q.col - 1), A[1]], [gx(q.col - 1), B[1]], B];
    else
      pts = [
        A,
        [gx(p.col), A[1]],
        [gx(p.col), band(q.row)],
        [gx(q.col - 1), band(q.row)],
        [gx(q.col - 1), B[1]],
        B,
      ];
    edges.push({ a, b, kind, road: q.road, pts });
  };
  for (const id of roots) {
    const c = cell.get(id)!;
    edges.push({
      a: '',
      b: id,
      kind: 'start',
      road: c.road,
      pts: [
        [TRUNK, Y(c.row)],
        [X(c.col), Y(c.row)],
      ],
    });
  }
  for (const [b, a] of parent) edge(a, b, all.has(b) ? 'line' : 'side');
  for (const s of all.values()) for (const a of needs(s)) if (parent.get(s.id) !== a) edge(a, s.id, 'merge');
  for (const [a, b] of shared) if (cell.has(a) && cell.has(b)) edge(a, b, 'shared');
  const starts = edges.filter((e) => e.kind === 'start').map((e) => e.pts[0][1]);
  return {
    w: LEFT + cols * size.cw,
    h: y,
    stations,
    edges,
    heads,
    trunk: { x: TRUNK, y0: 6, y1: starts.length ? Math.max(...starts) : 6 },
  };
}
/** A path with rounded corners. */
export function pathOf(pts: [number, number][], r = 10): string {
  const p = pts.filter((q, i) => !i || q[0] !== pts[i - 1][0] || q[1] !== pts[i - 1][1]);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [x0, y0] = p[i - 1],
      [x, y] = p[i],
      [x1, y1] = p[i + 1],
      a = Math.min(r, Math.hypot(x - x0, y - y0) / 2),
      b = Math.min(r, Math.hypot(x1 - x, y1 - y) / 2);
    d += `L${x - Math.sign(x - x0) * a} ${y - Math.sign(y - y0) * a}Q${x} ${y} ${x + Math.sign(x1 - x) * b} ${y + Math.sign(y1 - y) * b}`;
  }
  const z = p[p.length - 1];
  return p.length > 1 ? `${d}L${z[0]} ${z[1]}` : d;
}
