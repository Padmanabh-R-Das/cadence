// The star map of the Roadmap: every goal, milestone and step is a star, and a line says what has to come first.
// The student may say it for each star ("pq"). Without that it is read from what is there: a ladder goes step by step, the same number
// grows from one milestone to the next, and a goal waits for the last star of each line that leads to it.

import type { GoalView, LadderView, MileView } from './roadmap';
import type { Parts } from './types';

export type Lit = 'done' | 'next' | 'later' | 'missed';
export interface Star {
  id: string;
  k: 'goal' | 'mile' | 'rung' | 'exam';
  n: string;
  by: string | null;
  is: Lit;
  /** 0 to 1 */
  part: number;
  /** the day it was reached, when that is known: the pace of a goal is counted from these */
  on?: string | null;
  /** the line it belongs to, and the name of that line */
  line: string;
  /** the branch it grows on: a goal, a ladder, or "" for a step without either */
  g: string;
  /** what has to come first */
  needs: string[];
  /** the student said it, it was not worked out */
  own: boolean;
  /** an idea that is not on the road yet */
  seed?: boolean;
  /** its area on the star map, when the student or their AI set it */
  area?: string | null;
}
/** The word that tells which line a step is on ("USACO Bronze", "USACO Silver"). Small words say nothing, so such a step stands alone. */
const SMALL = /^(a|an|the|my|one|two|three|five|half|first|last|next|all|every|each|this|in|to|after|before|with)$/;
const first = (n: string) => {
  const w = n.toLowerCase().match(/[a-z₹][a-z0-9₹+]*/)?.[0] || n;
  return SMALL.test(w) ? n : w;
};
export function starsOf(goals: GoalView[], miles: MileView[], ladders: LadderView[], parts: Parts): Star[] {
  const out = new Map<string, Star>(),
    said = new Map<string, string[]>();
  for (const x of [...parts.miles, ...parts.rungs, ...parts.goals]) if (Array.isArray(x.pq)) said.set(x.id, x.pq);
  const live = miles.filter((m) => m.state !== 'parked'),
    date = (a: { by: string | null; id: string }, b: { by: string | null; id: string }) =>
      (a.by || '9').localeCompare(b.by || '9') || a.id.localeCompare(b.id);
  const refs = new Map(parts.miles.map((m) => [m.id, m.ref || ''])),
    heads = new Map<string, number>();
  for (const m of live) if (m.src === 'yes') heads.set(first(m.n), (heads.get(first(m.n)) || 0) + 1);
  const stage = (m: MileView) => parts.phases.find((p) => m.id.startsWith(p.id + '-'))?.id;
  const lineOf = (m: MileView) =>
    stage(m)
      ? 'stage:' + stage(m)
      : m.src === 'yes' || said.has(m.id)
        ? !said.has(m.id) && heads.get(first(m.n))! > 1
          ? 'yes:' + first(m.n)
          : 'one:' + m.id
        : m.src === 'typed' && !refs.get(m.id)
          ? 'typed:' + first(m.n)
          : `${m.src}:${refs.get(m.id) || m.unit}`;
  const last = new Map<string, string>(); // the last star of each line, for the goal it leads to
  const road = new Map<string, string>(); // the steps of a ready road follow each other from stage to stage
  for (const m of [...live].sort(date)) {
    const line = `${m.goal || ''}|${lineOf(m)}`,
      before = stage(m) ? road.get(m.goal || '') : last.get(line);
    if (stage(m)) {
      for (const [k] of last) if (k.startsWith(`${m.goal || ''}|stage:`)) last.delete(k);
      road.set(m.goal || '', m.id);
    }
    out.set(m.id, { id: m.id, k: 'mile', n: m.n, by: m.by, is: m.state === 'done' ? 'done' : m.state === 'missed' ? 'missed' : 'later', part: m.state === 'done' ? 1 : m.part || 0, on: m.on, line, g: m.goal || '', needs: before ? [before] : [], own: false }); // prettier-ignore
    last.set(line, m.id);
  }
  // a step of a ladder that is also a milestone ("USACO Bronze", "USACO Bronze done") is one star, and joins the two lines
  const same = new Map<string, string>(),
    plain = (n: string) =>
      n
        .toLowerCase()
        .replace(/[^a-z0-9₹ ]/g, '')
        .trim();
  for (const l of ladders)
    for (const r of l.rungs) {
      const m = live.find((x) => x.src === 'yes' && plain(r.n).length > 5 && plain(x.n).startsWith(plain(r.n)));
      if (m) same.set(r.id, m.id);
    }
  const real = (id: string) => same.get(id) || id;
  for (const l of ladders)
    l.rungs.forEach((r, i) => {
      const before = i ? real(l.rungs[i - 1].id) : '',
        twin = out.get(same.get(r.id) || '');
      if (twin) {
        if (before && !twin.needs.includes(before)) twin.needs.push(before);
        return;
      }
      out.set(r.id, { id: r.id, k: 'rung', n: r.n, by: r.by, is: r.is === 'done' ? 'done' : 'later', part: r.is === 'done' ? 1 : 0, on: r.d, line: 'ladder|' + l.id, g: l.id, needs: before ? [before] : [], own: false });
    }); // prettier-ignore
  for (const g of goals)
    out.set(g.id, { id: g.id, k: 'goal', n: g.n, by: g.by, is: g.reached ? 'done' : 'later', part: g.reached ? 1 : g.part || 0, line: 'goal|' + g.id, g: g.id, needs: [...last].filter(([k]) => k.startsWith(g.id + '|')).map(([, v]) => v), own: false }); // prettier-ignore
  for (const s of out.values()) {
    const own = said.get(s.id);
    if (own) {
      s.needs = own.map(real).filter((x) => out.has(x) && x !== s.id);
      s.own = true;
    }
  }
  // a goal names only what stands right before it, not the steps that those have behind them
  for (const s of out.values())
    if (s.k === 'goal' && !s.own)
      s.needs = s.needs.filter((x) => !s.needs.some((y) => y !== x && behind(out, y).has(x)));
  // what the student said may go in a circle after a later change: the line that closes it is left out
  for (const s of out.values()) s.needs = s.needs.filter((x) => !behind(out, x).has(s.id));
  for (const s of out.values()) if (s.is === 'later' && s.needs.every((x) => out.get(x)!.is === 'done')) s.is = 'next';
  // the area the student or their AI set for a star
  for (const x of [...parts.miles, ...parts.rungs, ...parts.goals]) if (x.area && out.has(real(x.id))) out.get(real(x.id))!.area = x.area;
  return [...out.values()];
}
/** Everything that comes before a star, however far back. */
export function behind(all: Map<string, Star> | Star[], id: string): Set<string> {
  const m = Array.isArray(all) ? new Map(all.map((x) => [x.id, x])) : all,
    seen = new Set<string>(),
    todo = [id];
  while (todo.length) for (const x of m.get(todo.pop()!)?.needs || []) if (!seen.has(x)) (seen.add(x), todo.push(x));
  return seen;
}
/** Everything that waits for a star, however far on. */
export function ahead(all: Star[], id: string): Set<string> {
  const seen = new Set<string>(),
    todo = [id];
  while (todo.length) {
    const at = todo.pop()!;
    for (const x of all) if (x.needs.includes(at) && !seen.has(x.id)) (seen.add(x.id), todo.push(x.id));
  }
  return seen;
}

