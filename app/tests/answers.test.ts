import { beforeEach, describe, expect, it, vi } from 'vitest';
import { after } from '../src/data/after';
import { parts } from '../src/data/parts';
import { plan } from '../src/data/plan';
import * as P from '../src/data/practice';
import * as Ses from '../src/data/session';
import * as S from '../src/data/store';
import { addDays } from '../src/model/dates';
import { answerOn, needsCheck, recovered, wrongLine } from '../src/model/parts/answers';
import { lookUp } from '../src/model/parts/log';
import { writeWrong } from '../src/model/parts/notebook';
import type { Row } from '../src/model/planner';
import type { Did } from '../src/model/types';

vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 18, 10) });
S.tick.value = Date.now();

const t = () => S.today.value,
  w = () => S.world.value;
const prob = (key: string) => ({ key, n: key.slice(3), url: '' });
const row = (key: string): Row => ({
  key: `code:${key}`,
  type: 'session',
  a: 600,
  b: 625,
  n: key.slice(3),
  s: null,
  kind: 'code',
  ref: [key],
  how: '',
});
const dids = () => w().did.filter((x) => x.t === 'code' || x.t === 'again');
const minutes = () => dids().reduce((n, x) => n + x.m, 0);
const solvedList = () => P.todays.value.done.map((x) => x.key);
const later = (min: number) => {
  vi.setSystemTime(new Date(Date.now() + min * 60000));
  S.tick.value = Date.now();
};

beforeEach(async () => {
  vi.setSystemTime(new Date(2027, 0, 18, 10));
  S.tick.value = Date.now();
  S.buckets.value = {};
  S.history.value = [];
  after.value = null;
  if (!S.ready.value) await S.open('guest');
  S.change([{ b: 'setup', id: 'me', f: { k: 'me', made: t(), practice: 'on' } }]);
});

describe('one answer is written once and read everywhere', () => {
  it('writes the list, "comes back", the day and the Log, and the notebook takes its line', () => {
    P.mark(prob('cf-4A'), 'no');
    const p = w().probs.get('cf-4A')!;
    expect([p.st, p.d, p.nx]).toEqual(['no', t(), addDays(t(), 2)]);
    expect(solvedList()).toContain('cf-4A');
    expect(P.todays.value.items.map((x) => x.key)).not.toContain('cf-4A');
    expect(dids()).toHaveLength(1);
    const a = writeWrong('w1', 'Read the limits wrong', t(), prob('cf-4A'));
    S.change(a.changes);
    const day = lookUp(w(), parts.value, t(), t());
    expect(day.items).toHaveLength(1);
    expect(day.items[0]).toMatchObject({ how: expect.any(String), wrong: 'Read the limits wrong' });
    expect(day.problems).toEqual([]);
    expect(wrongLine(parts.value, 'cf-4A', t())?.n).toBe('Read the limits wrong');
  });

  it('a session in Today answers Practice too, with its own minutes, and nothing is left to ask', () => {
    Ses.start(row('cf-1A'));
    later(12);
    Ses.end(row('cf-1A'), { word: 'help' });
    expect(answerOn(w(), 'cf-1A', t())).toBe('help');
    expect(solvedList()).toContain('cf-1A');
    expect(dids()).toHaveLength(1);
    expect(minutes()).toBe(12);
    expect(after.value).toMatchObject({ ask: 'line', how: 'help' });
    expect(needsCheck(w(), 'cf-1A', t(), Date.now())).toBe(false);
  });

  it('a second answer the same day corrects the first: one record, one line, one try', () => {
    P.mark(prob('cf-1A'), 'no');
    P.mark(prob('cf-1A'), 'alone');
    expect(w().probs.get('cf-1A')).toMatchObject({ st: 'solo', n: 1 });
    expect(dids()).toHaveLength(1);
    expect(dids()[0].w).toBe('alone');
  });

  it('offers the line only after help or a miss', () => {
    P.mark(prob('cf-1A'), 'alone');
    expect(after.value).toBeNull();
    P.mark(prob('cf-1B'), 'no');
    expect(after.value).toMatchObject({ ask: 'line' });
  });

  it('a clock that only stopped records no answer', () => {
    Ses.start(row('cf-1A'));
    later(8);
    Ses.pause();
    expect(w().probs.get('cf-1A')).toBeUndefined();
    Ses.end(row('cf-1A'), { word: 'alone' });
    expect(minutes()).toBe(8);
  });
});

