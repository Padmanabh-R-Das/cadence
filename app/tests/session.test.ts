import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as A from '../src/data/actions';
import { overlay, type Pending } from '../src/data/merge';
import { plan } from '../src/data/plan';
import * as R from '../src/data/session';
import * as S from '../src/data/store';
import { markQuiz } from '../src/model/quiz';
import { editStep, endRun, startRun, stepsNow } from '../src/model/run';
import type { Known } from '../src/model/show';
import type { Buckets } from '../src/model/types';

const START = new Date(2027, 0, 18, 18, 0).getTime(); // a Monday, 6 pm
const go = (min: number) => {
  vi.setSystemTime(Date.now() + min * 6e4);
  S.tick.value = Date.now();
};
const rows = () => plan.value.days[0].rows.filter((r) => r.type === 'session' && !r.done),
  first = () => rows()[0],
  day = () => S.world.value.days.get(S.today.value)!,
  ses = () => R.sessions.value.filter((x) => !x.del);
let writes = 0;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(START);
  S.buckets.value = {};
  S.history.value = [];
  if (!S.ready.value) await S.open('guest');
  S.tick.value = Date.now();
  const me = {
    k: 'me',
    made: S.today.value,
    win: ['06:00-23:00'],
    winOff: ['06:00-23:00'],
    cap: 180,
    capOff: 180,
    practice: 'off',
  };
  S.change([{ b: 'setup', id: 'me', f: me }]);
  A.addSubject('Operating Systems', [['Deadlocks', 1], ['Threads', 1], ['Paging', 1]]); // prettier-ignore
  A.beginDay(plan.value);
  writes = 0;
  S.whenChanged(() => writes++);
});
afterEach(() => {
  S.whenChanged(null);
  vi.useRealTimers();
});

describe('the clock', () => {
  it('runs without writing, goes over its time, and one action is one write', () => {
    const r = first();
    R.start(r);
    expect(writes).toBe(1);
    for (let i = 0; i < 52; i++) go(1);
    expect(R.clock.value).toMatchObject({ key: r.key, state: 'over', ran: 52, left: -7, say: '7\u00a0min over' });
    expect(first().running).toBe(true);
    // the rest of the day has moved, and nothing was lost
    expect(rows()[1].a).toBeGreaterThanOrEqual(18 * 60 + 52);
    R.show(r, 'src', { text: 'A deadlock is a circle of processes that wait' });
    R.end(first(), { word: 'help' });
    expect(writes).toBe(3);
    expect(S.world.value.did[0]).toMatchObject({ m: 52, pm: 45, w: 'help', a: '18:52' });
    expect(R.clock.value).toBe(null);
  });
  it('stops, keeps the minutes and the steps, and goes on', () => {
    const r = first();
    R.start(r);
    R.edit(r, { do: 'mark', id: 'src', st: 1 });
    go(20);
    R.pause();
    expect(R.clock.value).toBe(null);
    const again = rows().find((x) => x.key === r.key)!;
    expect(again.b - again.a).toBe(25);
    go(30);
    R.start(again);
    go(10);
    expect(R.clock.value).toMatchObject({ before: 20, ran: 10, left: 15 });
    expect(R.view(first()).steps[0]).toMatchObject({ id: 'src', st: 1 });
    R.end(first(), { word: 'alone' });
    expect(S.world.value.did[0]).toMatchObject({ m: 30, sh: expect.stringMatching(/^1/) });
  });
  it('a second tap on Start changes nothing, and another row stops the first', () => {
    const [a, b] = rows();
    R.start(a);
    go(5);
    R.start(a);
    expect(day().ra).toBe(START);
    go(5);
    R.start(rows().find((x) => x.key === b.key)!);
    expect(writes).toBe(2);
    expect(day()).toMatchObject({ ri: b.key, sp: [a.key + '|10'] });
  });
  it('more time counts from now when it is over already', () => {
    R.start(first());
    go(58);
    R.more(10);
    expect(R.clock.value).toMatchObject({ planned: 70, left: 12, state: 'on' });
  });
  it('asks kindly about a clock that was left running, and proposes the last thing that was marked', () => {
    R.start(first());
    go(35);
    R.edit(first(), { do: 'mark', id: 'src', st: 1 });
    go(300);
    const c = R.clock.value!;
    expect(c).toMatchObject({ state: 'forgotten', say: 'The clock ran on by itself. How long did you really work?' });
    expect(c.choices.map((x) => x.m)).toEqual([35, 45, 335, 0]);
    R.end(first(), { word: 'alone', minutes: 35 });
    expect(S.world.value.did[0]).toMatchObject({ m: 35, a: '18:35' });
    expect(S.world.value.did[0].pm).toBeUndefined(); // a guess says nothing about pace
  });
  it('marking a step the next morning does not turn the night into study time', () => {
    R.start(first());
    go(700);
    R.edit(first(), { do: 'mark', id: 'src', st: 1 });
    expect(R.clock.value!.choices[0].m).toBe(45);
    R.pause();
    expect(ses()[0].m).toBe(45);
  });
  it('a forgotten clock never swallows the evening when another session starts', () => {
    const [a, b] = rows();
    R.start(a);
    go(220);
    R.start(b);
    expect(day().sp).toEqual([a.key + '|45']);
  });
  it('a session begun before the day changed belongs to that evening', () => {
    vi.setSystemTime(new Date(2027, 0, 19, 2, 30));
    S.tick.value = Date.now();
    const d = S.today.value,
      r = first();
    expect(d).toBe('2027-01-18');
    R.start(r);
    go(50);
    expect(S.today.value).toBe('2027-01-19');
    expect(R.clock.value).toMatchObject({ d, ran: 50, state: 'over' });
    R.end(r, { word: 'alone' });
    expect(S.world.value.did[0]).toMatchObject({ d, m: 50, a: '03:20' });
    expect(S.world.value.tops.find((t) => t.id === r.ref![0])!.d).toBe(d);
    expect(R.clock.value).toBe(null);
  });
  it('work stopped yesterday goes on today with its steps and its minutes', () => {
    const r = first();
    R.start(r);
    R.addStep(r, 'Ask Ravi about safe states');
    go(20);
    R.pause();
    go(14 * 60);
    const again = rows().find((x) => x.key === r.key)!;
    expect(R.view(again).steps.map((s) => s.n)).toContain('Ask Ravi about safe states');
    R.start(again);
    go(25);
    R.end(again, { word: 'alone' });
    expect(S.world.value.did[0].m).toBe(45);
    expect(ses().length).toBe(1);
  });
});

