// "Results", a part of the book on Today: what really moved in the last thirty days, each with where it is known from.
import { moves } from '../data/road';
import { today } from '../data/store';
import { gap, near } from '../model/dates';
import type { From } from '../model/parts/results';
import { Big, Dot, Ray, Ring, Small } from './dials';
import { Fact, type Part } from './parts';

const INK: Record<From, string> = {
  solved: 'var(--ok)',
  number: 'var(--sky)',
  step: 'var(--act)',
  marks: 'var(--plum)',
  event: 'var(--teal)',
};
/** One turn is thirty days, today at the top and the past to its left. Results of one day stand behind each other. */
const dial = (big?: boolean) => {
  const seen = new Map<number, number>(),
    r = big ? 42 : 39;
  return (
    <>
      <Ring r={r} w={big ? 3 : 7} />
      <Ray a={0} r0={r - (big ? 5 : 9)} r1={r + (big ? 5 : 9)} w={big ? 1.6 : 5} c="var(--text)" />
      {moves.value.slice(0, big ? 14 : 4).map((x) => {
        const n = gap(x.d, today.value),
          row = seen.get(n) || 0;
        seen.set(n, row + 1);
        return row < (big ? 3 : 1) ? (
          <Dot key={x.id} a={360 - n * 12} r={r - row * 9.5} s={big ? 4 : 10} c={INK[x.from]} />
        ) : null;
      })}
    </>
  );
};
export const results: Part = {
  id: 'results',
  g: 2,
  n: 'Results',
  what: 'What really moved: problems you solved alone, a rating, marks, a milestone reached. Never ticks, and never hours.',
  line: () => {
    const x = moves.value[0];
    return !x ? 'The first one comes' : x.n.length > 27 ? `${x.n.slice(0, 26).trimEnd()}…` : x.n;
  },
  key: () =>
    'One turn is the last thirty days, today at the top and earlier days to its left. Each bead is a result, in the colour of its line.',
  small: () => <Small>{dial()}</Small>,
  big: () => {
    const n = moves.value.length;
    return (
      <Big
        label="The results of the last thirty days"
        a={n ? String(n) : 'Soon'}
        b={n ? (n === 1 ? 'result in 30 days' : 'results in 30 days') : 'the first one'}
      >
        {dial(true)}
      </Big>
    );
  },
  body: () => (
    <>
      <ul class="facts">
        {moves.value.slice(0, 12).map((x) => (
          <Fact
            key={x.id}
            k={near(x.d, today.value)
              .replace(/^./, (c) => c.toUpperCase())
              .replace(/^\w{3}\u00a0(\d)/, '$1')}
            c={INK[x.from]}
            t={x.n}
            s={`${x.say}. ${x.src}`}
          />
        ))}
      </ul>
      {!moves.value.length && (
        <p class="none">
          Solve a problem alone, type a rating or the marks of an exam, or reach a milestone. It stands here with its
          source.
        </p>
      )}
      <a class="btn tight" href="#roadmap">
        Open the Roadmap
      </a>
    </>
  ),
};
