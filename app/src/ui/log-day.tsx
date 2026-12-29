// One day, any day: what was done, how long, what was shown, the marks, the problems, and the student's own line.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { parts, run } from '../data/parts';
import { addTime } from '../data/session';
import { today, world } from '../data/store';
import { addDays, clock, isDate, long, longDate, mins, monthShort, shortDate } from '../model/dates';
import { lookUp, ownLines, writeLine } from '../model/parts/log';
import { dropPast } from '../model/parts/small';
import { Arc, Big, Dot, Ring, Small } from './dials';
import { Btn, closeSheet, Icon, openSheet, val } from './kit';
import { GapLines, gaps, inkOf, Line, many, MinDial, None, PastWork } from './log-bits';

/** The day that is looked at. Empty until the student chooses one: then it is the last day that holds something. */
export const chosen = signal('');
export const nameOf = (d: string) =>
  longDate(d) + (d.slice(0, 4) === today.value.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`);
export const DateField = ({ onPick, value, id }: { onPick: (d: string) => void; value: string; id: string }) => (
  <label class="date-one" for={id}>
    <span>Any day</span>
    <input id={id} class="in day-in" type="date" max={today.value} value={value} onChange={(e) => isDate(val(e)) && val(e) <= today.value && onPick(val(e))} />
  </label>
); // prettier-ignore

/** One line in the student's words. Kept with Enter or the button; an emptied one is taken away. */
export function OwnLine({ d, label, main }: { d: string; label: string; main?: boolean }) {
  const was = parts.value.lines.get(d)?.n || '',
    [n, set] = useState(was);
  useEffect(() => set(was), [d, was]);
  const differs = n.replace(/\s+/g, ' ').trim() !== was;
  return (
    <form class="own-line" onSubmit={(e) => {
      e.preventDefault();
      if (differs) run(writeLine(parts.value, d, n, today.value));
    }}>
      <label class="field">
        <span>{label}</span>
        <span class="line-in">
          <input class="in" value={n} maxLength={280} placeholder="What went well, or didn’t" onInput={(e) => set(val(e))} />
          {differs && <Btn tight type="submit" kind={main ? 'main' : undefined}>{n.trim() ? 'Keep' : 'Remove'}</Btn>}
        </span>
      </label>
    </form>
  );
} // prettier-ignore

const HOW: Record<string, string> = {
  alone: 'var(--ok)',
  'with help': 'var(--sun)',
  'with the team': 'var(--sky)',
  'not yet': 'var(--rim)',
};
export function DayPage({ d, onPick, field }: { d: string; onPick: (d: string) => void; field: boolean }) {
  const t = today.value,
    x = lookUp(world.value, parts.value, d, t),
    [add, setAdd] = useState(false),
    open = gaps(d),
    most = Math.max(60, ...x.items.map((y) => y.m)),
    timed = x.items.filter((y) => y.at);
  useEffect(() => setAdd(false), [d]);
  return (
    <section class="day-page" aria-label="Look up a day">
      <header class="lg-head">
        <h2>Look up a day</h2>
        <span>Tap a day above, or choose a date</span>
      </header>
      <div class="day-nav">
        <button type="button" class="icon" aria-label="The day before" onClick={() => onPick(addDays(d, -1))}><Icon n="back" size={20} /></button>
        <h3 aria-live="polite">{nameOf(d)}</h3>
        <button type="button" class="icon" aria-label="The day after" disabled={d >= t} onClick={() => onPick(addDays(d, 1))}><Icon n="on" size={20} /></button>
      </div>
      {field && <DateField id="look-date" value={d} onPick={onPick} />}
      <div class="day-top">
        <Big size={148} label={`${nameOf(d)}. ${x.say}`} a={x.minutes ? long(x.minutes) : x.is === 'exam' ? 'Exam' : x.is === 'rest' ? 'Off' : x.problems.length ? String(x.problems.length) : d === t ? 'Today' : 'Open'} b={x.minutes ? 'worked' : x.problems.length ? (x.problems.length === 1 ? 'problem' : 'problems') : undefined}>
          <Ring r={43} w={8} />
          {timed.map((y) => {
            const b = mins(y.at!) / 4;
            return <Arc key={y.key} a={b - Math.max(3, y.m / 4)} b={b} r={43} w={8} c={inkOf(y.s)} />;
          })}
        </Big>
        <div class="day-say">
          <p>
            {x.is === 'unknown' && d < t ? 'Nothing is known about this day. That isn’t a failure: add what you did, or leave it.' : x.is === 'unknown' && d === t ? 'This day has just begun. What you finish stands here.' : x.say}
          </p>
          {x.dates.length > 0 && <p><b>On that day:</b> {x.dates.join(', ')}</p>}
          <p class="soft">{timed.length ? 'The bar is that day in 24 hours.' : x.items.some((y) => !y.at && !y.open) ? 'It was filled in later, so the hours aren’t known.' : x.items.length ? 'Work you stopped counts here while it is still open.' : x.is === 'rest' || x.is === 'exam' ? 'Such days are never held against you.' : ''}</p>
        </div>
      </div>
      {open.length > 0 && (
        <>
          <h3 class="lg-sub">No answer yet</h3>
          <GapLines l={open} />
        </>
      )}
      {open.length > 0 && x.items.length + x.problems.length > 0 && <h3 class="lg-sub">What you did</h3>}
      {x.items.length + x.problems.length > 0 && (
        <ul class="lg-lines">
          {x.items.map((y) => (
            <Line
              key={y.key}
              dial={<MinDial m={y.m} shown={y.shown} most={most} />}
              n={y.n}
              s={[
                long(y.m) + (y.at ? `, until ${clock(mins(y.at))}` : y.open ? '' : ', filled in later') + (y.open ? ', stopped for now, still open' : ''),
                y.mk ? `${y.mk.replace('/', ' of ')} marks` : y.shown >= y.m && y.m ? 'all of it shown' : y.shown ? `${long(y.shown)} of it shown` : y.open ? '' : 'on your word',
              ].filter(Boolean).join(', ')}
              children={y.open && <AddTime d={d} k={y.key} />}
              act={y.key.startsWith('own:') && <button type="button" class="icon" aria-label={`Remove ${y.n}`} title="Remove" onClick={() => run(dropPast(d, y))}><Icon n="close" size={18} /></button>}
            />
          ))}
          {x.problems.map((y) => (
            <Line key={y.key} dial={<Small><Ring w={7} /><Dot a={0} r={0} s={17} c={HOW[y.how]} /></Small>} n={y.n} s={`Problem, ${y.how === 'not yet' ? 'tried, not yet solved' : `solved ${y.how}`}`} />
          ))}
        </ul>
      )}
      {d < t && <OwnLine key={'line' + d} d={d} label="One line about this day" />}
      {d < t &&
        (add ? (
          <PastWork key={'past' + d} d={d} done={() => setAdd(false)} />
        ) : (
          <div class="row day-foot">
            <Btn tight onClick={() => setAdd(true)}>Add what you did</Btn>
            {x.is === 'unknown' && x.before && <Btn tight kind="bare" onClick={() => onPick(x.before!)}>Back to {shortDate(x.before)}</Btn>}
            {x.is === 'unknown' && x.after && <Btn tight kind="bare" onClick={() => onPick(x.after!)}>On to {shortDate(x.after)}</Btn>}
          </div>
        ))}
    </section>
  );
} // prettier-ignore

/** Stopped work that went on without the clock: its minutes can be added afterwards. */
function AddTime({ d, k }: { d: string; k: string }) {
  const [on, setOn] = useState(false),
    [m, setM] = useState('');
  if (!on) return <Btn tight kind="bare" onClick={() => setOn(true)}>Worked on without the clock? Add time</Btn>;
  const n = Number(m);
  return (
    <form class="row" onSubmit={(e) => { e.preventDefault(); if (n >= 1) { addTime(d, k, n); setOn(false); setM(''); } }}>
      <input class="in" type="number" inputMode="numeric" min={1} max={600} aria-label="Minutes to add" placeholder="Minutes" value={m} onInput={(e) => setM(val(e))} style={{ maxWidth: '8em' }} />
      <Btn tight kind="main" type="submit" disabled={!(n >= 1)}>Add</Btn>
      <Btn tight kind="bare" onClick={() => setOn(false)}>Cancel</Btn>
    </form>
  );
} // prettier-ignore

// ── the small diary ──────────────────────────────────────────────────────
const DiaryLine = ({ x, onPick }: { x: { d: string; n: string; reason: boolean }; onPick: (d: string) => void }) => (
  <li>
    <button type="button" class="diary-line" onClick={() => onPick(x.d)}>
      <b>{`${Number(x.d.slice(8))}\u00a0${monthShort(x.d)}`}</b>
      <span>
        {x.n}
        {x.reason && <small>What got in the way</small>}
      </span>
    </button>
  </li>
);
export function Diary({ onPick, main, first }: { onPick: (d: string) => void; main: boolean; first: number }) {
  const t = today.value,
    all = ownLines(world.value, parts.value),
    l = all.filter((x) => x.d !== t).slice(0, first);
  return (
    <section aria-label="In your own words">
      <header class="lg-head">
        <h2>In your own words</h2>
        <span>{all.length ? many(all.length, 'line') : 'Seen only by you'}</span>
      </header>
      {l.length ? (
        <ul class="diary">{l.map((x) => <DiaryLine key={x.d} x={x} onPick={onPick} />)}</ul>
      ) : (
        <None>One line a day, as short as you like. After a month it reads like a small diary, and on a bad day it says what got in the way.</None>
      )}
      {all.length > l.length && all.length > 3 && (
        <Btn tight kind="bare" onClick={() => openSheet('All your lines', () => <AllLines onPick={(d) => (closeSheet(true), onPick(d))} />)}>All your lines</Btn>
      )}
      <OwnLine d={t} label="One line about today" main={main} />
    </section>
  );
} // prettier-ignore
const PAGE = 60;
function AllLines({ onPick }: { onPick: (d: string) => void }) {
  const [q, setQ] = useState(''),
    [n, setN] = useState(PAGE),
    all = useRef(ownLines(world.value, parts.value)).current,
    l = q.trim() ? all.filter((x) => x.n.toLowerCase().includes(q.trim().toLowerCase())) : all,
    show = l.slice(0, n);
  return (
    <div class="stack">
      {all.length > 12 && <input class="in" type="search" aria-label="Find a word" placeholder="Find a word" value={q} onInput={(e) => (setQ(val(e)), setN(PAGE))} />}
      <div>
        {show.map((x, i) => (
          <div key={x.d}>
            {x.d.slice(0, 7) !== show[i - 1]?.d.slice(0, 7) && <h3 class="lg-sub">{nameOf(x.d).replace(/^\S+ \d+\u00a0/, '').replace(/ \d+$/, '')} {x.d.slice(0, 4)}</h3>}
            <ul class="diary"><DiaryLine x={x} onPick={onPick} /></ul>
          </div>
        ))}
        {!l.length && <None>No line has that word.</None>}
      </div>
      {l.length > n && <Btn wide onClick={() => setN(n + PAGE)}>Show earlier lines</Btn>}
    </div>
  );
} // prettier-ignore
