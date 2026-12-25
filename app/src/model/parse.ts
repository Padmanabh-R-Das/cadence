// Reads one line such as "DBMS lab Friday 5pm" or "busy tomorrow 4-6pm" and says what it means.
// It never saves on its own: the screen shows what was understood, and the student confirms or corrects it.

import { addDays, hhmm, isDate, iso, weekday } from './dates';
import type { Subject } from './types';

export type AddKind = 'task' | 'exam' | 'event' | 'busy' | 'off';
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
  sure: boolean;
}

const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dowRe = '(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?s?';

/** Keyboard mash and links are not plans. */
export function isJunk(t: string) {
  const s = t.trim();
  if (s.length < 2) return true;
  if (/^(https?:|www\.)/i.test(s)) return true;
  const letters = s.replace(/[^\p{L}]/gu, '');
  if (letters.length < 2) return true;
  if (/(.)\1{4,}/.test(s)) return true;
  if (/^[a-z]+$/i.test(letters) && letters.length >= 6 && !/[aeiouy]/i.test(letters)) return true;
  return /^(asdf|qwer|zxcv|hjkl|sdfg|dfgh|jkl)/i.test(letters);
}

export function parse(text: string, today: string, subs: Subject[] = []): Parsed {
  let t = ' ' + text.replace(/\s+/g, ' ').trim() + ' ';
  const low = () => t.toLowerCase();
  let d: string | null = null,
    a: string | null = null,
    b: string | null = null,
    m: number | null = null,
    rep: number[] | null = null,
    to: string | null = null;
  const take = (re: RegExp, f: (x: RegExpMatchArray) => boolean | void) => {
    const x = low().match(re);
    if (x && f(x) !== false) t = t.slice(0, x.index!) + ' ' + t.slice(x.index! + x[0].length);
  };

  // repeats
  take(/ (every ?day|daily|each day) /, () => {
    rep = [0, 1, 2, 3, 4, 5, 6];
  });
  take(/ (every weekday|weekdays|on weekdays) /, () => {
    rep = [1, 2, 3, 4, 5];
  });
  take(/ (every weekend|weekends) /, () => {
    rep = [0, 6];
  });
  take(new RegExp(` every ((?:${dowRe}(?:,| and| &|) ?)+)`), (x) => {
    rep = [...new Set([...x[1].matchAll(new RegExp(dowRe, 'g'))].map((y) => DOW.indexOf(y[1].slice(0, 3))))].sort();
  });

  // length: before times, so that "45 min" isn't read as a time
  take(/ (?:for )?(\d+(?:\.\d+)?) ?(h|hr|hrs|hour|hours)(?: ?(\d+) ?(?:m|min|mins))? /, (x) => {
    m = Math.round(+x[1] * 60) + (+x[3] || 0);
  });
  take(/ (?:for )?(\d+) ?(m|min|mins|minutes?) /, (x) => {
    m = (m || 0) + +x[1];
  });

  // several days: "8-10 jan", "jan 8 to 10", "28 dec to 3 jan". Before times, so that 8-10 isn't read as hours
  const future = (day: number, mon: number, y?: number) => {
    const Y = +today.slice(0, 4);
    const x = iso(new Date(y ?? Y, mon, day));
    const ok = new Date(y ?? Y, mon, day).getDate() === day;
    return !ok ? null : !y && x < addDays(today, -7) ? iso(new Date(Y + 1, mon, day)) : x;
  };
  const range = (x: string | null, y: string | null) => {
    if (!x || !y || y <= x || y > addDays(x, 60)) return false;
    d = x;
    to = y;
  };
  const mon = `(${MON.join('|')})[a-z]*`,
    nth = '(\\d{1,2})(?:st|nd|rd|th)?',
    till = ' ?(?:-|–|to|till|until) ?';
  take(new RegExp(` (?:from |on )?${nth} ?${mon}${till}${nth} ?${mon} `), (x) =>
    range(future(+x[1], MON.indexOf(x[2])), future(+x[3], MON.indexOf(x[4]))),
  );
  if (!d)
    take(new RegExp(` (?:from |on )?${nth}${till}${nth} ?(?:of )?${mon} `), (x) =>
      range(future(+x[1], MON.indexOf(x[3])), future(+x[2], MON.indexOf(x[3]))),
    );
  if (!d)
    take(
      new RegExp(`(\\d(?:st|nd|rd|th)?)? (?:from |on )?${mon} ${nth}${till}${nth} `),
      (x) => (x[1] ? false : range(future(+x[3], MON.indexOf(x[2])), future(+x[4], MON.indexOf(x[2])))), // "9 jan 9 to 12": hours, not days
    );

  // times
  const to24 = (h: number, min: number, ap?: string) => {
    if (ap?.startsWith('p') && h < 12) h += 12;
    if (ap?.startsWith('a') && h === 12) h = 0;
    if (!ap && h > 0 && h < 7) h += 12;
    return h > 23 || min > 59 ? null : hhmm(h * 60 + min);
  };
  take(
    / (?:from |at )?(\d{1,2})(?::(\d\d))? ?(am|pm)? ?(?:-|–|to|till|until) ?(\d{1,2})(?::(\d\d))? ?(am|pm)? /,
    (x) => {
      if (!x[3] && !x[6] && !x[2] && !x[5]) {
        if (+x[1] > 12 || +x[4] > 12 || !/ (from|at|busy|class|out|exams?|external|viva|lab) /.test(low()))
          return false;
      }
      const e = to24(+x[4], +(x[5] || 0), x[6] || (x[3] && +x[4] > +x[1] ? x[3] : undefined)),
        s = to24(
          +x[1],
          +(x[2] || 0),
          x[3] || (x[6] && (+x[1] < +x[4] || +x[4] === 12) && +x[1] !== 12 ? x[6] : undefined),
        );
      if (!s || !e) return false;
      a = s;
      b = e;
    },
  );
  if (!a)
    take(/ (?:at |by |from )?(\d{1,2})(?:[:.](\d\d))? ?(am|pm) /, (x) => {
      a = to24(+x[1], +(x[2] || 0), x[3]);
    });
  if (!a)
    take(/ (?:at |by |from )?([01]?\d|2[0-3]):([0-5]\d) /, (x) => {
      a = to24(+x[1], +x[2], +x[1] > 12 || +x[1] === 0 ? 'x' : undefined);
    });
  if (!a)
    take(/ at (\d{1,2}) /, (x) => {
      a = +x[1] <= 23 ? to24(+x[1], 0) : null;
    });
  if (!a)
    take(/ (?:at )?noon /, () => {
      a = '12:00';
    });

  // dates
  if (!d)
    take(/ (day after tomorrow|overmorrow|parso|parson) /, () => {
      d = addDays(today, 2);
    });
  if (!d)
    take(/ (?:on |by |due )?(today|tonight|tod|aaj) /, (x) => {
      d = today;
      if (x[1] === 'tonight' && !a && !b) a = null;
    });
  if (!d)
    take(/ (?:on |by |due )?(tom+or+ow|tmrw|tmr|tomm?|kal) /, () => {
      d = addDays(today, 1);
    });
  if (!d)
    take(/ in (\d{1,3}) days? /, (x) => {
      d = addDays(today, +x[1]);
    });
  if (!d)
    take(/ (?:on |by |due )?(\d{4}-\d\d-\d\d) /, (x) => {
      if (!isDate(x[1])) return false;
      d = x[1];
    });
  if (!d)
    take(
      new RegExp(
        ` (?:on |by |due )?(\\d{1,2})(?:st|nd|rd|th)? ?(?:of )?(${MON.join('|')})[a-z]*(?: ?,? ?(20\\d\\d))? `,
      ),
      (x) => {
        d = future(+x[1], MON.indexOf(x[2]), x[3] ? +x[3] : undefined);
        return !!d;
      },
    );
  if (!d)
    take(
      new RegExp(` (?:on |by |due )?(${MON.join('|')})[a-z]* (\\d{1,2})(?:st|nd|rd|th)?(?: ?,? ?(20\\d\\d))? `),
      (x) => {
        d = future(+x[2], MON.indexOf(x[1]), x[3] ? +x[3] : undefined);
        return !!d;
      },
    );
  if (!d)
    take(/ (?:on |by |due )?(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))? /, (x) => {
      d = +x[2] <= 12 ? future(+x[1], +x[2] - 1, x[3] ? (+x[3] < 100 ? 2000 + +x[3] : +x[3]) : undefined) : null;
      return !!d;
    });
  if (!d && !rep)
    take(new RegExp(` (?:on |by |due |this |coming )?(next )?${dowRe} `), (x) => {
      const n = (DOW.indexOf(x[2].slice(0, 3)) - weekday(today) + 7) % 7 || 7;
      d = addDays(today, n);
    });
  if (!d && !rep)
    take(/ next week /, () => {
      d = addDays(today, 7);
    });

  // what kind of thing it is
  const L = low();
  const exam =
    /\b(exams?|mid ?-?sems?|end ?-?sems?|midterms?|quiz(?:zes)?|vivas?|tests?|internals?|externals?|cia|mst|sessionals?|paper on)\b/.test(
      L,
    ) && !/\b(paper presentation|test cases?|unit tests? for|testing)\b/.test(L);
  const off =
    /\b(day off|holiday|take (?:the |a )?(?:day|rest)|rest day|sick|unwell|fever|not (?:well|studying)|no study|vacation|trip|on leave|going home|(?:can'?t|cannot|won'?t) study)\b/.test(
      L,
    ) || /^ *off *$/.test(L);
  const busy =
    /\b(busy|not free|unavailable|travel(?:l?ing)?|going out|out with|function|wedding|party|match|movie|doctor|class|classes|meeting|gym|practice match)\b/.test(
      L,
    );
  const event =
    /\b(contest|hackathon|interview|workshop|seminar|talk|fest|orientation|lecture|tutorial|presentation)\b/.test(L) ||
    (!!d && /\b(lab|practical)\b(?! ?(record|file|report|manual|assignment|work))/.test(L));

  let s: string | null = null;
  const plain = L.replace(/[^a-z0-9 ]+/g, ' ');
  for (const x of [...subs].sort((p, q) => q.n.length - p.n.length)) {
    const names = [
      x.n,
      x.sh,
      ...(x.n.split(' ').length > 1 ? [x.n.split(' ')[0].length > 4 ? x.n.split(' ')[0] : ''] : []),
    ]
      .filter((y) => y && y.length > 1)
      .map((y) => y.toLowerCase());
    if (names.some((y) => new RegExp(`\\b${y.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(plain))) {
      s = x.id;
      break;
    }
  }

  // "maths" also means Discrete Mathematics, if that is the only subject it can mean
  if (!s) {
    const words = plain
      .split(' ')
      .map((x) => x.replace(/s$/, ''))
      .filter(
        (x) =>
          x.length > 3 &&
          !/^(exam|quizz?e?|test|class|theory|basic|system|introduction|paper|assignment|project|sheet|submit|chapter|unit)$/.test(
            x,
          ),
      );
    const hits = subs.filter((x) =>
      x.n
        .toLowerCase()
        .split(/[^a-z]+/)
        .some((y) => y.length > 4 && words.some((z) => y.startsWith(z))),
    );
    if (hits.length === 1) s = hits[0].id;
  }

  let kind: AddKind = off
    ? 'off'
    : exam && (d || s)
      ? 'exam'
      : busy && (a || d || rep)
        ? 'busy'
        : event
          ? 'event'
          : 'task';
  if (kind === 'task' && a && b && rep) kind = 'busy'; // tuition, bus, college: hours taken every week
  if (kind === 'busy' && !a && !rep) kind = 'off';
  let n = t
    .replace(/\b(due|submit by|submission by|deadline)\b(?= *$)/i, ' ')
    .replace(/ (?:on|by|at|for|from|due|the)(?= *$)/i, ' ')
    .replace(/^ *(?:add|remind me to|i have to|i have an?|need to|have to|i am|i'm) /i, ' ')
    .replace(/[\s,;:–-]+$/g, '')
    .replace(/^[\s,;:–-]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  n = n.replace(/ (?:on|by|at|for|from|due)$/i, '');
  if (n) n = n[0].toUpperCase() + n.slice(1);
  if (kind === 'off') n = n || 'Day off';
  if (kind === 'busy' && !n) n = 'Busy';
  if (kind === 'exam' && /^(exam|quiz|test|mid ?-?sem|end ?-?sem|viva)$/i.test(n) && s)
    n = subs.find((x) => x.id === s)!.n + ' ' + n.toLowerCase();
  if (kind === 'busy' && a && !b)
    b = hhmm(Math.min(1439, +(a as string).slice(0, 2) * 60 + +(a as string).slice(3) + (m || 60)));
  if (to && kind === 'task') kind = 'off';
  if (kind !== 'off' && kind !== 'event') to = null;
  return { kind, n, s, d, to, a, b, m, rep, sure: !isJunk(text) && n.length > 1 };
}
