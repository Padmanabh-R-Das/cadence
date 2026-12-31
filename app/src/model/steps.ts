// The steps of the task that is being done now: two to five lines that this student, with this source, this history and
// this much time, would really do. What isn't known is left out, never guessed. The student can add, rename, reorder and
// remove steps, and those changes are kept as small fields of one item for each session.

import { gap, near } from './dates';
import type { Row } from './planner';
import { hash, nameKey, type BankTopic } from './quiz';
import { partsOf } from './taskparts';
import { openSlips, stateOf, strength, telling, type Known, type Level, type Proved, type Slip } from './show';
import type { Change, Dated, Flat, Item, Task, Topic, World } from './types';

export type StepKind = 'quiz' | 'say' | 'write' | 'code' | 'file' | 'marks' | 'send' | 'tick';
export interface Step {
  id: string;
  /** what to do, in one line */
  n: string;
  /** what proves it, in one line */
  how: string;
  kind: StepKind;
  /** rough minutes */
  min: number;
  /** added by the student */
  own: boolean;
  /** 0 nothing, 1 ticked (their word), 2 shown */
  st: Level;
  /** the topic it is about, when it is about one */
  t?: string;
  /** what was handed in, as it is stored: see run.ts */
  got?: string | string[] | null;
}
/** Everything the steps are made from. */
export interface About {
  w: World;
  today: string;
  bank: (topic: string) => BankTopic | null;
  slips: Slip[];
  /** mistakes the code check has seen more than once */
  habits?: string[];
}
interface Draft {
  id: string;
  kind: StepKind;
  n: string;
  how: string;
  min: number;
  t?: string;
  /** takes the time that is left over */
  flex?: boolean;
  /** 0 always stays, higher ones go first when time is short */
  imp?: number;
}

const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);
/** "record of lab 4" gets its article, "DBMS assignment 2" doesn't need one. */
const the = (s: string) =>
  /^(\p{Ll}|\d)/u.test(s) &&
  !/^((the|my|our|a|an|all)\b|(chapter|unit|lecture|page|week|part|module|exercise)s? ?\d)/i.test(s)
    ? 'the ' + s
    : s;
/** Lines of the bank end with a full stop, all others don't. */
const bare = (s: string) => (/\. .*\.$/.test(s) ? s : s.replace(/\.$/, ''));
const quoted = (l: string[]) => l.map((x) => `“${x}”`).join(' and ');
const cut = (s: string, n = 90) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

/** Fits the steps into the time: the least important go first, and what is left over goes to the main work. */
function fit(l: Draft[], minutes: number): Step[] {
  const out = [...l],
    sum = () => out.reduce((n, x) => n + x.min, 0);
  while (out.length > 5 || (out.length > 2 && sum() > minutes * 1.1)) {
    const worst = Math.max(...out.map((x) => x.imp || 0));
    if (!worst && out.length <= 5) break;
    out.splice(out.map((x) => x.imp || 0).lastIndexOf(worst), 1);
  }
  const main = out.filter((x) => x.flex),
    more = Math.max(0, minutes - sum()) / Math.max(1, main.length);
  return out.map(({ flex, imp: _imp, ...x }) => {
    void _imp;
    return { ...x, min: Math.round(flex ? x.min + more : x.min), own: false, st: 0 };
  });
}

// ── the subject and the student's own source ─────────────────────────────
type Taste = 'code' | 'sums' | 'words';
const CODING =
    /\b(programming|python|java|c|c\+\+|javascript|data structures?|algorithms?|dsa|development|web|devops|coding|smart contracts)\b/i,
  SUMS =
    /\b(maths?|mathematics|algebra|calculus|probability|statistics|equations|numerical|optimisation|optimization|physics|signals|circuits?|electronics|logic|digital|discrete|regression|econometrics|quantum|control|theory of computation|automata|cryptography)\b/i;
const tasteOf = (subject: string): Taste => (CODING.test(subject) ? 'code' : SUMS.test(subject) ? 'sums' : 'words');
/** Subjects whose lab work is a program. */
const COMPUTING =
  /\b(operating systems?|os|databases?|dbms|sql|networks?|compilers?|machine learning|deep learning|ml|ai|artificial intelligence|graphics|cloud|security|software|computing|program(ming|s)?|data)\b/i;
