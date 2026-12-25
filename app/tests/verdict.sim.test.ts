// 72 invented students live through a semester. Each topic has a true skill that Cadence never sees: it grows with work,
// fades with time, and decides how questions are answered. What Cadence says is then held against the truth.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { addDays, gap } from '../src/model/dates';
import type { Kind, Row } from '../src/model/planner';
import { atLeast, markQuiz, pickQuiz, type Answer, type BankTopic } from '../src/model/quiz';
import {
  closeSession,
  faded,
  stateOf,
  strength,
  type Known,
  type Shown,
  type Slip,
  type Word,
} from '../src/model/show';
import type { Change, World } from '../src/model/types';
import { mk } from './make';

const T = '2027-01-04',
  DAYS = 110;
const bank = (s: string): BankTopic[] => JSON.parse(readFileSync(`public/checks/${s}.json`, 'utf8'));
const BANKS = ['operating-systems', 'databases', 'probability', 'algorithms'].map(bank);
function dice(seed: number) {
  let a = seed * 7919;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Way = 'honest' | 'proud' | 'modest' | 'ticks' | 'random' | 'fast';
interface Person {
  way: Way;
  zeal: number;
  gift: number;
  /** how much time goes into a session without much coming out: re-reading, a phone beside the book */
  waste: number;
}
interface Truth {
  skill: number;
  /** how firmly it sits: days until half is gone */
  hold: number;
  on: string;
  min: number;
}
const WAYS: Way[] = ['honest', 'proud', 'honest', 'modest', 'ticks', 'honest', 'random', 'proud', 'fast'];
const ZEAL = [1, 0.7, 0.4, 0.55];
const nowSkill = (x: Truth, d: string) => x.skill * Math.pow(0.5, Math.max(0, gap(x.on, d)) / x.hold);

/** Two worlds: in one, half of a fresh topic is gone after 7 days, in the harder one after 4. */
function live(i: number, hold: number, firmer: number) {
  const roll = dice(i + 1),
    p: Person = { way: WAYS[i % WAYS.length], zeal: ZEAL[i % 4], gift: 0.35 + 0.6 * roll(), waste: 0.8 * roll() },
    lazy = p.way === 'random' || p.way === 'fast' || p.way === 'ticks';
  const banks = BANKS.slice(0, 2 + (i % 3)),
    exam = addDays(T, DAYS);
  const w: World = mk({
    subs: banks.map((_, s) => ({ id: 's' + s, k: 'sub', n: 'S' + s, sh: '', c: 0, cr: 3, hard: 2, o: s })),
    tops: banks.flatMap((b, s) =>
      b.map((t, o) => ({ id: `s${s}t${o}`, k: 'top', s: 's' + s, n: t.t, m: 1 + ((s + o) % 4 === 0 ? 1 : 0), o })),
    ),
    dated: banks.map((_, s) => ({ id: 'e' + s, k: 'exam', n: 'End sem', s: 's' + s, d: exam })),
  });
  const topicOf = new Map<string, BankTopic>(banks.flatMap((b, s) => b.map((t, o) => [`s${s}t${o}`, t] as const))),
    truth = new Map<string, Truth>();
  let slips: Slip[] = [],
    before3 = 0;
  const seen: { skill: number; sure: number; min: number; st: number; faded: boolean }[] = [];
  const apply = (l: Change[]) => {
    for (const c of l) {
      if (c.b !== 'study') continue;
      const top = w.tops.find((t) => t.id === c.id) as unknown as Record<string, unknown> | undefined;
      if (top) Object.assign(top, c.f);
      else {
        const had = slips.find((x) => x.id === c.id);
        slips = [...slips.filter((x) => x.id !== c.id), ...(c.f.del ? [] : [{ ...had, ...c.f, id: c.id } as Slip])];
      }
    }
  };
  for (let n = 0; n < DAYS; n++) {
    const d = addDays(T, n);
    if (roll() > p.zeal) continue;
    const due = (w.tops as Known[])
      .filter((t) => t.d && t.rn && t.rn <= d)
      .sort((a, b) => a.rn!.localeCompare(b.rn!))
      .slice(0, 2);
    const next = (w.tops as Known[]).filter((t) => !t.d).sort((a, b) => a.o - b.o || a.s.localeCompare(b.s))[0];
    for (const [t, kind] of [...due.map((t) => [t, 'recall'] as const), ...(next ? [[next, 'learn'] as const] : [])]) {
      const b = topicOf.get(t.id)!,
        x = truth.get(t.id) || { skill: 0, hold, on: d, min: 0 };
      // work: a session moves the skill, and coming back makes it sit more firmly
      let k = nowSkill(x, d);
      const minutes = kind === 'learn' ? 45 : 15,
        use = lazy ? 0.15 : p.gift * (1 - p.waste);
      k += (1 - k) * use * (kind === 'learn' ? 0.95 / (t.m || 1) : 0.55);
      truth.set(t.id, {
        skill: k,
        hold: x.hold * (gap(x.on, d) >= 1 && k > 0.4 ? firmer : 1),
        on: d,
        min: x.min + minutes * (1 + p.waste),
      });
      // three answers: harder questions need more skill
      const asked = pickQuiz(
        b.q,
        t.qs,
        `${t.id}|${d}`,
        slips.filter((s) => s.t === t.id && !s.d).map((s) => s.n),
      );
      const answers: Answer[] = asked.map(({ q, order, again }) => {
        const least = atLeast(q, again),
          secs = p.way === 'fast' ? least * 0.5 : least * 3;
        const can = !lazy && roll() < 1 / (1 + Math.exp(-9 * (k - (0.2 + 0.15 * q.l))));
        if (q.t === 'mcq') return { v: can ? order.indexOf(q.a as number) : Math.floor(roll() * 4), secs };
        return { v: can ? String(q.t === 'num' ? q.a : (q.a as string[])[0]) : lazy ? '1' : 'zzz', secs };
      });
      const quiz = p.way === 'ticks' ? null : markQuiz(asked, answers),
        feel = k + (p.way === 'proud' ? 0.3 : p.way === 'modest' ? -0.25 : 0) + (roll() - 0.5) * 0.3,
        word: Word = lazy ? 'alone' : feel > 0.6 ? 'alone' : feel > 0.3 ? 'help' : 'not',
        does = !lazy && roll() < 0.6;
      const steps: Shown[] = [
        { id: 'quiz', kind: 'quiz', t: t.id, st: quiz && !quiz.guessed ? 2 : 1, quiz },
        does
          ? { id: 'do', kind: 'marks', t: t.id, st: 2, part: Math.max(0, Math.min(1, k + (roll() - 0.5) * 0.4)) }
          : { id: 'do', kind: 'marks', t: t.id, st: lazy ? 1 : 0 },
        // everyone ticks the points of their own explanation a little too kindly
        { id: 'say', kind: 'say', t: t.id, st: lazy ? 1 : 2, part: lazy ? null : Math.min(1, k + 0.3) },
      ];
      const was = stateOf(t),
        row = {
          key: `${kind}:${t.id}`,
          type: 'session',
          a: 0,
          b: minutes,
          n: t.n,
          s: t.s,
          kind: kind as Kind,
          ref: [t.id],
        } as Row,
        out = closeSession(w, row, { steps, word, m: minutes, pl: minutes, a: '20:00' }, slips, d, (id) =>
          b.q.find((q) => q.i === id),
        ),
        v = out.topics[0];
      // rules that hold every day, for everyone
      if (v.st === 3 && was < 3) expect((t.fd || t.d)! < d, 'alone only on a later day').toBe(true);
      if (v.back) {
        expect(v.back > d && v.back < exam).toBe(true);
        expect(gap(d, v.back)).toBeLessThanOrEqual(Math.max(1, Math.floor(gap(d, exam) / 3)));
      }
      if (v.closed && kind === 'learn' && !t.d && (t.x || 0) + 1 >= (t.m || 1)) expect(v.f.d).toBe(d);
      expect(v.say.length).toBeGreaterThan(10);
      expect(v.say).not.toMatch(/undefined|null|NaN|  /);
      if (v.st === 3) before3++;
      apply(out.changes);
    }
    // once a week Cadence's view is held against the truth
    if (n % 7 === 6 && !lazy)
      for (const t of w.tops as Known[])
        if (truth.has(t.id)) {
          const x = truth.get(t.id)!;
          seen.push({ skill: nowSkill(x, d), sure: strength(t, d), min: x.min, st: stateOf(t), faded: faded(t, d) });
        }
  }
  return { p, lazy, w, slips, seen, before3 };
}

const corr = (l: [number, number][]) => {
  const m = (k: 0 | 1) => l.reduce((n, x) => n + x[k], 0) / l.length,
    [a, b] = [m(0), m(1)],
    s = (f: (x: [number, number]) => number) => l.reduce((n, x) => n + f(x), 0);
  return s((x) => (x[0] - a) * (x[1] - b)) / Math.sqrt(s((x) => (x[0] - a) ** 2) * s((x) => (x[1] - b) ** 2));
};
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);

