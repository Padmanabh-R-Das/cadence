// Small pieces the Log and its pages on Today share: a line with its own dial, how long, which subject, and filling in.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { parts, run } from '../data/parts';
import { minute } from '../data/plan';
import { newId, today, world } from '../data/store';
import { addDays, dayName, long, near, shortDate } from '../model/dates';
import type { How } from '../model/parts/practice';
import { addPast, drop, fillIn, fillSolved, itWas, meant, notDone, toFillIn, type Gap } from '../model/parts/small';
import { Arc, Ring, Small } from './dials';
import { Btn, Chips, Field, say, val } from './kit';
import './log.css';

export const many = (n: number, one: string, more = one + 's') => `${n}\u00a0${n === 1 ? one : more}`;
export const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
export const cut = (x: string, n: number) => (x.length > n ? x.slice(0, n - 1).trimEnd() + '…' : x);
/** The hour of a moment in ms, or its day when it was before today. */
export const moment = (ms: number) => {
  const d = new Date(ms),
    m = d.getHours() * 60 + d.getMinutes(),
    ago = (Date.now() - ms) / 6e4;
  void minute.value;
  if (ago < 2) return 'Just now';
  if (ago < 60) return `${Math.round(ago)}\u00a0min ago`;
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    h = Math.floor(m / 60),
    at = `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}\u00a0${h < 12 ? 'AM' : 'PM'}`;
  return day === today.value ? `Today, ${at}` : `${cap(near(day, today.value))}, ${at}`;
};
export const inkOf = (s?: string | null) => {
  const x = world.value.subs.find((y) => y.id === s);
  return x ? `var(--s${(x.c || 0) % 8})` : 'var(--teal)';
};

/** One line: its dial, what it is, and what can be done with it. What opens under it takes the whole width. */
export const Line = ({ dial, n, s, act, tag, c, children }: { dial?: ComponentChildren; n: ComponentChildren; s?: ComponentChildren; act?: ComponentChildren; tag?: string; c?: string; children?: ComponentChildren }) => (
  <li class={`lg-line ${dial ? '' : 'flat'}`} style={c ? { '--c': c } : undefined}>
    {dial}
    <span class="t">
      {tag && <em>{tag}</em>}
      <b>{n}</b>
      {s && <small>{s}</small>}
    </span>
    {act && <span class="acts">{act}</span>}
    {children && <div class="under-line">{children}</div>}
  </li>
); // prettier-ignore
export const None = ({ children }: { children: ComponentChildren }) => <p class="none">{children}</p>;

/** Minutes as a part of one hour, and the part of them that was shown. */
export const MinDial = ({
  m,
  shown = 0,
  c = 'var(--sun)',
  most = 60,
}: {
  m: number;
  shown?: number;
  c?: string;
  most?: number;
}) => {
  const turn = Math.min(1, m / Math.max(most, 1)) * 360;
  return (
    <Small>
      <Ring />
      {m > 0 && <Arc a={0} b={turn} c={c} />}
      {shown > 0 && <Arc a={turn - (turn * Math.min(shown, m)) / m} b={turn} c="var(--ok)" />}
    </Small>
  );
};
const LONG = [15, 30, 45, 60, 90, 120];
export const HowLong = ({ value, onPick, l = LONG }: { value: number; onPick: (m: number) => void; l?: number[] }) => (
  <Chips label="How long" options={[...new Set([...l, value])].sort((a, b) => a - b).map((m): [number, string] => [m, long(m)])} value={value} onPick={onPick} />
); // prettier-ignore
export const WhichSubject = ({ value, onPick }: { value: string | null; onPick: (s: string | null) => void }) => {
  const l = world.value.subs.filter((s) => !s.off || s.id === value);
  return l.length ? (
    <Chips label="Subject" options={l.map((s): [string, string] => [s.id, s.sh?.length > 1 ? s.sh : s.n])} value={value} onPick={(v) => onPick(v === value ? null : v)} />
  ) : null;
}; // prettier-ignore