const ON_PAPER = /\b(on paper|by hand|blank page|truth table|three-address code)\b/i;
const inCode = (text: string) =>
  /` class\b|\b(programs?|functions? (that|to|for|which)|c functions?|class that|code|script|quer(y|ies)|classes|base class|implement|compile|blank file|empty file|commit|repo(sitory)?|solver|scanner|yaml|dockerfile|jenkinsfile|hiveql|python|assembly|macros)\b/i.test(
    text,
  ) && !ON_PAPER.test(text);

export interface Source {
  n: string;
  url: string | null;
  way: 'watch' | 'read';
}
/** What this student uses for the subject, as "name" or "name|https://…" in the field `src` of the topic or the subject. */
export function sourceOf(w: World, t: Topic): Source | null {
  const text = (t.src || w.subs.find((s) => s.id === t.s)?.src || '') as string,
    [name, url = null] = text.split('|').map((x) => x.trim());
  if (!name) return null;
  const all = `${name} ${url || ''}`;
  const way = /\b(book|text ?book|edition|pdf)\b/i.test(all)
    ? 'read'
    : /youtu|nptel|lectures?\b|playlist|video|course|channel|one shot/i.test(all)
      ? 'watch'
      : 'read';
  return { n: cut(name, 50), url: url && /^https:\/\//.test(url) ? url : null, way };
}
const TAIL: Record<Taste, [string, string]> = {
  sums: ['Pause before each worked example and try it first', 'Cover each worked example and try it first'],
  code: ['Type every program yourself while you watch', 'Run every program in it yourself'],
  words: ['Stop after each idea and write it in your own words', 'Mark every line you could be asked about'],
};
function studyLine(t: Topic, src: Source | null, taste: Taste, part = ''): string {
  const what = part ? `${part} of \u201c${t.n}\u201d` : `\u201c${t.n}\u201d`; // quoted, so a long topic name reads as a name mid-sentence
  if (!src) return `Go through ${what} in your class notes or book. ${TAIL[taste][1]}`;
  return src.way === 'watch'
    ? `Watch ${what} in ${src.n}. ${TAIL[taste][0]}`
    : `Read ${what} in ${src.n}. ${TAIL[taste][1]}`;
}

// ── steps on a topic ─────────────────────────────────────────────────────
const ALOUD = '60 seconds of your voice, or 3 lines. Then tick the points it held';
function topicSteps(a: About, id: string) {
  const t = a.w.tops.find((x) => x.id === id) as Known,
    b = a.bank(id),
    subject = a.w.subs.find((s) => s.id === t.s)?.n || '',
    taste = tasteOf(subject),
    slip = openSlips(a.slips, id).find(telling),
    code = b
      ? inCode(b.do) || (taste === 'code' && !ON_PAPER.test(b.do) && /^(write|build|make|code|count)\b/i.test(b.do))
      : taste === 'code',
    count = b?.do.match(/^(?:Solve|Answer|Translate|Write|Do|Prove) (two|three|four|five|six|eight|ten) /)?.[1];
  const last = t.ld || t.d,
    ago = last ? gap(last, a.today) : 0;
  return {
    t,
    b,
    slip,
    taste,
    /** how long ago it was looked at, when that is worth saying */
    ago: ago >= 21 ? `${Math.round(ago / 7)} weeks ago` : ago >= 7 ? `${ago} days ago` : '',
    say: (p: Partial<Draft> = {}): Draft => ({
      id: 'say',
      t: id,
      kind: 'say',
      n: b ? bare(b.say) : `Explain ${t.n} aloud, as if to a classmate who missed the class`,
      how: ALOUD,
      min: 3,
      imp: 1,
      ...p,
    }),
    make: (p: Partial<Draft> = {}): Draft => ({
      id: 'do',
      t: id,
      kind: code ? 'code' : 'marks',
      n: b
        ? bare(b.do)
        : code
          ? `Write one small program that uses ${t.n}, from an empty file`
          : taste === 'sums'
            ? `Solve two questions on ${t.n} from your tutorial sheet, answers covered`
            : `Write the answer to a 5 mark question on ${t.n}, from memory`,
      how: code
        ? 'Paste the code, or push it'
        : count
          ? `Check with your notes, then type how many of the ${count} were right`
          : b
            ? 'Check with your notes, then type how many parts were right, like 2 of 3'
            : taste === 'sums'
              ? 'Type how many of the two were right'
              : 'Compare with the book, then type how many points you had, like 3 of 5',
      min: 12,
      imp: 2,
      ...p,
    }),
    quiz: (p: Partial<Draft> = {}): Draft[] =>
      (b?.q.length || 0) >= 3
        ? [
            {
              id: 'quiz',
              t: id,
              kind: 'quiz',
              n: slip
                ? `Answer 3 questions on ${t.n}, notes closed. Last time: ${quoted([slip.n])}`
                : `Answer 3 questions on ${t.n}, notes closed`,
              how: slip
                ? 'One of them tests exactly that'
                : 'Your three answers. A wrong one goes into the mistake notebook',
              min: 4,
              ...p,
            },
          ]
        : [],
  };
}
/** What the student wrote about where they stopped, the last time this work was closed. */
function lastNote(w: World, prefix: string): string {
  const l = (w.did as Proved[])
    .filter((x) => x.nt && (x.key === prefix || (/[#:]$/.test(prefix) && x.key.startsWith(prefix))))
    .sort((a, b) => a.d.localeCompare(b.d));
  return l.length ? cut(l[l.length - 1].nt!, 80) : '';
}
const STOP: Draft = {
  id: 'stop',
  kind: 'write',
  n: 'Write one line: where you stopped, and what comes first next time',
  how: 'That line is shown to you when you go on',
  min: 2,
};

function learnSteps(r: Row, a: About, minutes: number): Step[] {
  const x = topicSteps(a, r.ref![0]),
    { t, b, taste } = x,
    src = sourceOf(a.w, t),
    m = t.m || 1,
    k = Math.min(m, (t.x || 0) + 1),
    note = k > 1 ? lastNote(a.w, `top:${t.id}#`) : '';
  const before: Draft[] =
    k > 1
      ? [
          {
            id: 'back',
            t: t.id,
            kind: 'write',
            n: note
              ? `Begin with what you left open: ${quoted([note])}`
              : `Say from memory what the last part of ${t.n} was about`,
            how: 'One line, before you open anything',
            min: 3,
            imp: 1,
          },
        ]
      : [];
  if (k < m) {
    const goal = b?.must[Math.min(b.must.length - 1, Math.round((k * b.must.length) / m) - 1)];
    return fit(
      [
        ...before,
        {
          id: 'src',
          t: t.id,
          kind: 'write',
          n: studyLine(t, src, taste, k === 1 ? (m === 2 ? 'the first half' : 'the first part') : `part ${k} of ${m}`),
          how: 'One line: the main idea of this part, in your own words',
          min: 12,
          flex: true,
        },
        x.say({
          id: 'part',
          n: goal
            ? `Close everything and explain this: ${bare(goal)}`
            : `Close everything and say this part of ${t.n} back in one minute`,
          how: '60 seconds of your voice, or 3 lines',
          imp: 0,
        }),
        { ...STOP, t: t.id, n: 'Write what is still unclear and where you stopped, in one line' },
      ],
      minutes,
    );
  }
  const exam = a.w.dated.find((e) => e.k === 'exam' && e.s === t.s && e.d >= a.today && e.st !== 'skip');
  return fit(
    [
      ...before,
      {
        id: 'src',
        t: t.id,
        kind: 'write',
        n: t.ms
          ? `Learn ${t.n} from another explanation than last time${src ? `, not ${src.n} again` : ': a second book, a video or a friend'}`
          : studyLine(t, src, taste, m > 1 ? 'the rest' : ''),
        how: t.ms ? 'One line: what was the missing piece?' : 'One line: the main idea, in your own words',
        min: 12,
        flex: true,
      },
      x.make({ min: minutes >= 60 ? 20 : 12, imp: b ? 2 : 0 }),
      x.say(),
      ...x.quiz(),
      ...(minutes >= 75
        ? [
            {
              id: 'more',
              t: t.id,
              kind: 'marks' as const,
              n: exam
                ? `Solve 3 questions on ${t.n} from an old paper for ${the(exam.n)}`
                : `Solve 3 harder questions on ${t.n} from the end of the chapter`,
              how: 'Type how many of the three were right',
              min: 15,
              imp: 3,
            },
          ]
        : []),
    ],
    minutes,
  );
}

