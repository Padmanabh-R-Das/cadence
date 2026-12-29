// How Cadence knows that something is learnt. Time never says so: only work that was shown does.
// What was shown and the student's own answer decide together how well a topic is known and on which day it comes back.
// A tick is always enough to finish. It is kept as the student's word, and a quick check follows at the next return.

import { addDays, gap, near } from './dates';
import { recallGap, type Kind, type Row } from './planner';
import { askedNow, hash, nameKey, VAGUE, type Marked, type Question } from './quiz';
import { partsOf } from './taskparts';
import type { Change, Dated, Did, Flat, Item, Topic, World } from './types';

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** "on Friday", "tomorrow", "on Tue 26 Jan" */
const onDay = (d: string, today: string) => {
  const x = near(d, today);
  return /^(today|tomorrow|yesterday)$/.test(x) ? x : 'on ' + x;
};

// ── what is stored ───────────────────────────────────────────────────────
/** 0 not started, 1 studied, 2 practised, 3 can do it alone */
export type State = 0 | 1 | 2 | 3;
export const STATES = ['Not started', 'Studied', 'Practised', 'Can do it alone'] as const;
/** 0 nothing, 1 ticked (the student's word), 2 shown */
export type Level = 0 | 1 | 2;
/** the answer to "Could you do this on your own now?" */
export type Word = 'alone' | 'help' | 'not';

/** The fields this file adds to a topic. All are optional, so topics saved before still work. */
export interface Known extends Topic {
  st?: number | null;
  /** 1 when the state rests on something shown, 0 when it is only the student's word */
  pf?: number | null;
  /** the first day it was studied, and the last day it was looked at */
  fd?: string | null;
  ld?: string | null;
  /** how sure Cadence is that the student can do it alone, 0 to 100, on the day `ld` */
  sure?: number | null;
  /** how many times in a row it didn't work out */
  ms?: number | null;
  /** 1 when it was gone and had to be learnt again. That happens once: a hard topic must not eat the semester. */
  gn?: number | null;
  /** the last answer was "with help" or "not yet" */
  lw?: string | null;
  /** questions already asked, the latest last, as "id+" right, "id-" wrong, "id?" not judged */
  qs?: string[] | null;
}
/** One kind of mistake in one topic. It lives in the study bucket with k "slip", and its name is `n`. */
export interface Slip extends Item {
  n: string;
  s: string;
  t: string;
  /** the days it was seen, and the days it went right since */
  seen: string[];
  ok?: string[] | null;
  /** the questions it happened in */
  q: string[];
  /** the day it was put right for good */
  d?: string | null;
}
/** What a finished session adds to its record in the log. */
export interface Proved extends Did {
  /** one figure for each step: 0 nothing, 1 ticked, 2 shown */
  sh?: string | null;
  /** how many of the suggested steps were left out */
  lo?: number | null;
  w?: Word | null;
  /** answers right and asked, as "2/3" */
  qz?: string | null;
  /** a paper's marks, as "34/50" */
  mk?: string | null;
  /** 1 when the session closed what it was for */
  cl?: number | null;
  /** the student's own line about where they stopped */
  nt?: string | null;
}
/** Clears what is known about a topic, for "not learnt after all". */
export const FORGET = { st: null, pf: null, fd: null, ld: null, sure: null, ms: null, gn: null, lw: null, qs: null };

/** How well a topic is known. Topics saved before states existed count as studied, or practised after a recall: never more. */
export function stateOf(t: Known): State {
  if (!t.d && !t.x && !t.fd) return 0;
  if (t.st != null) return clamp(t.st, 1, 3) as State;
  return t.d && (t.r || 0) >= 1 ? 2 : 1;
}
/** How likely the student can do a topic alone on a day, 0 to 1. Half of what is known fades in three times the gap it has earned. */
export function strength(t: Known, day: string): number {
  const st = stateOf(t);
  if (!st) return 0;
  const was = t.sure != null ? t.sure / 100 : st === 1 ? 0.2 : 0.35,
    last = t.ld || t.d,
    days = last ? Math.max(0, gap(last, day)) : 0;
  return was * Math.pow(0.5, days / (3 * recallGap(t.r || 0, null)));
}

/** It could be done alone once, but that is long enough ago to doubt it: say "last shown on ..." instead of "can do it". */
export const faded = (t: Known, day: string) => stateOf(t) === 3 && strength(t, day) < 0.5;