describe('minutes', () => {
  it('an answer without a clock adds none, from Today or from Practice', () => {
    P.mark(prob('cf-1A'), 'alone');
    Ses.end(row('cf-1B'), { word: 'help' });
    P.mark(prob('cf-1C'), 'no', undefined, true);
    expect(minutes()).toBe(0);
    expect(plan.value.days[0].rows.filter((r) => r.kind === 'code' && !r.done && r.ref?.[0] === 'cf-1A')).toEqual([]);
  });
});

describe('answers from outside a session', () => {
  const need = (k: string) => needsCheck(w(), k, t(), Date.now());
  it('the first one of a day asks whether it was worked on', () => {
    expect(need('cf-1A')).toBe(true);
  });
  it('so does one right after another, and not one given later', () => {
    P.mark(prob('cf-1A'), 'no', undefined, true);
    later(0.1);
    expect(need('cf-1B')).toBe(true);
    later(5);
    expect(need('cf-1B')).toBe(false);
  });
  it('correcting an answer never asks', () => {
    P.mark(prob('cf-1A'), 'no', undefined, true);
    expect(need('cf-1A')).toBe(false);
  });
});

describe('back to not started', () => {
  it('takes the record and the minutes that no clock measured', () => {
    // as an earlier version wrote it: a failed try, with 25 minutes nobody worked
    S.change([
      { b: 'practice', id: 'cf-1A', f: { k: 'p', st: 'no', d: t(), n: 1, nx: addDays(t(), 2) } },
      {
        b: S.logOf(t()),
        id: `${t()}:again:cf-1A`,
        f: { k: 'did', d: t(), key: 'again:cf-1A', n: 'Solve again: 1A', m: 25, t: 'again' },
      },
    ]);
    P.reset('cf-1A', '1A');
    expect(w().probs.get('cf-1A')).toBeUndefined();
    expect(dids()).toEqual([]);
  });

  it('keeps what a clock measured, without the answer, and does not read it back', () => {
    Ses.start(row('cf-1A'));
    later(20);
    Ses.end(row('cf-1A'), { word: 'not' });
    P.reset('cf-1A', '1A');
    expect(w().probs.get('cf-1A')).toBeUndefined();
    expect(minutes()).toBe(20);
    expect(answerOn(w(), 'cf-1A', t())).toBeNull();
  });

  it('a short session is still time worked', () => {
    Ses.start(row('cf-1A'));
    later(3);
    Ses.end(row('cf-1A'), { word: 'not' });
    P.reset('cf-1A', '1A');
    expect(minutes()).toBe(3);
  });

  it('taking the last mark back restores the older result and removes the minutes of the wrong one', () => {
    const old = { k: 'p', st: 'help', d: '2026-12-08', n: 1, nx: '2027-01-07' };
    S.change([{ b: 'practice', id: 'cf-1A', f: old }]);
    P.mark(prob('cf-1A'), 'no');
    S.change([{ b: S.logOf(t()), id: `${t()}:again:cf-1A`, f: { m: 25, q: null } }]);
    P.unmark('cf-1A');
    expect(w().probs.get('cf-1A')).toMatchObject({ st: 'help', d: '2026-12-08', nx: '2027-01-07' });
    expect(dids()).toEqual([]);
  });
});

describe('older data', () => {
  const did = (d: string, word: string, key = 'code:cf-1A'): Did =>
    ({ id: `${d}:${key}`, k: 'did', d, key, n: 'One A', m: 25, t: 'code', w: word, u: 1 }) as unknown as Did;

  it('an answer kept only in a day is read as the problem’s record', () => {
    const [p] = recovered([did('2027-01-10', 'not'), did('2027-01-12', 'alone')]);
    expect(p).toMatchObject({ id: 'cf-1A', st: 'solo', d: '2027-01-12', n: 2, n2: 'One A' });
  });

  it('never brings back a record that exists or was deleted', () => {
    expect(recovered([did('2027-01-10', 'not')], { 'cf-1A': { del: 1 } })).toEqual([]);
    expect(recovered([did('2027-01-10', 'not')], { 'cf-1A': { st: 'help' } })).toEqual([]);
  });

  it('shows in the world without writing anything', () => {
    S.change([
      { b: S.logOf('2027-01-10'), id: '2027-01-10:code:cf-1A', f: { ...did('2027-01-10', 'help'), id: null } },
    ]);
    expect(w().probs.get('cf-1A')).toMatchObject({ st: 'help', d: '2027-01-10' });
    expect(S.buckets.value.practice?.['cf-1A']).toBeUndefined();
  });
});
