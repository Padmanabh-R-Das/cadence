// Small pieces that every part of Practice uses: a section, a mark, a dial for minutes, one problem's sheet.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { mark, unmark } from '../data/practice';
import { change, newId, today, world } from '../data/store';
import { parts, run, tracks } from '../data/parts';
import { gap, near } from '../model/dates';
import { writeWrong } from '../model/parts/notebook';
import { answered, markOf, skipProblem, solvedBefore, type How, type Mark, type Prob } from '../model/parts/practice';
import { Arc, Ring, Small } from './dials';
import { Btn, buzz, closeSheet, openSheet, val } from './kit';
import './practice.css';

export const many = (n: number, one: string, more = one + 's') => `${n}\u00a0${n === 1 ? one : more}`;
/** One colour for each answer, the same wherever a mark is drawn. */
export const INK: Record<Mark, string> = {
  alone: 'var(--ok)',
  help: 'var(--sun)',
  team: 'var(--sky)',
  no: 'var(--plum)',
  skip: 'var(--rim)',
  new: 'var(--hole)',
};
export const SAID: Record<Mark, string> = {
  alone: 'Alone',
  help: 'With help',
  team: 'With the team',
  no: 'Not yet',
  skip: 'Left out',
  new: 'Not tried',
};

/** One part of the page: its name, what it is for, and one fact on the right. */
export const Sec = ({
  id,
  n,
  what,
  side,
  children,
}: {
  id: string;
  n: string;
  what?: ComponentChildren;
  side?: ComponentChildren;
  children: ComponentChildren;
}) => (
  <section class="pr-sec" id={`pr-${id}`} aria-label={n}>
    <header>
      <h2>{n}</h2>
      {side && <span class="side">{side}</span>}
    </header>
    {what && <p class="hint">{what}</p>}
    {children}
  </section>
);
export const Dots = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    {[5.5, 12, 18.5].map((x) => (
      <circle key={x} cx={x} cy="12" r="1.9" fill="currentColor" />
    ))}
  </svg>
);
/** The mark of one problem: full when solved alone, half with help, a dot when it didn't work yet. */
export const MarkDot = ({ m, before }: { m: Mark; before?: boolean }) => (
  <svg
    class="mark-dot"
    viewBox="0 0 28 28"
    width="28"
    height="28"
    role="img"
    aria-label={before ? 'Solved before' : SAID[m]}
  >
    <circle
      cx="14"
      cy="14"
      r="11.500"
      fill={m === 'alone' && !before ? INK.alone : 'none'}
      stroke={m === 'new' ? 'var(--rim)' : INK[m]}
      stroke-width="2.200"
      stroke-dasharray={m === 'skip' ? '3 3' : undefined}
    />
    {m === 'alone' && (
      <path
        d="M9 14.500l3.500 3.500L19.500 10.500"
        fill="none"
        stroke={before ? INK.alone : 'var(--card)'}
        stroke-width="2.600"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    )}
    {(m === 'help' || m === 'team') && <path d="M14 6.500a7.500 7.500 0 0 1 0 15z" fill={INK[m]} />}
    {m === 'no' && <circle cx="14" cy="14" r="3.600" fill={INK.no} />}
  </svg>
);
/** Minutes on the face of a clock: the whole ring is an hour. */
export const Minutes = ({ m, c }: { m: number; c: string }) => (
  <span class="num-dial" aria-hidden="true">
    <Small>
      <Ring r={43} w={9} />
      <Arc a={0} b={Math.min(1, m / 60) * 360} r={43} w={9} c={c} />
    </Small>
    <b>{m}</b>
  </span>
);
/** Days left on a turn of two weeks. */
export const DaysLeft = ({ n, c, turn = 14 }: { n: number; c: string; turn?: number }) => (
  <span class="num-dial" aria-hidden="true">
    <Small>
      <Ring r={43} w={9} />
      {n > 0 && <Arc a={0} b={Math.min(1, n / turn) * 360} r={43} w={9} c={c} />}
      {n <= 0 && <circle cx="50" cy="50" r="43" fill="none" stroke={c} stroke-width="9" />}
    </Small>
    <b>{Math.max(0, n)}</b>
  </span>
);

