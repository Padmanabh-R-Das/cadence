import { describe, expect, it } from 'vitest';
import { contestPing, dueNudges, NUDGE, nextPing, slotOf, slotsFor } from '../src/model/remind';

const day = Date.UTC(2027, 0, 4); // a made-up Monday, counted from midnight
const rows = [
  { key: 'a', type: 'session', a: 540, n: 'Practice: two sums' },
  { key: 'b', type: 'fixed', a: 600, n: 'Class' },
  { key: 'c', type: 'session', a: 660, n: 'Revise the made-up topic' },
];
describe('the next ring on this device', () => {
  it('is the next planned session, never a fixed hour, and nothing once the day is over', () => {
    expect(nextPing(rows, day, day + 500 * 6e4)).toMatchObject({ at: day + 540 * 6e4, body: 'Practice: two sums', title: '9:00 AM: time to start' });
    expect(nextPing(rows, day, day + 545 * 6e4)!.body).toBe('Revise the made-up topic');
    expect(nextPing(rows, day, day + 700 * 6e4)).toBeNull();
    // not started at 9:00, so the plan slides it to 9:30: it still rings once, then never again
    const late = [{ ...rows[0], a: 570 }, rows[2]];
    expect(nextPing(late, day, day + 570.5 * 6e4)!.id).toBe('next:a');
    expect(nextPing(late, day, day + 570.5 * 6e4, null, new Set(['next:a']))!.body).toBe('Revise the made-up topic');
    expect(nextPing([{ ...rows[0], done: true }, rows[2]], day, day + 500 * 6e4)!.body).toBe('Revise the made-up topic');
  });
  it('is the end of the running clock when that comes first, and skips the session that is running', () => {
    const clock = { key: 'a', since: day + 540 * 6e4, planned: 45 };
    expect(nextPing(rows, day, day + 550 * 6e4, clock)).toMatchObject({ at: day + 585 * 6e4, title: 'Time is up', tag: 'cad-clock' });
    expect(nextPing(rows, day, day + 590 * 6e4, clock)!.body).toBe('Revise the made-up topic');
    expect(nextPing(rows, day, day + 550 * 6e4, { ...clock, state: 'forgotten' })!.tag).toBe('cad-next');
  });
});
describe('morning nudges', () => {
  it('turn a local time into a UTC half hour, across midnight too', () => {
    expect(slotOf('08:00', 330)).toBe(5); // 02:30 UTC
    expect(slotOf('05:00', 330)).toBe(47); // 23:30 UTC the day before
    expect(slotOf('08:15', 0)).toBe(16);
  });
  it('are sent once a day, also when a run is late or one is missed', () => {
    const ms = day + 3 * 36e5 + 5 * 6e4; // 03:05 UTC: slot 6
    expect(slotsFor(ms)).toEqual([6, 5, 4]);
    const all = [
      { id: 'on time', s: 6 },
      { id: 'missed run', s: 4 },
      { id: 'too old', s: 3 },
      { id: 'sent today', s: 5, sent: ms - 30 * 6e4 },
      { id: 'sent yesterday', s: 5, sent: ms - 24 * 36e5 },
    ];
    expect(dueNudges(all, ms).map((x) => x.id)).toEqual(['on time', 'missed run', 'sent yesterday']);
  });
  it('hold nothing from the plan', () => expect(Object.keys(NUDGE)).toEqual(['title', 'body', 'tag']));
});

describe('a contest in the plan', () => {
  const l = [{ id: 'c1', n: 'Codeforces Round 999 (Div. 3)', a: '20:05' }, { id: 'c2', n: 'No time', a: null }];
  it('rings 30 minutes before, once, and says to register', () => {
    const p = contestPing(l, day, day + 1100 * 6e4)!;
    expect(p).toMatchObject({ at: day + 1175 * 6e4, title: 'Codeforces Round 999 (Div. 3) at 8:05 PM', tag: 'cad-contest' });
    expect(p.body).toMatch(/Register/);
    expect(contestPing(l, day, day + 1100 * 6e4, new Set([p.id]))).toBeNull();
    expect(contestPing(l, day, day + 1190 * 6e4)).toBeNull(); // too late to be useful
  });
});