function recallSteps(r: Row, a: About, minutes: number): Step[] {
  const l = r.ref!.map((id) => topicSteps(a, id));
  const mend: Draft = {
    id: 'mend',
    kind: 'write',
    n: 'Open your notes only now, and add what you had forgotten in another colour',
    how: 'One line: what was missing?',
    min: 3,
    imp: 1,
    flex: l.length === 1,
  };
  if (l.length > 1)
    return fit(
      [
        ...l.map((x, i): Draft => {
          const q = x.quiz({
            id: 'q' + i,
            min: 8,
            flex: true,
            how: `Say it first, aloud or in your head: ${bare(x.b?.say || '')}`,
          })[0];
          return (
            q || {
              id: 'q' + i,
              t: x.t.id,
              kind: 'write',
              n: `${x.t.n}: write 3 lines from memory, then check them in your notes`,
              how: 'The three lines, with what you corrected',
              min: 8,
              flex: true,
            }
          );
        }),
        mend,
      ],
      minutes,
    );
  const x = l[0],
    help = x.t.lw === 'help' ? 'Last time you needed help, so do it alone now. ' : '',
    note = lastNote(a.w, `rec:${x.t.id}`),
    seen = note ? `Last time this was missing: ${quoted([note])}. ` : x.ago ? `You last looked at it ${x.ago}. ` : '';
  const first = x.say({ how: `Notes closed. ${seen}60 seconds of your voice, or 3 lines`, imp: 0 }),
    // only a tick so far: say plainly what the questions are for
    quiz = x.quiz(
      x.t.pf === 0 && x.b && !x.slip ? { how: 'So far this rests on your word. Three answers show it' } : {},
    );
  // the proof that is worth most is making something alone, so it comes whenever there is time, and always without questions
  const make = x.make({ flex: true, imp: quiz.length ? 2 : 0, min: quiz.length ? 12 : 7 });
  if (help) make.how = help + make.how;
  return fit([first, make, ...quiz, { ...mend, t: x.t.id }], minutes);
}

/** Up to three topics before an exam. The weakest comes first and gets the longest step. */
function reviseSteps(ids: string[], a: About, minutes: number): Step[] {
  const l = ids.map((id) => topicSteps(a, id)),
    slips = l.flatMap((x) => openSlips(a.slips, x.t.id).filter(telling)).slice(0, 2);
  return fit(
    [
      ...l.map((x, i): Draft => {
        const q = x.quiz({
          id: 'q' + i,
          min: 4,
          how: x.b ? `Say it first, aloud or in your head: ${bare(x.b.say)}` : '',
        })[0];
        return q || { ...x.make({ imp: 0, min: 8, flex: true }), id: 'q' + i };
      }),
      ...(l[0].b ? [l[0].make({ flex: true, how: `Against the clock. ${l[0].make().how}` })] : []),
      ...(slips.length
        ? [
            {
              id: 'slip',
              kind: 'write' as const,
              n: `Go back to your own mistakes here: ${quoted(slips.map((s) => s.n))}`,
              how: 'Next to each, the right way in one line',
              min: 4,
              imp: 1,
            },
          ]
        : []),
    ],
    minutes,
  );
}

function paperSteps(minutes: number, name: string, e?: Dated): Step[] {
  const write = Math.round((minutes * 2) / 3 / 5) * 5,
    at = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3),
    real = e?.a && e.b ? (at(e.b) - at(e.a) + 1440) % 1440 : 0,
    of =
      real > write * 1.25
        ? `the first ${write} minutes of an old paper for ${the(name)}`
        : `one paper for ${the(name)} in ${write} minutes`;

  return fit(
    [
      {
        id: 'paper',
        kind: 'marks',
        n: `Write ${of}, by the clock, phone in another room`,
        how: 'Mark it as strictly as your teacher would, then type the marks, like 34 of 50',
        min: 30,
        flex: true,
      },
      {
        id: 'redo',
        kind: 'marks',
        n: 'Do the two questions that cost the most marks again, from a blank page',
        how: 'Type how many of the two are right now',
        min: 14,
        imp: 2,
      },
      {
        id: 'why',
        kind: 'write',
        n: 'Write for each lost mark why it was lost: not known, not read well, or no time',
        how: 'Three lines. Then tap the topics that lost marks',
        min: 6,
      },
    ],
    minutes,
  );
}

const SITE: Record<string, string> = {
  lc: 'LeetCode',
  gfg: 'GeeksforGeeks',
  tuf: 'take U forward',
  cf: 'Codeforces',
  cses: 'CSES',
  usaco: 'USACO',
};
function codeSteps(r: Row, a: About, minutes: number): Step[] {
  const key = r.ref?.[0] || '',
    n = r.n.replace(/^Solve again: /, ''),
    site = SITE[key.split('-')[0]],
    p = a.w.probs.get(key),
    habit = a.habits?.[0],
    again = r.kind === 'again' || !!p,
    helped = p && p.st !== 'solo';
  const solve: Draft = {
    id: 'code',
    kind: 'code',
    n: again
      ? `Write ${n} again from an empty file, without your old answer${helped ? ' and without a hint' : ''}`
      : `Write ${n} from an empty file. Stuck for ${minutes < 40 ? 10 : 25} minutes: read one hint, then close it`,
    how: `${site ? `Submit it on ${site} until every test passes, then paste` : 'Test it, then paste'} the code or push it`,
    min: 15,
    flex: true,
  };
  return fit(
    [
      {
        id: 'plan',
        kind: 'write',
        n: helped
          ? `Last time you needed help with ${n}. Write the idea that was missing, before you type`
          : again
            ? `Write the idea of ${n} in one line, from memory`
            : `Read ${n} twice and work its first example by hand`,
        how: again ? 'One line' : 'One line: the simplest way that would work, however slow',
        min: 5,
        imp: 1,
      },
      solve,
      ...(habit && minutes >= 40
        ? [
            {
              id: 'habit',
              kind: 'tick' as const,
              n: `Look through your code for the slip you make most: ${habit}`,
              how: 'A tick is enough',
              min: 2,
              imp: 2,
            },
          ]
        : []),
      {
        id: 'say',
        kind: 'say',
        n: `Say why your answer to ${n} is right, and how its time grows with the input`,
        how: '60 seconds of your voice, or 3 lines',
        min: 3,
      },
    ],
    minutes,
  );
}

// ── tasks the student wrote in their own words ───────────────────────────
// prettier-ignore
export type Sort =
  | 'contest' | 'record' | 'lab' | 'assignment' | 'slides' | 'viva' | 'paper' | 'article' | 'chapter' | 'resume' | 'report'
  | 'print' | 'pay' | 'handin' | 'opensource' | 'bug' | 'learn' | 'meeting' | 'message' | 'form' | 'errand' | 'setup' | 'watch' | 'notes' | 'project' | 'problems' | 'prepare' | 'other';
