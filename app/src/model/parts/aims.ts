// Ready roads for one aim: an internship, a placement, GATE, higher studies, research, an own product, open source.
// Each is laid between today and the day the aim falls on for this student, so that a first year and a third year both get
// a road that fits the time they really have. Nothing is added by itself: the student sees every part first.

import { addDays, gap, isDate, shortDate, toDate } from '../dates';
import type { Change, Flat, World } from '../types';
import { courseStart } from './roadmap';
import { act, count, nothing, type Act } from './shared';
import type { Parts } from './types';

interface StageMile {
  id: string;
  /** "{n}" stands for the number */
  n: string;
  /** its place in the stage, 0 to 1 */
  at: number;
  src: 'typed' | 'practice' | 'yes';
  to?: number;
  un?: string;
  /** at most so many a week, so that the number fits the time that is left */
  pace?: number;
  /** a fixed day before the aim's own day, such as a registration: [month, day] */
  on?: [number, number];
}
interface Stage {
  id: string;
  n: string;
  /** the weeks it should have. 0: it takes whatever time is left, and falls away when there is none. */
  w: number;
  aim: string;
  end: string;
  habits: [id: string, n: string, days: number[], m: number][];
  miles: StageMile[];
}
export interface Aim {
  id: string;
  /** the goal as it stands on the road */
  n: string;
  what: string;
  /** what its day means, said beside the date */
  day: string;
  /** good to know, true in most years */
  tip: string;
  /** comes first when more than a year is left before the rest */
  early?: Stage;
  stages: Stage[];
}
/** The last day of the course, and the day the aim falls on for a course that ends then. */
type Target = (end: string, today: string) => string;
const year = (d: string) => Number(d.slice(0, 4));
/** The first of these days of the year that leaves enough time. */
const next = (first: string, today: string, least: number) => {
  let d = first;
  while (gap(today, d) < least) d = `${year(d) + 1}${d.slice(4)}`;
  return d;
};
/** Courses end in summer: the last study year begins in the autumn before. */
const autumn = (end: string) => (Number(end.slice(5, 7)) >= 4 ? year(end) - 1 : year(end) - 2);

const TARGET: Record<string, Target> = {
  internship: (end, t) => next(`${autumn(end)}-06-01`, t, 75),
  placement: (end, t) => next(`${autumn(end)}-12-15`, t, 75),
  gate: (end, t) => next(`${autumn(end) + 1}-02-07`, t, 60),
  higher: (end, t) => next(`${autumn(end)}-12-15`, t, 90),
  research: (end, t) => next(`${autumn(end)}-07-31`, t, 100),
  open: (_, t) => next(`${year(t)}-03-30`, t, 75),
  product: (_, t) => addDays(t, 270),
};