// ── one thing that was handed in ─────────────────────────────────────────
export interface Look {
  level: Level;
  /** 0 to 1: how much of what was asked for is there */
  part: number;
  /** one plain sentence when it isn't enough yet */
  why: string;
}
const ended = (x: string) => (/[.!?]$/.test(x) ? x : x + '.');
/** An explanation: about a minute of voice, or a few written lines, and the student ticks the points it held. */
export function lookAtWords(x: { secs?: number; text?: string; ticks?: boolean[] }, must: string[], need = 3): Look {
  const lines = (x.text || '')
      .replace(/([.!?।])\s+/g, '$1\n')
      .split('\n')
      .map(nameKey)
      .filter((l) => l.length >= 12),
    real = new Set(lines).size,
    enough = (x.secs || 0) >= 40 || real >= need || (need > 1 && [...new Set(lines)].join('').length >= 60 * need),
    missing = must.filter((_, i) => !x.ticks?.[i]),
    part = must.length ? 1 - missing.length / must.length : 1;
  if (!enough)
    return {
      level: 1,
      part,
      why:
        need > 1
          ? `A little more: about 60 seconds, or ${need} full lines. As it is, it counts as your tick.`
          : 'One full line, please. As it is, it counts as your tick.',
    };
  if (part < 0.6)
    return { level: 1, part, why: `Still missing: ${ended(missing[0])} Add it, or leave it as your tick.` };
  return { level: 2, part, why: missing.length ? `Shown. One to look at again: ${ended(missing[0])}` : '' };
}
/** A simple look at pasted code: is it a real, finished piece of code? It is never run, so nobody may claim that it is right. */
export function lookAtCode(text: string): Look {
  const body = text
      .split('\n')
      .map((l) => l.replace(/(\/\/|#(?!include|define)).*$/, '').trim())
      .filter(
        (l) => l && !/^(#|import |from |using |package |[{}();]+$|public static void main|int main|return 0;?)/.test(l),
      ),
    signs = body.filter((l) => /[=;(){}[\]:<>]|\b(select|from|where|def|for|while|if|return)\b/i.test(l)).length,
    bare = text.replace(/"(\\.|[^"\\\n])*"|'(\\.|[^'\\\n])*'/g, ''),
    count = (c: string) => bare.split(c).length;
  if (body.length < 3 || signs < body.length / 2)
    return { level: 1, part: 0, why: 'There is no finished piece of code in it yet, so it counts as your tick.' };
  if (count('{') !== count('}') || count('(') !== count(')'))
    return { level: 1, part: 0.5, why: 'A bracket is not closed. Check that the whole code was copied.' };
  if (/\b(TODO|your code here|write your code)\b/i.test(text))
    return { level: 1, part: 0.5, why: 'One place still says that code is to be written there.' };
  return { level: 2, part: 1, why: '' };
}
/** Pushed code: files changed since the session began. */
export const lookAtPush = (x: { files: number; lines: number }): Look =>
  x.files > 0 && x.lines >= 5
    ? { level: 2, part: 1, why: '' }
    : { level: 1, part: 0, why: 'No new code was found in the last push, so it counts as your tick.' };
/** Marks of a paper, or how many were right. Low marks are proof too: the work was done. */
export const lookAtMarks = (got: number, of: number): Look =>
  of > 0 && got >= 0 && got <= of
    ? { level: 2, part: got / of, why: '' }
    : { level: 1, part: 0, why: 'The marks have to lie between 0 and the full marks.' };
/** The name or address of a file, or the number and time of something that was sent. */
export const lookAtNote = (text: string, what: 'file' | 'send'): Look =>
  (what === 'file'
    ? /\.[a-z0-9]{1,5}\b|https?:\/\/|\/|\bpages?\b|\d/i
    : /\d|sent|submitted|handed|gave|uploaded|mailed|signed/i
  ).test(text) && text.trim().length >= 4
    ? { level: 2, part: 1, why: '' }
    : {
        level: 1,
        part: 0,
        why:
          what === 'file'
            ? 'Write the name of the file, or its link.'
            : 'Write when you sent it, or the number you got.',
      };

// ── the verdict on one topic ─────────────────────────────────────────────
/** What one session showed about one topic. Null means that this kind of proof wasn't given. */
export interface Work {
  kind: Kind;
  /** the step in which something is made from a blank page */
  made: Level;
  quiz?: Marked | null;
  /** 0 to 1: code that was finished, or the share of marks */
  work?: number | null;
  /** 0 to 1: share of the points an explanation held */
  said?: number | null;
  word: Word | null;
  /** the student is in a hurry and closes it with a tick, whatever the answers were */
  anyway?: boolean;
}
export interface Verdict {
  closed: boolean;
  st: State;
  was: State;
  by: 'shown' | 'word';
  /** the day it returns. Null: not before its exam, or never. */
  back: string | null;
  sure: number;
  /** one or two plain sentences for the student */
  say: string;
  /** the fields of the topic that change */
  f: Record<string, Flat>;
}

// How much each kind of proof can move the estimate, and what each answer stands for.
// Found by trying them on simulated students (tests/verdict.sim.test.ts).
const WEIGHT = { quiz: 0.55, work: 0.4, said: 0.2, alone: 0.2, help: 0.25, not: 0.45, tick: 0.15 };
const WORTH = { alone: 0.8, help: 0.5, not: 0.1, tick: 0.5 };
/** Sure enough to say "can do it alone", and the lines below which a state falls. */
const ENOUGH = 0.74,
  FALLS = { 3: 0.6, 2: 0.35 };

/** The day a topic returns: never later than a third of the time to its next exam, and never on or after its last one. */
export function returnDay(today: string, days: number, exams: string[]): string | null {
  const ahead = exams.filter((e) => e >= today).sort(),
    exam = ahead.find((e) => gap(today, e) > 1);
  if (ahead.length && !exam) return null;
  const most = exam ? Math.floor(gap(today, exam) / 3) : 999;
  let back = addDays(today, Math.max(1, Math.min(Math.round(days), most)));
  if (ahead.includes(back)) back = addDays(back, 1); // not on the morning of another exam
  return exam && back >= exam ? null : back;
}
/** The exam days that cover a topic. A mid-semester exam covers only the first topics, a second internal only those after them. */
export function examsFor(w: World, t: Topic, today: string): string[] {
  const at = w.tops.filter((x) => x.s === t.s).findIndex((x) => x.id === t.id);
  return w.dated
    .filter(
      (e) =>
        e.k === 'exam' &&
        e.s === t.s &&
        e.d >= today &&
        e.st !== 'skip' &&
        !(e.cov && at >= e.cov) &&
        !(e.cf && at < e.cf),
    )
    .map((e) => e.d);
}

type Pair = [number, number];
/** The mean of [how good, how much it says], and how much all of it says together. */
const mean = (l: Pair[]) => l.reduce((n, [s, w]) => n + s * w, 0) / l.reduce((n, [, w]) => n + w, 0);
const trust = (l: Pair[]) => 1 - l.reduce((n, [, w]) => n * (1 - w), 1);

export function judge(t: Known, x: Work, today: string, exams: string[]): Verdict {
  const was = stateOf(t),
    first = t.fd || t.d || today,
    later = first < today,
    m = t.m || 1,
    learning = x.kind === 'learn' && !t.d,
    asked = !!x.quiz?.marks.some((q) => q.as !== '?'),
    guessed = asked && x.quiz!.guessed,
    quiz = asked && !guessed ? x.quiz! : null;

  // how sure we are now: what was shown and the answer, mixed with what was known before
  const shown: Pair[] = [];
  if (quiz) shown.push([quiz.score, 1 - Math.pow(1 - WEIGHT.quiz, quiz.of / 3)]);
  if (x.work != null) shown.push([x.work, WEIGHT.work]);
  if (x.said != null) shown.push([x.said, WEIGHT.said]);
  const word = x.word || 'tick',
    all: Pair[] = [...shown, [WORTH[word], WEIGHT[word]]],
    sure = strength(t, today) * (1 - trust(all)) + mean(all) * trust(all);

  // ticking the points of one's own explanation is still half a word: alone it can't make anything "good"
  const proof = quiz || x.work != null,
    good = shown.length ? mean(shown) : null,
    fine = good != null && good >= 0.5,
    poor = good != null && good < 0.34,
    strong = !!proof && good! >= 0.75,
    bad = poor || (x.word === 'not' && !fine);
  const f: Record<string, Flat> = { fd: first, ld: today, sure: Math.round(sure * 100) };
  f.lw = x.word === 'help' || x.word === 'not' ? x.word : null;
  if (x.quiz?.marks.length) f.qs = askedNow(t.qs, x.quiz);
  const end = (st: State, say: string, back: string | null = null, closed = true): Verdict => {
    const by = good != null || (st === was && t.pf && !learning) ? 'shown' : 'word';
    f.st = st;
    f.pf = by === 'shown' ? 1 : 0;
    return { closed, st, was, by, back, sure, say: say.trim(), f };
  };
  const atLeastStudied = Math.max(was, 1) as State;

  if (learning) {
    Object.assign(f, { pd: null, pt: null });
    const left = m - (t.x || 0) - 1,
      ahead = x.word === 'alone' && !!quiz && quiz.of >= 3 && quiz.right === quiz.of;
    // not the last part: the topic goes on, unless everything already works
    if (left > 0 && !ahead) {
      f.x = (t.x || 0) + 1;
      return end(atLeastStudied, `Part ${f.x} of ${m} is done.`);
    }
    const again = !x.anyway && ((x.word === 'not' && !fine) || quiz?.right === 0),
      times = (t.ms || 0) + 1;
    if (again && times < 3) {
      f.ms = times;
      const why =
        x.word === 'not' ? 'Not there yet, and that is normal. One' : 'None of the answers was right yet, so one';
      return end(atLeastStudied, `${why} more session is planned for it.`, null, false);
    }
    Object.assign(f, { x: m, d: today, r: 0, ms: again ? 0 : null });
    if (again) {
      // a hard topic must not eat the semester: it goes on in small portions
      const back = (f.rn = returnDay(today, 2, exams));
      return end(
        1,
        `It has had three sessions, so it goes on in small portions${back ? ` and comes back ${onDay(back, today)}` : ''}.`,
        back,
      );
    }
  }

  // the state
  let st = atLeastStudied;
  if (bad) {
    if (later && was === 3 && sure < FALLS[3]) st = 2;
    else if (later && was === 2 && sure < FALLS[2]) st = 1;
  } else {
    if ((proof && fine) || x.made > 0) st = Math.max(st, 2) as State;
    // the day a topic is learnt says nothing about later days, however well it went
    if (later && !learning && strong && x.word === 'alone' && sure >= ENOUGH) st = 3;
  }

  const misses = bad && !learning ? (t.ms || 0) + 1 : 0;
  if (misses >= 2 && sure < 0.35 && !t.gn) {
    // it is gone, twice in a row: a short check won't bring it back, a session will
    Object.assign(f, { d: null, x: Math.max(0, m - 1), r: null, rn: null, ms: null, gn: 1 });
    return end(1, 'It has faded, which happens to everyone. One session to learn it again is planned.');
  }

  // the day it returns: further away the better it went
  const stage = learning ? 0 : t.r || 0,
    up = !learning && !bad && (fine || (good == null && x.word !== 'help')),
    r = bad ? Math.max(0, stage - 1) : stage + (up ? 1 : 0),
    over = st === 3 && r > 3;
  const stretch =
    x.word === 'not' ? 0.5 : x.word === 'help' ? 0.6 : strong ? 1.2 : fine ? 0.8 : good == null ? 0.7 : 0.6;
  const days = bad ? Math.min(2, 1 + stage) : stretch * recallGap(Math.min(r, 3), null),
    back = over ? null : returnDay(today, days, exams);
  Object.assign(f, { r: over ? r : Math.min(r, 3), rn: back, ms: misses || null });

  // one plain sentence, and the reason when the answer and the evidence disagree
  const on = back ? onDay(back, today) : '',
    comes = back
      ? `It comes back ${on}.`
      : over
        ? 'It has come back often enough, so it rests now.'
        : exams.length
          ? 'It will not come back before the exam.'
          : '',
    check = back ? `A quick check comes ${on}.` : comes,
    wrong = quiz ? quiz.of - quiz.right : 0;
  const say = (): string => {
    if (guessed) return `The answers came faster than the questions can be read, so this rests on your word. ${check}`;
    if (x.word === 'not' && fine) {
      const why = quiz && !wrong ? 'every answer was right' : 'the work you showed is good';
      return `You said not yet, but ${why}, so it counts as ${STATES[st].toLowerCase()}. ${back ? `It comes back ${on} to make sure.` : ''}`;
    }
    if (x.word === 'alone' && poor) {
      const why = wrong ? `${wrong} of ${plural(quiz!.of, 'answer')} went wrong` : 'much of it was not right yet';
      return `You felt sure, but ${why}, so it comes back sooner${back ? ', ' + on : ''}.`;
    }
    if (st < was) return `It has faded a little, which is normal. ${comes}`;
    if (st === 3 && was < 3) return `Right again on a later day, and alone. You can do this one. ${comes}`;
    if (bad) return `Not all of it is there yet. ${comes}`;
    if (good == null) return `This rests on your word for now. ${check}`;
    return `Shown. ${comes}`;
  };
  return end(st, say(), back);
}

// ── the mistake notebook ─────────────────────────────────────────────────
export const slipId = (topic: string, name: string) => 'x' + hash(topic + '|' + nameKey(name)).toString(36);
/** What a quiz changes in the notebook: new slips, old ones seen again, and old ones that went right. `asks` finds a question by its id. */
export function noteSlips(
  slips: Slip[],
  m: Marked,
  t: Topic,
  today: string,
  asks: (id: string) => Question | undefined = () => undefined,
): Change[] {
  if (m.guessed) return []; // a guess says nothing about what the student thinks
  const out = new Map<string, Record<string, Flat>>();
  for (const { i, slip } of m.marks) {
    if (!slip) continue;
    const id = slipId(t.id, slip),
      had = slips.find((x) => x.id === id);
    const seen = [...(had?.seen || []).filter((d) => d !== today), today].slice(-6),
      q = [...((out.get(id)?.q as string[]) || had?.q || []).filter((x) => x !== i), i].slice(-4);
    out.set(id, { k: 'slip', n: slip, s: t.s, t: t.id, seen, q, ok: null, d: null });
  }
  // a question in which the mistake could have happened again, and didn't. Twice, on two days, and it is put right.
  for (const { i, as } of m.marks)
    for (const s of as === '+' ? slips : [])
      if (!s.d && s.t === t.id && !out.has(s.id) && today > s.seen[s.seen.length - 1] && !s.ok?.includes(today))
        if (s.q.includes(i) || asks(i)?.e?.some((e) => e && nameKey(e) === nameKey(s.n))) {
          const ok = [...(s.ok || []), today];
          out.set(s.id, { ok, ...(ok.length >= 2 ? { d: today } : {}) });
        }
  // slips that were put right long ago leave while the notebook is being written anyway
  if (out.size)
    for (const s of slips.filter((x) => x.d && gap(x.d, today) > 120 && !out.has(x.id)).slice(0, 5))
      out.set(s.id, { del: 1 });
  return [...out].map(([id, f]) => ({ b: 'study', id, f }));
}
/** The slips of one topic that aren't put right yet, the one seen last first. */
export const openSlips = (slips: Slip[], topic: string) =>
  slips
    .filter((x) => x.t === topic && !x.d)
    .sort((a, b) => b.seen[b.seen.length - 1].localeCompare(a.seen[a.seen.length - 1]) || a.n.localeCompare(b.n));
/** A slip whose name says something. "Went wrong while working out a number" doesn't. */
export const telling = (x: Slip) => x.n !== VAGUE.num && x.n !== VAGUE.word;

export interface Mistake {
  key: string;
  /** the name of the slip */
  n: string;
  s: string;
  tops: string[];
  /** the days it was seen, oldest first */
  days: string[];
  times: number;
  repeats: boolean;
  /** how many of the two right answers on different days it has so far */
  ok: number;
  /** the day it was put right for good */
  retired: string | null;
}
/** The notebook, ready to show: the same slip in one line, repeating ones first, the ones put right last. */
export function notebook(slips: Slip[]): Mistake[] {
  const by = new Map<string, Slip[]>();
  for (const x of slips) {
    // working out a number wrongly in two topics isn't one habit, so those stay with their topic
    const key = [x.s, telling(x) ? '' : x.t, nameKey(x.n)].join('|');
    by.set(key, [...(by.get(key) || []), x]);
  }
  const out = [...by].map(([key, l]): Mistake => {
    const live = l.filter((x) => !x.d),
      use = live.length ? live : l,
      times = use.reduce((k, x) => k + Math.max(x.seen.length, x.q.length), 0),
      ends = l.map((x) => x.d || '').sort();
    return {
      key,
      n: l[0].n,
      s: l[0].s,
      tops: [...new Set(use.map((x) => x.t))],
      days: [...new Set(l.flatMap((x) => x.seen))].sort(),
      times,
      repeats: live.length > 0 && times >= 2,
      ok: Math.min(...use.map((x) => x.ok?.length || 0)),
      retired: live.length ? null : ends[ends.length - 1],
    };
  });
  const last = (x: Mistake) => x.days[x.days.length - 1] || '';
  return out.sort(
    (a, b) =>
      Number(!!a.retired) - Number(!!b.retired) ||
      Number(b.repeats) - Number(a.repeats) ||
      last(b).localeCompare(last(a)) ||
      a.n.localeCompare(b.n),
  );
}

// ── closing a session ────────────────────────────────────────────────────
/** One step as it stands when the session ends. */
export interface Shown {
  id: string;
  kind: 'quiz' | 'say' | 'write' | 'code' | 'file' | 'marks' | 'send' | 'tick';
  st: Level;
  /** the topic it belongs to, when it belongs to one */
  t?: string;
  own?: boolean;
  quiz?: Marked | null;
  /** 0 to 1, from one of the looks */
  part?: number | null;
}
export interface Closing {
  steps: Shown[];
  /** how many suggested steps the student left out */
  left?: number;
  /** the one question at the end, and an answer for each topic where there are several */
  word: Word | null;
  words?: Record<string, Word>;
  anyway?: boolean;
  /** a task in several sittings: the whole of it is finished */
  whole?: boolean;
  /** after a paper: its marks as "34/50", and the topics that lost marks */
  marks?: string | null;
  lost?: string[];
  /** the student's own line about where they stopped */
  note?: string | null;
  /** the task's own steps that are finished now */
  own?: string[];
  /** minutes it took, minutes it was planned for, and whether the clock really measured it */
  m: number;
  pl: number;
  timed?: boolean;
  /** when it ended, "HH:MM" */
  a: string;
}
export interface Closed {
  changes: Change[];
  topics: (Verdict & { id: string; n: string })[];
  /** false: the same work is planned once more */
  closed: boolean;
  /** what to tell the student */
  say: string;
}

/** Everything one finished session changes, as one list. Coding problems are added by the caller. */
export function closeSession(
  w: World,
  r: Row,
  c: Closing,
  slips: Slip[],
  today: string,
  asks?: (id: string) => Question | undefined,
): Closed {
  const changes: Change[] = [],
    topics: Closed['topics'] = [],
    study = r.kind === 'learn' || r.kind === 'recall' || r.kind === 'revise';
  const top = (id: string) => w.tops.find((x) => x.id === id);
  const judged = (t: Topic, x: Work) => {
    const v = judge(t, x, today, examsFor(w, t, today));
    changes.push({ b: 'study', id: t.id, f: v.f });
    if (x.quiz) changes.push(...noteSlips(slips, x.quiz, t, today, asks));
    topics.push({ ...v, id: t.id, n: t.n });
  };
  // a task can hold steps on topics too ("prepare for the OS quiz"): then what was shown there counts for them
  const about = study ? r.ref || [] : r.kind === 'task' ? [...new Set(c.steps.map((s) => s.t || ''))] : [];
  for (const id of about) {
    const t = top(id),
      mine = c.steps.filter((s) => s.t === id && !s.own);
    if (!t || (!study && (!stateOf(t) || !mine.some((s) => s.st === 2)))) continue;
    const best = (...kinds: Shown['kind'][]) => {
      const l = mine.filter((s) => kinds.includes(s.kind) && s.st === 2 && s.part != null).map((s) => s.part!);
      return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
    };
    judged(t, {
      kind: study ? r.kind! : 'recall',
      made: Math.max(0, ...mine.filter((s) => s.kind === 'code' || s.kind === 'marks').map((s) => s.st)) as Level,
      quiz: mine.find((s) => s.quiz)?.quiz || null,
      work: best('code', 'marks'),
      said: best('say'),
      word: c.words?.[id] || c.word,
      anyway: c.anyway,
    });
  }
  let closed = c.word !== 'not' || !!c.anyway,
    say = '';
  if (study && topics.length) {
    closed = topics.every((x) => x.closed);
    say = topics.length === 1 ? topics[0].say : packed(topics, today);
  }

  if (r.kind === 'paper') {
    for (const id of c.lost || []) {
      const t = top(id);
      if (t && stateOf(t)) judged(t, { kind: 'paper', made: 0, work: 0.2, word: null });
    }
    closed = true;
    say = c.marks ? 'The marks are kept.' : 'Kept as your word.';
    if (topics.length) say += ` ${plural(topics.length, 'topic')} that lost marks will come back soon.`;
  }

  if (r.kind === 'task') {
    const t = w.tasks.find((x) => x.id === r.ref?.[0]);
    say = 'Done for today.';
    if (t && !t.rep?.length) {
      const x = (t.x || 0) + c.m,
        // it took longer or shorter than planned, but what is left to do is still as much as before
        left = t.m - (t.x || 0) - c.pl,
        written = (t.steps || []).filter((s) => s.trim()),
        // the steps it was written with, or else the parts its name lists
        all = written.length ? written : partsOf(t.n),
        had = [...new Set([...((t.ok as string[] | null) || []), ...(c.own || [])])],
        every = all.length > 0 && all.every((s) => had.includes(s));
      closed = !!c.whole || !!c.anyway || every || (c.word !== 'not' && !all.length && left <= 4);
      // the minutes ran out and the work didn't: it gets another sitting, because time never closes a task
      const m = x + (left < 10 ? clamp(c.pl, 20, 45) : left);
      changes.push({
        b: 'tasks',
        id: t.id,
        f: { x, ...(closed ? { d: today } : { m, pd: null, pt: null }), ...(all.length ? { ok: had } : {}) },
      });
      say = !closed
        ? 'The rest is planned.'
        : c.steps.some((s) => s.st === 2)
          ? 'Finished, and shown.'
          : 'Finished, on your word.';
    }
  }
  if (r.kind === 'code' || r.kind === 'again') say = closed ? '' : 'It stays open and comes again.';

  const quizzes = c.steps.map((x) => x.quiz).filter((x): x is Marked => !!x?.of && !x.guessed),
    sum = (k: 'right' | 'of') => quizzes.reduce((n, x) => n + x[k], 0);
  changes.unshift({
    b: 'log-' + today.slice(0, 7),
    id: `${today}:${r.key}`,
    f: {
      k: 'did',
      d: today,
      key: r.key,
      n: r.n,
      s: r.s || null,
      m: c.m,
      a: c.a,
      t: r.kind || 'task',
      sh: c.steps.map((x) => x.st).join('') || null,
      lo: c.left || null,
      w: c.word,
      qz: quizzes.length ? `${sum('right')}/${sum('of')}` : null,
      mk: c.marks || null,
      // a session that was planned longer because this student needs longer is still held against the usual length:
      // otherwise Cadence would unlearn at once what it has learnt
      pm: c.timed ? (r.kind === 'learn' ? Math.min(c.pl, w.me.len) : c.pl) : null,
      cl: closed ? 1 : null,
      nt: c.note?.trim().slice(0, 140) || null,
    },
  });
  return { changes, topics, closed, say };
}
/** One line for a session with several topics. */
function packed(l: Closed['topics'], today: string) {
  const soon = l.filter((x) => x.back).sort((a, b) => a.back!.localeCompare(b.back!))[0],
    word = l.filter((x) => x.by === 'word').length;
  const first =
    word === l.length
      ? 'These rest on your word for now.'
      : word
        ? `${word} of ${l.length} topics ${word === 1 ? 'rests' : 'rest'} on your word for now.`
        : 'All shown.';
  return soon ? `${first} ${soon.n} comes back first, ${onDay(soon.back!, today)}.` : first;
}

// ── how long things take ─────────────────────────────────────────────────
/** Real minutes against planned ones, from the middle of the last sessions. Null until three were measured. */
export function pace(did: Did[], s: string | null = null): { n: number; times: number; say: string } | null {
  const l = (did as Proved[])
      .filter((x) => x.pm && x.m && (!s || x.s === s))
      .slice(-15)
      .map((x) => Math.log(x.m / x.pm!))
      .sort((a, b) => a - b),
    n = l.length;
  if (n < 3) return null;
  const mid = (l[Math.floor((n - 1) / 2)] + l[Math.ceil((n - 1) / 2)]) / 2,
    // a few sessions prove little, so the answer starts close to "as planned"
    times = Math.round(100 * clamp(Math.exp((mid * n) / (n + 2)), 0.5, 2)) / 100,
    real = Math.round((45 * times) / 5) * 5;
  return {
    n,
    times,
    say: real === 45 ? 'It takes about as long as planned.' : `45 planned minutes take about ${real}.`,
  };
}

// ── how sure we are of a subject ─────────────────────────────────────────
export interface Sureness {
  total: number;
  /** topics in each state: not started, studied, practised, can do it alone */
  states: [number, number, number, number];
  /** of the topics that were started: how many rest on something shown, and how many on the student's word */
  shown: number;
  word: number;
  /** marks of the last paper, when there was one */
  paper: { got: number; of: number; d: string } | null;
  say: string;
}
export function sureOf(w: World, s: string): Sureness {
  const tops = w.tops.filter((t) => t.s === s) as Known[],
    states: Sureness['states'] = [0, 0, 0, 0];
  let shown = 0;
  for (const t of tops) {
    const st = stateOf(t);
    states[st]++;
    if (st && t.pf) shown++;
  }
  const word = tops.length - states[0] - shown,
    last = (w.did as Proved[])
      .filter((x) => x.t === 'paper' && x.s === s && /^\d+(\.\d+)?\/\d+$/.test(x.mk || ''))
      .sort((a, b) => a.d.localeCompare(b.d))
      .pop(),
    [got, of] = last ? last.mk!.split('/').map(Number) : [0, 0];
  const parts = [
    states[3] ? `${plural(states[3], 'topic')} you can do alone` : '',
    states[2] ? `${states[2]} practised` : '',
    states[1] ? `${states[1]} studied` : '',
  ].filter(Boolean);
  const text = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || '',
    rest = !word
      ? 'All of it was shown.'
      : !shown
        ? 'So far this rests on your word.'
        : `${shown} of these ${shown === 1 ? 'was' : 'were'} shown, ${word} ${word === 1 ? 'rests' : 'rest'} on your word.`;
  const say = !tops.length
    ? 'No topics here yet.'
    : !text
      ? `${tops[0].n} comes first.`
      : `${text[0].toUpperCase() + text.slice(1)}. ${rest}`;
  return { total: tops.length, states, shown, word, paper: last ? { got, of, d: last.d } : null, say };
}
export interface Risk {
  t: Topic;
  st: State;
  /** 0 to 1: how likely it goes wrong on the exam day, as things stand now */
  risk: number;
  why: string;
}
/** The topics of an exam, the biggest risk first, each with its reason. Empty when the exam has no subject or no topics. */
export function risksOf(w: World, e: Dated, today: string, slips: Slip[] = []): Risk[] {
  if (!e.s) return [];
  const tops = w.tops.filter((t) => t.s === e.s) as Known[],
    repeats = notebook(slips).filter((x) => x.repeats);
  const reason = (t: Known, st: State, slip: Mistake | undefined): string => {
    const last = t.ld || t.d,
      m = t.m || 1;
    if (!st) return 'Not started yet.';
    if (!t.d && t.x && t.x < m && !t.ms) return `${t.x} of ${m} parts studied.`;
    if (t.ms || !t.d) return 'It did not work out last time.';
    if (slip) return `A mistake that repeats: ${slip.n}.`;
    if (last && gap(last, today) > 2 * recallGap(t.r || 0, null)) return `Not looked at since ${near(last, today)}.`;
    if (!t.pf) return 'It rests on your word, nothing was shown yet.';
    if (t.lw) return t.lw === 'help' ? 'You still needed help last time.' : 'You said "not yet" last time.';
    if (st === 3) return 'Shown, on more than one day.';
    return (t.fd || '') < (last || '') ? 'Shown, but not yet all right and alone.' : 'Shown on one day only.';
  };
  return tops
    .slice(e.cf || 0, e.cov || undefined)
    .map((t) => {
      const st = stateOf(t),
        slip = repeats.find((x) => x.tops.includes(t.id)),
        can = strength(t, e.d) * (slip ? 0.85 : 1) * (st && !t.d ? 0.5 : 1),
        // topics that need more sessions usually carry more marks
        size = 1 + 0.05 * (Math.min(4, t.m || 1) - 1);
      return { t, st, risk: clamp(1 - can / size, 0, 1), why: reason(t, st, slip) };
    })
    .sort((a, b) => b.risk - a.risk || a.t.o - b.t.o);
}