/** The first line that fits wins, so the narrower kinds stand above the wider ones. */
// prettier-ignore
const SORTS: [Sort, RegExp][] = [
  ['errand', /^(buy|collect|bring|return|get|pick up|drop off|renew|repair|wash|clean|pack|courier)\b/],
  ['errand', /^(book|reserve)\b.*\b(travel|tickets?|trains?|bus|flights?|cab|taxi|hotel|room|slot|seat|appointment|table)\b/],
  ['print', /^(print|xerox|photocopy|photostat)\b/],
  ['pay', /\b(pay|fees?|challan|recharge)\b/],
  ['handin', /^(submit|hand in|upload|turn in|send)\b/],
  ['message', /^(call|phone|e?-?mail|message|text|reply|ask|write to|remind|talk to)\b/],
  ['setup', /^(install|set ?up|configure|download)\b/],
  ['meeting', /\b(meeting|meet with|discussion|group work|standup)\b|^meet\b/],
  ['opensource', /\b(open[ -]source|contribut\w*|pull requests?|good first issue|gsoc|upstream|maintainers?)\b/],
  ['contest', /\b(contest|codeforces round|cf round|div\.? ?[1-4]|starters|(bi)?weekly \d+|icpc|lockout)\b/],
  ['record', /\b(record|observation book|practical file|lab (file|report|manual|notebook|write.?up)|lab.*\b(report|write.?up))\b/],
  ['slides', /\b(slides?|ppt|presentation|seminar|pitch|poster)\b/],
  ['viva', /\b(viva|interview|oral|group discussion)\b/],
  ['assignment', /\b(assignments?|home ?work|hw ?\d*|tutorial( sheet)?|problem (set|sheet)|worksheet|dpp)\b/],
  ['lab', /\b(lab|experiment|practical)\b/],
  ['paper', /\b(mock|(sample|previous|practice|model|old|past|question)( years?)? papers?|pyqs?|test series|full test)\b/],
  ['article', /\b(research paper|journal|(read|review|study|summari[sz]e) .*\b(paper|article)|literature (review|survey))\b/],
  ['resume', /\b(resume|cv|linkedin|portfolio)\b/],
  ['project', /\b(python|shell|bash|sql|js) script\b/],
  ['report', /\b(report|essay|synopsis|abstract|script|speech|story|blog|documentation|readme|sop|statement of purpose|cover letter|letter|write.?up)\b/],
  ['form', /\b(form|feedback|survey|apply|application|register|registration|enrol|scholarship|admit card|certificate|upload|sign up)\b/],
  ['chapter', /\b(read|reading|chapter|pages?|book|novel|newspaper)\b/],
  ['watch', /\b(watch|lectures?|videos?|playlist|webinar|course)\b/],
  ['notes', /\b(notes|cheat ?sheet|formula sheet|flash ?cards|mind map)\b/],
  ['problems', /\b(solve|questions?|problems|exercises?|sums|numericals|leetcode|aptitude)\b/],
  ['bug', /\b(fix|debug|bugs?)\b/],
  ['project', /\b(project|code|coding|build|implement|app|website|feature|api|train|deploy|repo|github|pull request|open source|bot|hackathon|program)\b/],
  ['prepare', /\b(revise|revision|prepare|prep|study for|quiz|exam|mid ?-?sems?|end ?-?sems?|tests?)\b/],
  ['learn', /\b(learn|study|practi[sc]e|lessons?|german|french|japanese|spanish|english|sanskrit|ielts|toefl|guitar|singing|drawing)\b/],
];
export const sortOf = (name: string): Sort => SORTS.find(([, x]) => x.test(name.toLowerCase().trim()))?.[0] || 'other';
const VERB =
  /^(please |to )?(finish|complete|completing|do|start|begin|prepare( for)?|make|create|write|read|review|solve|submit|send( in| off)?|upload|hand in|turn in|work on|continue|fill( in| out| up)?|give|attend|study( for)?|revise( for)?|build|watch|practi[sc]e|learn|fix|debug|apply for|apply to|register for|summari[sz]e|pay|update|get ready for)\s+/i;
/** What the task is about, without its first verb: "finish lab 4 record" is about "lab 4 record". */
const thing = (name: string) => {
  const x = name
    .replace(VERB, '')
    .replace(/^(the|my)\s+/i, '')
    .replace(/\s+(reading|preparation|prep)$/i, '');
  return x.length > 2 ? cut(x, 60) : cut(name, 60);
};

const HOW: Record<StepKind, string> = {
  quiz: 'Your three answers',
  say: '60 seconds of your voice, or 3 lines',
  write: 'One line on what came out of it',
  code: 'Paste the code, or push it',
  file: 'The name of the file, or its link',
  marks: 'How many were right, like 3 of 5',
  send: 'When you sent it, or the number you got',
  tick: 'A tick is enough',
};
/** How a line written by the student can be shown. */
export function kindOf(text: string): StepKind {
  const x = text.toLowerCase();
  if (/\b(send|submit|mail|email|upload|hand in|turn in|call|register|pay)\b/.test(x)) return 'send';
  if (inCode(x) || /\b(debug|push|deploy)\b/.test(x)) return 'code';
  if (/\b(solve|questions?|problems?|exercises?|sums|numericals|paper|mock)\b/.test(x)) return 'marks';
  if (/\b(slides?|ppt|draw|diagram|report|pdf|scan|design|poster|sheet|record)\b/.test(x)) return 'file';
  if (/\b(explain|say|speak|rehearse|present|teach)\b/.test(x)) return 'say';
  if (/\b(write|read|watch|notes?|summar\w+|list|plan|outline|revise)\b/.test(x)) return 'write';
  return 'tick';
}
export const ownId = (text: string) => 'task-' + hash(nameKey(text)).toString(36);

