// The mistake notebook: what quizzes showed about topics, what the code check saw in files, and the student's own lines.
// What repeats stands first. What was put right is kept, folded away at the end.

import { gap } from '../dates';
import { hash, nameKey } from '../quiz';
import type { Mistake } from '../show';
import type { World } from '../types';
import { wordsOf } from './codecheck';
import { act, byText, count, nothing, words, type Act } from './shared';
import { SLIPS } from './slips';
import type { Repo, Wrong } from './types';

export interface Note {
  id: string;
  from: 'topic' | 'code' | 'own';
  n: string;
  /** the days it was seen, the latest first */
  days: string[];
  times: number;
  repeats: boolean;
  /** the day it was put right for good */
  retired: string | null;
  /** where it happened, in plain words */
  where: string;
  /** one line on how close it is to being put right */
  next: string;
  /** code: a question that lets the student find it, and the fix that is shown after it */
  ask?: string;
  bad?: string;
  good?: string;
  /** a small exercise: its text, its minutes, its subject */
  task: string;
  s?: string | null;
  /** the student's own lines that belong to this note */
  own?: string[];
}
/** A mistake in code counts as put right when newer code was read for a month without it. */
const QUIET = 30;

export function codeNotes(repo: Repo | null): Note[] {
  const by = new Map<string, { files: string[]; days: Set<string> }>();
  for (const x of repo?.ms || []) {
    const [id, d, ...rest] = x.split('|');
    if (!SLIPS[id]) continue;
    const g = by.get(id) || { files: [], days: new Set() };
    if (!g.files.includes(rest.join('|'))) g.files.push(rest.join('|'));
    g.days.add(d);
    by.set(id, g);
  }
  return [...by].map(([id, g]): Note => {
    const x = SLIPS[id],
      days = [...g.days].sort().reverse(),
      gone = !!repo?.at && gap(days[0], repo.at) >= QUIET,
      names = g.files.map((f) => f.split('/').pop()!);
    return {
      id: 'code-' + id,
      from: 'code',
      n: x.n,
      days,
      times: g.files.length,
      repeats: !gone && g.files.length > 1,
      retired: gone ? repo!.at! : null,
      where:
        names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2}\u00a0more` : names.join(' and '),
      next: 'It leaves this page after a month of new code without it.',
      ask: x.ask,
      bad: x.bad,
      good: x.good,
      task: x.task,
    };
  });
}
export function topicNotes(l: Mistake[], w: World): Note[] {
  return l.map((x) => {
    const names = x.tops.map((id) => w.tops.find((t) => t.id === id)?.n || '').filter(Boolean);
    return {
      id: 'topic-' + hash(x.key).toString(36),
      from: 'topic',
      n: x.n,
      days: [...x.days].reverse(),
      times: x.times,
      repeats: x.repeats,
      retired: x.retired,
      where:
        names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2}\u00a0more` : names.join(' and '),
      next: x.ok
        ? 'Right once since then. One more time on another day puts it right for good.'
        : 'Two right answers on different days put it right for good.',
      task: `${names[0] ? names[0] + ': write' : 'Write'} in one line why it went wrong, then solve two questions of this kind with the notes closed.`,
      s: x.s,
    };
  });
}
const SMALL = new Set(
  'a an and as at by did do for forgot from i in instead into is it its my not of on or so that the then this to was when with wrong'.split(
    ' ',
  ),
);
const core = (x: string) =>
  new Set(
    wordsOf(x)
      .filter((w) => !SMALL.has(w))
      .map((w) => (w.length > 3 ? w.replace(/(ing|ed|es|s)$/, '') : w)),
  );