describe('the student’s steps', () => {
  it('stay after a reload', async () => {
    const r = first(),
      n = R.view(r).steps.length;
    R.addStep(r, 'Draw the circle of waiting');
    R.edit(r, { do: 'remove', id: 'say' });
    const was = R.view(r);
    expect(was.steps.length).toBe(n);
    expect(was.out.map((s) => s.id)).toEqual(['say']);
    await S.flush();
    S.buckets.value = {};
    await S.open('guest');
    expect(R.view(r)).toEqual(was);
  });
  it('a step left out can be taken back with one tap on Undo, also when it was the very first change', () => {
    const r = first(),
      was = R.view(r).steps.map((s) => s.id);
    R.edit(r, { do: 'remove', id: 'say' });
    expect(R.view(r).steps.length).toBe(was.length - 1);
    S.undo(S.history.value[0].id);
    expect(R.view(r).steps.map((s) => s.id)).toEqual(was);
    R.start(r); // the undone change must not come back with the new session
    expect(R.view(r).steps.map((s) => s.id)).toEqual(was);
  });
  it('changed on two devices at once, both changes stay', () => {
    const r = first();
    R.start(r);
    const base = S.buckets.value,
      id = ses()[0].id,
      b = 'log-2027-01';
    const on = (f: () => void): Buckets => {
      S.buckets.value = base;
      f();
      return S.buckets.value;
    };
    const phone = on(() => R.edit(r, { do: 'mark', id: 'src', st: 1 })),
      laptop = on(() => R.edit(r, { do: 'remove', id: 'say' }));
    // the phone was first in the cloud; the laptop's change waits in its queue
    const waiting: Pending = {
      b,
      id,
      f: { x_say: 1, at: laptop[b][id].at },
      seq: 1,
      at: Date.now() + 1,
      was: { x_say: null, at: base[b][id].at },
    };
    S.buckets.value = { ...phone, [b]: overlay(phone[b], [waiting]) };
    const { steps } = R.view(r);
    expect(steps.find((s) => s.id === 'src')!.st).toBe(1);
    expect(steps.some((s) => s.id === 'say')).toBe(false);
  });
  it('are offered again after they were added twice', () => {
    const learn = () => rows().find((r) => r.kind === 'learn')!;
    for (let i = 0; i < 2; i++) {
      const r = learn();
      expect(R.view(r).offers).toEqual([]);
      R.addStep(r, 'Make three flash cards');
      R.end(r, { word: 'alone' });
      go(24 * 60);
    }
    expect(R.view(learn()).offers).toEqual(['Make three flash cards']);
    const kept = ses()[0];
    expect(Object.keys(kept).filter((k) => /^(base|ord|[sewx]_)/.test(k))).toEqual([]);
  });
  it('a proof that is not enough stays a tick and says why', () => {
    const r = first();
    expect(R.show(r, 'src', { text: 'ok' })).toMatchObject({ level: 1, why: expect.stringMatching(/One full line/) });
    expect(R.view(r).progress).toMatchObject({ ticked: 1, shown: 0 });
    expect(R.show(r, 'say', { text: 'Processes wait for each other.' }).why).toMatch(/3 full lines/);
    R.edit(r, { do: 'mark', id: 'say', st: 0 });
    expect(R.show(r, 'do', { got: 4, of: 5 }).level).toBe(2);
    expect(R.view(r).progress.say).toBe('1 of 3 steps shown, 1 on your word.');
  });
});

