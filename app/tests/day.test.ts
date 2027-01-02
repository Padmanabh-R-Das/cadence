// The lock with Ready, the floor, blocks the student sets, the reasons, and what has moved.
import { describe, expect, it } from 'vitest';
import { clock } from '../src/model/dates';
import { floorOf, floorWeek, movedSince, movedToday, overrun, sayMoved, whyFirst } from '../src/model/day';
import { A, addDays, begin, change, go, keep, names, now, open, pass, plan, sessions, task, work, world } from './live';

const T = '2027-01-04'; // a Monday
const plain = (t?: string) => (t || '').replace(/\u00a0/g, ' ');
const two = (d: number, me = {}) =>
  begin(`${T}T15:00`, {
    subs: [
      { n: 'DBMS', topics: 8, exam: addDays(T, d) },
      { n: 'OS', topics: 20, exam: addDays(T, 40) },
    ],
    me: { cap: 180, win: ['16:00-22:00'], ...me },
  });

describe('the lock and Ready', () => {
  it('in the last four days only the exam is planned, and it says what waits', () => {
    two(4);
    const p = plan();
    expect(p.locks.map((l) => [l.n, l.from, l.ready])).toEqual([['DBMS exam', T, false]]);
    expect(p.waits).toEqual(['OS', 'Coding practice']);
    for (let i = 0; i < 4; i++) expect(new Set(open(p, i).map((r) => r.s))).toEqual(new Set(['s0']));
    two(5);
    expect([plan().locks, plan().waits]).toEqual([[], []]);
  });
  it('Ready lifts it for good, Undo puts it back, and a new date asks again', () => {
    two(4);
    const e = () => world.value.dated.find((x) => x.id === 'e0')!;
    A.setReady(e(), true);
    expect([plan().locks[0].ready, plan().focus, plan().waits]).toEqual([true, null, []]);
    expect(open(plan()).some((r) => r.s === 's1')).toBe(true);
    for (let i = 1; i < 4; i++) {
      go(`${addDays(T, i)}T15:00`);
      expect(keep().focus).toBe(null);
    }
    A.setReady(e(), false);
    expect(plan().focus?.id).toBe('e0');
    A.setReady(e(), true);
    A.saveDated(e(), { d: addDays(T, 6) });
    expect([plan().locks[0].ready, plan().focus?.id]).toEqual([false, 'e0']);
  });
  it('a big deadline gets its last days too, a small one only needs its place', () => {
    begin(`${T}T15:00`, {
      subs: [{ n: 'OS', topics: 20, exam: addDays(T, 40) }],
      me: { cap: 135, win: ['16:00-22:00'], practice: 'off' },
      more: [task('Project', { m: 270, due: addDays(T, 4) }, 'k1'), task('Form', { m: 20, due: addDays(T, 4) }, 'k2')],
    });
    expect(plan().locks.map((l) => [l.k, l.n])).toEqual([['task', 'Project']]);
    expect(names(plan()).every((n) => n.startsWith('Project'))).toBe(true);
    A.setReady(
      world.value.tasks.find((t) => t.id === 'k1')!,
      true,
    );
    expect(names(plan()).some((n) => n.startsWith('OS'))).toBe(true);
    expect(plan().short).toEqual([]);
  });
  it('says how much of a deadline no longer fits', () => {
    begin(`${T}T15:00`, {
      subs: [],
      me: { cap: 90 },
      more: [task('Mini project', { m: 900, due: addDays(T, 3) }, 'k1')],
    });
    const [x] = plan().short;
    expect(x.t.n).toBe('Mini project');
    expect(x.m).toBeGreaterThan(300);
  });
  it('never comes for the student who switched it off', () => {
    two(2, { focus: 0 });
    expect([plan().locks, plan().focus]).toEqual([[], null]);
  });
});

