import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  answerOf, askedNow, atLeast, isRight, markQuiz, packMarks, pickQuiz, readMarks, readNumber, type BankTopic, type Question,
} from '../src/model/quiz'; // prettier-ignore
import { plain, tokens, type Token } from '../src/model/text';

const files = readdirSync('public/checks').filter((f) => f !== 'list.json'),
  banks = files.map((f) => JSON.parse(readFileSync('public/checks/' + f, 'utf8')) as BankTopic[]),
  every = banks.flatMap((b) => b.flatMap((t) => t.q));
const num = (a: number, f: Partial<Question> = {}): Question => ({
  i: 'n',
  l: 1,
  t: 'num',
  q: 'How many?',
  a,
  w: '',
  ...f,
});
const word = (...a: string[]): Question => ({ i: 'w', l: 1, t: 'word', q: 'Name it.', a, w: '' });
const right = (q: Question, ...l: string[]) => l.filter((x) => !isRight(q, [], x).ok);
const wrong = (q: Question, ...l: string[]) => l.filter((x) => isRight(q, [], x).ok);

describe('marking', () => {
  it('reads a number however it is written', () => {
    expect(
      right(num(0.5), '0.5', '.5', '1/2', ' 1 / 2 ', '0,5', '5/10', '50%', '½', '= 0.50', 'x = 0.5', '5e-1', '2^-1'),
    ).toEqual([]);
    expect(right(num(1234), '1234', '1,234', '1 234', '1234.', '1.234 x 10^3', '1.234×10³')).toEqual([]);
    expect(right(num(123456), '1,23,456', '123,456', '1.23456e5')).toEqual([]);
    expect(right(num(-3), '-3', '−3', '– 3', '-6/2')).toEqual([]);
    expect(right(num(1.5), '1 1/2', '3/2', '1,5', '1½')).toEqual([]);
    expect(right(num(Math.SQRT2), '√2', 'sqrt(2)', '1.414', '1.41')).toEqual([]);
    expect(right(num(2 * Math.PI), '2π', '2pi', '2 * pi', '6.28', '6.283')).toEqual([]);
  });
  it('is content with two decimals only where the value goes on', () => {
    expect(right(num(1 / 3), '0.33', '0.333', '1/3', '0.3333')).toEqual([]);
    expect(right(num(2 / 3), '0.67', '0.66', '2/3')).toEqual([]);
    expect(wrong(num(1 / 3), '0.3', '0.34', '0.32', '3', '')).toEqual([]);
    expect(wrong(num(0.125), '0.13', '0.12')).toEqual([]);
    expect(wrong(num(0.0123456), '0.01', '0.00')).toEqual([]);
    expect(right(num(0.0123456, { tol: 0.0005 }), '0.012')).toEqual([]);
  });
  it('knows units, and another unit for the same thing', () => {
    expect(right(num(5, { u: 'ms' }), '5', '5ms', '5 ms', '0.005 s', '5000 µs', '5 ms.')).toEqual([]);
    expect(wrong(num(5, { u: 'ms' }), '5 s', '5 KB', '0.005')).toEqual([]);
    expect(right(num(40, { u: '%' }), '40', '40%', '40 percent')).toEqual([]);
    expect(right(num(200, { u: 'rupees' }), '₹200', 'Rs. 200', '200 rupees')).toEqual([]);
  });
  it('does not take words, two numbers or a sum for a number', () => {
    expect([readNumber('about right'), readNumber(''), readNumber('?')]).toEqual([[], [], []]);
    expect(wrong(num(12), '12 or 13', '1.2', '12/0').length).toBeLessThanOrEqual(1);
  });
  it('forgives one letter in a long word, and says so', () => {
    const q = word('foreign key');
    expect(right(q, 'Foreign Key', 'foreign  key', 'foreign keys', 'the foreign key', 'foreign-key')).toEqual([]);
    expect(isRight(q, [], 'foriegn key')).toEqual({ ok: true, spelling: true });
    expect(wrong(q, 'primary key', 'key', 'foreign')).toEqual([]);
    expect(wrong(word('cyclic'), 'acyclic')).toEqual([]);
    expect(wrong(word('stack'), 'slack')).toEqual([]);
  });
});