it('questions that arrive after the start still come in, as long as nothing was marked', () => {
  const r = first(),
    bank = () => ({
      t: 'Deadlocks',
      say: 'Explain it.',
      must: ['A.'],
      do: 'Draw one.',
      q: ['1', '2', '3'].map((i) => ({ i, l: 1, t: 'num' as const, q: 'q', a: 1, w: '' })),
    });
  const here = (known: boolean) => ({
    w: S.world.value,
    today: S.today.value,
    slips: [],
    all: R.sessions.value,
    ms: Date.now(),
    bank: known ? bank : () => null,
  });
  const quiz = (known: boolean) => stepsNow(here(known), r).steps.some((s) => s.kind === 'quiz');
  S.change(startRun(here(false), r, 0));
  expect([quiz(false), quiz(true)]).toEqual([false, true]);
  S.change(editStep(here(true), r, { do: 'mark', id: 'src', st: 1 }));
  expect(quiz(false)).toBe(true); // now they are kept with the session, for every device
  S.change(endRun(here(true), r, { word: 'alone' }, 1100, 1100).changes);
  S.change([
    { b: 'log-2027-01', id: ses()[0].id, f: { c: null, base: ['src\nwrite\n5\n\nRead\nOne line'], s_src: 1 } },
  ]);
  expect(quiz(true)).toBe(false); // something was marked: the steps stay as they are
});

it('a whole session with the real questions: study, three answers, and a mistake that is remembered', async () => {
  vi.stubGlobal('fetch', async (u: string) => new Response(readFileSync('public/' + u.split('?')[0], 'utf8')));
  await R.prepare(rows());
  vi.unstubAllGlobals();
  const r = first();
  R.start(r);
  go(35);
  const asked = R.quizFor(r, 'quiz');
  expect(asked.length).toBe(3);
  expect(R.quizFor(r, 'quiz')).toEqual(asked);
  const mcq = asked.findIndex((x) => x.q.t === 'mcq'),
    answers = asked.map(({ q, order }, i) => {
      const right = q.t === 'mcq' ? order.indexOf(q.a as number) : q.t === 'num' ? String(q.a) : (q.a as string[])[0];
      return { v: i === mcq ? ((right as number) + 1) % 4 : right, secs: 40 };
    });
  expect(R.show(r, 'quiz', { quiz: markQuiz(asked, answers) }).level).toBe(2);
  const out = R.end(first(), { word: 'help' });
  expect(out.topics[0].by).toBe('shown');
  expect(S.world.value.did[0]).toMatchObject({ qz: '2/3', w: 'help' });
  expect(R.mistakes.value.map((x) => x.n)).toEqual([asked[mcq].q.e![asked[mcq].order[answers[mcq].v as number]]]);
  // the same mistake is named when the topic comes back
  go(24 * 60 * 2);
  const back = rows().find((x) => x.kind === 'recall')!;
  await R.prepare([back]);
  expect(R.view(back).steps.find((s) => s.kind === 'quiz')!.n).toContain(R.mistakes.value[0].n);
});

it('the planner learns the real length from the clock, and does not forget it when it plans longer', () => {
  const lengths: number[] = [];
  A.addTopics(
    S.world.value.subs[0].id,
    Array.from({ length: 9 }, (_, i): [string, number] => ['More ' + i, 1]),
  );
  for (let i = 0; i < 20; i++) {
    const r = rows().find((x) => x.kind === 'learn');
    if (r) {
      lengths.push(r.b - r.a);
      R.start(r);
      go(65);
      R.end(r, { word: 'alone' });
    }
    go(24 * 60 - (r ? 65 : 0));
  }
  expect(lengths.length).toBeGreaterThan(7);
  expect(lengths.map((x) => x > 45)).toEqual(lengths.map((_, i) => i >= 4));
  expect(S.world.value.did.filter((x) => x.t === 'learn').every((x) => x.pm === 45)).toBe(true);
});