export const AIMS: Aim[] = [
  {
    id: 'internship',
    n: 'An internship',
    what: 'Real work in a company or a lab for one summer, and often the shortest way to a job offer.',
    day: 'The day it should begin',
    tip: 'Many summer places are filled between August and March, on campus and off campus.',
    early: {
      id: 'begin',
      n: 'First steps',
      w: 0,
      aim: 'Write small programs without looking things up, and finish one small thing.',
      end: 'A blank file no longer scares you, and one small project is online.',
      habits: [['small', 'Write one small program', [1, 3, 5], 30]],
      miles: [
        { id: 'git', n: 'First small project on GitHub', at: 0.6, src: 'yes' },
        { id: 'zero', n: '{n} problems solved alone', at: 1, src: 'practice', to: 60, pace: 1.5 },
      ],
    },
    stages: [
      {
        id: 'base',
        n: 'A strong base',
        w: 0,
        aim: 'One language, and problems on lists, strings and hashing, solved alone.',
        end: 'Easy problems feel normal, and one project has begun.',
        habits: [['code', 'One problem, solved alone', [1, 3, 5], 40]],
        miles: [{ id: 'first', n: '{n} problems solved alone', at: 1, src: 'practice', to: 120, pace: 4 }],
      },
      {
        id: 'show',
        n: 'Something to show',
        w: 6,
        aim: 'Finish one project that others can open, and put yourself on one page.',
        end: 'A link that works, and a resume two seniors have read.',
        habits: [['proj', 'Work on the project', [0, 6], 90]],
        miles: [
          { id: 'link', n: 'A finished project with a link', at: 0.75, src: 'yes' },
          { id: 'cv', n: 'Resume read by two seniors', at: 1, src: 'yes' },
        ],
      },
      {
        id: 'apply',
        n: 'Applications',
        w: 14,
        aim: 'Send a few good ones every week, on campus and off campus, and learn from each answer.',
        end: 'Interviews are on the calendar.',
        habits: [
          ['send', 'Send applications', [2, 5], 45],
          ['loud', 'One problem solved aloud', [1, 3], 35],
        ],
        miles: [
          { id: 'sent', n: '{n} applications sent', at: 1, src: 'typed', to: 40, un: 'applications', pace: 3.5 },
          { id: 'more', n: '{n} problems solved alone', at: 1, src: 'practice', to: 250, pace: 4 },
        ],
      },
      {
        id: 'talk',
        n: 'Interviews',
        w: 5,
        aim: 'Practise aloud, keep one page of your mistakes, and say yes to real interviews.',
        end: 'An offer, or a clear list of what was missing.',
        habits: [['mock', 'One practice interview', [6], 60]],
        miles: [
          { id: 'mocks', n: '{n} practice interviews done', at: 0.8, src: 'typed', to: 5, un: 'interviews', pace: 1.5 },
          { id: 'offer', n: 'An offer accepted', at: 1, src: 'yes' },
        ],
      },
    ],
  },
  {
    id: 'placement',
    n: 'A job by graduation',
    what: 'Campus placement and off campus applications, prepared early enough to stay calm.',
    day: 'The day you want an offer by',
    tip: 'On many campuses the season begins around August of the final year. Ask your placement cell for the real dates.',
    early: {
      id: 'begin',
      n: 'First steps',
      w: 0,
      aim: 'One language and the first data structures, a little every week, and good marks.',
      end: 'Easy problems feel normal, and your CGPA clears the usual cut-offs.',
      habits: [['small', 'One problem, solved alone', [2, 4, 6], 35]],
      miles: [
        { id: 'git', n: 'First small project on GitHub', at: 0.5, src: 'yes' },
        { id: 'zero', n: '{n} problems solved alone', at: 1, src: 'practice', to: 80, pace: 1.5 },
      ],
    },
    stages: [
      {
        id: 'dsa',
        n: 'Data structures in depth',
        w: 0,
        aim: 'Trees, graphs and dynamic programming until you can write them alone.',
        end: 'You can solve a medium problem aloud in 30 minutes.',
        habits: [['code', 'One problem, solved alone', [1, 3, 5], 45]],
        miles: [{ id: 'first', n: '{n} problems solved alone', at: 1, src: 'practice', to: 200, pace: 4 }],
      },
      {
        id: 'core',
        n: 'The core subjects',
        w: 12,
        aim: 'Operating systems, databases, networks and object oriented design, the way interviews ask about them.',
        end: 'You can answer the usual questions of all four without notes.',
        habits: [
          ['core', 'Core subject questions, aloud', [2, 4], 45],
          ['proj', 'Work on a project you can explain', [6], 90],
        ],
        miles: [
          { id: 'four', n: '{n} core subjects ready', at: 1, src: 'typed', to: 4, un: 'subjects' },
          { id: 'cv', n: 'Resume read by two seniors', at: 0.8, src: 'yes' },
        ],
      },
      {
        id: 'season',
        n: 'Placement season',
        w: 16,
        aim: 'Interviews first. Tests, applications and practice every week, and one page of what went wrong.',
        end: 'An offer you want, or a plan for the second half with names on it.',
        habits: [
          ['test', 'One timed aptitude or coding test', [0], 90],
          ['send', 'Send applications', [2, 6], 40],
          ['old', 'Go over old problems', [1, 4], 30],
        ],
        miles: [
          {
            id: 'mocks',
            n: '{n} practice interviews done',
            at: 0.4,
            src: 'typed',
            to: 10,
            un: 'interviews',
            pace: 1.5,
          },
          { id: 'sent', n: '{n} applications sent', at: 0.9, src: 'typed', to: 50, un: 'applications', pace: 3.5 },
          { id: 'offer', n: 'An offer accepted', at: 1, src: 'yes' },
        ],
      },
    ],
  },
  {
    id: 'gate',
    n: 'GATE',
    what: "One paper on ten subjects of your course, for a master's degree or a public sector job.",
    day: 'The day of the paper',
    tip: 'It is held in February, and the registration is usually open in September. You may write it from your third year on.',
    early: {
      id: 'begin',
      n: 'Good foundations',
      w: 0,
      aim: 'Mathematics, programming and digital logic come early in your course and count in the paper. Learn them once, properly.',
      end: 'Short notes you can still read two years later.',
      habits: [['notes', "Half a page of notes on this week's topic", [6], 40]],
      miles: [
        { id: 'maths', n: 'Short notes for mathematics', at: 0.6, src: 'yes' },
        { id: 'prog', n: 'Short notes for programming and data structures', at: 1, src: 'yes' },
      ],
    },
    stages: [
      {
        id: 'along',
        n: 'Along with your course',
        w: 0,
        aim: 'Learn each GATE subject properly while your college teaches it.',
        end: 'Old questions on the subjects you had no longer surprise you.',
        habits: [['old', "Old GATE questions on this week's topic", [6], 60]],
        miles: [{ id: 'half', n: '{n} GATE subjects studied once', at: 1, src: 'typed', to: 5, un: 'subjects' }],
      },
      {
        id: 'each',
        n: 'One subject after another',
        w: 28,
        aim: 'Every subject once from start to end, with short notes and all its old questions.',
        end: 'All ten subjects are done once, and your notes fit in one folder.',
        habits: [['study', 'GATE subject of the month', [1, 2, 3, 4, 5], 90]],
        miles: [
          { id: 'reg', n: 'Registration sent', at: 0.5, src: 'yes', on: [9, 25] },
          { id: 'all', n: '{n} GATE subjects finished', at: 1, src: 'typed', to: 10, un: 'subjects' },
        ],
      },
      {
        id: 'tests',
        n: 'Full tests',
        w: 9,
        aim: 'One full test a week in real time, then every mistake again from a blank page.',
        end: 'Your marks stopped jumping, and you know which questions to leave.',
        habits: [
          ['test', 'One full test in real time', [0], 180],
          ['wrong', 'The mistakes of the last test, again', [2, 4], 60],
        ],
        miles: [{ id: 'taken', n: '{n} full tests taken', at: 0.95, src: 'typed', to: 10, un: 'tests', pace: 1.2 }],
      },
    ],
  },
  {
    id: 'higher',
    n: 'Admission to higher studies',
    what: "A master's degree or a doctorate, in India or abroad: marks, a direction, tests, letters, applications.",
    day: 'The first deadline',
    tip: 'Many places abroad close between December and February for the next autumn. Check each page, they differ.',
    early: {
      id: 'begin',
      n: 'Look around',
      w: 0,
      aim: 'Try two fields for a few weeks each, and keep your marks up while you do.',
      end: 'One field you would like to go deeper in.',
      habits: [['look', 'One lecture or article outside your courses', [0], 45]],
      miles: [{ id: 'two', n: 'Two fields tried, one chosen', at: 0.8, src: 'yes' }],
    },
    stages: [
      {
        id: 'marks',
        n: 'Marks and a direction',
        w: 0,
        aim: 'Keep your CGPA healthy, and find the field you want to go deep in.',
        end: 'You can say in two sentences what you want to study, and why.',
        habits: [['read', 'Read one paper or lecture in your field', [0], 60]],
        miles: [
          { id: 'cgpa', n: 'CGPA of {n}', at: 1, src: 'typed', to: 8.5, un: 'CGPA' },
          { id: 'work', n: 'One project in that field, with a link', at: 0.8, src: 'yes' },
        ],
      },
      {
        id: 'list',
        n: 'A list of places',
        w: 9,
        aim: 'Know where you want to go, what it costs, and what each place asks for.',
        end: 'A list with names, deadlines, costs and scholarships.',
        habits: [['look', 'Research two places', [6], 60]],
        miles: [
          { id: 'where', n: 'Decide: India, abroad, or work first', at: 0.5, src: 'yes' },
          { id: 'ten', n: '{n} places written down', at: 1, src: 'typed', to: 10, un: 'places' },
        ],
      },
      {
        id: 'letters',
        n: 'Tests and letters',
        w: 12,
        aim: 'Take the tests your places ask for, and ask teachers for letters early.',
        end: 'Scores are in, and three teachers have said yes.',
        habits: [['test', 'Prepare for the test', [1, 3, 5], 60]],
        miles: [
          { id: 'ask', n: '{n} teachers said yes to a letter', at: 0.7, src: 'typed', to: 3, un: 'teachers' },
          { id: 'score', n: 'The tests my places ask for are taken', at: 1, src: 'yes' },
        ],
      },
      {
        id: 'write',
        n: 'Applications',
        w: 7,
        aim: 'One honest statement, then made to fit each place.',
        end: 'Everything is sent a week before its deadline.',
        habits: [['write', 'Write on the applications', [0, 2, 4], 60]],
        miles: [
          { id: 'sop', n: 'Statement read by two people', at: 0.5, src: 'yes' },
          { id: 'sent', n: '{n} applications sent', at: 1, src: 'typed', to: 8, un: 'applications', pace: 2 },
        ],
      },
    ],
  },
  {
    id: 'research',
    n: 'A summer of research',
    what: 'Work with a professor on a question nobody has answered yet, and a page with your name on it.',
    day: 'The day the summer ends',
    tip: 'Many summer programmes in India close between November and March. Professors also answer good messages all year.',
    early: {
      id: 'begin',
      n: 'Find a field',
      w: 0,
      aim: 'Read widely, ask your teachers what they work on, and learn the tools of one field.',
      end: 'One field, and one teacher who knows your name.',
      habits: [['look', 'One talk or article on research', [0], 45]],
      miles: [
        { id: 'ask', n: 'Asked a teacher about their research', at: 0.3, src: 'yes' },
        { id: 'one', n: 'One field chosen', at: 0.9, src: 'yes' },
      ],
    },
    stages: [
      {
        id: 'read',
        n: 'Read, and rebuild one result',
        w: 0,
        aim: 'Choose one question, read around it, and rebuild one published result yourself.',
        end: 'You can explain five papers of your field, and one of them runs on your laptop.',
        habits: [['read', 'Read one paper, write half a page', [0, 3], 60]],
        miles: [
          {
            id: 'papers',
            n: '{n} papers read, with half a page on each',
            at: 0.8,
            src: 'typed',
            to: 12,
            un: 'papers',
            pace: 1,
          },
          { id: 'again', n: 'One published result rebuilt, code online', at: 1, src: 'yes' },
        ],
      },
      {
        id: 'ask',
        n: 'Ask for a place',
        w: 8,
        aim: 'Write to people whose work you have read, and apply to the summer programmes.',
        end: 'One yes, with a name and a topic.',
        habits: [['ask', 'Write to two professors', [2, 5], 45]],
        miles: [
          { id: 'sent', n: '{n} professors written to', at: 0.7, src: 'typed', to: 15, un: 'messages', pace: 2 },
          { id: 'yes', n: 'A place for the summer', at: 1, src: 'yes' },
        ],
      },
      {
        id: 'work',
        n: 'The work itself',
        w: 10,
        aim: 'A little every day, one page a week on what you tried, and questions asked early.',
        end: 'A report, a poster or a paper with your name on it.',
        habits: [['note', 'One page: what I tried this week', [6], 45]],
        miles: [{ id: 'page', n: 'A report or a poster with my name', at: 1, src: 'yes' }],
      },
    ],
  },
  {
    id: 'product',
    n: 'My own product',
    what: 'Something small that people use and pay for. It teaches more than any course, also when it fails.',
    day: 'The day you look back and decide',
    tip: 'Talk to people before you build. Most products fail because nobody needed them, not because of the code.',
    stages: [
      {
        id: 'ask',
        n: 'Find a real problem',
        w: 5,
        aim: 'Ask people about their last bad day with it, not about your idea.',
        end: 'One sentence: who has the problem, and what they do about it today.',
        habits: [['ask', 'Talk to two people', [3, 6], 45]],
        miles: [
          {
            id: 'asked',
            n: '{n} people asked about the problem',
            at: 0.9,
            src: 'typed',
            to: 15,
            un: 'people',
            pace: 4,
          },
          { id: 'line', n: 'The problem in one sentence', at: 1, src: 'yes' },
        ],
      },
      {
        id: 'build',
        n: 'The smallest useful version',
        w: 10,
        aim: 'One thing that solves the problem, finished and online. Leave out everything else.',
        end: 'A stranger can use it without your help.',
        habits: [['build', 'Build', [0, 2, 4, 6], 90]],
        miles: [
          { id: 'one', n: 'One person uses it while I watch', at: 0.6, src: 'yes' },
          { id: 'live', n: 'First version online', at: 1, src: 'yes' },
        ],
      },
      {
        id: 'users',
        n: 'People who come back',
        w: 0,
        aim: 'Show it every week, fix what stops people, and ask for money early.',
        end: 'Some use it every week, and somebody has paid.',
        habits: [
          ['show', 'Show it to three new people', [6], 60],
          ['fix', 'Fix what stopped someone', [1, 3], 60],
        ],
        miles: [
          { id: 'paid', n: 'The first payment', at: 0.5, src: 'yes' },
          { id: 'week', n: '{n} people use it every week', at: 1, src: 'typed', to: 20, un: 'people' },
        ],
      },
    ],
  },
  {
    id: 'open',
    n: 'A part in open source',
    what: 'Your changes in a project that thousands use, read by people who know more than you.',
    day: 'The day you want to have a part in it',
    tip: 'Google Summer of Code took applications in the second half of March in recent years. The work counts without it too.',
    stages: [
      {
        id: 'learn',
        n: 'Find your project',
        w: 0,
        aim: 'Use Git every day, choose one project you use yourself, and get it running.',
        end: 'It runs on your laptop, and you have read its guide for newcomers.',
        habits: [['git', "Read the project's code and its open questions", [2, 6], 45]],
        miles: [
          { id: 'git', n: 'My own work is on GitHub', at: 0.5, src: 'yes' },
          { id: 'runs', n: 'One project chosen, running on my laptop', at: 1, src: 'yes' },
        ],
      },
      {
        id: 'first',
        n: 'First changes',
        w: 6,
        aim: 'Begin with something small: a wrong sentence, a missing test, a bug others can repeat.',
        end: 'People in the project know your name.',
        habits: [['fix', 'Work on one open question', [2, 4, 6], 60]],
        miles: [
          { id: 'one', n: 'The first change accepted', at: 0.7, src: 'yes' },
          { id: 'four', n: '{n} changes accepted', at: 1, src: 'typed', to: 3, un: 'changes' },
        ],
      },
      {
        id: 'plan',
        n: 'A proposal of your own',
        w: 5,
        aim: 'Write down one larger piece of work, and let somebody in the project tear it apart.',
        end: 'A plan with weeks on it that the project wants.',
        habits: [['write', 'Write on the proposal', [0, 3], 60]],
        miles: [
          { id: 'seen', n: 'Proposal read by someone in the project', at: 0.7, src: 'yes' },
          { id: 'sent', n: 'Proposal sent', at: 1, src: 'yes' },
        ],
      },
    ],
  },
];

