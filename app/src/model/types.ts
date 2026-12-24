// Everything Cadence stores is a flat "item" inside a "bucket".
// Flat items are what make sync simple: two devices can change different fields of the same item and both changes survive.

export type Flat = string | number | null | string[] | number[] | undefined;

export interface Item {
  id: string;
  /** what the item is: me, busy, goal, sub, top, task, exam, contest, event, p, day, did, cant, note */
  k: string;
  /** when it last changed, in ms */
  u?: number;
  /** 1 once deleted. Kept for a month so that other devices learn about it. */
  del?: number | null;
  [field: string]: Flat;
}

/** The student and how their day works. Exactly one, with id "me". */
export interface Me extends Item {
  name: string;
  branch: string;
  sem: number;
  /** minutes of study to plan on a class day, and on a day off */
  cap: number;
  capOff: number;
  /** length of one session in minutes */
  len: number;
  /** when study may be planned, as "HH:MM-HH:MM", on class days and on days off */
  win: string[];
  winOff: string[];
  /** weekdays without classes (0 = Sunday) */
  offDays: number[];
  /** a new day starts at this time, so 1 am still belongs to the evening before */
  flip: string;
  /** coding practice: "a2z" or "off" */
  practice: string;
  theme: string;
  made: string;
  /** days before an exam when only that exam's work is planned */
  focus: number;
}

/** Time that is taken every week: classes, meals, travel. */
export interface Busy extends Item {
  n: string;
  days: number[];
  a: string;
  b: string;
  t: string;
}

export interface Subject extends Item {
  n: string;
  sh: string;
  /** colour, 0 to 7 */
  c: number;
  cr: number;
  /** how hard it feels: 1 easy, 2 fine, 3 hard */
  hard: number;
  o: number;
  /** 1 = paused */
  off?: number | null;
}

export interface Topic extends Item {
  /** subject id */
  s: string;
  n: string;
  /** sessions it needs, and sessions already spent */
  m: number;
  x?: number | null;
  o: number;
  /** the day it was finished */
  d?: string | null;
  /** fixed to this day by the student */
  pd?: string | null;
  /** recalls done so far, and the day the next one is due */
  r?: number | null;
  rn?: string | null;
}

export interface Task extends Item {
  n: string;
  s?: string | null;
  m: number;
  /** minutes already spent */
  x?: number | null;
  due?: string | null;
  /** the time it is due, "HH:MM" */
  dt?: string | null;
  /** not before this day */
  from?: string | null;
  /** fixed to this day, and to this time */
  pd?: string | null;
  pt?: string | null;
  /** repeats on these weekdays (0 = Sunday) */
  rep?: number[] | null;
  until?: string | null;
  d?: string | null;
  steps?: string[] | null;
  note?: string | null;
  url?: string | null;
}

/** Something with a date that study is planned around. k is exam, contest or event. */
export interface Dated extends Item {
  n: string;
  s?: string | null;
  d: string;
  a?: string | null;
  b?: string | null;
  url?: string | null;
  /** days kept for revision before an exam, set once when the exam is added */
  rv?: number | null;
  /** how many topics it covers, counted from the first. Empty means all of them. */
  cov?: number | null;
  /** "skip" when the student decided not to go */
  st?: string | null;
}

export interface Problem extends Item {
  st: string;
  d: string;
  n: number;
  nx?: string | null;
}

export interface Day extends Item {
  d: string;
  /** the minute today's order was last worked out from */
  an?: number | null;
  /** one more session was asked for: at least this many are planned today */
  mo?: number | null;
  /** what was planned when the day began, as "key|title" */
  pl?: string[] | null;
  off?: number | null;
  /** a light day: one short session is enough */
  lite?: number | null;
  /** the session that is running, and since when (ms) */
  ri?: string | null;
  ra?: number | null;
  /** how many minutes it is meant to run */
  rm?: number | null;
  /** time that got taken on this day only, as "HH:MM-HH:MM name" */
  busy?: string[] | null;
  /** sessions stopped before their end, as "key|minutes spent" */
  sp?: string[] | null;
}

export interface Did extends Item {
  d: string;
  key: string;
  n: string;
  s?: string | null;
  m: number;
  a: string;
  t: string;
}
export interface Cant extends Item {
  d: string;
  key: string;
}

export type Bucket = string;
export type Buckets = Record<Bucket, Record<string, Item>>;

/** One change: these fields of this item in this bucket get these values. */
export interface Change {
  b: Bucket;
  id: string;
  f: Record<string, Flat>;
}

/** The parts of the stored data that the planner needs, already sorted and without deleted items. */
export interface World {
  me: Me;
  busy: Busy[];
  goals: Item[];
  subs: Subject[];
  tops: Topic[];
  tasks: Task[];
  dated: Dated[];
  probs: Map<string, Problem>;
  days: Map<string, Day>;
  did: Did[];
  cant: Cant[];
}
