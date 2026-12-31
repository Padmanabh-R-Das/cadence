// Work that comes in order: a task that needs another first (said by the student or their AI, as `nd`), and tasks of one
// series ("C++ Basics…", then "C++ STL…") where the one that says basics or an introduction comes first.
import type { Task } from './types';

const FIRST = /\b(basics?|intro(duction)?|fundamentals?|getting started|first steps|part 1|beginners?)\b/i;
/** The series a task belongs to: its first word, as written ("C++", "DSA", "GSoC"). */
export const stemOf = (n: string) => (n.trim().match(/^[^\s:,–-]+/)?.[0] || '').toLowerCase();

/** For each task not done: the ids of the tasks that must come before it. */
export function needsOf(tasks: Task[]): Map<string, Set<string>> {
  const open = tasks.filter((t) => !t.d),
    ids = new Set(open.map((t) => t.id)),
    out = new Map<string, Set<string>>();
  const add = (t: string, before: string) => {
    if (t === before || !ids.has(before)) return;
    (out.get(t) || out.set(t, new Set()).get(t)!).add(before);
  };
  for (const t of open) for (const id of (t.nd as string[] | null | undefined) || []) add(t.id, id);
  for (const t of open) {
    if (FIRST.test(t.n)) continue;
    const s = stemOf(t.n);
    if (s.length < 2) continue;
    for (const o of open) if (o.id !== t.id && FIRST.test(o.n) && stemOf(o.n) === s && !(o.nd || []).includes(t.id)) add(t.id, o.id);
  }
  return out;
}