const rowId = (aim: string, id: string) => `am-${aim}-${id}`;
/** The day the aim falls on for this student. It can be changed before anything is added. */
export function aimDay(id: string, w: World, len: number, today: string): string {
  const s = courseStart(w),
    end = s ? addDays(`${year(s.d) + len}${s.d.slice(4)}`.replace(/-02-29$/, '-02-28'), -1) : addDays(today, 730);
  return TARGET[id](end, today);
}

export interface AimPart {
  id: string;
  kind: 'phase' | 'mile' | 'habit';
  n: string;
  about: string;
  /** a habit needs its phase */
  needs: string | null;
  have: boolean;
  a: string;
  b: string;
}
export interface AimPlan {
  aim: Aim;
  by: string;
  days: number;
  parts: AimPart[];
  /** minutes a week, for the fullest stretch */
  most: number;
  /** what the student should know before saying yes. Empty when the time is enough. */
  tight: string;
}
interface Laid {
  s: Stage;
  a: string;
  b: string;
}
/** Lays the stages between today and the day. When the time is short every stage gets its share, and the first may go. */
function lay(aim: Aim, today: string, by: string): { l: Laid[]; tight: boolean } {
  const days = Math.max(14, gap(today, by)),
    fixed = aim.stages.reduce((n, s) => n + s.w * 7, 0),
    rest = days - fixed,
    // two weeks are the least that a stage with whatever is left can be
    fits = rest >= 14,
    early = aim.early && rest > 300 ? aim.early : null,
    keep = [...(early ? [early] : []), ...aim.stages.filter((s) => s.w || fits)],
    scale = fits ? 1 : days / fixed;
  let at = 0;
  const l = keep.map((s, i): Laid => {
    const a = Math.round(at);
    at += s.w ? s.w * 7 * scale : !early ? rest : rest * (s === early ? 0.45 : 0.55);
    const b = i === keep.length - 1 ? days : Math.round(at) - 1;
    return { s, a: addDays(today, a), b: addDays(today, Math.max(a, b)) };
  });
  return { l, tight: scale < 0.75 };
}
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const five = (x: number) => (x < 12 ? Math.round(x) : Math.round(x / 5) * 5);
interface Ready extends AimPart {
  row: { b: string; f: Record<string, Flat> };
}
function build(
  id: string,
  by: string,
  w: World,
  parts: Parts,
  today: string,
  before: number,
): { aim: Aim; l: Ready[]; tight: boolean } | null {
  const aim = AIMS.find((x) => x.id === id);
  if (!aim || !isDate(by) || gap(today, by) < 14) return null;
  const { l, tight } = lay(aim, today, by),
    have = new Set([...parts.phases, ...parts.miles, ...w.tasks].map((x) => x.id)),
    solved = [...w.probs.values()].filter((p) => p.st === 'solo' && !(before && p.pre)).length + before,
    out: Ready[] = [];
  let last = solved; // two milestones on problems build on each other
  for (const { s, a, b } of l) {
    const ph = rowId(id, s.id),
      put = (x: Omit<Ready, 'have'>) => out.push({ ...x, have: have.has(x.id) });
    put({
      id: ph,
      kind: 'phase',
      n: s.n,
      about: s.aim,
      needs: null,
      a,
      b,
      row: { b: 'setup', f: { k: 'phase', n: s.n, a, b, aim: s.aim, end: s.end } },
    });
    for (const [hid, n, days, m] of s.habits)
      put({
        id: rowId(id, `${s.id}-h-${hid}`),
        kind: 'habit',
        n,
        about: `${days.length === 7 ? 'Every day' : days.map((d) => DAY[d]).join(', ')}, ${m}\u00a0min`,
        needs: ph,
        a,
        b,
        row: { b: 'tasks', f: { k: 'task', n, rep: days, m, from: a, until: b, ph } },
      });
    for (const m of s.miles) {
      let d = addDays(a, Math.round(gap(a, b) * m.at));
      if (m.on) {
        // the last such day before the aim itself
        const y =
          year(by) -
          (`${by.slice(5)}` > `${String(m.on[0]).padStart(2, '0')}-${String(m.on[1]).padStart(2, '0')}` ? 0 : 1);
        d = `${y}-${String(m.on[0]).padStart(2, '0')}-${String(m.on[1]).padStart(2, '0')}`;
      }
      if (gap(today, d) < 6) continue;
      const weeks = gap(m.src === 'practice' ? today : a, d) / 7;
      let to = m.to || 1;
      if (m.src === 'practice') {
        // from where the student stands, and no more than fits
        to = Math.min(Math.max(m.to!, solved + 40, five(last + weeks)), five(solved + weeks * m.pace!));
        if (to < last + 5) continue;
        last = to;
      } else if (m.pace) to = Math.max(1, Math.min(to, five(weeks * m.pace)));
      const n = m.n.replace('{n}', String(to));
      put({
        id: rowId(id, `${s.id}-${m.id}`),
        kind: 'mile',
        n,
        about: `By ${shortDate(d)}${year(d) !== year(today) ? ` ${year(d)}` : ''}`,
        needs: null,
        a: d,
        b: d,
        row: {
          b: 'setup',
          f: {
            k: 'mile',
            n,
            g: rowId(id, 'goal'),
            src: m.src,
            to,
            by: d,
            un: m.un || null,
            from: a > today && m.src !== 'practice' ? a : today,
            v0: m.src === 'practice' ? solved : m.un === 'CGPA' ? null : 0,
            ...(m.src === 'practice' && before ? { pre: before } : {}),
            ...(m.src === 'typed' && m.un !== 'CGPA' ? { v: 0, at: today } : {}),
          },
        },
      });
    }
  }
  return { aim, l: out, tight };
}
/** The whole road to one aim, to be read before it is taken. Null when the day is too near. */
export function aimPlan(id: string, by: string, w: World, parts: Parts, today: string, before = 0): AimPlan | null {
  const x = build(id, by, w, parts, today, before);
  if (!x) return null;
  const load = new Map<string, number>();
  for (const p of x.l)
    if (p.kind === 'habit')
      load.set(p.needs!, (load.get(p.needs!) || 0) + (p.row.f.rep as number[]).length * Number(p.row.f.m));
  return {
    aim: x.aim,
    by,
    days: gap(today, by),
    parts: x.l.map(({ row: _, ...p }) => (void _, p)),
    most: Math.max(0, ...load.values()),
    tight: x.tight
      ? 'This is less time than the road usually needs, so every stretch is shorter. A later day makes it calmer.'
      : '',
  };
}
/** Puts the chosen parts and the goal itself on the road, in one step. Ids are fixed, so nothing comes twice. */
export function takeAim(id: string, by: string, ids: string[], w: World, parts: Parts, today: string, before = 0): Act {
  const x = build(id, by, w, parts, today, before);
  if (!x) return nothing;
  const want = new Set(ids);
  for (const p of x.l) if (p.needs && want.has(p.id)) want.add(p.needs);
  const goal = rowId(id, 'goal'),
    use = x.l.filter((p) => want.has(p.id) && !p.have),
    old = parts.goals.find((g) => g.id === goal);
  const out: Change[] = [
    ...(old
      ? []
      : [
          {
            b: 'setup',
            id: goal,
            f: {
              k: 'goal',
              n: x.aim.n,
              by,
              o: Math.max(-1, ...parts.goals.map((g) => g.o || 0)) + 1,
              done: null,
              del: null,
            },
          },
        ]),
    ...use.map((p) => ({ b: p.row.b, id: p.id, f: { ...p.row.f, del: null } })),
  ];
  return out.length ? act(out, `${x.aim.n}: ${count(use.length, 'part')} on your road`) : nothing;
}
/** The month and year of a day: "June 2028". */
export const monthOf = (d: string) => {
  const M = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return `${M[toDate(d).getMonth()]}\u00a0${year(d)}`;
};