describe('the floor of the day', () => {
  it('is one small true piece of today, with its reason', () => {
    two(20);
    const p = keep(),
      f = floorOf(world.value, p);
    expect([f.m, f.counts, f.done, open(p).some((r) => r.key === f.row!.key)]).toEqual([20, true, false, true]);
    expect(plain(f.why)).toBe(
      'The first 20 minutes are enough. Your OS exam is in 40 days, with 20 topics still to learn.',
    );
    work();
    expect(floorOf(world.value, keep()).done).toBe(true);
  });
  it('takes a small whole thing before the start of a big one, and what is due tomorrow before both', () => {
    two(20);
    change([task('Send the form', { m: 15, pd: T }, 'k1')]);
    expect([floorOf(world.value, plan()).n, floorOf(world.value, plan()).m]).toEqual(['Send the form', 15]);
    change([task('Essay', { m: 90, due: addDays(T, 1) }, 'k2')]);
    expect(plain(floorOf(world.value, plan()).n)).toBe('Essay, part 1');
  });
  it('exam days, days off and vacations are never counted', () => {
    two(2);
    keep();
    A.dayOff(addDays(T, 1), true);
    change([{ b: 'events', id: 'v', f: { k: 'break', n: 'Vacation', d: addDays(T, 3), b: addDays(T, 3) } }]);
    go(`${addDays(T, 5)}T15:00`);
    expect(floorWeek(world.value, addDays(T, 5)).map((x) => x.st)).toEqual([
      'missed',
      'free',
      'free',
      'free',
      'missed',
      'open',
      'ahead',
    ]);
    go(`${addDays(T, 1)}T15:00`);
    expect(floorOf(world.value, plan())).toMatchObject({ counts: false, day: 'off', row: null });
    go(`${addDays(T, 2)}T08:00`);
    expect(floorOf(world.value, plan())).toMatchObject({ counts: false, day: 'exam', row: null });
  });
});

describe('blocks the student sets', () => {
  it('a topic can be fixed to a day and to an hour', () => {
    two(30);
    change([{ b: 'study', id: 's1t05', f: { pd: addDays(T, 2), pt: '20:15' } }]);
    const p = plan(),
      r = open(p, 2).find((x) => x.ref?.[0] === 's1t05')!;
    expect([r.a, r.cause, plain(r.why)]).toEqual([20 * 60 + 15, 'time', 'You set it for 8:15 PM.']);
    expect(p.days.slice(0, 2).some((d) => d.rows.some((x) => x.ref?.[0] === 's1t05'))).toBe(false);
  });
  it("holds inside a lock as well: it is the student's own wish", () => {
    two(3);
    change([{ b: 'study', id: 's1t05', f: { pd: addDays(T, 1) } }]);
    expect(open(plan(), 1).some((x) => x.ref?.[0] === 's1t05' && x.cause === 'pin')).toBe(true);
  });
  it('two things at one hour follow each other, and the second says why', () => {
    begin(`${T}T15:00`, {
      subs: [],
      me: { practice: 'off' },
      more: [task('Call', { m: 30, pd: T, pt: '18:00' }, 'k1'), task('Mail', { m: 15, pd: T, pt: '18:00' }, 'k2')],
    });
    const l = open(plan());
    expect(l.map((r) => clock(r.a).replace(/\u00a0/g, ' '))).toEqual(['6:00 PM', '6:30 PM']);
    expect(plain(l[1].why)).toBe('You set it for 6:00 PM, but that time is taken.');
  });
  it('an hour that has gone by gives it the next free place', () => {
    begin(`${T}T15:00`, { subs: [], more: [task('Call', { m: 30, pd: T, pt: '16:00' }, 'k1')] });
    keep();
    go(`${T}T19:30`);
    const [r] = open(keep());
    expect([r.a >= 19 * 60 + 30, plain(r.why)]).toEqual([true, 'You set it for 4:00 PM, and that time has gone by.']);
  });
  it('moving a session to a day and an hour keeps both', () => {
    two(30);
    const r = open(keep())[0];
    A.moveTo(r, addDays(T, 1), '17:30');
    expect(open(plan()).some((x) => x.key === r.key)).toBe(false);
    expect(open(plan(), 1).find((x) => x.ref?.[0] === r.ref![0])?.a).toBe(17 * 60 + 30);
  });
});