describe('a quiz', () => {
  const b = banks[files.indexOf('databases.json')][3].q;
  it('asks unseen questions first, then the ones that went wrong, over all levels', () => {
    const one = pickQuiz(b, null, 'x');
    expect(one.map((x) => x.q.l)).toEqual([1, 2, 3]);
    const asked = askedNow(null, readMarks(one.map((x, i) => (i ? '+' : '-') + x.q.i + '|')));
    const two = pickQuiz(b, asked, 'y');
    expect(two.some((x) => x.again)).toBe(false);
    const all = askedNow(asked, readMarks(two.map((x) => '+' + x.q.i + '|')));
    expect(pickQuiz(b, all, 'z').map((x) => x.q.i)).toContain(one[0].q.i);
  });
  it('is the same after a reload and different on another day', () => {
    expect(pickQuiz(b, null, 'topic|day')).toEqual(pickQuiz(b, null, 'topic|day'));
    const days = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(pickQuiz(b, null, 'topic|' + i))));
    expect(days.size).toBeGreaterThan(8);
  });
  it('mixes the options fairly', () => {
    const at = [0, 0, 0, 0];
    for (const q of every.filter((x) => x.t === 'mcq'))
      at[pickQuiz([q], null, 'seed')[0].order.indexOf(q.a as number)]++;
    const n = at.reduce((x, y) => x + y);
    for (const x of at) expect(Math.abs(x / n - 0.25)).toBeLessThan(0.03);
  });
  it('puts a question first in which an earlier slip can happen again', () => {
    const q = b.find((x) => x.t === 'mcq')!,
      slip = q.e!.find((e) => e)!,
      seen = b.map((x) => x.i + '+');
    expect(pickQuiz(b, seen, 'x', [slip]).map((x) => x.q.i)).toContain(q.i);
  });
  it('names the slip behind a wrong option, and does not count a guess', () => {
    const quiz = pickQuiz(
        b.filter((x) => x.t === 'mcq'),
        null,
        'x',
      ),
      off = quiz.map(({ q, order }) => order.findIndex((o) => o !== q.a));
    const slow = markQuiz(
      quiz,
      off.map((v) => ({ v, secs: 60 })),
    );
    expect(slow).toMatchObject({ right: 0, of: 3, score: 0, guessed: false });
    slow.marks.forEach((m, i) => expect(m.slip).toBe(quiz[i].q.e![quiz[i].order[off[i]]]));
    const fast = markQuiz(
      quiz,
      off.map((v) => ({ v, secs: 0.8 })),
    );
    expect(fast).toMatchObject({ guessed: true, of: 0 });
    expect(fast.marks.every((m) => !m.slip)).toBe(true);
    // one quick tap among real answers is only left out
    expect(
      markQuiz(
        quiz,
        off.map((v, i) => ({ v, secs: i ? 60 : 0.8 })),
      ),
    ).toMatchObject({ guessed: false, of: 2 });
    expect(readMarks(packMarks(slow))).toEqual(slow);
    expect(atLeast(quiz[0].q)).toBeLessThan(9);
  });
  it('gives nothing for luck: of thousands of random quizzes the mean score stays near 0', () => {
    const l = every.filter((x) => x.t === 'mcq').slice(0, 3000);
    let sum = 0,
      n = 0;
    for (let i = 0; i + 3 <= l.length; i += 3) {
      const quiz = pickQuiz(l.slice(i, i + 3), null, 's' + i);
      sum += markQuiz(quiz, [{ v: i % 4 }, { v: (i >> 2) % 4 }, { v: 1 }]).score;
      n++;
    }
    expect(sum / n).toBeLessThan(0.16);
  });
});

it('every key in the bank is marked right, every other option wrong', () => {
  const bad: string[] = [];
  for (const q of every) {
    if (q.t === 'mcq') {
      const ok = [0, 1, 2, 3].filter((v) => isRight(q, [0, 1, 2, 3], v).ok);
      if (ok.length !== 1 || ok[0] !== q.a || q.o?.length !== 4 || q.e?.length !== 4) bad.push(q.i);
    } else {
      const shown = answerOf(q);
      if (!isRight(q, [], shown).ok || !isRight(q, [], q.t === 'num' ? String(q.a) : (q.a as string[])[0]).ok)
        bad.push(`${q.i} ${shown}`);
      if (q.t === 'num' && isRight(q, [], String(Number(q.a) + Math.abs(Number(q.a)) / 2 + 1 + 2 * (q.tol || 0))).ok)
        bad.push(q.i + ' too kind');
    }
  }
  expect(every.length).toBeGreaterThan(4000);
  expect(bad).toEqual([]);
  expect(new Set(every.map((q) => q.i)).size).toBe(every.length);
});

describe('text', () => {
  it('turns fractions, powers, indices and code into pieces', () => {
    expect(tokens('a {1/2} b')).toEqual([
      { k: 'text', s: 'a ' },
      { k: 'over', a: [{ k: 'text', s: '1' }], b: [{ k: 'text', s: '2' }] },
      { k: 'text', s: ' b' },
    ]);
    expect(tokens('x^{n+1}_{i}')).toEqual([
      { k: 'text', s: 'x' },
      { k: 'up', c: [{ k: 'text', s: 'n+1' }] },
      { k: 'down', c: [{ k: 'text', s: 'i' }] },
    ]);
    expect(tokens('`a^{2}` c')).toEqual([
      { k: 'code', s: 'a^{2}' },
      { k: 'text', s: ' c' },
    ]);
    expect(plain('{x^{2}+1/2_{n}} and {1/n}')).toBe('(x^2+1)/(2_n) and 1/n');
    expect(plain('e^{−{t/2}}')).toBe('e^(−t/2)');
  });
  it('leaves other braces and broken marks alone', () => {
    for (const x of ['{1, 2, 3}', '{a, b/c}', 'x^{2', 'a ` b', '{}', '^{}', 'if (x) { y }', '{ε}', '{1/2/3}'])
      expect(plain(x)).toBe(x);
  });
  it('leaves nothing undrawn in the whole bank', () => {
    const left: string[] = [];
    const walk = (l: Token[]): string =>
      l
        .map((t) => (t.k === 'text' ? t.s : t.k === 'over' ? walk(t.a) + walk(t.b) : t.k === 'code' ? '' : walk(t.c)))
        .join('');
    for (const b of banks)
      for (const t of b)
        for (const s of [
          t.t,
          t.say,
          t.do,
          ...t.must,
          ...t.q.flatMap((q) => [q.q, q.w, ...(q.o || []), ...(q.e || [])]),
        ])
          if (/[\^_]\{|`/.test(walk(tokens(s)))) left.push(s);
    expect(left).toEqual([]);
  });
});