/** The width of an element, for drawings that have to know it. */
export function useWidth<T extends HTMLElement>(first: number) {
  const ref = useRef<T>(null),
    [w, set] = useState(first);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const see = () => set(Math.round(el.getBoundingClientRect().width));
    see();
    const o = new ResizeObserver(see);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

export const Out = ({
  x,
  main,
  tight = true,
  n = 'Open',
  onOpen,
}: {
  x: { n: string; url: string };
  main?: boolean;
  tight?: boolean;
  n?: string;
  onOpen?: () => void;
}) => (
  <a
    class={`btn ${main ? 'main' : ''} ${tight ? 'tight' : ''}`}
    href={x.url}
    target="_blank"
    rel="noopener"
    aria-label={`${n} ${x.n}`}
    onClick={onOpen}
  >
    {n}
  </a>
);

/** When a problem returns after this answer, in words, before the answer is given. */
export function returns(key: string, how: How): string {
  const f = answered(world.value.probs.get(key), how, today.value);
  if (!f.nx) return 'It is yours then';
  const n = gap(today.value, String(f.nx));
  return n === 1 ? 'Back tomorrow' : `Back in ${n}\u00a0days`;
}
export const trackOf = (key: string) => {
  for (const d of tracks.value) for (const s of d.steps) if (s.list.some((x) => x.key === key)) return { d, s };
  return null;
};
const HOWS: [How, string][] = [
  ['alone', 'Alone'],
  ['help', 'With help'],
  ['team', 'With the team'],
  ['no', 'Not yet'],
];

/** Everything about one problem: where to solve it, how it went, and the two other endings. */
export const openProblem = (x: Prob, file?: string) => openSheet(x.n, () => <ProblemSheet x={x} file={file} />);
function ProblemSheet({ x, file }: { x: Prob; file?: string }) {
  const p = world.value.probs.get(x.key),
    m = markOf(p),
    at = trackOf(x.key),
    t = today.value,
    own = x.paid && (x.free?.length || x.look);
  const go = (f: () => void) => {
    buzz();
    closeSheet();
    f();
  };
  return (
    <div class="stack">
      <p class="soft">
        {[
          at ? `${at.d.n}, ${at.s.n}` : 'A problem of your own',
          x.lv && !Number(x.lv) && x.lv.toLowerCase(),
          x.opt && 'only if you have time',
        ]
          .filter(Boolean)
          .join(', ')}
        {p && m !== 'new'
          ? `. ${p.pre ? 'Solved before Cadence' : `${SAID[m]}, ${near(p.d, t)}`}.${p.nx ? ` It comes back ${near(p.nx, t)}.` : ''}`
          : '.'}
      </p>
      <div class="links">
        {(x.free || []).map((f) => (
          <Out key={f.url} x={{ n: x.n, url: f.url }} n={`Open on ${f.at}`} />
        ))}
        {!x.free?.length && x.look && <Out x={{ n: x.n, url: x.look }} n="Search a free page" />}
        {x.url && <Out x={x} n={own ? 'Its own page' : 'Open'} />}
      </div>
      {own && (
        <p class="soft small">
          Its own page is for paying members, so the free one comes first.
          {x.free?.[0]?.close ? ' The free problem is nearly the same, not exactly.' : ''}
        </p>
      )}
      <div>
        <h3 class="pr-ask">How did it go?</h3>
        <div class="answers wide">
          {HOWS.map(([h, n]) => (
            <button
              type="button"
              class="answer"
              key={h}
              aria-pressed={m === h}
              onClick={() => go(() => mark(x, h, file))}
            >
              <b>{n}</b>
              <small>{returns(x.key, h)}</small>
            </button>
          ))}
          <button type="button" class="answer" onClick={() => go(() => run(solvedBefore(world.value, x, t)))}>
            <b>I solved it before</b>
            <small>Counts, and doesn't return</small>
          </button>
          <button type="button" class="answer" onClick={() => go(() => run(skipProblem(world.value, x, t)))}>
            <b>Skip it</b>
            <small>Never offered again</small>
          </button>
        </div>
      </div>
      {typeof p?.pv === 'string' && m !== 'new' && (
        <Btn onClick={() => go(() => unmark(x.key))}>Take the last mark back</Btn>
      )}
      {(m === 'help' || m === 'no' || m === 'team') && <WrongLine x={x} />}
    </div>
  );
}
/** One line on what went wrong. It asks for nothing else: similar lines find each other by themselves. */
export function WrongLine({
  x,
  onDone,
  hint = 'What went wrong? One line',
}: {
  x?: { key: string; n: string };
  onDone?: () => void;
  hint?: string;
}) {
  const [text, set] = useState(''),
    last = x && [...parts.value.wrongs].reverse().find((y) => y.p === x.key && y.d === today.value);
  if (last) return <p class="kept">In your notebook: {last.n}</p>;
  return (
    <form
      class="note-form"
      onSubmit={(e) => {
        e.preventDefault();
        const a = writeWrong(newId('w'), text, today.value, x);
        if (!a.changes.length) return;
        change(a.changes, a.say);
        set('');
        onDone?.();
      }}
    >
      <input
        class="in"
        aria-label={x ? `What went wrong in ${x.n}?` : hint}
        placeholder={hint}
        maxLength={140}
        value={text}
        onInput={(e) => set(val(e))}
      />
      <Btn type="submit" tight disabled={!text.trim()}>
        Keep
      </Btn>
    </form>
  );
}