/** Do two lines speak of the same mistake? Half of their telling words are the same. */
const alike = (a: Set<string>, b: Set<string>) => {
  const both = [...a].filter((x) => b.has(x)).length;
  return both > 0 && both / Math.min(a.size, b.size) >= 0.6 && both / Math.max(a.size, b.size) >= 0.4;
};
/** The student's own lines, with similar ones grouped, so that nobody has to choose a kind from a menu. */
export function ownNotes(l: Wrong[]): Note[] {
  const groups: { core: Set<string>; l: Wrong[] }[] = [];
  for (const x of l) {
    const c = core(x.n),
      // what was put right is over: the same mistake later begins a new line
      g = groups.find((y) => !y.l[0].ok === !x.ok && (nameKey(y.l[0].n) === nameKey(x.n) || alike(y.core, c)));
    if (g) g.l.push(x);
    else groups.push({ core: c, l: [x] });
  }
  return groups.map(({ l: g }): Note => {
    const last = g[g.length - 1],
      names = [...new Set(g.map((x) => x.pn || '').filter(Boolean))];
    return {
      id: 'own-' + g[0].id,
      from: 'own',
      n: last.n,
      days: [...new Set(g.map((x) => x.d))].sort().reverse(),
      times: g.length,
      repeats: !last.ok && g.length > 1,
      retired: last.ok || null,
      where:
        names.length > 2 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2}\u00a0more` : names.join(' and '),
      next: 'Your own line. Say so when it is put right.',
      task: names[0]
        ? `Solve ${names[names.length - 1]} again from a blank file, and watch for this one thing.`
        : 'Write five lines of code in which this could go wrong, and get each one right.',
      own: g.map((x) => x.id),
    };
  });
}
/** All of it in one order: repeating ones first, then the latest, and what was put right at the end. */
export const allNotes = (...l: Note[][]): Note[] =>
  l
    .flat()
    .sort(
      (a, b) =>
        Number(!!a.retired) - Number(!!b.retired) ||
        Number(b.repeats) - Number(a.repeats) ||
        byText(b.days[0] || '', a.days[0] || '') ||
        b.times - a.times ||
        byText(a.id, b.id),
    );

/** One line about what went wrong, with or without a problem. */
export function writeWrong(id: string, n: string, today: string, x?: { key: string; n: string }): Act {
  const t = words(n);
  return t
    ? act(
        [{ b: 'tasks', id, f: { k: 'wrong', n: t, d: today, p: x?.key || null, pn: x?.n || null, ok: null } }],
        'Kept in the notebook',
      )
    : nothing;
}
export const putRight = (x: Note, today: string): Act =>
  x.own?.length
    ? act(
        x.own.map((id) => ({ b: 'tasks', id, f: { ok: today } })),
        `Put right: ${x.n}`,
      )
    : nothing;
export const backAgain = (x: Note): Act =>
  x.own?.length
    ? act(
        x.own.map((id) => ({ b: 'tasks', id, f: { ok: null } })),
        `Back in the notebook: ${x.n}`,
      )
    : nothing;
const taskId = (x: Note) => (x.from === 'code' ? 'slip-' + x.id.slice(5) : 'slip-' + x.id);
/** Is its exercise already waiting in the plan? */
export const planned = (x: Note, w: World) => w.tasks.some((t) => t.id === taskId(x) && !t.d);
/** Adds a quarter of an hour for this one mistake to today. */
export const practise = (x: Note, w: World, today: string): Act =>
  planned(x, w)
    ? nothing
    : act(
        [
          {
            b: 'tasks',
            id: taskId(x),
            f: {
              k: 'task',
              n: words(`Fix a habit: ${x.n}`),
              m: 15,
              s: x.s || null,
              x: null,
              d: null,
              pd: today,
              note: x.task,
              del: null,
            },
          },
        ],
        `15\u00a0minutes added to today: ${x.n}`,
      );
/** "Seen 3 times, last on 9 December" is written by the screen; this is the count in words. */
export const seenTimes = (x: Note) =>
  x.times === 1 ? 'Seen once' : x.times === 2 ? 'Seen twice' : `Seen ${count(x.times, 'time')}`;