it('Undo takes a finished session back completely', () => {
  const r = first();
  R.start(r);
  R.show(r, 'do', { got: 4, of: 5 });
  go(40);
  const was = JSON.stringify(strip(S.buckets.value));
  const out = R.end(first(), { word: 'alone' });
  expect(out).toMatchObject({ closed: true, topics: [{ st: 2, by: 'shown' }] });
  expect((S.world.value.tops.find((t) => t.id === r.ref![0]) as Known).st).toBe(2);
  S.undo(S.history.value[0].id);
  expect(JSON.stringify(strip(S.buckets.value))).toBe(was);
});
/** The data without the times of writing, deleted items and the order of fields. */
const strip = (b: Buckets) =>
  Object.entries(b).map(([k, items]) => [
    k,
    Object.values(items)
      .filter((x) => !x.del)
      .map(({ u: _u, ...x }) => (void _u, Object.entries(x).sort(([a], [c]) => (a < c ? -1 : 1)))),
  ]);

it('a session needs little room: a month of them stays far below the limit of one stored document', () => {
  const r = first();
  R.start(r);
  const one = JSON.stringify(S.buckets.value['log-2027-01'][ses()[0].id]).length;
  expect(one).toBeLessThan(1600);
  R.end(first(), { word: 'alone' });
  const closed = JSON.stringify(S.buckets.value['log-2027-01'][ses()[0].id]).length;
  expect(closed).toBeLessThan(260);
});

it('sixty students tap whatever they like for two weeks, and nothing breaks', () => {
  const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
  let ended = 0;
  for (let i = 1; i <= 60; i++) {
    const roll = dice(i * 977),
      pick = <T>(l: T[]) => l[Math.floor(roll() * l.length)];
    S.buckets.value = {};
    vi.setSystemTime(START);
    S.tick.value = Date.now();
    S.change([
      {
        b: 'setup',
        id: 'me',
        f: {
          k: 'me',
          made: S.today.value,
          win: ['06:00-23:00'],
          winOff: ['06:00-23:00'],
          cap: 135,
          capOff: 180,
          practice: i % 2 ? 'a2z' : 'off',
        },
      },
    ]);
    A.addSubject('Databases', [['Joins', 2], ['Keys', 1], ['ACID', 1], ['Views', 1]], '2027-02-08'); // prettier-ignore
    S.change([
      A.taskChange({
        n: 'DBMS assignment',
        m: 100,
        due: '2027-01-25',
        steps: i % 3 ? null : ['Question 1', 'Question 2'],
      }),
    ]);
    for (let n = 0; n < 20; n++) {
      go(pick([1, 4, 15, 30, 50, 200, 700]));
      const r = roll() < 0.6 ? first() : pick(rows());
      if (!r) continue;
      const steps = R.view(r).steps,
        s = pick(steps),
        what = roll();
      if (what < 0.25) R.start(r);
      else if (what < 0.35) R.pause();
      else if (what < 0.4) R.more();
      else if (what < 0.5) R.addStep(r, pick(['Ask Ravi', 'Draw it', 'Solve one more']));
      else if (what < 0.6) R.edit(r, { do: 'remove', id: s.id });
      else if (what < 0.65) R.edit(r, { do: 'move', id: s.id, to: Math.floor(roll() * 5) });
      else if (what < 0.75) R.edit(r, { do: 'mark', id: s.id, st: pick([0, 1, 2]) });
      else if (what < 0.8)
        R.show(r, s.id, pick([{ got: 3, of: 5 }, { text: 'Rows without a partner are lost here' }, { code: 'x' }]));
      else if (what < 0.95) {
        R.end(r, {
          word: pick(['alone', 'help', 'not', null]),
          minutes: R.clock.value?.state === 'forgotten' ? 30 : undefined,
        });
        ended++;
      } else if (S.history.value[0]) S.undo(S.history.value[0].id);

      const w = S.world.value,
        running = [...w.days.values()].filter((d) => d.ri);
      // the clock that was started last is the one that is shown; only an Undo can leave an older one behind
      expect(running.sort((a, b) => b.ra! - a.ra!)[0]?.ri ?? null).toBe(R.clock.value?.key ?? null);
      if (what >= 0.25 && what < 0.35) expect(running.length).toBeLessThanOrEqual(1);
      for (const x of rows().slice(0, 2)) {
        const v = R.view(x);
        expect(v.steps.length).toBeGreaterThan(0);
        expect(v.steps.length).toBeLessThanOrEqual(9);
        expect(new Set(v.steps.map((y) => y.id)).size).toBe(v.steps.length);
        expect(v.progress.proof).toBeLessThanOrEqual(v.progress.done);
      }
      for (const x of w.did) expect(x.m >= 0 && x.m < 700, `${x.m} minutes`).toBe(true);
      for (const x of ses()) if (x.c) expect(x.base).toBeUndefined();
      expect(w.tasks.every((t) => t.d || t.m > (t.x || 0))).toBe(true);
    }
  }
  expect(ended).toBeGreaterThan(100);
}, 60000);
