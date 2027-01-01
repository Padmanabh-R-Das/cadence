// What a student keeps beside the plan itself: practice tracks, long goals, doubts, notes, and a record of what changed.
// Everything is a flat item like the rest, so sync needs nothing new. Where each kind lives:
//   setup: track, goal, mile, phase, ladder, rung, repo      tasks: doubt, thought, you, wrong      log-YYYY-MM: line, chg

import { isDate } from '../dates';
import type { Buckets, Item } from '../types';

/** What the student chose for one practice track. Without this row a track is off (A2Z follows the old switch). */
export interface TrackSet extends Item {
  on?: number | null;
  /** solve this many alone, by this day, counted from this day and from this many */
  to?: number | null;
  by?: string | null;
  from?: string | null;
  v0?: number | null;
  /** the step to begin with, counted from 1 */
  st?: number | null;
}
/** A long goal, such as "An internship in the third year". */
export interface Goal extends Item {
  /** a kept explanation from the student's own AI, and its day (see Mile) */
  ex?: string | null;
  exd?: string | null;
  n: string;
  by?: string | null;
  o?: number;
  st?: string | null;
  /** the day the student said it was reached */
  done?: string | null;
  /** verdicts on this road that the student put off, as "verdictId|day". Each is quiet for 14 days (see verdicts.ts). */
  vz?: string[] | null;
  /** the stars that have to come first, when the student said so (see stars.ts) */
  pq?: string[] | null;
  /** the area of the star map it belongs to, when the student or their AI set it (see domains.ts) */
  area?: string | null;
}
/** Where a milestone's number comes from. "yes" has no number: it is passed, or not yet. */
export type Source = 'typed' | 'practice' | 'marks' | 'push' | 'yes';
/** One dated step towards a goal, with a number that says when it is reached. */
export interface Mile extends Item {
  n: string;
  g?: string | null;
  src: Source;
  /** practice: the track, or nothing for all of them. marks: the subject. typed: "cf:handle" when it is read from Codeforces. */
  ref?: string | null;
  /** the value now (typed, or read from outside), and the day it was typed */
  v?: number | null;
  at?: string | null;
  /** practice: problems solved alone before Cadence, which it can't count by itself */
  pre?: number | null;
  /** the values typed so far, as "day|value", the last 40 */
  vs?: string[] | null;
  v0?: number | null;
  to: number;
  from: string;
  by: string;
  /** what is counted: "problems", "rating" */
  un?: string | null;
  /** "parked", or "done" when the student said so */
  st?: string | null;
  /** the day it was reached, and the student's words on it */
  dn?: string | null;
  nt?: string | null;
  pq?: string[] | null;
  /** the area of the star map it belongs to, when the student or their AI set it (see domains.ts) */
  area?: string | null;
  /** the catalog step it was added from, as "areaId/pathId/stepIndex", so that it can be explained without guessing by name */
  cat?: string | null;
  /** what the student's own AI answered when asked to explain it, and the day. It never changes the step. */
  ex?: string | null;
  exd?: string | null;
}
/** A stretch of the course with one aim. Its habits, tasks and events are ordinary tasks and events with "ph". */
export interface Phase extends Item {
  n: string;
  a: string;
  b: string;
  aim?: string | null;
  /** the level the student wants to have at its end */
  end?: string | null;
}
/** Steps that follow each other without fixed dates, such as from the first contest to a rating. */
export interface Ladder extends Item {
  n: string;
  why?: string | null;
}
export interface Rung extends Item {
  /** a kept explanation from the student's own AI, and its day (see Mile) */
  ex?: string | null;
  exd?: string | null;
  n: string;
  /** the ladder */
  l: string;
  /** the next thing to do, and the one thing that closes it */
  act?: string | null;
  cl?: string | null;
  by?: string | null;
  url?: string | null;
  /** the day it was closed */
  d?: string | null;
  pq?: string[] | null;
  /** the area of the star map it belongs to, when the student or their AI set it (see domains.ts) */
  area?: string | null;
}
/** The student's one line about a day. */
export interface Line extends Item {
  d: string;
  n: string;
}
export interface Doubt extends Item {
  n: string;
  /** the day it was parked */
  d: string;
  s?: string | null;
  /** the topic or task it came up in */
  ref?: string | null;
  /** the answer in the student's words, and the day it was settled */
  a?: string | null;
  ad?: string | null;
  /** what the student's own AI answered, and the day. It never settles the doubt: only the student does. */
  h?: string | null;
  hd?: string | null;
}
export interface Thought extends Item {
  n: string;
  d: string;
  /** 1: something the student's AI reported as done, that matched no task. It waits for the student to say which it was. */
  rep?: number | null;
}
/** Something no helper can do, such as "pay the exam fee". */
export interface Yours extends Item {
  n: string;
  by?: string | null;
  why?: string | null;
  dd?: string | null;
}
/** Something the system did by itself, with what is needed to take it back. */
export interface Auto extends Item {
  d: string;
  at: number;
  n: string;
  why?: string | null;
  /** minutes it added to the work (or took away, when negative). Empty: not known. */
  m?: number | null;
  /** "ai" when the student's own AI did it. Empty: Cadence itself. */
  by?: string | null;
  /** one JSON list for each field: [bucket, id, field, value before, value after] */
  bk: string[];
  /** the moment it was undone */
  ub?: number | null;
}
/** The public repository the code check reads. */
export interface Repo extends Item {
  /** "user/repository" */
  n: string;
  /** mistakes seen so far, as "mistake|day|file" */
  ms?: string[] | null;
  /** files already read, as "short hash|path" */
  fs?: string[] | null;
  /** the version of the list that was read last (GitHub's ETag), and the day */
  et?: string | null;
  at?: string | null;
  /** work that was found and still waits for the student's word, as "kind|id|path" */
  op?: string[] | null;
  /** files that held no code yet when they were read */
  bl?: string[] | null;
}
/** The student's own line about what went wrong in a problem. */
export interface Wrong extends Item {
  n: string;
  d: string;
  /** the problem it happened in, and its name */
  p?: string | null;
  pn?: string | null;
  /** the day the student put it right */
  ok?: string | null;
}

