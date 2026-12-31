// Dates are "YYYY-MM-DD" strings and times are "HH:MM" strings or minutes since midnight.
// Spaces inside a date, a time or a length are non-breaking, so "45 min" or "7:00 PM" never splits across two lines.
// Strings compare correctly, never shift with time zones and are easy to read in the database.

const pad = (n: number) => String(n).padStart(2, '0');

export const toDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// The planner asks for thousands of days at a time, so each day is worked out once and then remembered.
const numbers = new Map<string, number>(),
  names = new Map<number, string>();
/** Days since 1 January 1970. Counted in UTC, so that no clock change ever makes a day longer. */
const dayNo = (d: string) => {
  let n = numbers.get(d);
  if (n === undefined) {
    const [y, m, day] = d.split('-').map(Number);
    numbers.set(d, (n = Math.round(Date.UTC(y, m - 1, day) / 864e5)));
  }
  return n;
};
export const addDays = (d: string, n: number) => {
  const k = dayNo(d) + n;
  if (!(Math.abs(k) < 1e6)) return d; // not a day
  let x = names.get(k);
  if (x === undefined) names.set(k, (x = new Date(k * 864e5).toISOString().slice(0, 10)));
  return x;
};
/** days from a to b: positive when b is later */
export const gap = (a: string, b: string) => dayNo(b) - dayNo(a);
export const weekday = (d: string) => (((dayNo(d) + 4) % 7) + 7) % 7;
export const isDate = (d: unknown): d is string =>
  typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && iso(toDate(d)) === d;
export const isTime = (t: unknown): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

const times = new Map<string, number>();
export const mins = (t: string) => {
  let x = times.get(t);
  if (x === undefined) {
    const [h, m] = t.split(':').map(Number);
    times.set(t, (x = h * 60 + m));
  }
  return x;
};
export const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(Math.round(m) % 60)}`;

/** The day a moment belongs to. With a 3 am flip, 1:30 am on Friday is still Thursday. */
export const dayOf = (now: Date, flip = '03:00') => iso(new Date(now.getTime() - mins(flip) * 6e4));
/** Minutes since the midnight that started that day, so 1:30 am after a 3 am flip is 25 h 30 min. */
export const minuteOf = (now: Date, flip = '03:00') => {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < mins(flip) ? m + 1440 : m;
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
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
export const dayName = (d: string) => DAYS[weekday(d)];
export const dayShort = (d: string) => DAYS[weekday(d)].slice(0, 3);
export const monthName = (d: string) => MONTHS[toDate(d).getMonth()];
export const monthShort = (d: string) => MONTHS[toDate(d).getMonth()].slice(0, 3);
export const longDate = (d: string) => `${dayName(d)} ${toDate(d).getDate()}\u00a0${MONTHS[toDate(d).getMonth()]}`;
export const shortDate = (d: string) =>
  `${dayShort(d)}\u00a0${toDate(d).getDate()}\u00a0${MONTHS[toDate(d).getMonth()].slice(0, 3)}`;

/** "today", "tomorrow", "Friday" within a week, else "Tue 26 Jan". */
export const near = (d: string, today: string) => {
  const n = gap(today, d);
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? dayName(d) : shortDate(d);
};
export const inDays = (n: number) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in\u00a0${n}\u00a0days`);

/** 7:50 PM. Indian students read 12-hour time. */
export const clock = (m: number) => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440,
    h = Math.floor(x / 60);
  return `${h % 12 || 12}:${pad(x % 60)}\u00a0${h < 12 ? 'AM' : 'PM'}`;
};
export const long = (m: number) => {
  const h = Math.floor(m / 60),
    r = Math.round(m % 60);
  return h && r ? `${h}\u00a0h ${r}\u00a0min` : h ? `${h}\u00a0h` : `${r}\u00a0min`;
};
export const up5 = (m: number) => Math.ceil(m / 5) * 5;

/**
 * How far away a date is, in words, and honest about where it came from: "in 58 days" for a date the student set, and
 * "in about 58 days, if the guessed date holds" for one Cadence only guessed. Every sentence that names a guessed date
 * goes through here, so a guess is never said as a fact (WORKING.md: nothing is said that the data doesn't hold).
 */
export function dateSaid(today: string, d: string, guessed?: unknown): string {
  const w = inDays(gap(today, d));
  return guessed ? `${w.replace(/^in\u00a0/, 'in about\u00a0')}, if the guessed date holds` : w;
}
/** The short mark beside a date shown in a list. */
export const guessMark = (guessed?: unknown) => (guessed ? ', a guess' : '');

/** How far a day is from today, either way: "30 days ago", "yesterday", "today", "tomorrow", "in 53 days". */
export function howFar(today: string, d: string): string {
  const n = gap(today, d);
  return n < -1 ? `${-n}\u00a0days ago` : n === -1 ? 'yesterday' : inDays(n);
}
/**
 * The day chosen in a date field, in words, beside the field: "Mon 22 Feb 2027, in 53 days". The browser shows the field in
 * its own order (often mm/dd/yyyy, foreign to most students here), so the words say which day it really is.
 */
export const dateWords = (today: string, d: string) =>
  `${shortDate(d)}\u00a0${toDate(d).getFullYear()}, ${howFar(today, d)}`;
