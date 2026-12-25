// Reads a weekly timetable the way students write or copy it, one class on a line or one day as a heading.
// Only what is certain is taken: a line without a day or without two times is given back, so that the screen can say so.

import { hhmm } from '../dates';

export interface Fixed {
  n: string;
  days: number[];
  a: string;
  b: string;
  t: 'class' | 'meal' | 'other';
}
const D = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY = '(sun|mon|tue|wed|thu|fri|sat)(?:s|day|sday|nesday|nes|rs|rsday|r|urday|ur)?s?';
const ONE = new RegExp(`\\b${DAY}\\b\\.?`, 'gi');
const SPAN = new RegExp(`\\b${DAY}\\b\\s*(?:-|–|to|till)\\s*\\b${DAY}\\b`, 'gi');
const TIME = '(\\d{1,2})(?:[:.](\\d\\d))?\\s*([ap])?\\.?(?:m\\b\\.?)?';
const HOURS = new RegExp(`(?:\\bfrom\\s+)?\\b${TIME}\\s*(?:-|–|to|till|until)\\s*${TIME}(?![\\d:])`, 'i');

/** Nine to four means the morning to the afternoon: hours without am or pm are read as a college day has them. */
function hours(m: RegExpMatchArray): [string, string] | null {
  const n = (h: string, x?: string) => Number(h) * 60 + Number(x || 0);
  let a = n(m[1], m[2]),
    b = n(m[4], m[5]);
  const [p, q] = [m[3]?.toLowerCase(), m[6]?.toLowerCase()];
  if (Number(m[1]) > 23 || Number(m[4]) > 23 || Number(m[2] || 0) > 59 || Number(m[5] || 0) > 59) return null;
  const put = (x: number, s?: string) =>
    s === 'p' && x < 720 ? x + 720 : s === 'a' && x >= 720 && x < 780 ? x - 720 : x;
  if (q) b = put(b, q);
  if (p) a = put(a, p);
  else if (q === 'p' && a < 720 && a + 720 < b) a += 720;
  if (!p && !q && a < 420) a += 720; // "2-5" is the afternoon
  if (!q && b <= a && b < 720) b += 720;
  return a === b || a >= 1440 || b >= 1440 ? null : [hhmm(a), hhmm(b)];
}
function daysOf(line: string): { days: number[]; rest: string } {
  const days = new Set<number>();
  let rest = line.replace(/\b(every ?day|daily|all days)\b/gi, () => (D.forEach((_, i) => days.add(i)), ' '));
  rest = rest.replace(/\b(week ?days)\b/gi, () => ([1, 2, 3, 4, 5].forEach((i) => days.add(i)), ' '));
  rest = rest.replace(SPAN, (_, x: string, y: string) => {
    const [a, b] = [D.indexOf(x.toLowerCase()), D.indexOf(y.toLowerCase())];
    for (let i = a; ; i = (i + 1) % 7) {
      days.add(i);
      if (i === b) break;
    }
    return ' ';
  });
  rest = rest.replace(ONE, (_, x: string) => (days.add(D.indexOf(x.toLowerCase())), ' '));
  return { days: [...days].sort(), rest };
}
export function readTimetable(text: string): { got: Fixed[]; left: string[] } {
  const got: Fixed[] = [],
    left: string[] = [];
  let head: number[] = [];
  for (const raw of text.split(/\n|;/)) {
    const line = raw.replace(/\t+/g, ' ').trim();
    if (!line) continue;
    const { days, rest } = daysOf(line),
      m = rest.match(HOURS),
      name = (m ? rest.replace(m[0], ' ') : rest)
        .replace(/\b(every|on|and|at|from|weekly)\b/gi, ' ')
        .replace(/[\s,:&|–-]+$|^[\s,:&|.–-]+/g, '')
        .replace(/\s*[,&|]\s*(?=[,&|]|$)/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
    if (days.length && !m && !name) {
      head = days;
      continue;
    }
    const on = days.length ? days : head,
      h = m && hours(m);
    if (!on.length || !h) {
      left.push(line);
      continue;
    }
    const n = name || 'Classes',
      t = /\b(lunch|dinner|breakfast|mess|snacks|tiffin|meal)\b/i.test(n)
        ? 'meal'
        : /\b(gym|bus|travel|commute|walk|run|prayer|puja|namaz|practice|club|job|work|sleep|nap|football|cricket|badminton|dance|music)\b/i.test(
              n,
            )
          ? 'other'
          : 'class',
      same = got.find((x) => x.n.toLowerCase() === n.toLowerCase() && x.a === h[0] && x.b === h[1]);
    if (same) same.days = [...new Set([...same.days, ...on])].sort();
    else got.push({ n: n[0].toUpperCase() + n.slice(1), days: on, a: h[0], b: h[1], t });
  }
  return { got: got.slice(0, 60), left };
}
