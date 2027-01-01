// Reads one line such as "DBMS lab Friday 5pm" or "busy tomorrow 4-6pm" and says what it means.
// It never saves on its own: the screen shows what was understood, and the student confirms or corrects it.
// What can't be told from the words stays null, so that the screen can ask instead of guessing.

import { callsOf } from '../content';
import { addDays, hhmm, isDate, iso, mins, weekday } from './dates';
import type { Subject } from './types';

/** break: days without classes, so there is more time to study. off: no study at all. */
export type AddKind = 'task' | 'exam' | 'event' | 'busy' | 'off' | 'break';
export interface Parsed {
  kind: AddKind;
  n: string;
  s: string | null;
  d: string | null;
  /** the last day, when it takes several */ to: string | null;
  a: string | null;
  b: string | null;
  m: number | null;
  rep: number[] | null;
  /** a task that is done at that time ("call home at 8"), not one that is due then */
  pin?: boolean;
  /** the due date is only the student's own target, which the plan may move (B4) */
  own?: boolean;
  /** the step it is part of, and whether finishing it completes that step */
  way?: string | null;
  fin?: boolean;
  sure: boolean;
}

/** Keyboard mash and links are not plans. */
export function isJunk(t: string) {
  const s = t.trim();
  if (s.length < 2) return true;
  if (/^(https?:|www\.)/i.test(s)) return true;
  const words = s.split(/[^\p{L}]+/u).filter(Boolean),
    letters = words.join('');
  if (letters.length < 2) return true;
  if (/(.)\1{4,}/.test(s)) return true;
  // every word is a row of consonants. One long one is enough to tell; "DBMS PPT" is two short ones
  if (words.every((x) => /^[a-z]+$/i.test(x) && !/[aeiouy]/i.test(x)) && words.some((x) => x.length >= 6)) return true;
  return /^(asdf|qwer|zxcv|hjkl|sdfg|dfgh|jkl)/i.test(letters);
}

// ── the words ────────────────────────────────────────────────────────────
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const HINDI = ['ravi|it', 'som', 'mangal', 'budh', 'guru|brihaspati', 'shukra?', 'shani'];
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = `((?:sun|mon|tues?|wed(?:nes|ens|s)?|thu(?:rs?)?|fri|sat(?:ur|er)?)(?:day)?|(?:${HINDI.join('|')})[wv]a+r)`;
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NTH = '(\\d{1,2})(?:st|nd|rd|th)?';
const YEAR = "(?: ?(20\\d\\d|'\\d\\d))?";
const TILL = ' ?(?:-|to|till|til|until|upto|se) ?';
const BY = '(?:on |by |due |before |till |until |from |dated |for )?';
const PART = '(subah|morning|forenoon|dopahar|afternoon|shaam|sham|evening|raat|night)';
const AP = '(am|pm|a\\.m|p\\.m)';
const TOMORROW = '(tom+or+ow|tom+ar+ow|tomoro|tomorw|tomrow|tomrw|tmrw|tmrrw|tmr|tmw|tomm?|2moro|2morrow|2mrw|kal)';

/** Numbers after these words count things: "unit 2 to 4" is no time. */
const COUNTED =
  /\b(units?|ch|chap|chapters?|modules?|mod|lec|lectures?|pages?|pg|q|qs|ques|questions?|problems?|topics?|lessons?|exercises?|ex|exp|experiments?|sheets?|assignments?|parts?|weeks?|sem|semester|sets?|sections?|sec|slides?|programs?|videos?|episodes?|tut|tutorials?|rounds?|no|numbers?|batch|groups?|phases?|levels?|years?|version|ct|cia|cat|mst|ia|room|hall|bus|period|div|step|day)$/;
/** ... and so do numbers before these. */
const COUNTS =
  /^(problems?|questions?|ques|qs?|chapters?|ch|units?|pages?|topics?|videos?|lectures?|programs?|modules?|times|marks?|students?|people|friends?|h|hrs?|hours?|m|mins?|minutes?|days?|weeks?|months?|leetcode|sheets?|sums?|numericals?|rounds?|sets?|sessions?|sem|semesters?|years?|yrs?|%|percent|rs|rupees|k|lakhs?|credits?|papers?|assignments?|experiments?|exercises?|points?|members|kms?|gb|mb|slides|solved|easy|medium|hard|more|new|old|period|internals?|floor|class|standard|std|attempt|edition|birthday|batch|module|unit|chapter|test|quiz|mid|review|lab|week|hour|lecture|topic|subjects?)\b/;

