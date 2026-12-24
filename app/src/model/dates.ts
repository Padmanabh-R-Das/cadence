// Dates are "YYYY-MM-DD" strings and times are "HH:MM" strings or minutes since midnight.
// Spaces inside a date, a time or a length are non-breaking, so "45 min" or "7:00 PM" never splits across two lines.
// Strings compare correctly, never shift with time zones and are easy to read in the database.

const pad = (n: number) => String(n).padStart(2, '0');

export const toDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d: string, n: number) => {
  const x = toDate(d);
  x.setDate(x.getDate() + n);
  return iso(x);
};
/** days from a to b: positive when b is later */
export const gap = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5);
export const weekday = (d: string) => toDate(d).getDay();
export const isDate = (d: unknown): d is string =>
  typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && iso(toDate(d)) === d;
export const isTime = (t: unknown): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

export const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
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