/** Able means: a question that needs the topic to be used is answered right at least every second time, without luck. */
const ABLE = 0.5;
it.each([
  [7, 2, 0.75],
  [4, 1.7, 0.5],
])(
  'what was shown says far more about the truth than minutes do (half gone after %i days)',
  (hold, firmer, least) => {
    const all = Array.from({ length: 72 }, (_, i) => live(i, hold, firmer)),
      seen = all.flatMap((x) => x.seen),
      alone = seen.filter((x) => x.st === 3 && !x.faded),
      others = seen.filter((x) => x.st < 3),
      // the same number of topics, chosen by minutes instead
      long = [...seen].sort((a, b) => b.min - a.min).slice(0, alone.length),
      able = (l: typeof seen) => mean(l.map((x) => Number(x.skill >= ABLE)));
    const byProof = corr(seen.map((x) => [x.sure, x.skill])),
      byMinutes = corr(seen.map((x) => [x.min, x.skill])),
      pc = (x: number) => Math.round(100 * x) + '%';
    console.log(
      [
        `half gone after ${hold} days. True skill follows proof ${byProof.toFixed(2)}, minutes ${byMinutes.toFixed(2)} (1 perfect, 0 nothing)`,
        `"can do it alone" is true for ${pc(able(alone))} of ${alone.length}. As many picked by minutes: ${pc(able(long))}. States below: ${pc(able(others))}`,
        `mean true skill by state 1, 2, 3: ${[1, 2, 3].map((s) => mean(seen.filter((x) => x.st === s).map((x) => x.skill)).toFixed(2)).join(', ')}`,
        ...(['honest', 'proud', 'modest', 'ticks', 'random', 'fast'] as Way[]).map((way) => {
          const l = all.filter((x) => x.p.way === way),
            tops = (f: (t: Known) => boolean) => pc(mean(l.map((x) => x.w.tops.filter(f).length / x.w.tops.length)));
          return `${way}: ${l.length} students, ${tops((t) => !!t.d)} of topics closed, ${tops((t) => stateOf(t) === 3)} alone at the end`;
        }),
      ].join('\n'),
    );
    expect(byProof).toBeGreaterThan(byMinutes + 0.5);
    expect(able(alone)).toBeGreaterThan(least);
    expect(able(alone)).toBeGreaterThan(able(long) + 0.15);
    expect(all.filter((x) => x.lazy).reduce((n, x) => n + x.before3, 0)).toBe(0);
    // whoever only ticks still gets through the semester: a tick is always enough to finish
    expect(
      mean(all.filter((x) => x.p.way === 'ticks').map((x) => x.w.tops.filter((t) => t.d).length / x.w.tops.length)),
    ).toBeGreaterThan(0.7);
  },
  60000,
);