// ── what was planned on the last two days and has no answer yet ──────────
const HOW: [How, string][] = [
  ['alone', 'Solved alone'],
  ['help', 'Solved with help'],
  ['no', 'Tried, not solved'],
];
function GapLine({ g }: { g: Gap }) {
  const code = g.kind === 'code' || g.kind === 'again',
    // for a problem no time is counted unless the student says how long it was
    [m, setM] = useState(code ? 0 : g.m),
    [open, setOpen] = useState(false),
    w = world.value,
    t = today.value;
  return (
    <Line
      dial={<MinDial m={m} />}
      n={g.n}
      s={
        <button type="button" class="in-text" aria-expanded={open} onClick={() => setOpen(!open)}>
          {m ? `${long(m)}. ${open ? 'Close' : 'Change'}` : open ? 'Close' : 'Add the time, if you know it'}
        </button>
      }
      act={
        <>
          {code ? (
            HOW.map(([h, n]) => (
              <Btn tight key={h} label={`${g.n}: ${n}`} onClick={() => run(fillSolved(w, g, m, h, t))}>
                {n}
              </Btn>
            ))
          ) : (
            <Btn tight label={`I did it: ${g.n}`} onClick={() => run(fillIn(w, g, m, t))}>
              I did it
            </Btn>
          )}
          <Btn tight kind="bare" label={`Not done: ${g.n}`} onClick={() => run(notDone(g))}>
            No
          </Btn>
        </>
      }
    >
      {open && <HowLong value={m} onPick={(x) => (setM(x), setOpen(false))} />}
    </Line>
  );
}
export const gaps = (d?: string) => toFillIn(world.value, today.value).filter((g) => !d || g.d === d);
export const GapLines = ({ l }: { l: Gap[] }) => (
  <ul class="lg-lines">
    {l.map((g) => (
      <GapLine key={g.d + g.key} g={g} />
    ))}
  </ul>
);

/** Work that was never planned, on any day before today. With a day it stays on that day. */
export function PastWork({ d, done }: { d?: string; done?: () => void }) {
  const t = today.value,
    y = addDays(t, -1),
    [n, setN] = useState(''),
    [m, setM] = useState(45),
    [s, setS] = useState<string | null>(null),
    [on, setOn] = useState(d || y),
    known = [y, addDays(t, -2)];
  return (
    <form
      class="lg-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!n.trim()) return say('Write what you did first.');
        if (!run(addPast(on, n, m, s, newId(), t))) return say('Choose a day before today.');
        setN('');
        done?.();
      }}
    >
      <Field label={d ? `What did you do ${d === y ? 'yesterday' : `on ${shortDate(d)}`}?` : 'What did you do?'}>
        <input class="in" value={n} maxLength={140} placeholder="Two old papers, a lab record, a lecture" onInput={(e) => setN(val(e))} />
      </Field>
      {!d && (
        <div class="field">
          <span>When</span>
          <div class="row">
            <Chips label="Day" options={known.map((x): [string, string] => [x, x === y ? 'Yesterday' : dayName(x)])} value={on} onPick={setOn} />
            <input class="in day-in" type="date" aria-label="Another day" max={y} value={on} onChange={(e) => val(e) && setOn(val(e))} />
          </div>
        </div>
      )}
      <div class="field">
        <span>How long</span>
        <HowLong value={m} onPick={setM} />
      </div>
      {world.value.subs.length > 0 && (
        <div class="field">
          <span>For which subject, if any</span>
          <WhichSubject value={s} onPick={setS} />
        </div>
      )}
      <div class="row">
        <Btn tight type="submit">Add it</Btn>
        {done && <Btn tight kind="bare" onClick={done}>Not now</Btn>}
      </div>
    </form>
  );
} // prettier-ignore

export const reports = () => parts.value.thoughts.filter((x) => x.rep);
/** Something the AI reported as done that matched no task: the student says which one it was. */
const Reports = () => (
  <>
    {reports().map((x) => (
      <section class="lg-form" key={x.id} aria-label="Reported, which task was it?">
        <p><b>{x.n}</b><br /><span class="soft">Your AI reported this as done {near(x.d, today.value) === 'today' ? 'today' : `on ${shortDate(x.d)}`}. Which task was it?</span></p>
        <div class="chips">
          {meant(world.value, x.n).map((t) => <button type="button" class="chip" key={t.id} onClick={() => run(itWas(x, t))}>{t.n}</button>)}
          <Btn tight kind="bare" onClick={() => run(drop(x))}>None of these</Btn>
        </div>
      </section>
    ))}
  </>
); // prettier-ignore
/** Both days with their open lines, and a place for what was never planned. */
export function FillList() {
  const [more, setMore] = useState(false),
    l = gaps(),
    t = today.value,
    days = [...new Set(l.map((g) => g.d))];
  return (
    <>
      <Reports />
      {days.map((d) => (
        <section class="lg-day" key={d}>
          <h3>{d === addDays(t, -1) ? `Yesterday, ${dayName(d)}` : dayName(d)}</h3>
          <GapLines l={l.filter((g) => g.d === d)} />
        </section>
      ))}
      {!l.length && !reports().length && (
        <None>
          Everything planned for the last two days has an answer. When you forget to record something, it waits here for two days, and one tap fills it in.
        </None>
      )}
      {more ? (
        <PastWork done={() => setMore(false)} />
      ) : (
        <div class="row">
          <Btn tight onClick={() => setMore(true)}>
            Add something else you did
          </Btn>
        </div>
      )}
    </>
  );
} // prettier-ignore