const dowOf = (w: string) => {
  const i = DOW.indexOf(w.slice(0, 3));
  return i >= 0 && !/[wv]a+r$/.test(w) ? i : HINDI.findIndex((x) => new RegExp(`^(${x})[wv]a+r$`).test(w));
};
const made = new Map<string, RegExp>();
/** Patterns are written with single spaces, and match however many there are. */
const R = (src: string) => {
  let x = made.get(src);
  if (!x) made.set(src, (x = new RegExp(src.replace(/ \?/g, ' *').replace(/ (?!\*)/g, ' +'), 'g')));
  return x;
};
/** The line in small letters with its commas and brackets blanked. Each letter keeps its place, so that what is found can be cut out of the original. */
const shadow = (t: string) =>
  [...t]
    .map((c, i, l) => {
      if (/[,;!?()[\]{}"“”*|]/.test(c)) return ' '.repeat(c.length);
      if ((c === '.' || c === ':') && !/\S/.test(l[i + 1] || ' ')) return ' ';
      const x = c.toLowerCase();
      return x.length === c.length ? x : c;
    })
    .join('');

const COMMON = new Set(
  'is or it am an as do so we he in on at be by go me my no of to up us co de ca la st pp ps es dd sm flat mad bee eco bio cat c c++ pom coi rm management effective constitution'.split(
    ' ',
  ),
);

/** Which of the student's subjects a sentence is about. Two at once give null: it isn't for the reader to choose. */
function subjectIn(line: string, original: string, subs: Subject[]): string | null {
  const text = ` ${line.replace(/[^a-z0-9+#& ]+/g, ' ')} `,
    hits: { id: string; at: number; len: number }[] = [];
  const first = (s: Subject) => s.n.toLowerCase().split(/\s+/)[0];
  for (const s of subs) {
    const names = new Set([s.n, s.sh, ...callsOf(s.n)].map((x) => (x || '').toLowerCase().trim()).filter(Boolean));
    if (s.n.includes(' ') && first(s).length > 4 && subs.filter((x) => first(x) === first(s)).length < 2)
      names.add(first(s));
    for (const n of names) {
      const at = text.indexOf(` ${n.replace(/[^a-z0-9+#& ]+/g, ' ')} `);
      if (at < 0) continue;
      // "is" is a word before it is Information Security: short names that are also words must be in capitals
      if (
        (COMMON.has(n) || n.length < 2) &&
        !new RegExp(`(^|[^A-Za-z])${n.toUpperCase().replace(/\+/g, '\\+')}([^A-Za-z+]|$)`).test(original)
      )
        continue;
      hits.push({ id: s.id, at, len: n.length });
    }
  }
  hits.sort((a, b) => b.len - a.len);
  if (hits.length) {
    const best = hits[0],
      other = hits.some((x) => x.id !== best.id && (x.at >= best.at + best.len || x.at + x.len <= best.at));
    return other ? null : best.id;
  }
  // "maths" also means Discrete Mathematics, if that is the only subject it can mean
  const words = text
    .split(/[^a-z]+/)
    .map((x) => x.replace(/s$/, ''))
    .filter(
      (x) =>
        x.length > 3 &&
        !/^(exam|quizz?e?|test|class|classe|theory|basic|system|introduction|paper|assignment|project|sheet|submit|chapter|unit|study|work|programme|design|development|science|application|management|skill|learn|learning|machine|computer|operating|object|oriented|engineering|advanced|principle|general)$/.test(
          x,
        ),
    );
  const some = subs.filter((s) =>
    s.n
      .toLowerCase()
      .split(/[^a-z]+/)
      .some((y) => y.length > 4 && words.some((z) => y.startsWith(z))),
  );
  return some.length === 1 ? some[0].id : null;
}

export function parse(text: string, today: string, subs: Subject[] = []): Parsed {
  let t =
    ' ' +
    text
      .replace(/[–—]/g, '-')
      .replace(/[\s\u00a0]+/g, ' ')
      .trim() +
    ' ';
  const original = t;
  let low = shadow(t);
  const whole = low;
  let d: string | null = null,
    a: string | null = null,
    b: string | null = null,
    m: number | null = null,
    rep: number[] | null = null,
    to: string | null = null;
  /** weekdays that were only listed ("sat sun"), so for one event they are dates and for a class they repeat */
  let part = false; // days with a gap between them: only the first could be kept, so the student is asked
  let listed = false,
    spoken: number[] = [];
  /** Looks for a pattern. When its reader accepts it, those words leave the line. */
  const take = (src: string, f: (x: RegExpExecArray, after: string, before: string) => boolean | void): boolean => {
    const re = R(src);
    re.lastIndex = 0;
    for (let x = re.exec(low); x; x = re.exec(low)) {
      const end = x.index + x[0].length;
      if (f(x, low.slice(end - 1).trim(), low.slice(0, x.index + 1).trim()) !== false) {
        t = t.slice(0, x.index) + ' ' + t.slice(end);
        low = low.slice(0, x.index) + ' ' + low.slice(end);
        return true;
      }
      re.lastIndex = x.index + 1;
    }
    return false;
  };
  const says = (re: RegExp) => re.test(whole);
  const evening = says(/ (shaam|sham|evening|raat|night|tonight|dopahar|afternoon) /),
    early = says(/ (subah|savere|morning|forenoon) /);
  const handIn = says(
    / (due|by|submit|submits|submission|deadline|last date|tak|before|till|until|assignments?|homework|hw|record|report|fees?|form|payment|registration) /,
  );

  // ── how often ──
  take(' (every ?day|daily|each day|roz|rozana) ', () => void (rep = [0, 1, 2, 3, 4, 5, 6]));
  if (!rep) take(' (?:on |every |all )?(weekdays|weekday) ', () => void (rep = [1, 2, 3, 4, 5]));
  if (!rep) take(' (?:on |every |all )(weekends?) ', () => void (rep = [0, 6]));
  if (!rep) take(' (weekends) ', () => void (rep = [0, 6]));
  if (!rep) take(' (?:on |every )?(mwf|m\\/w\\/f|m-w-f) ', () => void (rep = [1, 3, 5]));
  if (!rep) take(' (?:on |every )?(tths|tts|t\\/t\\/s) ', () => void (rep = [2, 4, 6]));
  if (!rep) take(' (?:on |every )?(tth|tuth|tuthu|t\\/th|t-th) ', () => void (rep = [2, 4]));
  // "read about sun and moon", "he sat there", "sun direction": short day names that are plain words here
  const plain = (before: string, after: string, word: string) =>
    /^(sun|sat|wed)$/.test(word) &&
    (/\b(about|the|a|of|i|he|she|we|they|who)$/.test(before) ||
      /^(and|light|rays?|rise|set|direction|moon)\b(?! *(?:sat|mon))/.test(after));
  const several = (x: string) =>
    [...new Set([...x.matchAll(new RegExp(DAY, 'g'))].map((y) => dowOf(y[1])))].filter((n) => n >= 0);
  if (!rep)
    take(` (every |on |from )?${DAY}${TILL}${DAY} `, (x) => {
      const [p, q] = [dowOf(x[2]), dowOf(x[3])];
      if (p === q) return false;
      rep = spoken = Array.from({ length: ((q - p + 7) % 7) + 1 }, (_, i) => (p + i) % 7);
      listed = !x[1]?.startsWith('every');
    });
  if (!rep)
    take(` (every (?:week )?(?:on )?|weekly (?:on )?)((?:${DAY}(?: ?(?:and|&|\\/|aur))? ?)+)(?= )`, (x) => {
      rep = several(x[2]).sort((p, q) => p - q);
    });
  if (!rep)
    take(` (?:on )?(${DAY}(?: ?(?:and|&|\\/|aur))? ?${DAY}(?:(?: ?(?:and|&|\\/|aur))? ?${DAY})*)(?= )`, (x) => {
      const l = several(x[1]);
      if (l.length < 2) return false;
      spoken = l;
      rep = [...l].sort();
      listed = true;
    });
  if (!rep) take(` (?:on )?((?:sun|mon|tues|wednes|thurs|fri|satur)days) `, (x) => void (rep = [dowOf(x[1])]));

  // ── how long: before the times, so that "45 min" isn't read as one ──
  take(' (?:at |by |from )?([01]\\d|2[0-3])([0-5]\\d) ?(?:hrs?|hours) ', (x) => void (a = `${x[1]}:${x[2]}`));
  const HOURS = '(?:h|hrs?|hours?|ghante|ghanta)',
    MINS = '(?:m|mins?|minutes?)';
  take(` (?:for )?(\\d+(?:\\.\\d+)?)(?: ?- ?| to )(\\d+(?:\\.\\d+)?) ?(${HOURS}|${MINS}) `, (x) => {
    m = Math.round(Math.max(+x[1], +x[2]) * (/^(h|g)/.test(x[3]) ? 60 : 1));
  });
  if (!m) take(' (?:for )?(?:an? |1 |one )?(?:hour|hr) and (?:a )?half ', () => void (m = 90));
  if (!m) take(' (?:for )?(?:an? |1 |one )and (?:a )?half (?:hours?|hrs?) ', () => void (m = 90));
  if (!m) take(' (?:for )?(?:half an? hour|half hour|half hr|aadha ghanta|aadhe ghante) ', () => void (m = 30));
  if (!m) take(' (?:dedh|der|dhed) (?:ghanta|ghante|hour) ', () => void (m = 90));
  if (!m) take(' (?:dhai|adhai) (?:ghanta|ghante|hour) ', () => void (m = 150));
  if (!m) take(' (do|teen|char) (?:ghanta|ghante) ', (x) => void (m = 60 * (['do', 'teen', 'char'].indexOf(x[1]) + 2)));
  if (!m) take(' (?:for )?(?:an|one|ek) (?:hour|hr|ghanta) ', () => void (m = 60));
  if (!m)
    take(` (?:for )?(\\d+(?:\\.\\d+)?) ?${HOURS}(?: ?(?:and )?(\\d+) ?${MINS})? `, (x, _after, before) => {
      if (/ in$/.test(' ' + before)) return false; // "in 2 hours" is a moment, and the line doesn't know what time it is
      m = Math.round(+x[1] * 60) + (+x[2] || 0);
    });
  if (!m) take(` (?:for )?(\\d+) ?${MINS} `, (x) => void (m = +x[1]));

  // ── which day: first the ways that name a month ──
  const Y = +today.slice(0, 4);
  const future = (day: number, mon: number, y?: string) => {
    const year = !y ? null : y.length < 4 ? 2000 + +y.replace("'", '') : +y,
      at = (n: number) => (new Date(n, mon, day).getDate() === day ? iso(new Date(n, mon, day)) : null);
    if (year) return at(year);
    const x = at(Y);
    return x && x < addDays(today, -7) ? at(Y + 1) : x || at(Y + 1);
  };
  const monthOf = (x: string) => MON.indexOf(x.slice(0, 3));
  const range = (x: string | null, y: string | null) => {
    if (!x || !y || y <= x || y > addDays(x, 60)) return false;
    d = x;
    to = y;
  };
  take(` ${BY}${NTH} ?(?:of )?${MONTH}${YEAR}${TILL}${NTH} ?(?:of )?${MONTH}${YEAR} `, (x) =>
    range(future(+x[1], monthOf(x[2]), x[3] || x[6]), future(+x[4], monthOf(x[5]), x[6])),
  );
  if (!d)
    take(` ${BY}${MONTH} ${NTH}${TILL}${MONTH} ${NTH} `, (x) =>
      range(future(+x[2], monthOf(x[1])), future(+x[4], monthOf(x[3]))),
    );
  if (!d)
    take(` ${BY}${NTH}${TILL}${NTH} ?(?:of )?${MONTH}${YEAR} `, (x) =>
      range(future(+x[1], monthOf(x[3]), x[4]), future(+x[2], monthOf(x[3]), x[4])),
    );
  if (!d)
    take(` ${BY}${NTH} ?${MONTH} ?(?:and|&|aur) ?${NTH} ?${MONTH} `, (x) => {
      const p = future(+x[1], monthOf(x[2])),
        q = future(+x[3], monthOf(x[4]));
      return p && q === addDays(p, 1) ? range(p, q) : false;
    });
  if (!d)
    take(` ${BY}${NTH} ?(?:and|&|aur) ?${NTH} ?(?:of )?${MONTH} `, (x) =>
      +x[2] === +x[1] + 1 ? range(future(+x[1], monthOf(x[3])), future(+x[2], monthOf(x[3]))) : false,
    );
  if (!d)
    // "9 jan 9 to 12" is a day and its hours
    take(` ${BY}${MONTH} ${NTH}${TILL}${NTH} `, (x, after, before) =>
      / \d{1,2}(st|nd|rd|th)?$/.test(' ' + before) || /^(am|pm|baje)\b/.test(after)
        ? false
        : range(future(+x[2], monthOf(x[1])), future(+x[3], monthOf(x[1]))),
    );
  if (!d)
    take(` ${BY}(\\d{1,2})\\/(\\d{1,2})${TILL}(\\d{1,2})\\/(\\d{1,2}) `, (x) =>
      +x[2] > 12 || +x[4] > 12 ? false : range(future(+x[1], +x[2] - 1), future(+x[3], +x[4] - 1)),
    );
  if (!d)
    take(` ${BY}(\\d{4}-\\d\\d-\\d\\d) `, (x) => {
      if (!isDate(x[1])) return false;
      d = x[1];
    });
  if (!d)
    take(
      ` ${BY}${NTH} ?-?(?:of )?${MONTH}(?:-(20\\d\\d|\\d\\d)|${YEAR}) `,
      (x) => !!(d = future(+x[1], monthOf(x[2]), x[3] || x[4])),
    );
  if (!d) take(` ${BY}${MONTH} ?-?${NTH}${YEAR} `, (x) => !!(d = future(+x[2], monthOf(x[1]), x[3])));
  if (!d)
    take(` ${BY}(\\d{1,2})\\/(\\d{1,2})(?:\\/(20\\d\\d|\\d\\d))? `, (x, after) => {
      if (
        x[0].trim() === '24/7' ||
        /^(of|syllabus|portion|chapters?|units?|done|completed?|finished|marks|solved)\b/.test(after)
      )
        return false;
      d = +x[2] <= 12 ? future(+x[1], +x[2] - 1, x[3]) : null;
      return !!d;
    });
  // with dots or dashes only when there is a year or a nought: "4-6" and "3.5" are other things
  if (!d)
    take(` ${BY}(\\d{1,2})[.-](0?\\d|1[0-2])[.-](20\\d\\d|\\d\\d) `, (x) => !!(d = future(+x[1], +x[2] - 1, x[3])));
  if (!d) take(` ${BY}(\\d{1,2})-(0[1-9]) `, (x) => !!(d = future(+x[1], +x[2] - 1)));
  const nextOn = (day: number) => {
    for (let i = 0; i < 62; i++) if (+addDays(today, i).slice(8) === day) return addDays(today, i);
    return null;
  };
  if (!d)
    take(` ${BY}(?:the )?(\\d{1,2})(?:st|nd|rd|th)${TILL}(\\d{1,2})(?:st|nd|rd|th) `, (x, after) => {
      if (COUNTS.test(after)) return false;
      const p = nextOn(+x[1]);
      let q = p;
      while (p && q && +q.slice(8) !== +x[2] && q < addDays(p, 32)) q = addDays(q, 1);
      return range(p, q);
    });

  // ── what time ──
  const dayKnown = !!d || !!rep || new RegExp(` (${DAY}|today|tonight|aaj|${TOMORROW}|parson?) `).test(low);
  const to24 = (h: number, min: number, ap?: string) => {
    if (ap?.startsWith('p') && h < 12) h += 12;
    if (ap?.startsWith('a') && h === 12) h = 0;
    if (!ap && h > 0 && h < 12) {
      if (evening) h += 12;
      else if (!early && (h < 7 || (handIn && h === 11 && min >= 50))) h += 12; // hours like 2 or 5 are in the afternoon, and 11:59 is the night a thing is due
    }
    return h > 23 || min > 59 ? null : hhmm(h * 60 + min);
  };
  const HOUR = '(\\d{1,2})(?:[:.]([0-5]\\d))?',
    OCLOCK = `(?: ?(?:${AP}|baje|o'?clock|hrs))?`;
  const span = (x: RegExpExecArray, after: string, before: string) => {
    const [h1, m1, ap1, h2, m2, ap2] = [+x[1], +(x[2] || 0), x[3], +x[4], +(x[5] || 0), x[6]];
    const plain = !ap1 && !ap2 && !x[2] && !x[5] && !/baje|clock|hrs/.test(x[0]);
    if (plain) {
      if (h1 > 12 || h2 > 12 || h1 === h2 || !h1 || !h2 || COUNTED.test(before) || COUNTS.test(after)) return false;
      if (
        !dayKnown &&
        !/^(from|at)\b/.test(x[0].trim()) &&
        !/\b(busy|class|classes|out|exams?|externals?|viva|lab|test|quiz)\b/.test(low)
      )
        return false;
    }
    const s = ap1
      ? to24(h1, m1, ap1)
      : ap2
        ? to24(h1, m1, h1 % 12 < h2 % 12 ? ap2 : ap2[0] === 'p' ? 'am' : 'pm')
        : // tuitions at 7 or 8 are after college
          h1 >= 7 &&
            h1 <= 8 &&
            h2 > h1 &&
            h2 <= 10 &&
            !early &&
            /\b(coaching|tuitions?|tution|dinner|party)\b/.test(low)
          ? to24(h1, m1, 'pm')
          : to24(h1, m1);
    if (!s) return false;
    let e = ap2 ? to24(h2, m2, ap2) : null;
    if (!ap2) {
      // the first time on the clock after the start
      const from = mins(s),
        l = (h2 > 12 ? [h2] : [h2 % 12, (h2 % 12) + 12]).map((h) => h * 60 + m2),
        next = l.find((n) => n > from) ?? l[0];
      e = next < 1440 ? hhmm(next) : null;
    }
    if (!e || e === s) return false;
    a = s;
    b = e;
  };
  if (!a)
    take(
      ` (?:from |at |@ ?)?(?:${PART} )?${HOUR}${OCLOCK}${TILL}${HOUR}${OCLOCK}(?: ?tak)?(?: (?:in the )?${PART})? `
        .replace(PART, PART.replace('(', '(?:'))
        .replace(PART, PART.replace('(', '(?:')),
      span,
    );
  const one = (h: string, min: string | undefined, ap?: string) => !!(a = to24(+h, +(min || 0), ap));
  const AT = `(?:at |@ ?|by |from |around |till |until |before )?(?:the )?(?:${PART.replace('(', '(?:')} )?`,
    LATER = `(?: (?:in the |ko )?${PART.replace('(', '(?:')})?`;
  if (!a) take(` ${AT}${HOUR} ?${AP}(?: onwards| sharp)?${LATER} `, (x) => one(x[1], x[2], x[3]));
  if (!a) take(` ${AT}(\\d{1,2})(?:[:.]([0-5]\\d))? ?(?:baje|o'?clock)(?: ?tak| se)?${LATER} `, (x) => one(x[1], x[2]));
  if (!a)
    take(` ${AT}([01]?\\d|2[0-3]):([0-5]\\d)(?: ?hrs| onwards| sharp)?${LATER} `, (x) =>
      one(x[1], x[2], +x[1] > 12 || +x[1] === 0 ? 'x' : undefined),
    );
  if (!a)
    take(` (at |@ ?|by |from )?(\\d{1,2})\\.(00|15|30|45|59)${LATER} `, (x, after, before) =>
      (!x[1] && !dayKnown) || COUNTED.test(before) || COUNTS.test(after) ? false : one(x[2], x[3]),
    );
  if (!a)
    take(` (?:at |@ ?)(\\d{1,2})${LATER} `, (x, after) =>
      COUNTS.test(after) || /^\d/.test(after) || +x[1] > 23 ? false : one(x[1], '0'),
    );
  if (!a) take(' (?:at |by |before )?(noon|12 noon) ', () => void (a = '12:00'));
  if (!a) take(' (?:at |by |before |till )?(midnight|eod|end of (?:the )?day) ', () => void (a = '23:59'));

  // ── which day, in words ──
  const WHEN = `(?: ${PART})?(?: ?(?:tak|ko|ke liye))?`;
  if (!d)
    take(` ${BY}(day after (?:${TOMORROW.slice(1)}|overmorrow|parson?)${WHEN} `, () => void (d = addDays(today, 2)));
  if (!d) take(` ${BY}(today|tonight|tod|aaj|aj)${WHEN} `, () => void (d = today));
  if (!d) take(` ${BY}${TOMORROW}${WHEN} `, () => void (d = addDays(today, 1)));
  if (!d)
    take(' (?:in |after |within )(?:the next )?(\\d{1,2}|an?|one|two|three) (days?|weeks?)(?: time)? ', (x) => {
      d = addDays(today, ({ two: 2, three: 3 }[x[1]] || Number(x[1]) || 1) * (x[2].startsWith('w') ? 7 : 1));
    });
  if (!d)
    take(
      ' (\\d{1,2}|ek|do|teen|char|paanch) din (?:baad|mein|me|ke andar) ',
      (x) => void (d = addDays(today, +x[1] || ['ek', 'do', 'teen', 'char', 'paanch'].indexOf(x[1]) + 1)),
    );
  if (!d)
    take(
      ` ${BY}(\\d{1,2}) ?(?:(?:tarikh|tareekh|tareek|taarikh)(?: (?:ko|tak|se))?|ko) `,
      (x) => +x[1] > 0 && !!(d = nextOn(+x[1])),
    );
  if (!d)
    take(` ${BY}(this |coming |the )?weekend(?: pe| par)? `, () => {
      d = addDays(today, (6 - weekday(today) + 7) % 7);
      if (weekday(d) === 6) to = addDays(d, 1);
    });
  if (!d)
    take(` ${BY}(?:the )?(?:month ?end|end of (?:the |this )?month) `, () => {
      const [y, mo] = today.split('-').map(Number);
      d = iso(new Date(y, mo, 0));
    });
  if (!d && !rep)
    take(` ${BY}(this |coming |aane wale |is )?(next |agle )?${DAY}${WHEN} `, (x, after, before) => {
      if (plain(before, after, x[3])) return false;
      const k = (dowOf(x[3]) - weekday(today) + 7) % 7 || 7,
        // "next Friday" is the one of next week, and weeks begin on Monday
        same = x[2] && k + ((weekday(today) + 6) % 7) < 7;
      d = addDays(today, same ? k + 7 : k);
    });
  if (!d && !rep)
    take(` ${BY}(?:next week|agle hafte|agle week)(?: mein| me| tak)? `, () => void (d = addDays(today, 7)));
  // "os exam 12th", "submit by 31". "By 10" may be an hour, so it is left for the student to say
  if (!d && !rep)
    take(` ${BY}(?:the )?(\\d{1,2})(?:st|nd|rd|th) `, (x, after) =>
      COUNTS.test(after) ? false : !!(d = nextOn(+x[1])),
    );
  if (!d && !rep)
    take(' (on|by|due|before|till|dated) (?:the )?(\\d{1,2}) ', (x, after) =>
      COUNTS.test(after) || /^\d/.test(after) || (x[1] !== 'on' && +x[2] <= 12) ? false : !!(d = nextOn(+x[2])),
    );

  // ── what kind of thing ──
  const L = low.replace(
    /^ *(?:(?:please|pls|add|remind me (?:to|about)|i have to|i have an?|i have|i need to|need to|have to|i am|i'm|got an?) )+/,
    ' ',
  );
  const verb =
    /^ *(?!code ?(?:chef|forces|vita|jam)\b)(study|studying|revise|revising|read|learn|practi[cs]e|solve|complete|finish|write|make(?! ?up\b)|create|build|watch|buy|call|pay|register|apply|fill|collect|return|download|print|prepare|prep|submit|do|review|start|begin|go through|attempt|update|send|mail|email|check|plan|book|upload|push|fix|code|implement|clean|wash|get|talk to|ask|meet deadline|give back|discuss|draw|type|install|set up|order|bring|carry|charge|pack|search|find|compare|visit|memori[sz]e|recall|padh(?:na|o)|karna|likhna|likho)\b/.test(
      L,
    );
  const handed =
    /\b(assignments?|assgn|homework|hw|submi(?:t|ssions?)|records?|reports?|journal|worksheet|forms?|fees?|payment|registration|prep|preparation|revision|notes|syllabus|time ?table|results?|hall ticket|admit card|notebook|ppts?|slides|poster|taiy?ari|tayyari|t[ae]yari)\b/.test(
      L,
    );
  const called = /\b(cancel?led|called off)\b/.test(L),
    shifted = /\b(postponed|preponed|rescheduled|shifted|moved)\b/.test(L);
  const examWord =
    /\b(exams?|mid ?-?sems?|mid ?-?semesters?|end ?-?sems?|end ?-?semesters?|mid ?-?terms?|quiz(?:zes)?|vivas?|tests?|internals?|externals?|cia|mst|sessionals?|minors?(?! project)|supplementary|supply|(?:ia|ise|isa|cie|ut|mse|ese|fat) ?-?\d|mse|ese|re-?exam|re-?test|back ?(?:log)? exam|practical exam)\b/.test(
      L,
    ) ||
    (/\bct ?-?\d?\b/.test(L) && !/\bct scan\b/.test(L)) ||
    /\bcat ?-?[12]\b/.test(L) ||
    (/\bpapers?\b/.test(L) &&
      !/\b(research|question|sample|previous|past|old|year|model|practice|white|ieee|papers? (?:presentation|submission|review|writing))\b/.test(
        L,
      ));
  const exam =
    examWord &&
    !verb &&
    !(handed && !/\bviva\b/.test(L)) &&
    !called &&
    !/\b(paper presentation|test cases?|unit tests? for|unit testing|testing|test series|mock)\b/.test(L);
  const free =
    /\b((?:no|cancel?led) (?:class|classes|college|lectures?)|(?:class|classes|college|lectures?) (?:is |are )?(?:cancel?led|off|suspended|closed|holiday)|holidays?|vacations?|(?:winter|summer|semester|sem|mid ?sem|diwali|puja|holi) (?:break|vacation|chutti)|chutti)\b/.test(
      L,
    );
  const stay =
    /\b(day off|take (?:the |a )?(?:day|rest)|rest day|sick|unwell|fever|not (?:feeling )?(?:well|good|studying)|no study|trip|on leave|going (?:to )?(?:my )?(?:home|native|hometown|village)|ghar ja\w*|native place|hometown|out of station|(?:can'?t|cannot|won'?t|wont) study|padhai (?:nahi|nahin|nhi)|nahi padh\w*)\b/.test(
      L,
    ) || /^ *off *$/.test(L);
  const allDay =
    /\b(busy|not free|unavailable|travel(?:l?ing)?|going out|out with|family function|wedding|shaadi|marriage|reception)\b/.test(
      L,
    );
  const hours =
    allDay ||
    /\b(function|party|match|movie|doctor|dentist|hospital|appointment|check ?up|haircut|class|classes|coaching|tuitions?|tution|meeting|meet|gym|practice match|train|flight|bus|rehearsal|football|cricket|badminton|dance|swimming|nss|ncc|puja|pooja|shopping|dinner|lunch|college|school|shift|office|part ?-?time|job|walk|yoga)\b/.test(
      L,
    );
  const event =
    /\b(contests?|hackathons?|ideathon|interviews?|workshops?|seminars?|webinars?|talk|fest|orientation|lectures?|tutorials?|presentations?|demo|evaluation|review|ceremony|convocation|competitions?|olympiad|meetup|placement drive|codechef|codeforces|biweekly|div ?\.?\d|birthday|bday|holi|diwali|dussehra|navratri|eid|christmas|onam|pongal|raksha ?bandhan)\b/.test(
      L,
    ) ||
    (!!d && /\b(labs?|practicals?)\b/.test(L));

  const s = subjectIn(L, original, subs);
  let kind: AddKind =
    verb || (handed && !/\bviva\b/.test(L))
      ? stay && !handed && !verb
        ? 'off'
        : 'task'
      : stay
        ? 'off'
        : free
          ? s && called
            ? 'event' // one class less doesn't free the whole day
            : 'break'
          : called
            ? 'task'
            : exam && (d || s || rep || a)
              ? 'exam'
              : hours && (a || d || rep)
                ? 'busy'
                : event && (d || a || rep)
                  ? 'event'
                  : event && !/\b(review|talk|demo|tutorials?|lectures?)\b/.test(L)
                    ? 'event'
                    : 'task';
  // weekdays: for a class they come back every week, for one event they are the days it takes
  if (rep && ['exam', 'event', 'off', 'break'].includes(kind)) {
    const l = rep as number[];
    if (listed || kind === 'off' || kind === 'break') {
      // each day follows the one said before it, so "sat sun" is one weekend. Today counts when more days follow
      const days: string[] = [];
      for (const n of spoken.length ? spoken : l) {
        const last = days[days.length - 1],
          k = last ? (n - weekday(last) + 7) % 7 : (n - weekday(today) + 7) % 7 || (l.length > 1 ? 0 : 7);
        days.push(addDays(last || today, k));
      }
      d = days[0];
      if (days.length > 1 && days[days.length - 1] === addDays(d, days.length - 1)) to = days[days.length - 1];
      else if (days.length > 1) part = true;
      rep = null;
    } else kind = a ? 'busy' : 'task'; // a quiz every Monday is an hour of each week, not one date
  }
  if (kind === 'task' && a && b && rep && !verb) kind = 'busy'; // tuition, bus, college: hours taken every week
  if (kind === 'busy' && !a && !rep && allDay) kind = 'off';
  if (kind === 'task' && a && b) {
    // a task with two times takes the time between them
    const long = (mins(b) - mins(a) + 1440) % 1440;
    m = m || long;
    b = null;
  }
  const pin =
    kind === 'task' &&
    !rep &&
    !handIn &&
    !!(a || (d && verb && !/^ *(submit|register|apply|pay|fill|return|upload|finish|complete)\b/.test(L)));
  if (['task', 'exam', 'event'].includes(kind) && a && !d && !rep) d = today;
  if (['busy', 'exam', 'event'].includes(kind) && a && !b && (kind === 'busy' || m))
    b = hhmm(Math.min(1439, mins(a) + (m || 60)));

  // ── its name: what is left of the line ──
  const lead = original.length && L.length < low.length ? low.length - L.length : 0;
  let n = t
    .slice(lead ? Math.max(0, lead) : 0)
    .replace(/\s+/g, ' ')
    .replace(/["“”]/g, '')
    .replace(/ (due|submit by|submission by|deadline|last date|last day)(?: (?:is|hai))?(?=[\s.,:;!?()-]*$)/i, ' ');
  if (a) n = n.replace(/ (?:subah|dopahar|shaam|sham|raat)(?: (?:ko|mein|me))? /i, ' ');
  if (shifted) n = n.replace(/ (?:is |has been |got )?(?:postponed|preponed|rescheduled|shifted|moved)\b/i, ' ');
  for (let i = 0; i < 4; i++)
    n = n
      .trim()
      .replace(/^[\s,;:.!?&)-]+|[\s,;:.!?&(-]+$/g, '')
      .replace(
        / (?:on|by|at|for|from|due|the|and|to|till|until|before|hai|tak|ko|se|pe|par|mein|me|is|are|starts?|starting|onwards|in|ka|ki|ke)$/i,
        '',
      )
      .replace(/^(?:on|by|at|from|due|and|till|until|before|ko|se)(?= )/i, '');
  n = n
    .replace(/ ,/g, ',')
    .replace(/\( ?\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^(on|by|at|for|from|due|the|and|to|hai|tak|ko|se)$/i.test(n)) n = '';
  if (n) n = n[0].toUpperCase() + n.slice(1);
  if (kind === 'off') n = n || 'Day off';
  if (kind === 'break') n = n || 'No classes';
  if (kind === 'busy' && !n) n = 'Busy';
  const sub = subs.find((x) => x.id === s);
  if (
    kind === 'exam' &&
    sub &&
    /^(exam|quiz|test|class test|mid ?-?sem|end ?-?sem|mid ?-?term|viva|internal|external)$/i.test(n)
  )
    n = `${sub.n} ${n.toLowerCase()}`;
  // a stretch of exams keeps its last day; one paper of one subject has one day
  if (kind === 'exam' && to && s) to = null;
  if (to && kind === 'task') to = null;
  if (kind === 'busy') to = null;
  return {
    kind,
    n,
    s,
    d,
    to,
    a,
    b,
    m,
    rep,
    pin,
    sure: !called && !part && !shifted && !/^ *no /.test(L) && !isJunk(text) && n.length > 1,
  };
}
