// Ready-made roads for a first, second, third or final year computing student. Nothing is added by itself: the student
// ticks what fits, and every part can be changed or removed afterwards like anything typed by hand.
// Dates count from August, when most Indian colleges begin the year. What is already over isn't offered.

import { addDays, iso, shortDate } from '../dates';
import type { Change, Flat, World } from '../types';
import { courseStart } from './roadmap';
import { act, count, nothing, type Act } from './shared';
import type { Parts } from './types';

/** A day as [months after 1 August, day of the month] */
type Rel = [number, number];
interface PhaseT {
  k: 'phase';
  id: string;
  n: string;
  a: Rel;
  b: Rel;
  aim: string;
  end: string;
}
interface MileT {
  k: 'mile';
  id: string;
  n: string;
  by: Rel;
  src: 'typed' | 'practice' | 'yes';
  to?: number;
  un?: string;
  ref?: string;
}
interface HabitT {
  k: 'habit';
  id: string;
  ph: string;
  n: string;
  days: number[];
  m: number;
}
interface LadderT {
  k: 'ladder';
  id: string;
  n: string;
  why: string;
  rungs: [string, string, string][];
}
type Part = PhaseT | MileT | HabitT | LadderT;

/** From the first contest to a rating one can show. The last field says the one thing that closes each step. */
const CONTESTS: LadderT = {
  k: 'ladder',
  id: 'contests',
  n: 'Contests',
  why: 'Solving something new, alone, with a clock running.',
  rungs: [
    ['The first round', 'Book one beginner round and stay until its end.', 'You took part, whatever the result.'],
    [
      'One problem in every round',
      'Take part in three rounds and solve the first problem in each.',
      'Three rounds in a row with a problem solved.',
    ],
    [
      'Solve what you missed',
      'After each round, solve the first problem you did not get.',
      'Five missed problems solved later, alone.',
    ],
    [
      'Two problems in every round',
      'Practise at your rating until the second problem feels normal.',
      'Two problems solved in each of three rounds.',
    ],
    [
      'A rating of 1000 on Codeforces',
      'Keep one round a week, and practise 100 above your rating.',
      'Your profile shows 1000 or more.',
    ],
    [
      'A rating of 1200 on Codeforces',
      'Add searching on answers, two pointers and simple graphs.',
      'Your profile shows 1200 or more.',
    ],
    ['A team contest', 'Find two others and practise one full contest together.', 'You took part in a team contest.'],
  ],
};
/** Honest steps to a first income. No step promises an amount. */
const INCOME: LadderT = {
  k: 'ladder',
  id: 'income',
  n: 'First income',
  why: 'Being paid once for real work teaches more than any course on earning.',
  rungs: [
    [
      'Choose one thing people pay for',
      'Look at ten real offers for beginners and write down what they ask for.',
      'One skill written down, with ten offers that need it.',
    ],
    [
      'One thing to show',
      'Build one small, finished thing with that skill and put it online.',
      'A link that anyone can open.',
    ],
    [
      'One job for someone you know',
      'Do one small, real job with a clear end, and ask for an honest opinion.',
      'It is in use, and you have their words.',
    ],
    [
      'Ask for work',
      'Write to ten people or places, each message made for them.',
      'Ten sent, and every answer written down.',
    ],
    [
      'The first paid work',
      'Agree on the work, the day and the price in writing before you begin.',
      'Money received for finished work.',
    ],
    ['A second one', 'Ask the first person who else needs this.', 'A second person paid you.'],
  ],
};

const MWF = [1, 3, 5],
  TTS = [2, 4, 6];
