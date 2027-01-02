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
  /** "living": the sky of the hour behind the pages; "plain": the ground alone (model/look.ts). Not there: living */
  look?: string;
  /** an earlier name of the same choice ("calm" was plain): only read */
  sky?: string;
  /** 1: a quiet sky while a session runs (stored values hold no true and false) */
  quiet?: number;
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
  /** 1 = paused, and why, in the student's own words */
  off?: number | null;
  /** where its topics came from: "official" (the college's own paper) or "general". Nothing when the student wrote them. */
  lst?: string | null;
  /** what the student studies it from: "name" or "name|https://…" */
  src?: string | null;
  why?: string | null;
  /** "side": a course beside the degree, such as an online one */
  kd?: string | null;
  /** for a course at the student's own pace: sessions a week, and the day it should be finished by */
  pw?: number | null;
  need?: string | null;
  /** the course code */
  code?: string | null;
}

export interface Topic extends Item {
  /** subject id */
  s: string;
  n: string;
  /** the unit it belongs to, and the lines of the official syllabus inside it */
  un?: string | null;
  in?: string[] | null;
  /** sessions it needs, and sessions already spent */
  m: number;
  x?: number | null;
  o: number;
  /** the day it was finished */
  d?: string | null;
  /** fixed to this day by the student, and to this time */
  pd?: string | null;
  pt?: string | null;
  /** when it may be planned, in the student's own rules (model/taskrules.ts) */
  rl?: string[] | null;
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
  /** 1: the due date is the student's own target, not a real deadline, so Cadence may move it when it doesn't fit */
  own?: 1 | null;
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
  /** the tasks that must be done (or begun) before this one */
  nd?: string[] | null;
  note?: string | null;
  url?: string | null;
  /** "Ready": the due date it had when the student said so. If the date moves, the word no longer counts. */
  rd?: string | null;
  /** the milestone or ladder step this task serves. Set when the step is brought into a day, or by the student's own tap. */
  way?: string | null;
  /** 1: finishing this task finishes its step */
  fin?: 1 | null;
  /** 1: the student said it is part of no road, so it is never proposed again */
  nw?: 1 | null;
  /** when it may be planned, in the student's own rules (model/taskrules.ts) */
  rl?: string[] | null;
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
  /** how many of the first topics it leaves out, for a second internal that starts where the first one ended */
  cf?: number | null;
  /** "Ready": the date it had when the student said so. If the exam moves, the word no longer counts. */
  rd?: string | null;
  /** the last day, when it is a stretch of exams whose papers aren't known yet */
  to?: string | null;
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
  /** when each of those was planned, as "key|start|end" in minutes */
  pa?: string[] | null;
  /** how many sessions the day was meant to hold then */
  pn?: number | null;
  /** tasks whose date had passed when this day began, so that each is said once and never again */
  la?: string[] | null;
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
  /** when each of those was last stopped, as "key|HH:MM" */
  sa?: string[] | null;
  /** each sitting of work that was stopped before its end, as "key|HH:MM|HH:MM" (began, stopped), so the wheel draws it where it happened */
  sw?: string[] | null;
}

export interface Did extends Item {
  d: string;
  key: string;
  n: string;
  s?: string | null;
  m: number;
  /** how long it was meant to take: from the two Cadence learns how long things really take this student */
  pm?: number | null;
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