type Part = 'whole' | 'first' | 'middle' | 'last';
interface Job {
  o: string;
  part: Part;
  minutes: number;
  /** all minutes of the task */
  all: number;
  /** "by Friday, 5:00 PM", or nothing */
  by: string;
  taste: Taste;
  /** its lab work is a program */
  computing: boolean;
  name: string;
}
/** A step in short: id, kind, what, how, minutes, importance (0 stays). "*" marks the one that takes the time left over. */
const d = (id: string, kind: StepKind, n: string, how: string, min: number, imp = 0): Draft => {
  const flex = id.endsWith('*');
  return { id: flex ? id.slice(0, -1) : id, kind, n, how: how || HOW[kind], min, imp, flex };
};
/** Steps for each sort of task. A task in several sittings gets the steps that belong to this sitting. */
// prettier-ignore
const JOBS: Record<Exclude<Sort, 'prepare' | 'paper'>, (j: Job) => Draft[]> = {
  contest: (j) => [
    d('ready', 'tick', 'Log in, open the contest page, and keep your template and a blank sheet ready', 'Before it starts', 5, 1),
    d('solve*', 'marks', `Take part in ${the(j.o)}: read every problem first, and leave one after 30 minutes without progress`, 'Type how many you solved, like 2 of 5', 30),
    d('after', 'code', 'Solve the first problem you missed, before you open the editorial', 'Paste the code, or push it', 25, 2),
    d('why', 'write', 'Write what cost you the most time', 'One line', 3),
  ],
  record: (j) => [
    d('aim', 'write', `Write the aim, the idea behind it and the procedure of ${the(j.o)}`, 'One line: what does this experiment show?', 10, 1),
    d('data*', 'file', j.computing ? 'Run the program once more, and put in the code and the output that belong together' : 'Copy the readings from your rough book with their units, and do the calculation once again', j.computing ? 'The name of the file, or the page' : 'The page, or the name of the file', 12),
    j.computing ? d('res', 'write', 'Write what the output shows, and one input for which it would fail', 'That input', 5) : d('res', 'write', 'Write the result, and one reason why it could be off', 'The result in one line', 5),
    d('sign', 'send', `Get ${the(j.o)} signed or handed in${j.by}`, 'When, and by whom', 2, 1),
  ],
  lab: (j) =>
    !j.computing ? [
          d('aim', 'write', `Read the sheet for ${the(j.o)} and write what should come out`, 'One line: the value or the picture you expect', 6),
          d('do*', 'write', 'Do it, and write each reading down with its unit at once', 'Three of the readings', 15),
          d('res', 'write', 'Compare the result with what you expected', 'One line: how far apart, and why?', 5),
        ]
      : [
          d('aim', 'write', `Read ${the(j.o)} and write the input and output of one example by hand`, 'The example in one line', 5),
          d('do*', 'code', `Write the program for ${the(j.o)} from an empty file`, '', 15),
          d('edge', 'write', 'Run it with an empty input, one item and a wrong input', 'One line: what happened with each?', 5, 1),
          d('viva', 'say', 'Explain the program line by line, as you would in the viva', '', 3, 2),
        ],
  assignment: (j) => {
    const begin = d('list', 'write', `Read all of ${the(j.o)} and mark each question: can do, not sure, no idea`, 'How many of each, like 4, 2, 1', 5, 1),
      easy = d('sure*', j.taste === 'code' ? 'code' : 'marks', 'Answer the ones you can do, in full', j.taste === 'code' ? '' : 'Type how many are finished, like 4 of 7', 12),
      hard = d('hard*', 'marks', 'Take the ones you were not sure of, with your notes open for the method only', 'Type how many are finished, like 6 of 7', 12, j.part === 'whole' ? 2 : 0),
      check = d('check', 'tick', 'Go through the question sheet once more: every part answered, name and roll number on it', '', 5, 1),
      send = d('send', 'send', `Hand in ${the(j.o)}${j.by}`, '', 2);
    return j.part === 'first'
      ? [begin, easy, STOP]
      : j.part === 'middle'
        ? [hard, STOP]
        : j.part === 'last'
          ? [hard, check, send]
          : [begin, easy, hard, check, send];
  },
  slides: (j) => {
    const plan = d('plan', 'write', `Write the one thing people should remember from ${the(j.o.replace(/^(slides?|ppt|presentation)\s+(for|on|of|about)\s+/i, ''))}, then a title for each slide`, 'That one sentence', 8, 1),
      make = d('make*', 'file', 'Make the slides: one idea and one picture on each, no full paragraphs', '', 15),
      talk = d('talk', 'say', 'Give the whole talk once aloud, standing, with a timer', 'How many minutes it took, and where you got stuck', 8, 1),
      ask = d('ask', 'write', 'Write the two questions a teacher would ask you, with answers', 'Both answers, one line each', 5, 2);
    return j.part === 'first' ? [plan, make, STOP] : j.part === 'middle' ? [make, STOP] : j.part === 'last' ? [make, talk, ask] : [plan, make, talk, ask];
  },
  viva: (j) => [
    d('list', 'write', `Write the five questions most likely to come in ${the(j.o)}`, 'The five, in short', 6),
    d('say*', 'say', 'Answer them aloud one after the other, without notes', 'Then tick the ones that went well', 10),
    d('weak', 'write', 'Look up the one that went worst, and answer it once more', 'The better answer in one line', 6),
  ],
  article: (j) => [
    d('skim', 'write', `Read only the title, summary, pictures and conclusion of ${the(j.o)}`, 'One line: which question does it answer?', 8),
    d('read*', 'write', 'Read how they did it, pencil in hand, and mark what you do not follow', 'Three lines: what they did, what came out, what you doubt', 12),
    d('use', 'write', 'Note its title, authors and year, and where you could use it', 'One line you can paste into your own work', 3),
  ],
  chapter: (j) => [
    d('ask', 'write', `Look through the headings of ${the(j.o)} and write two things you want to find out`, 'The two questions', 4, 1),
    d('read*', 'write', `Read ${the(j.o)} with those questions in mind`, 'The two answers, one line each', 12),
    d('tell', 'say', 'Close it and tell yourself what it said, in one minute', '', 3),
  ],
  resume: (j) => [
    d('cut', 'write', 'Take out every line that would be true of anyone in your class', 'How many lines are gone', 5),
    d('make*', 'file', 'Rewrite each project as: what it does, what you built, and one number', '', 12),
    d('read', 'send', `Give ${the(j.o)} to one friend or senior, and ask what they would drop`, 'Who has it, and since when', 4),
  ],
  report: (j) => {
    const plan = d('plan', 'write', `Write the headings of ${the(j.o)}, with one line under each`, 'The headings', 8, 1),
      write = d('write*', 'file', 'Write the part you know best first, without correcting', 'The name of the file, and how many words', 15),
      check = d('check', 'write', 'Read it aloud once and mend every sentence you stumble over', 'One line: what changed most?', 8, 1),
      send = d('send', 'send', `Hand it in${j.by}`, '', 2);
    return j.part === 'first' ? [plan, write, STOP] : j.part === 'middle' ? [write, STOP] : j.part === 'last' ? [write, check, send] : [plan, write, check, ...(j.by ? [send] : [])];
  },
  meeting: (j) => [
    d('ask', 'write', `Write the one thing that has to be decided in ${the(j.o)}`, 'One line', 3),
    d('do*', 'write', 'Before anyone leaves: who does what, and by when?', 'One line for each person', 10),
  ],
  print: (j) => [
    d('look', 'tick', 'Open the file once more: the right version, your name on it, all pages there', '', 3),
    d('do*', 'tick', cap(j.name), '', 5),
  ],
  pay: (j) => [
    d('sum', 'write', 'Look up the amount and the last date in the official notice', 'The amount and the date', 3),
    d('do*', 'send', `Pay it on the official page yourself${j.by}, and keep the receipt`, 'The number of the receipt', 5),
  ],
  handin: (j) => [
    d('check', 'tick', `Open ${the(j.o)} once more: every part answered, name and roll number on it, the right file`, '', 4),
    d('send*', 'send', `Send it${j.by}, and look at it once where it arrived`, '', 3),
  ],
  message: (j) => [
    d('what', 'write', 'Write what you need to know or want to get, in two lines', 'The two lines', 3),
    d('do*', 'send', cap(j.name), 'When, and what came of it', 4),
  ],
  opensource: (j) => {
    const read = d('read', 'write', 'Read CONTRIBUTING and the README of the repository: how to set it up, and how a pull request is checked', 'The two or three rules you must follow, one line each', 10, 1),
      env = d('env', 'write', 'Set the project up exactly as CONTRIBUTING says, and run its tests once', 'The command, and how many tests passed', 12, 1),
      find = d('find*', 'write', 'Take one small problem: make it happen on your machine, then find the file and the line where it goes wrong', 'The file and line, and what goes wrong there', 15),
      fix = d('fix*', 'code', 'Change only that, with the docs of what you call open, then run the tests and the linter again', 'Paste the change, or push it', 15),
      pr = d('pr', 'send', 'Open the pull request: what was wrong, what you changed, how you tested it', 'The link of the pull request', 5);
    return j.part === 'first' ? [read, env, find, STOP] : j.part === 'middle' ? [find, fix, STOP] : j.part === 'last' ? [fix, pr] : [read, env, find, fix, pr];
  },
  bug: (j) => [
    d('see', 'write', `Make it go wrong on purpose: ${j.o}`, 'The exact steps that lead there, in one line', 6),
    d('fix*', 'code', 'Find the line that causes it, changing one thing at a time', '', 12),
    d('again', 'write', 'Go through the same steps again, and try two things next to it that worked before', 'What works now, and what else you tried', 5),
    d('push', 'code', 'Push it, with a message that names the cause', 'Your push is read', 2, 1),
  ],
  learn: (j) => [
    d('pick', 'write', `Choose the one small piece of ${the(j.o)} that is for today`, 'That piece, in one line', 3),
    d('with*', 'tick', 'Do it along with your lesson, slowly, until it goes through once', '', 10),
    d('alone', 'write', 'Do it twice without the lesson', 'One line: where did you get stuck?', 7),
  ],
  form: (j) => [
    d('papers', 'tick', `Read what ${the(j.o)} asks for, and put every paper and number it needs in one folder`, 'Everything lies in one place', 6),
    d('fill*', 'send', `Fill it in, read each line once more, and send it${j.by}`, 'The reference number, or the name of the receipt', 8),
    ...(/\b(apply|application)\b/i.test(j.name) ? [d('next', 'write', 'Write the day on which you ask again if nobody has answered', 'That day', 1, 1)] : []),
  ],
  errand: (j) => [
    d('list', 'write', 'Write down exactly what: how many, which size, for what', 'The list in one line', 2),
    d('do*', 'tick', cap(j.name), '', 5),
  ],
  setup: (j) => [
    d('do*', 'tick', `${cap(j.name)}, from its official page only`, '', 8),
    d('try', 'write', 'Try the smallest thing that proves it works', 'What it printed or showed', 4),
  ],
  watch: (j) => [
    d('watch*', 'write', `Watch ${the(j.o)} and stop after each idea to write it in your own words`, 'Three lines, one for each main idea', 12),
    d('try', 'write', 'Do one thing it showed, without the video', 'What you did, and whether it worked', 8, 1),
    d('say', 'say', 'Say in one minute what you would tell a friend who has not seen it', '', 3),
  ],
  notes: (j) => [
    d('mind', 'write', `Write from memory what belongs in ${the(j.o)}`, 'The headings', 5),
    d('make*', 'file', 'Now open the book and fill in what was missing, one page for each topic at most', '', 12),
    d('cover', 'marks', 'Cover the page and rebuild it on a blank sheet', 'Type how many headings you got, like 6 of 8', 5, 1),
  ],
  problems: (j) => {
    const whole = +(j.name.match(/\b(\d{1,3})\b(?!\s*(min|h|am|pm|st|nd|rd|th))/i)?.[1] || 0),
      now = whole && j.part !== 'whole' ? Math.max(1, Math.round((whole * j.minutes) / j.all)) : whole;
    return [
      d('solve*', j.taste === 'code' ? 'code' : 'marks', now && now < whole ? `Solve the next ${now} of ${the(j.o)}, answers covered` : `Solve ${the(j.o)}, answers covered`, j.taste === 'code' ? '' : `Type how many were right${now ? `, like ${Math.max(1, Math.round(now * 0.7))} of ${now}` : ', like 7 of 10'}`, 12),
      d('redo', 'marks', 'Do every wrong one again on a blank page, before you read the solution', 'Type how many are right now', 7, 1),
      d('why', 'write', 'Write what the wrong ones had in common', 'One line', 3),
    ];
  },
  project: (j) => {
    const goal = d('goal', 'write', j.part === 'last' ? `Write what is still missing before ${the(j.o)} is finished` : `Write what will work in ${the(j.o)} when you stop today`, 'One line that you can test', 3),
      build = d('build*', 'code', 'Build only that, and run it after every small change', '', 15),
      test = d('test', 'write', 'Try to break it: empty input, wrong input, twice in a row', 'What broke, or "nothing"', 5, 1),
      push = d('push', 'code', 'Push it, with a message that says what works now', 'Your push is read', 2, 1);
    return j.part === 'last' || j.part === 'whole' ? [goal, build, test, push] : [goal, build, push, STOP];
  },
  other: (j) =>
    j.part === 'whole' && j.minutes <= 30
      ? // nothing is known about it, and it is short: anything more would be filler
        [d('do*', 'tick', cap(j.name), '', 5)]
      : [
          ...(j.part === 'whole' || j.part === 'first' ? [d('goal', 'write', `Write how you will know that ${quoted([cut(j.name, 60)])} is finished`, 'One line', 3)] : []),
          d('do*', 'write', j.part === 'whole' || j.part === 'first' ? 'Do the part that is hardest to start, first' : `Go on with ${quoted([cut(j.name, 60)])}`, 'One line: what is there now that was not there before?', 15),
          j.part === 'whole' || j.part === 'last' ? d('out', 'write', 'Hold it against what you wrote for "finished"', 'What is left, or "nothing"', 3) : STOP,
        ],
};