const PARTS: Record<number, Part[]> = {
  1: [
    {
      k: 'phase',
      id: 'y1a',
      n: 'One language, properly',
      a: [0, 1],
      b: [4, 15],
      aim: 'Write small programs in one language without looking things up.',
      end: 'You can write a 50 line program from a blank file.',
    },
    {
      k: 'phase',
      id: 'y1b',
      n: 'First data structures',
      a: [5, 1],
      b: [9, 31],
      aim: 'Arrays, strings, sorting and searching, solved alone.',
      end: 'Easy problems on lists and strings feel normal.',
    },
    {
      k: 'phase',
      id: 'y1c',
      n: 'The first summer',
      a: [10, 1],
      b: [11, 31],
      aim: 'Build one thing you finish, and close gaps from the year.',
      end: 'One finished project with a link.',
    },
    { k: 'habit', id: 'y1a-code', ph: 'y1a', n: 'Write one small program', days: MWF, m: 30 },
    { k: 'habit', id: 'y1c-build', ph: 'y1c', n: 'Build your project', days: [1, 2, 3, 4, 5], m: 60 },
    { k: 'mile', id: 'y1-40', n: '40 problems solved alone', by: [5, 31], src: 'practice', to: 40 },
    { k: 'mile', id: 'y1-100', n: '100 problems solved alone', by: [10, 30], src: 'practice', to: 100 },
    { k: 'mile', id: 'y1-git', n: 'First project on GitHub', by: [11, 20], src: 'yes' },
    CONTESTS,
  ],
  2: [
    {
      k: 'phase',
      id: 'y2a',
      n: 'Data structures in depth',
      a: [0, 1],
      b: [4, 15],
      aim: 'Linked lists, stacks, trees and recursion until you can write them alone.',
      end: 'Tree problems no longer need a video first.',
    },
    {
      k: 'phase',
      id: 'y2b',
      n: 'Choose a direction',
      a: [5, 1],
      b: [9, 31],
      aim: 'Try two fields for a month each, and choose one to go deeper.',
      end: 'One field chosen, with a project begun in it.',
    },
    {
      k: 'phase',
      id: 'y2c',
      n: 'A summer of real work',
      a: [10, 1],
      b: [11, 31],
      aim: 'An internship, open source, or a project that other people use.',
      end: 'Something real you can talk about in an interview.',
    },
    { k: 'habit', id: 'y2a-dsa', ph: 'y2a', n: 'Go over one old problem', days: TTS, m: 25 },
    { k: 'habit', id: 'y2b-proj', ph: 'y2b', n: 'Work on your project', days: [3, 6], m: 60 },
    { k: 'mile', id: 'y2-150', n: '150 problems solved alone', by: [5, 31], src: 'practice', to: 150 },
    { k: 'mile', id: 'y2-250', n: '250 problems solved alone', by: [10, 30], src: 'practice', to: 250 },
    { k: 'mile', id: 'y2-pr', n: 'First change accepted in an open source project', by: [8, 31], src: 'yes' },
    { k: 'mile', id: 'y2-cv', n: 'One page about you, read by two seniors', by: [6, 15], src: 'yes' },
    CONTESTS,
    INCOME,
  ],
  3: [
    {
      k: 'phase',
      id: 'y3a',
      n: 'Ready for interviews',
      a: [0, 1],
      b: [4, 15],
      aim: 'Graphs and dynamic programming, and the core subjects interviews ask about.',
      end: 'You can solve a medium problem aloud in 30 minutes.',
    },
    {
      k: 'phase',
      id: 'y3b',
      n: 'Internship season',
      a: [5, 1],
      b: [9, 31],
      aim: 'Apply every week, on campus and off campus, and learn from every answer.',
      end: 'An internship, or a clear list of what was missing.',
    },
    {
      k: 'phase',
      id: 'y3c',
      n: 'The internship summer',
      a: [10, 1],
      b: [11, 31],
      aim: 'Do real work well, and write down what you did.',
      end: 'A finished piece of work with someone who can speak for you.',
    },
    { k: 'habit', id: 'y3a-aloud', ph: 'y3a', n: 'One problem solved aloud', days: TTS, m: 35 },
    { k: 'habit', id: 'y3a-core', ph: 'y3a', n: 'Core subject questions', days: [0], m: 60 },
    { k: 'habit', id: 'y3b-apply', ph: 'y3b', n: 'Send applications', days: [1, 4], m: 40 },
    { k: 'mile', id: 'y3-300', n: '300 problems solved alone', by: [4, 15], src: 'practice', to: 300 },
    { k: 'mile', id: 'y3-mock', n: 'Practice interviews done', by: [5, 31], src: 'typed', to: 5, un: 'interviews' },
    { k: 'mile', id: 'y3-app', n: 'Applications sent', by: [8, 31], src: 'typed', to: 40, un: 'applications' },
    CONTESTS,
    INCOME,
  ],
  4: [
    {
      k: 'phase',
      id: 'y4a',
      n: 'Placement season',
      a: [0, 1],
      b: [4, 15],
      aim: 'Interviews first. Everything else gets the smallest honest share.',
      end: 'An offer, or a plan for the second half with names on it.',
    },
    {
      k: 'phase',
      id: 'y4b',
      n: 'The final project',
      a: [5, 1],
      b: [9, 15],
      aim: 'Finish the project early, and keep looking for the work you want.',
      end: 'The project is handed in, and you know what comes next.',
    },
    { k: 'habit', id: 'y4a-re', ph: 'y4a', n: 'Go over old problems', days: MWF, m: 30 },
    { k: 'habit', id: 'y4a-apply', ph: 'y4a', n: 'Send applications', days: [2, 6], m: 40 },
    { k: 'habit', id: 'y4b-proj', ph: 'y4b', n: 'Final project', days: [1, 3, 5], m: 90 },
    { k: 'mile', id: 'y4-mock', n: 'Practice interviews done', by: [2, 15], src: 'typed', to: 10, un: 'interviews' },
    { k: 'mile', id: 'y4-app', n: 'Applications sent', by: [5, 31], src: 'typed', to: 60, un: 'applications' },
    { k: 'mile', id: 'y4-draft', n: 'First full draft of the project report', by: [7, 31], src: 'yes' },
    INCOME,
  ],
};