export interface Parts {
  tracks: Map<string, TrackSet>;
  goals: Goal[];
  miles: Mile[];
  phases: Phase[];
  ladders: Ladder[];
  rungs: Rung[];
  repo: Repo | null;
  doubts: Doubt[];
  thoughts: Thought[];
  wrongs: Wrong[];
  yours: Yours[];
  lines: Map<string, Line>;
  autos: Auto[];
}

/** Picks these kinds out of the stored data. Damaged rows are left out, so that no screen has to check again. */
export function partsOf(b: Buckets): Parts {
  const live = (x: string) => Object.values(b[x] || {}).filter((y) => !y.del);
  const text = (x: Item) => typeof x.n === 'string' && x.n !== '';
  const by = <T extends Item>(l: Item[], k: string, ok: (x: Item) => boolean = text) =>
    l.filter((x) => x.k === k && ok(x)) as T[];
  const setup = live('setup'),
    kept = live('tasks'),
    logs = Object.keys(b)
      .filter((x) => x.startsWith('log-'))
      .flatMap(live);
  const order = (x: Item, y: Item) => (Number(x.o) || 0) - (Number(y.o) || 0) || x.id.localeCompare(y.id);
  const days = (x: { d: string; id: string }, y: { d: string; id: string }) =>
    x.d.localeCompare(y.d) || x.id.localeCompare(y.id);
  const dated = (x: Item) => text(x) && isDate(x.d);
  return {
    tracks: new Map(by<TrackSet>(setup, 'track', () => true).map((x) => [x.id.replace(/^track-/, ''), x])),
    goals: by<Goal>(setup, 'goal').sort(order),
    miles: by<Mile>(setup, 'mile', (x) => text(x) && typeof x.to === 'number' && isDate(x.by) && isDate(x.from)).sort(
      (x, y) => x.by.localeCompare(y.by) || x.id.localeCompare(y.id),
    ),
    phases: by<Phase>(setup, 'phase', (x) => text(x) && isDate(x.a) && isDate(x.b)).sort(
      (x, y) => x.a.localeCompare(y.a) || x.id.localeCompare(y.id),
    ),
    ladders: by<Ladder>(setup, 'ladder').sort(order),
    rungs: by<Rung>(setup, 'rung', (x) => text(x) && typeof x.l === 'string').sort(order),
    repo: by<Repo>(setup, 'repo')[0] || null,
    doubts: by<Doubt>(kept, 'doubt', dated).sort(days),
    thoughts: by<Thought>(kept, 'thought', dated).sort(days),
    wrongs: by<Wrong>(kept, 'wrong', dated).sort(days),
    yours: by<Yours>(kept, 'you').sort((x, y) => (x.by || '9').localeCompare(y.by || '9') || x.id.localeCompare(y.id)),
    lines: new Map(
      by<Line>(logs, 'line', dated)
        .sort(days)
        .map((x) => [x.d, x]),
    ),
    autos: by<Auto>(logs, 'chg', (x) => text(x) && Array.isArray(x.bk) && typeof x.at === 'number').sort(
      (x, y) => y.at - x.at,
    ),
  };
}