/** The topics a task like "prepare for the OS quiz" is about: the ones it names, else the weakest ones already studied. */
function topicsOfTask(a: About, t: Task): string[] {
  if (!t.s) return [];
  const all = a.w.tops.filter((x) => x.s === t.s) as Known[],
    text = nameKey(t.n),
    named = all.filter((x) => nameKey(x.n).length > 3 && text.includes(nameKey(x.n)));
  return (named.length ? named : all.filter((x) => stateOf(x) > 0))
    .sort((x, y) => strength(x, a.today) - strength(y, a.today) || x.o - y.o)
    .slice(0, 3)
    .map((x) => x.id);
}

/** What is worth most in a contest comes after its end, so it gets time of its own. */
const AFTER = 35;

function taskSteps(r: Row, a: About, minutes: number): Step[] {
  const t = a.w.tasks.find((x) => x.id === r.ref?.[0]),
    name = (t?.n || r.n).trim(),
    done = Number(r.key.split(':')[2]) || 0,
    all = t && !t.rep?.length ? t.m : minutes,
    first = done < 5,
    last = !t || !!t.rep?.length || done + minutes >= all - 4;
  const ok = (t?.ok as string[] | null) || [],
    own = (t?.steps || []).map((x) => x.trim()).filter((x) => x && !ok.includes(x));
  // the student, or their AI, has written the steps already: those are the steps. The ones done in an earlier sitting stay
  // in the list, ticked, so that the student sees how far the task has come.
  const mine = (t?.steps || []).map((x) => x.trim()).filter(Boolean);
  if (own.length)
    return fit(
      mine.slice(0, 8).map((n) => {
        const k = kindOf(n),
          had = ok.includes(n);
        return { id: ownId(n), kind: k, n, how: HOW[k], min: had ? 0 : 5, flex: !had };
      }),
      minutes,
    ).map((s) => (ok.includes(s.n) ? { ...s, st: 1 as const } : s));
  // the task names its own parts: each part is a step, said as a piece of work
  const parts = partsOf(name).filter((n) => !ok.includes(n));
  if (parts.length >= 2 || (parts.length === 1 && ok.length))
    return fit(
      [
        ...parts.map((n): Draft => {
          const setup = /^(install|set ?up|configure|download)\b/i.test(n),
            reading = /^read\b/i.test(n),
            k: StepKind = setup || reading ? 'write' : kindOf(n);
          return {
            id: ownId(n),
            kind: k,
            n,
            how: setup
              ? 'From its official page. Then one command that proves it works, and what it printed'
              : reading
                ? 'The two or three things you must remember, one line each'
                : HOW[k],
            min: 8,
            imp: 0,
            flex: true,
          };
        }),
        ...(first && last ? [] : [STOP]),
      ],
      minutes,
    );
  const sort = sortOf(name),
    subject = a.w.subs.find((s) => s.id === (t?.s || r.s))?.n || '',
    taste = tasteOf(`${subject} ${name}`),
    note = t && !t.rep?.length && !first ? lastNote(a.w, `task:${t.id}:`) : '';
  const ids = sort === 'prepare' && t ? topicsOfTask(a, t) : [];
  if (ids.length) return reviseSteps(ids, a, minutes);
  const o = thing(name);
  if (sort === 'paper') {
    const e = a.w.dated.find((x) => x.k === 'exam' && x.s && x.s === t?.s && x.d >= a.today && x.st !== 'skip');
    return paperSteps(minutes, e?.n || subject || o, e);
  }
  if (sort === 'prepare')
    return fit(
      [
        d(
          'list',
          'write',
          `Write from memory every topic that belongs to ${the(o)}`,
          'The list. A star next to the ones you fear',
          5,
        ),
        d(
          'do*',
          'marks',
          'Take the two with a star and solve one question of each, notes closed',
          'Type how many of the two were right',
          12,
        ),
        d('mend', 'write', 'Now open your notes, for what went wrong only', 'One line: what was missing?', 5),
      ],
      minutes,
    );
  const due = t?.due && t.due >= a.today ? near(t.due, a.today) : '',
    by = due ? (/^(today|tomorrow)$/.test(due) ? ` ${due}` : ` by ${due}`) : '';
  const l = JOBS[sort]({
    o,
    part: first && last ? 'whole' : first ? 'first' : last ? 'last' : 'middle',
    minutes,
    all,
    by,
    taste,
    computing: taste === 'code' || COMPUTING.test(`${subject} ${name}`),
    name: cut(name, 80),
  });
  if (note)
    l.unshift({ ...d('back', 'tick', `You stopped here last time: ${quoted([note])}. Begin with that`, '', 2, 1) });
  return fit(l, sort === 'contest' ? minutes + AFTER : minutes);
}