export interface TemplatePart {
  id: string;
  kind: Part['k'];
  n: string;
  /** one line with its dates, or how often */
  about: string;
  /** a habit needs its phase: ticking it ticks that too */
  needs: string | null;
  /** already in the student's plan */
  have: boolean;
}
export interface Template {
  year: number;
  n: string;
  what: string;
  /** the year the student is in now */
  yours: boolean;
  parts: TemplatePart[];
}
const NAMES = ['First year', 'Second year', 'Third year', 'Final year'];
const WHAT = [
  'One language, the first hundred problems, one finished project.',
  'Data structures in depth, a direction, and the first real work.',
  'Interviews and applications, on campus and off campus.',
  'Placement, the final project, and what comes after.',
];

/** 1 August of that year of the course. Without a known start it is counted from today's academic year. */
function august(w: World, year: number, today: string): number {
  const s = courseStart(w);
  if (s) return Number(s.d.slice(0, 4)) + year - 1;
  const y = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) >= 7 ? y : y - 1;
}
const dayAt = (y: number, [m, d]: Rel) => {
  const last = new Date(y, 7 + m + 1, 0).getDate();
  return iso(new Date(y, 7 + m, Math.min(d, last)));
};
const rowId = (id: string) => 'tp-' + id;
/** A template's year for this student: a course of three or five years still has one final year. */
const yearIn = (t: number, len: number) => (t === 4 ? len || 4 : t);
const over = (p: Part, y: number, today: string, year: Part[]): boolean => {
  if (p.k === 'mile') return dayAt(y, p.by) <= addDays(today, 6);
  if (p.k === 'phase') return dayAt(y, p.b) <= addDays(today, 6);
  if (p.k === 'habit')
    return over(
      year.find((x) => x.k === 'phase' && x.id === p.ph)!,
      y,
      today,
      year,
    );
  return false;
};
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** What can be picked today, for every year. Parts that are over, or need more problems than are left, aren't there. */
export function templates(w: World, parts: Parts, len: number, today: string): Template[] {
  const now = courseStart(w)
    ? Math.max(1, Number(today.slice(0, 4)) - august(w, 1, today) + (Number(today.slice(5, 7)) >= 8 ? 1 : 0))
    : 0;
  const have = new Set([
    ...[...parts.phases, ...parts.miles, ...parts.ladders].map((x) => x.id),
    ...w.tasks.map((t) => t.id),
  ]);
  return [1, 2, 3, 4].map((t) => {
    const y = august(w, yearIn(t, len), today),
      own = PARTS[t];
    return {
      year: t,
      n: NAMES[t - 1],
      what: WHAT[t - 1],
      yours: now > 0 && now === yearIn(t, len),
      parts: own
        .filter((p) => !over(p, y, today, own))
        .map((p): TemplatePart => ({
          id: p.id,
          kind: p.k,
          n: p.n,
          needs: p.k === 'habit' ? p.ph : null,
          have: have.has(rowId(p.id)),
          about:
            p.k === 'phase'
              ? `${shortDate(dayAt(y, p.a))} to ${shortDate(dayAt(y, p.b))}. ${p.aim}`
              : p.k === 'mile'
                ? `By ${shortDate(dayAt(y, p.by))}`
                : p.k === 'habit'
                  ? `${p.days.map((d) => DAY[d]).join(', ')}, ${p.m}\u00a0min`
                  : `${count(p.rungs.length, 'step')}. ${p.why}`,
        })),
    };
  });
}