// ── the tree ─────────────────────────────────────────────────────────────
/** One dot of the tree: the middle, a branch, a line of steps, or a star. */
export interface Dot {
  id: string;
  k: 'root' | 'branch' | 'line' | 'star';
  n: string;
  up: string;
  /** the number of its colour */
  c: number;
  star?: Star;
  seed?: boolean;
  /** from the middle: how far (0 to 1, the leaves stand on 1), and in which direction */
  r: number;
  a: number;
}
export interface Branch {
  id: string;
  n: string;
  star?: Star;
  seed?: boolean;
  lines: { id: string; n: string; l: Star[] }[];
  all: Star[];
}
/** The stars sorted onto their branches. "name" gives a line of steps its words. */
export function branches(stars: Star[], heads: { id: string; n: string; seed?: boolean }[], name: (line: string, l: Star[]) => string): Branch[] {
  const out: Branch[] = [];
  for (const h of heads) {
    const all = stars.filter((x) => x.g === h.id && x.k !== 'goal'),
      star = stars.find((x) => x.k === 'goal' && x.id === h.id);
    if (!all.length && !star) continue;
    const m = new Map<string, Star[]>();
    for (const x of all) m.set(x.line, [...(m.get(x.line) || []), x]);
    // single steps stand together after the long lines
    const long = [...m].filter(([, l]) => l.length > 1),
      one = [...m].filter(([, l]) => l.length === 1).flatMap(([, l]) => l),
      sort = (l: Star[]) => l.sort((a, b) => (a.by || '9').localeCompare(b.by || '9'));
    const lines = long.map(([id, l]) => ({ id: h.id + '/' + id, n: name(id, l), l: l[0].k === 'rung' ? l : sort(l) }));
    if (one.length) lines.push({ id: h.id + '/one', n: '', l: sort(one) });
    out.push({ id: h.id, n: h.n, star, seed: h.seed, lines, all });
  }
  return out;
} // prettier-ignore
/**
 * The tree as it is drawn: the middle, the goals around it, their lines, and the steps on the outer ring, where their names have room.
 * Every branch keeps at least four places, so that a small one does not crowd its neighbour.
 */