describe('the reasons', () => {
  it('says why the first one is first', () => {
    begin(`${T}T15:00`, {
      subs: [
        { n: 'DBMS', topics: 9, exam: addDays(T, 12) },
        { n: 'OS', topics: 9, exam: addDays(T, 15) },
        { n: 'Python', topics: 9 },
      ],
      me: { cap: 135, win: ['16:00-22:00'], practice: 'off' },
    });
    const x = whyFirst(world.value, plan())!;
    expect(x.first.s).toBe('s0');
    expect(plain(x.say)).toMatch(/^Your DBMS exam is in 12 days, with 9 topics still to learn\. /);
    expect(
      open(plan(), 13)
        .concat(open(plan(), 14))
        .every((r) => !!r.why),
    ).toBe(true);
    // the same number of days is in the reason and in the calendar
    for (const [i, d] of plan().days.entries())
      for (const r of d.rows) {
        const m = plain(r.why).match(/Your (DBMS|OS) exam is in (\d+) days/);
        if (m) expect(Number(m[2])).toBe((m[1] === 'DBMS' ? 12 : 15) - i);
      }
  });
  it('a recall and a problem say when they were last seen', () => {
    two(30);
    A.tickTopic('s0t00', true);
    change([A.solved('lc-two-sum', 'Two Sum', null, 'help')]);
    go(`${addDays(T, 1)}T15:00`);
    keep();
    work();
    go(`${addDays(T, 2)}T15:00`);
    const l = open(keep());
    expect(plain(l.find((r) => r.kind === 'recall')?.why)).toBe('You learnt it on 4 Jan, and its recall is due today.');
    expect(plain(l.find((r) => r.kind === 'again')?.why)).toBe(
      'You solved it with help on 4 Jan. Today you see whether it stayed.',
    );
  });
  it('a guessed date is said as a guess', () => {
    two(20);
    A.saveDated(
      world.value.dated.find((e) => e.id === 'e1')!,
      { gs: 1 },
    );
    expect(plain(open(plan())[0].why)).toMatch(/^Your OS exam is in about 40 days, if the guessed date holds, /);
  });
  it('a date the student set is said plainly, with no guess wording', () => {
    two(20);
    const why = plain(open(plan())[0].why);
    expect(why).toMatch(/^Your OS exam is in 40 days, /);
    expect(why).not.toMatch(/guess|about/);
  });
  it('is empty when nothing is left', () => {
    begin(`${T}T15:00`, { subs: [], me: { practice: 'off' } });
    expect(whyFirst(world.value, plan())).toBe(null);
  });
});

describe('what moved', () => {
  it('names each block that was missed today, its old time and its new place', () => {
    two(30);
    const was = open(keep());
    go(`${T}T17:30`);
    const p = keep(),
      m = movedToday(world.value, p, now());
    expect(m[0]).toMatchObject({
      key: was[0].key,
      from: { d: T, a: 16 * 60 },
      to: { d: T, a: 17 * 60 + 30 },
      why: 'missed',
    });
    expect(plain(sayMoved(m[0], T))).toBe('OS 1 was planned for 4:00 PM. Now it is at 5:30 PM.');
    expect(m[m.length - 1].why).toBe('pushed'); // its time had not come yet
  });
  it('what no longer fits today names its new day', () => {
    two(30);
    keep();
    go(`${T}T21:10`);
    const p = keep(),
      m = movedToday(world.value, p, now());
    expect(m.length).toBe(4);
    expect(m.filter((x) => x.to && x.to.d > T).length).toBe(3);
    go(`${addDays(T, 1)}T15:00`);
    const later = movedSince(world.value, keep());
    expect(later.length).toBeGreaterThan(2);
    expect(plain(sayMoved(later[0], addDays(T, 1)))).toMatch(
      /^OS 1 was planned for .* yesterday\. Now it is today at 4:00 PM\.$/,
    );
  });
  it('running over is normal: the clock goes on, and the rest of the day moves in the open', () => {
    two(30);
    const l = open(keep());
    go(`${T}T16:00`);
    A.start(l[0]);
    pass(52);
    expect(overrun(world.value, now())).toEqual({ key: l[0].key, over: 7, m: 45 });
    pass(28);
    const p = plan();
    expect(open(p).map((r) => r.key)).toEqual(l.map((r) => r.key));
    expect(open(p)[1].a).toBeGreaterThanOrEqual(17 * 60 + 20);
    expect(movedToday(world.value, p, now())[0]).toMatchObject({ key: l[1].key });
    A.finish(open(p)[0]);
    expect(
      sessions(plan())
        .filter((r) => r.done)
        .map((r) => r.b - r.a),
    ).toEqual([80]);
  });
  it('learns how long a session really takes', () => {
    two(40);
    for (let i = 0; i < 5; i++) {
      go(`${addDays(T, i)}T15:00`);
      keep();
      work('top', 60);
    }
    go(`${addDays(T, 5)}T15:00`);
    expect(plan().pace).toBe(60);
    expect(open(plan()).find((r) => r.kind === 'learn')!.b - open(plan()).find((r) => r.kind === 'learn')!.a).toBe(60);
  });
});