/**
 * Adds the parts the student ticked. The ids are fixed, so picking a part twice, or on two devices, gives it once.
 * "solved" is how many problems are solved alone already: a milestone below that is left out.
 */
export function pickParts(year: number, ids: string[], w: World, parts: Parts, len: number, today: string): Act {
  const own = PARTS[year];
  if (!own) return nothing;
  const y = august(w, yearIn(year, len), today),
    solved = [...w.probs.values()].filter((p) => p.st === 'solo').length,
    want = new Set(ids);
  for (const p of own) if (p.k === 'habit' && want.has(p.id)) want.add(p.ph);
  const there = new Set([...parts.phases, ...parts.miles, ...parts.ladders, ...w.tasks].map((x) => x.id)),
    out: Change[] = [],
    put = (b: string, id: string, f: Record<string, Flat>) => {
      out.push({ b, id: rowId(id), f: { ...f, del: null } });
    };
  let n = 0;
  for (const p of own) {
    if (!want.has(p.id) || there.has(rowId(p.id)) || over(p, y, today, own)) continue;
    if (p.k === 'mile' && p.src === 'practice' && solved >= p.to!) continue;
    n++;
    if (p.k === 'phase')
      put('setup', p.id, { k: 'phase', n: p.n, a: dayAt(y, p.a), b: dayAt(y, p.b), aim: p.aim, end: p.end });
    else if (p.k === 'mile') {
      const by = dayAt(y, p.by),
        begin = `${y}-08-01`;
      put('setup', p.id, {
        k: 'mile',
        n: p.n,
        src: p.src,
        to: p.to || 1,
        by,
        un: p.un || null,
        ref: p.ref || null,
        // a goal of a later year begins with that year, not today
        from: begin > today ? begin : today,
        v0: p.src === 'practice' ? solved : 0,
        ...(p.src === 'typed' ? { v: 0, at: today } : {}),
      });
    } else if (p.k === 'habit') {
      const ph = own.find((x): x is PhaseT => x.k === 'phase' && x.id === p.ph)!,
        a = dayAt(y, ph.a);
      put('tasks', p.id, {
        k: 'task',
        n: p.n,
        rep: p.days,
        m: p.m,
        from: a > today ? a : today,
        until: dayAt(y, ph.b),
        ph: rowId(ph.id),
      });
    } else {
      put('setup', p.id, { k: 'ladder', n: p.n, why: p.why, o: parts.ladders.length + n });
      p.rungs.forEach(([name, does, closes], i) =>
        put('setup', `${p.id}-${i + 1}`, { k: 'rung', l: rowId(p.id), n: name, act: does, cl: closes, o: i, d: null }),
      );
    }
  }
  return n ? act(out, `Added ${count(n, 'part')} to your road`) : nothing;
}
