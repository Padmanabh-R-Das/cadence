// Reminders: what to ring for next on this device, and which morning nudges are due. No imports, so the sender in the
// repository's scheduled job can use this same file.

export interface Ping {
  /** when, in milliseconds */
  at: number;
  title: string;
  body: string;
  tag: string;
  /** the same for one session or one run of the clock, so each rings once */
  id: string;
}
interface RowLike {
  key: string;
  type: string;
  a: number;
  n: string;
  done?: boolean;
}
interface ClockLike {
  key: string;
  since: number;
  planned: number;
  state?: string;
}
const hm = (m: number) => {
  const h = Math.floor(m / 60) % 24,
    x = Math.round(m % 60);
  return `${h % 12 || 12}:${String(x).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
/** A session not started at its time slides later with the clock, so a start up to this long ago still counts as now. A phone may also hold back a page in the background for a minute or more. */
const LATE = 5 * 6e4;
/**
 * The next thing worth a ring on this device: the end of the running clock, or the start of the next planned session today.
 * `dayStart` is today's midnight in milliseconds, `now` the time now; rows count minutes from midnight. `rung` holds the
 * ids already rung, so a session rings once even when it keeps sliding later.
 */
export function nextPing(
  rows: RowLike[],
  dayStart: number,
  now: number,
  clock?: ClockLike | null,
  rung: ReadonlySet<string> = new Set(),
): Ping | null {
  const out: Ping[] = [];
  if (clock && clock.state !== 'forgotten') {
    const at = clock.since + clock.planned * 6e4,
      r = rows.find((x) => x.key === clock.key),
      id = `clock:${clock.key}:${clock.since}`;
    if (at > now - LATE && !rung.has(id))
      out.push({ at, id, title: 'Time is up', body: `${r?.n || 'This session'}: ${clock.planned} min done.`, tag: 'cad-clock' });
  }
  for (const r of rows) {
    if (r.type !== 'session' || r.done || r.key === clock?.key) continue;
    const at = dayStart + r.a * 6e4,
      id = `next:${r.key}`;
    if (at > now - LATE && !rung.has(id)) {
      out.push({ at, id, title: `${hm(r.a)}: time to start`, body: r.n, tag: 'cad-next' });
      break;
    }
  }
  return out.sort((a, b) => a.at - b.at)[0] || null;
}

/** A ring 30 minutes before a contest in the plan today, so there is time to register and sit down. */
export function contestPing(l: { id: string; n: string; a?: string | null }[], dayStart: number, now: number, rung: ReadonlySet<string> = new Set()): Ping | null {
  const out = l
    .filter((e) => e.a && /^\d\d:\d\d$/.test(e.a))
    .map((e) => {
      const m = Number(e.a!.slice(0, 2)) * 60 + Number(e.a!.slice(3));
      return { at: dayStart + (m - 30) * 6e4, id: `contest:${e.id}`, title: `${e.n} at ${hm(m)}`, body: 'It starts in 30 minutes. Register now if the site asks for it.', tag: 'cad-contest' };
    })
    .filter((p) => p.at > now - 5 * 6e4 && !rung.has(p.id))
    .sort((a, b) => a.at - b.at);
  return out[0] || null;
}
/** Morning nudges are sent in half hours. The slot is counted in UTC, so the sender needs no time zones. */
export const SLOTS = 48;
/** The UTC half hour of a local time, for a device whose clock is `offset` minutes ahead of UTC (India: 330). */
export function slotOf(hhmm: string, offset: number) {
  const [h, m] = hhmm.split(':').map(Number);
  return ((Math.floor((h * 60 + m - offset) / 30) % SLOTS) + SLOTS) % SLOTS;
}
export const slotNow = (ms: number) => Math.floor((ms % 864e5) / 18e5);
/** The slots a run at `ms` sends for: this half hour and the two before it, in case a run was late or missed. */
export const slotsFor = (ms: number) => [0, 1, 2].map((k) => (slotNow(ms) - k + SLOTS) % SLOTS);
export interface Nudge {
  id: string;
  s: number;
  /** when it was last sent, in milliseconds */
  sent?: number;
}
/** The nudges a run sends now: in one of its slots and not sent in the last 20 hours, so a late run never sends twice. */
export const dueNudges = <T extends Nudge>(all: T[], ms: number) =>
  all.filter((x) => slotsFor(ms).includes(x.s) && !(x.sent && ms - x.sent < 20 * 36e5));
/** What a nudge says. It holds nothing from the plan, so it is the same whether the plan is locked or not. */
export const NUDGE = { title: 'Cadence', body: "Your plan for today is ready. Open it when you start.", tag: 'cad-morning' };
