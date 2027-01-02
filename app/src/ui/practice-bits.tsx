// Small pieces that every part of Practice uses: a section, a mark, a dial for minutes, one problem's sheet.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { unmark } from '../data/practice';
import { wrongLine } from '../model/parts/answers';
import { running } from './live';
import { forget, record, startProblem } from './record';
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
  alone: 'Solved alone',
  help: 'Solved with help',
  team: 'Solved with the team',
  no: 'Tried, not solved',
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
        stroke={before ? INK.alone : 'var(--paper)'}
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
      {n <= 0 && <Arc a={0} b={360} r={43} w={9} c={c} />}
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
const ALL: How[] = ['alone', 'help', 'team', 'no'];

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
  const today_ = !!p && !p.pre && p.d === t && m !== 'new' && m !== 'skip',
    recorded = m !== 'new' && m !== 'skip',
    runs = running.value?.ref?.[0] === x.key,
    // what "take it back" returns to
    was = typeof p?.pv === 'string' && p.pv ? (JSON.parse(p.pv) as { st?: string; d?: string }) : null,
    [outside, setOutside] = useState(false),
    answers = recorded || outside || !!file;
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
      {!today_ && !runs && (
        <Btn kind="main" wide onClick={() => go(() => startProblem(x, m !== 'new' && m !== 'skip'))}>
          Start it in Today
        </Btn>
      )}
      {!answers && !runs && (
        <Btn wide onClick={() => setOutside(true)}>
          I solved it outside Cadence
        </Btn>
      )}
      <div>
        {answers && <h3 class="pr-ask">{today_ ? "Change today's answer" : 'How did it go?'}</h3>}
        <div class="answers wide">
          {answers &&
            ALL.map((h) => (
              <button
                type="button"
                class="answer"
                key={h}
                aria-pressed={today_ && m === h}
                onClick={() => go(() => record(x, h, file))}
              >
                <b>{SAID[h]}</b>
                <small>{returns(x.key, h)}</small>
              </button>
            ))}
          <button type="button" class="answer" onClick={() => go(() => run(solvedBefore(world.value, x, t)))}>
            <b>I solved it before</b>
            <small>Counts, and doesn't return</small>
          </button>
          <button type="button" class="answer" onClick={() => go(() => run(skipProblem(world.value, x, t)))}>
            <b>Leave it out</b>
            <small>Never offered again</small>
          </button>
        </div>
      </div>
      {typeof p?.pv === 'string' && m !== 'new' && (
        <Btn onClick={() => go(() => unmark(x.key))}>
          Take the last mark back
          {was?.st && was.d
            ? `, to ${SAID[was.st === 'solo' ? 'alone' : (was.st as Mark)].toLowerCase()}, ${near(was.d, t)}`
            : ''}
        </Btn>
      )}
      {m !== 'new' && (
        <>
          <Btn kind="bare" onClick={() => go(() => forget(x))}>
            Not started: remove this mark
          </Btn>
          <p class="soft small">Removes the mark, and any minutes in the Log that no clock ran for.</p>
        </>
      )}
      {(m === 'help' || m === 'no' || m === 'team') && <WrongAdd x={x} />}
    </div>
  );
}
/** The line about what went wrong, once there is one; before that only a button, and the box comes when it is tapped. */
export function WrongAdd({ x }: { x: { key: string; n: string } }) {
  const [open, set] = useState(false),
    last = wrongLine(parts.value, x.key, world.value.probs.get(x.key)?.d || today.value);
  if (last) return <p class="kept">In your notebook: {last.n}</p>;
  return open ? (
    <WrongLine x={x} focus />
  ) : (
    <button
      type="button"
      class="word-btn add-line"
      aria-label={`Add a line on what went wrong in ${x.n}`}
      onClick={() => set(true)}
    >
      Add a line on what went wrong
    </button>
  );
}
/** One line on what went wrong. It asks for nothing else: similar lines find each other by themselves. */
export function WrongLine({
  x,
  onDone,
  hint = 'What went wrong? One line',
  focus,
}: {
  x?: { key: string; n: string };
  onDone?: () => void;
  hint?: string;
  focus?: boolean;
}) {
  const [text, set] = useState(''),
    box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) box.current?.focus();
  }, []);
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
        ref={box}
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