/** The steps for one row of the plan. `minutes` is the time there is, and stays the same while the session runs. */
export function stepsFor(r: Row, a: About, minutes = Math.max(10, r.b - r.a) || 45): Step[] {
  const here = (r.ref || []).filter((id) => a.w.tops.some((t) => t.id === id)),
    row = { ...r, ref: here };
  if (r.ev || r.type === 'fixed')
    return r.ev?.k === 'contest' ? fit(JOBS.contest({ o: r.n } as Job), minutes + AFTER) : [];
  if (r.kind === 'learn' && here.length) return learnSteps(row, a, minutes);
  if (r.kind === 'recall' && here.length) return recallSteps(row, a, minutes);
  if (r.kind === 'revise' && here.length) return reviseSteps(here, a, minutes);
  if (r.kind === 'paper') {
    const e = a.w.dated.find((x) => r.key === 'paper:' + x.id);
    return paperSteps(minutes, e?.n || r.n.replace(/:.*$/, ''), e);
  }
  if (r.kind === 'code' || r.kind === 'again') return codeSteps(r, a, minutes);
  return taskSteps(r, a, minutes);
}

// ── what the student changes ─────────────────────────────────────────────
/**
 * One session's own item, in the log of the month it began, with k "ses". `key` is the row it belongs to. For a step "say":
 *   s_say state, n_say its new words, e_say what was handed in, w_say a written text, x_say 1 when it was removed.
 * Two devices that change different steps change different fields, so both changes stay.
 */
export interface Session extends Item {
  d: string;
  key: string;
  /** the sort of work, for offering the student's own steps again */
  w: string;
  /** the steps as they were first shown, so that they are the same after a reload and on every device */
  base?: string[] | null;
  ord?: string[] | null;
  /** minutes it was planned for, and minutes from earlier sittings */
  pl?: number | null;
  m?: number | null;
  /** when something was last done in it, in ms */
  at?: number | null;
  /** the day it was closed */
  c?: string | null;
}
export const workOf = (r: Row, w: World): string => {
  if (r.kind !== 'task') return r.ev ? r.ev.k : r.kind || 'task';
  return sortOf(w.tasks.find((t) => t.id === r.ref?.[0])?.n || r.n);
};
const FIELD = /^[nsewx]_/;
const SPLIT = '\n';
export const freeze = (l: Step[]) => l.map((s) => [s.id, s.kind, s.min, s.t || '', s.n, s.how].join(SPLIT));
const thaw = (l: string[]): Step[] =>
  l.map((x) => {
    const [id, kind, min, t, n, how] = x.split(SPLIT);
    return { id, kind: kind as StepKind, min: +min || 5, ...(t ? { t } : {}), n, how, own: false, st: 0 as Level };
  });

/** The open session of a row: the one begun last, unless it was closed or lies more than two weeks back. */
export const sessionOf = (all: Session[], key: string, today: string): Session | undefined =>
  all
    .filter((x) => x.key === key && !x.del && !x.c && x.d <= today && gap(x.d, today) <= 14)
    .sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id))[0];