export function tree(l: Branch[], one = false): Dot[] {
  const out: Dot[] = [{ id: 'root', k: 'root', n: '', up: '', c: 0, r: 0, a: 0 }],
    slots: (string | null)[] = [];
  // the small goals stand between the large ones, so that no two of them crowd each other
  const few = (b: Branch) => b.all.length < 3,
    large = l.filter((b) => !few(b)),
    small = l.filter(few),
    round = l.length < 4 ? l : [...Array(Math.max(large.length, small.length)).keys()].flatMap((i) => [large[i], small[i]].filter(Boolean));
  round.forEach((b, i) => {
    if (i && !one) slots.push(null);
    const leaves = b.lines.flatMap((x) => x.l.map((y) => y.id)),
      pad = Math.max(0, 4 - leaves.length);
    for (let j = 0; j < pad >> 1; j++) slots.push(null);
    if (one) b.lines.forEach((x, j) => (j && slots.push(null), slots.push(...x.l.map((y) => y.id))));
    else slots.push(...leaves);
    for (let j = pad >> 1; j < pad; j++) slots.push(j === pad >> 1 && !leaves.length ? '+' + b.id : null);
  });
  const step = (2 * Math.PI) / Math.max(1, slots.length),
    at = new Map<string, number>();
  slots.forEach((id, i) => id && at.set(id, -Math.PI / 2 + (i + 0.5) * step));
  const mid = (ids: string[]) => (at.get(ids[0])! + at.get(ids[ids.length - 1])!) / 2;
  l.forEach((b, i) => {
    const ids = b.lines.flatMap((x) => x.l.map((y) => y.id)),
      split = b.lines.length > 1 || one,
      // a goal with little around it stands further out, so that the names in the middle have room
      far = ids.length < 3 ? 0.7 : 0.52;
    if (!one) out.push({ id: b.id, k: 'branch', n: b.n, up: 'root', c: i, star: b.star, seed: b.seed, r: far, a: ids.length ? mid(ids) : at.get('+' + b.id)! });
    for (const [j, x] of b.lines.entries()) {
      const c = one ? j : i,
        own = split && !!x.n;
      if (own) out.push({ id: x.id, k: 'line', n: x.n, up: one ? 'root' : b.id, c, seed: b.seed, r: one ? 0.5 : 0.77, a: mid(x.l.map((y) => y.id)) });
      for (const y of x.l) out.push({ id: y.id, k: 'star', n: y.n, up: own ? x.id : one ? 'root' : b.id, c, star: y, seed: b.seed, r: 1, a: at.get(y.id)! });
    }
  });
  return out;
} // prettier-ignore