/** The steps to show: the ones kept for this session, or fresh ones, with everything the student changed. */
export function stepsOf(ses: Session | undefined, fresh: Step[]): Step[] {
  if (!ses) return fresh;
  const base = ses.base?.length ? thaw(ses.base) : fresh,
    own = Object.keys(ses)
      .filter((k) => k.startsWith('n_') && ses[k] && !base.some((s) => s.id === k.slice(2)))
      .sort()
      .map((k): Step => {
        const n = String(ses[k]),
          kind = kindOf(n);
        return { id: k.slice(2), n, kind, how: HOW[kind], min: 5, own: true, st: 0 };
      });
  const at = new Map((ses.ord || []).map((id, i) => [id, i]));
  return [...base, ...own]
    .filter((s) => !ses['x_' + s.id])
    .map((s, i) => ({
      ...s,
      n: String(ses['n_' + s.id] || s.n),
      st: (Number(ses['s_' + s.id]) || 0) as Level,
      got: (ses['e_' + s.id] as string | string[]) ?? null,
      i,
    }))
    .sort((a, b) => (at.get(a.id) ?? 90 + a.i) - (at.get(b.id) ?? 90 + b.i))
    .map(({ i: _i, ...s }) => (void _i, s));
}
/** The suggested steps that the student left out. */
export const leftOut = (ses: Session | undefined, fresh: Step[]): Step[] =>
  ses ? (ses.base?.length ? thaw(ses.base) : fresh).filter((s) => ses['x_' + s.id]) : [];

/** Nothing was marked or changed in it yet. */
export const untouched = (ses: Session) => !ses.ord && !Object.keys(ses).some((k) => FIELD.test(k));
/** Writes fields of a session's item, and creates it with the steps as they stand when this is its first change. */
export function touch(
  a: { w: World; all: Session[]; today: string; ms: number },
  r: Row,
  fresh: Step[],
  f: Record<string, Flat>,
): Change {
  const had = sessionOf(a.all, r.key, a.today),
    log = (d: string) => 'log-' + d.slice(0, 7);
  if (had) return { b: log(had.d), id: had.id, f: { ...f, at: a.ms } };
  // one that was closed or undone today keeps its place, so that nothing of it comes back in the new one
  const used = a.all.filter((x) => x.key === r.key && x.d === a.today).length,
    id = `${a.today}:s:${r.key}${used ? ':' + (used + 1) : ''}`;
  return {
    b: log(a.today),
    id,
    f: { k: 'ses', d: a.today, key: r.key, w: workOf(r, a.w), pl: r.b - r.a, base: freeze(fresh), ...f, at: a.ms },
  };
}
export type Edit =
  | { do: 'add'; id: string; n: string }
  | { do: 'rename'; id: string; n: string }
  | { do: 'remove'; id: string }
  | { do: 'back'; id: string }
  /** puts a step at a place, counted from 0 */
  | { do: 'move'; id: string; to: number }
  | { do: 'mark'; id: string; st: Level };
const clean = (n: string) => n.replace(/\s+/g, ' ').trim().slice(0, 140);
/** The fields one change needs, or null when it changes nothing (an empty name, the last step that is left). */
export function edited(steps: Step[], e: Edit): Record<string, Flat> | null {
  const at = steps.findIndex((s) => s.id === e.id);
  if (e.do === 'add' || e.do === 'rename') {
    const n = clean(e.n);
    if (!n || (e.do === 'add' ? steps.length >= 9 : steps[at]?.n === n || at < 0)) return null;
    // something else is to be done now, so what was ticked or shown for the old words no longer stands
    return {
      ['n_' + e.id]: n,
      ...(e.do === 'rename' && steps[at].st ? { ['s_' + e.id]: null, ['e_' + e.id]: null } : {}),
    };
  }
  if (e.do === 'back') return { ['x_' + e.id]: null };
  if (at < 0) return null;
  if (e.do === 'remove') return steps.length > 1 ? { ['x_' + e.id]: 1 } : null;
  if (e.do === 'mark')
    return steps[at].st === e.st ? null : { ['s_' + e.id]: e.st || null, ...(e.st < 2 ? { ['e_' + e.id]: null } : {}) };
  const ids = steps.map((s) => s.id).filter((id) => id !== e.id);
  ids.splice(Math.max(0, Math.min(ids.length, e.to)), 0, e.id);
  return ids.every((id, i) => id === steps[i].id) ? null : { ord: ids };
}
/** Steps this student has added at least twice to the same sort of work, and that aren't there now: at most two. */
export function offers(all: Session[], work: string, steps: Step[]): string[] {
  const seen = new Map<string, { n: string; times: Set<string>; last: string }>();
  for (const x of all) {
    if (x.w !== work || x.del) continue;
    for (const k of Object.keys(x)) {
      const id = k.slice(2);
      // a renamed suggestion isn't a step of the student's own. Ids of own steps begin with "my-".
      if (!k.startsWith('n_') || !id.startsWith('my-') || x['x_' + id]) continue;
      const n = String(x[k]),
        had = seen.get(nameKey(n)) || { n, times: new Set(), last: '' };
      had.times.add(x.id);
      if (x.d >= had.last) Object.assign(had, { n, last: x.d });
      seen.set(nameKey(n), had);
    }
  }
  return [...seen]
    .filter(([key, x]) => x.times.size >= 2 && !steps.some((s) => nameKey(s.n) === key))
    .sort(([, a], [, b]) => b.times.size - a.times.size || b.last.localeCompare(a.last) || a.n.localeCompare(b.n))
    .slice(0, 2)
    .map(([, x]) => x.n);
}
export interface Progress {
  /** steps that are there, ticked, shown, and suggested ones that were left out */
  of: number;
  ticked: number;
  shown: number;
  left: number;
  /** 0 to 1: how much of the work is finished, by word or by proof */
  done: number;
  /** 0 to 1: how much was shown. What was left out still counts as not shown. */
  proof: number;
  say: string;
}
export function progress(steps: Step[], out: Step[] = []): Progress {
  const of = steps.length,
    shown = steps.filter((s) => s.st === 2).length,
    ticked = steps.filter((s) => s.st === 1).length,
    left = out.length;
  const say = [
    !shown && !ticked
      ? 'Nothing is marked yet.'
      : shown
        ? `${shown} of ${of} ${of === 1 ? 'step' : 'steps'} shown${ticked ? `, ${ticked} on your word` : ''}.`
        : `${ticked} of ${of} ${of === 1 ? 'step' : 'steps'} on your word.`,
    left ? `${left} left out.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return {
    of,
    ticked,
    shown,
    left,
    done: of ? (shown + ticked) / of : 0,
    proof: of + left ? shown / (of + left) : 0,
    say,
  };
}
/** The fields a closed session no longer needs. Only the student's own steps stay, so that they can be offered again. */
export function tidy(ses: Session): Record<string, Flat> {
  const f: Record<string, Flat> = { base: null, ord: null };
  for (const k of Object.keys(ses)) if (FIELD.test(k) && (!k.startsWith('n_my-') || ses['x' + k.slice(1)])) f[k] = null;
  return f;
}
