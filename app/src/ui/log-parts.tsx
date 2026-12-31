// Pages of the book on Today that read from the record: fill in, doubts, inbox, only you, what changed, and POC.
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { changes } from '../data/changes';
import { parts, run, tracks } from '../data/parts';
import { minute, plan } from '../data/plan';
import { buckets, change, newId, today, world } from '../data/store';
import { addDays, clock, gap, isDate, long, near } from '../model/dates';
import { todaysCall, weekSummary, type Call } from '../model/parts/call';
import { mileViews } from '../model/parts/roadmap';
import {
  addDoubt,
  addThought,
  addYours,
  doubts as doubtsOf,
  drop,
  onlyYou,
  reopenDoubt,
  settleDoubt,
  sortThought,
  yoursDone,
  type DoubtLine,
  type YoursLine,
} from '../model/parts/small';
import type { Thought } from '../model/parts/types';
import type { Row } from '../model/planner';
import { Big, Dates, Dot, Marks, Pieces, Ring, Small } from './dials';
import { openExam, openTask } from './forms';
import { Btn, Chips, copy, Field, say, subName, val } from './kit';
import { cap, cut, FillList, gaps, reports, HowLong, inkOf, Line, many, None, WhichSubject } from './log-bits';
import { ChangedList, WHO } from './log-changed';
import { openAI, openDoubtsAI } from './menu/ai';
import { Text } from './text';
import type { Part } from './parts';
import { openRow } from './today';
import { openDay } from './weekday';

const Jot = ({ ask, hint, keep }: { ask: string; hint: string; keep: (n: string) => void }) => {
  const [n, set] = useState('');
  return (
    <form class="note-form" onSubmit={(e) => {
      e.preventDefault();
      if (!n.trim()) return say('Write it first.');
      keep(n);
      set('');
    }}>
      <input class="in" aria-label={ask} placeholder={hint} maxLength={280} value={n} onInput={(e) => set(val(e))} />
      <Btn type="submit" tight>Keep</Btn>
    </form>
  );
}; // prettier-ignore

// ── fill in the last two days ────────────────────────────────────────────
/** One piece for each thing that was planned on the two days: answered, or waiting. */
const planned = () => {
  const t = today.value,
    wait = new Set(gaps().map((g) => g.d + g.key));
  return [addDays(t, -2), addDays(t, -1)].flatMap((d) => (world.value.days.get(d)?.pl || []).map((x) => ({ f: 1, c: wait.has(d + x.slice(0, x.indexOf('|'))) ? 'var(--sun)' : 'var(--ok)' })));
}; // prettier-ignore
export const fill: Part = {
  id: 'fill', g: 3, n: 'Fill in the last two days',
  what: 'Work you did and forgot to record. One tap adds it to its own day, and it counts in full.',
  line: () => { const n = gaps().length + reports().length; return n ? `${many(n, 'thing')} without an answer` : 'Nothing is missing'; },
  key: () => (planned().length ? 'One piece for each thing planned on the last two days. Gold waits for your answer, green has one. Yes and no are both fine.' : 'After your first planned day, each thing that was planned stands here as one piece.'),
  small: () => <Small><Pieces l={planned()} /></Small>,
  big: () => { const n = gaps().length + reports().length; return <Big label="The last two days" a={n ? String(n) : 'Clear'} b={n ? (n === 1 ? 'waits for an answer' : 'wait for an answer') : 'nothing is missing'}><Pieces big l={planned()} /></Big>; },
  body: () => <FillList />,
}; // prettier-ignore

// ── doubts ───────────────────────────────────────────────────────────────
const waiting = () => doubtsOf(world.value, parts.value, today.value);
/** Beads with the days each has waited; the oldest first, from the top. */
const doubtDial = (big?: boolean) => {
  const l = waiting().open,
    cutAt = big ? 10 : 4,
    show = l.slice(0, cutAt),
    r = big ? 41 : 40;
  return (
    <>
      <Ring r={r} w={big ? 3 : 7} />
      {show.map((x, i) => <Dot key={x.id} a={(i * 360) / Math.max(big ? 6 : 3, show.length)} r={r} s={big ? 6.8 : 12} c={x.s ? inkOf(x.s) : 'var(--plum)'}>{big ? x.wait : null}</Dot>)}
    </>
  );
}; // prettier-ignore
export const doubts: Part = {
  id: 'doubts', g: 3, n: 'Doubts',
  what: 'Park a doubt and keep working. Then settle them in one sitting, ask someone, or let your own AI answer. Your answer stays with it.',
  line: () => { const x = waiting(), old = x.open.filter((y) => y.wait >= 7).length; return x.open.length ? (old ? `${many(old, 'waits', 'wait')} a week or more` : `${many(x.open.length, 'doubt')} to settle`) : x.settled.length ? `${many(x.settled.length, 'doubt')} settled` : 'None waiting'; },
  key: () => (waiting().open.length ? 'One dot for each doubt, in the colour of its subject. The number is how many days it has waited, the oldest first.' : 'Each doubt becomes a dot, in the colour of its subject, with the days it has waited.'),
  small: () => <Small>{doubtDial()}</Small>,
  big: () => { const n = waiting().open.length; return <Big label="Doubts that wait" a={n ? String(n) : 'None'} b={n === 1 ? 'waits' : n ? 'wait' : 'waiting'}>{doubtDial(true)}</Big>; },
  body: () => <DoubtsPage />,
}; // prettier-ignore
/** What the AI said, marked as its words. */
const Answer = ({ x, open }: { x: DoubtLine; open?: boolean }) => (
  <details class="ai-said" open={open}>
    <summary>Your AI’s answer</summary>
    <Text t={x.h!} />
    {!x.ad && <p class="soft small">It can be wrong. Settle the doubt once you can say it in your own words.</p>}
    {!x.ad && <Btn tight kind="bare" onClick={() => openDoubtsAI([x])}>Ask again</Btn>}
  </details>
); // prettier-ignore
function DoubtOpen({ x }: { x: DoubtLine }) {
  const [open, setOpen] = useState(false),
    [a, setA] = useState(x.a || ''),
    top = world.value.tops.find((t) => t.id === x.ref)?.n;
  return (
    <Line
      c={inkOf(x.s)}
      tag={x.subject || undefined}
      n={x.n}
      s={[x.wait ? `Waiting ${many(x.wait, 'day')}` : 'Since today', top && `came up in ${top}`].filter(Boolean).join(', ')}
      act={!open && (
        <>
          {!x.h && <Btn tight kind="bare" label={`Ask my AI: ${x.n}`} onClick={() => openDoubtsAI([x])}>Ask my AI</Btn>}
          <Btn tight label={`Settle: ${x.n}`} onClick={() => setOpen(true)}>Settle</Btn>
        </>
      )}
    >
      {x.h && <Answer x={x} open />}
      {open && (
        <form class="lg-form" onSubmit={(e) => (e.preventDefault(), run(settleDoubt(x, a, today.value)))}>
          <Field label="What is the answer?" hint="In your own words. It stays here to read again, or leave it empty.">
            <textarea class="in" rows={2} maxLength={400} value={a} onInput={(e) => setA(val(e))} />
          </Field>
          <div class="row">
            <Btn tight type="submit">Settled</Btn>
            <Btn tight kind="bare" onClick={() => setOpen(false)}>Not yet</Btn>
            <Btn tight kind="bare" onClick={() => run(drop(x))}>Remove</Btn>
          </div>
        </form>
      )}
    </Line>
  );
} // prettier-ignore
function DoubtsPage() {
  const w = world.value,
    t = today.value,
    [only, setOnly] = useState<string | null>(null),
    [n, setN] = useState(4),
    all = doubtsOf(w, parts.value, t),
    with_ = w.subs.filter((s) => parts.value.doubts.some((x) => x.s === s.id)),
    s = with_.some((x) => x.id === only) ? only : null,
    x = s ? doubtsOf(w, parts.value, t, s) : all;
  return (
    <>
      <Jot ask="What is unclear?" hint={s ? `What is unclear in ${with_.find((y) => y.id === s)!.sh || subName(s)}?` : 'What is unclear?'} keep={(v) => run(addDoubt(newId('d'), v, t, s))} />
      {(with_.length > 1 || (with_.length === 1 && all.open.some((y) => !y.s))) && (
        <Chips label="Subject" options={[['', 'All'], ...with_.map((y): [string, string] => [y.id, y.sh?.length > 1 ? y.sh : y.n])]} value={s || ''} onPick={(v) => setOnly(v || null)} />
      )}
      <ul class="lg-lines">{x.open.map((y) => <DoubtOpen key={y.id} x={y} />)}</ul>
      {!x.open.length && <None>{x.settled.length ? 'All settled.' : 'While you work, write what is unclear beside the clock. It waits here.'}</None>}
      {x.open.length > 1 && (
        <div class="row">
          {x.open.some((y) => !y.h) && <Btn tight onClick={() => openDoubtsAI(x.open.filter((y) => !y.h).slice(0, 12))}>Ask my AI about all of them</Btn>}
          <Btn tight onClick={async () => say((await copy(`My open doubts\n${x.open.map((y, i) => `${i + 1}. ${y.n}${y.subject ? ` (${y.subject})` : ''}`).join('\n')}`)) ? 'Copied. Send them to a friend or a teacher' : 'Copying didn’t work here')}>Copy them to ask someone</Btn>
        </div>
      )}
      {x.settled.length > 0 && (
        <>
          <h3 class="lg-sub">Settled</h3>
          <ul class="lg-lines">
            {x.settled.slice(0, n).map((y) => (
              <Line key={y.id} c={inkOf(y.s)} tag={y.subject || undefined} n={y.n} s={y.a || `Settled ${/^\D/.test(near(y.ad!, t)) && gap(y.ad!, t) > 1 ? 'on ' : ''}${near(y.ad!, t)}`} act={<Btn tight kind="bare" label={`Open again: ${y.n}`} onClick={() => run(reopenDoubt(y))}>Open again</Btn>}>{y.h && <Answer x={y} />}</Line>
            ))}
          </ul>
          {x.settled.length > n && <Btn tight kind="bare" onClick={() => setN(n + 20)}>Show older answers</Btn>}
        </>
      )}
    </>
  );
} // prettier-ignore

// ── inbox ────────────────────────────────────────────────────────────────
const thoughts = () => parts.value.thoughts.filter((x) => !x.rep);
export const inbox: Part = {
  id: 'inbox', g: 3, n: 'Inbox',
  what: 'A thought that would pull you away. Leave it here and go back to the task. Sort it later: a task, a doubt, something only you can do, or let it go.',
  line: () => { const n = thoughts().length; return n ? `${many(n, 'thought')} to sort` : 'Drop a thought, sort it later'; },
  key: () => 'One mark for each thought that waits to be sorted.',
  small: () => <Small><Marks n={thoughts().length} c="var(--teal)" mark="+" /></Small>,
  big: () => { const n = thoughts().length; return <Big label="Thoughts that wait" a={n ? String(n) : 'Empty'} b={n ? 'to sort' : 'nothing to sort'}><Marks big n={n} c="var(--teal)" mark="+" /></Big>; },
  body: () => (
    <>
      <Jot ask="What is on your mind?" hint="What is on your mind?" keep={(v) => run(addThought(newId('h'), v, today.value))} />
      <ul class="lg-lines">{thoughts().map((x) => <ThoughtLine key={x.id} x={x} />)}</ul>
      {!thoughts().length && <None>Nothing waits. When an idea comes while you work, write it above and go on.</None>}
    </>
  ),
}; // prettier-ignore
function ThoughtLine({ x }: { x: Thought }) {
  const [as, setAs] = useState<'task' | 'doubt' | 'you' | null>(null),
    [m, setM] = useState(30),
    [due, setDue] = useState(''),
    [s, setS] = useState<string | null>(null),
    t = today.value;
  return (
    <Line n={x.n} s={`From ${near(x.d, t)}`} act={<Btn tight kind="bare" label={`Let go: ${x.n}`} onClick={() => run(drop(x))}>Let it go</Btn>}>
      <Chips label={`What becomes of it: ${x.n}`} options={[['task', 'A task'], ['doubt', 'A doubt'], ['you', 'Only I can do it']]} value={as} onPick={(v) => setAs(v === as ? null : v)} />
      {as && (
        <form class="lg-form" onSubmit={(e) => (e.preventDefault(), run(sortThought(x, as, { m, due: isDate(due) ? due : null, s })))}>
          {as === 'task' && <div class="field"><span>How long</span><HowLong value={m} onPick={setM} l={[15, 30, 45, 90]} /></div>}
          {as !== 'you' && world.value.subs.length > 0 && <div class="field"><span>For which subject, if any</span><WhichSubject value={s} onPick={setS} /></div>}
          {as !== 'doubt' && <Field label="By when, if it has a day"><input class="in day-in" type="date" min={t} value={due} onChange={(e) => setDue(val(e))} /></Field>}
          <div class="row"><Btn tight type="submit">{as === 'task' ? 'Put it in the plan' : as === 'doubt' ? 'Park it as a doubt' : 'Keep it for me'}</Btn></div>
        </form>
      )}
    </Line>
  );
} // prettier-ignore

// ── only you can do ──────────────────────────────────────────────────────
const mine = () => onlyYou(parts.value, today.value);
const INK = ['var(--act)', 'var(--sky)', 'var(--plum)', 'var(--teal)', 'var(--ok)', 'var(--late)'];
const youDial = (big?: boolean) => {
  const dated = mine().filter((x) => x.left != null);
  return dated.length ? <Dates big={big} l={dated.map((x, i) => ({ n: Math.max(0, x.left!), c: INK[i % INK.length] }))} /> : <Marks big={big} n={mine().length} c="var(--act)" mark="!" />;
}; // prettier-ignore
export const you: Part = {
  id: 'you', g: 3, n: 'Only you can do',
  what: 'Small things no planner can do for you: pay a fee, ask a teacher, sign a form. With a day, and a word on why.',
  line: () => { const l = mine(), x = l[0]; return !x ? 'Fees, forms, a word with a teacher' : x.left != null && x.left < 0 ? 'One asks: is it done?' : x.left != null ? `${cut(x.n, 20)}, ${x.left ? near(x.by!, today.value) : 'today'}` : many(l.length, 'thing'); },
  key: () => (mine().some((x) => x.left != null) ? 'The bar is the next 30 days, today at its left end. The number in a dot is the days left, and 0 is a day that is here or has passed.' : 'One mark for each thing that waits for you. With a day it becomes a dot that shows the days left.'),
  small: () => <Small>{youDial()}</Small>,
  big: () => { const n = mine().length; return <Big label="Only you can do" a={n ? String(n) : 'None'} b={n === 1 ? 'waits for you' : n ? 'wait for you' : 'waiting'}>{youDial(true)}</Big>; },
  body: () => <YouPage />,
}; // prettier-ignore
function YoursOpen({ x, c }: { x: YoursLine; c: string }) {
  const [move, setMove] = useState(false),
    t = today.value,
    late = x.left != null && x.left < 0,
    done = <Btn tight label={`Done: ${x.n}`} onClick={() => run(yoursDone(x, t))}>{late ? 'Yes' : 'Done'}</Btn>;
  return (
    <Line
      c={c}
      dial={<span class="bead">{x.left == null ? '!' : Math.max(0, x.left)}</span>}
      n={x.n}
      s={[late ? `${x.say}. Is it done?` : x.say || 'Any day', x.why].filter(Boolean).join(late ? ' ' : '. ')}
      act={<>{done}<Btn tight kind="bare" label={`${late ? 'Not yet' : 'Change'}: ${x.n}`} onClick={() => setMove(!move)}>{late ? 'No' : 'Change'}</Btn></>}
    >
      {move && <YoursForm x={x} done={() => setMove(false)} />}
    </Line>
  );
} // prettier-ignore
function YoursForm({ x, done }: { x?: YoursLine; done?: () => void }) {
  const [n, setN] = useState(x?.n || ''),
    [by, setBy] = useState(x && x.left != null && x.left >= 0 ? x.by! : ''),
    [why, setWhy] = useState(x?.why || '');
  return (
    <form class="lg-form" onSubmit={(e) => {
      e.preventDefault();
      if (!n.trim()) return say('Write what has to be done.');
      const a = addYours(x?.id || newId('y'), n, by || null, why);
      run(x ? { ...a, say: `Changed ${n.trim()}` } : a);
      if (!x) (setN(''), setBy(''), setWhy(''));
      done?.();
    }}>
      <Field label="What has to be done by you?"><input class="in" value={n} maxLength={140} placeholder="Pay the exam fee, ask for the marks" onInput={(e) => setN(val(e))} /></Field>
      <div class="two">
        <Field label="By when, if it has a day"><input class="in" type="date" min={today.value} value={by} onChange={(e) => setBy(val(e))} /></Field>
        <Field label="Why, in a few words"><input class="in" value={why} maxLength={200} placeholder="Late fee from the 10th" onInput={(e) => setWhy(val(e))} /></Field>
      </div>
      <div class="row">
        <Btn tight type="submit">{x ? 'Save' : 'Keep it'}</Btn>
        {done && <Btn tight kind="bare" onClick={done}>Close</Btn>}
        {x && <Btn tight kind="bare" onClick={() => run(drop(x))}>Remove</Btn>}
      </div>
    </form>
  );
} // prettier-ignore
function YouPage() {
  const l = mine(),
    t = today.value,
    [add, setAdd] = useState(false),
    past = parts.value.yours.filter((x) => x.dd && gap(x.dd, t) <= 14).sort((a, b) => b.dd!.localeCompare(a.dd!)).slice(0, 5);
  let i = -1;
  return (
    <>
      <ul class="lg-lines">{l.map((x) => <YoursOpen key={x.id} x={x} c={x.left == null ? 'var(--act)' : INK[++i % INK.length]} />)}</ul>
      {!l.length && <None>Nothing waits for you. Things that need your own hand or signature belong here, so that they don’t sit in your head.</None>}
      {add || !l.length ? <YoursForm done={l.length ? () => setAdd(false) : undefined} /> : <div class="row"><Btn tight onClick={() => setAdd(true)}>Add something</Btn></div>}
      {past.length > 0 && (
        <>
          <h3 class="lg-sub">Done lately</h3>
          <ul class="lg-lines">{past.map((x) => <Line key={x.id} n={x.n} s={cap(near(x.dd!, t))} act={<Btn tight kind="bare" label={`Open again: ${x.n}`} onClick={() => run(yoursDone(x, t, false))}>Open again</Btn>} />)}</ul>
        </>
      )}
    </>
  );
} // prettier-ignore

// ── what changed ─────────────────────────────────────────────────────────
const beads = (big?: boolean) => {
  const l = changes.value.slice(0, big ? 16 : 7);
  return <><Ring r={big ? 42 : 41} w={big ? 3 : 7} />{l.map((x, i) => <Dot key={x.id} a={(i * 360) / Math.max(big ? 10 : 6, l.length)} r={big ? 42 : 41} s={big ? 4.5 : 7.5} c={WHO[x.who][1]} hollow={x.undone} />)}</>;
}; // prettier-ignore
export const changed: Part = {
  id: 'changed', g: 1, n: 'What changed',
  what: 'What moved by itself, what you changed, and what your AI did. Each stands with who did it, and can be taken back exactly.',
  line: () => { const l = changes.value, n = l.filter((x) => x.fresh && x.who !== 'you').length; return n ? `${many(n, 'change')} you haven’t seen` : l.length ? `Last: ${cut(l[0].n, 26)}` : 'Nothing yet'; },
  key: () => 'One dot for each change, the newest first. Violet moved by itself, blue was you, gold your AI, teal another device. A hollow one was taken back.',
  small: () => <Small>{beads()}</Small>,
  big: () => { const n = changes.value.length; return <Big label="What changed" a={n ? String(n) : 'None'} b={n === 1 ? 'change' : n ? 'changes' : 'so far'}>{beads(true)}</Big>; },
  body: () => <ChangedList first={8} />,
}; // prettier-ignore

// ── POC, your planner ────────────────────────────────────────────────────
const work = () => plan.value.days[0].rows.filter((r) => r.type === 'session');
const open = () => work().filter((r) => !r.done);
const pieces = () =>
  work().map((r) => ({ f: r.done ? 1 : r.running ? 0.5 : 0, c: r.done ? 'var(--ok)' : 'var(--sun)' }));
const call = () => todaysCall(world.value, plan.value);
const msg = () => Object.values(buckets.value.setup || {}).find((x) => x.id === 'msg' && x.k === 'msg' && !x.del);
/** What the call rests on, so that one tap leads there. */
function opens(c: Call): [string, () => void] | null {
  const w = world.value,
    e = w.dated.find((x) => x.id === c.ref),
    t = w.tasks.find((x) => x.id === c.ref),
    r = open().find((x) => x.key === c.ref);
  if (r) return ['Open it', () => openRow(r)];
  if (e) return [c.about === 'late' ? 'See what doesn’t fit' : 'Open the exam', () => openExam(e)];
  if (t) return ['Open the task', () => openTask(t)];
  if (c.about === 'start') return ['Go to Subjects', () => (location.hash = '#subjects')];
  return ['Change today', () => openDay(today.value)];
}
const RowLine = ({ r, i }: { r: Row; i: number }) => (
  <Line c={inkOf(r.s)} dial={<span class="bead">{i + 1}</span>} n={r.n} s={`${clock(r.a)}, ${long(r.b - r.a)}${!i && r.why ? `. ${r.why}` : ""}`} act={<Btn tight label={`Open ${r.n}`} onClick={() => openRow(r)}>Open</Btn>} />
); // prettier-ignore
const allOpen = signal(false);
function PocPage(): JSX.Element {
  const w = world.value,
    t = today.value,
    c = call(),
    go = opens(c),
    m = msg(),
    l = open(),
    week = weekSummary(w, parts.value, plan.value, mileViews(w, parts.value, tracks.value, t), t);
  return (
    <>
      <div class="call">
        <p class="serif">{c.say}</p>
        <small>Worked out from your plan at {clock(minute.value)}</small>
        {go && <Btn tight onClick={go[1]}>{go[0]}</Btn>}
      </div>
      {m && (
        <ul class="lg-lines">
          <Line c="var(--act)" tag="Your AI" n={String(m.n)} s={m.d === t ? 'Written today' : `Written ${near(String(m.d), t) === 'yesterday' ? 'yesterday' : `on ${near(String(m.d), t)}`}. It may be out of date`} act={<Btn tight kind="bare" label="Clear the message of your AI" onClick={() => change([{ b: 'setup', id: 'msg', f: { del: 1 } }], 'Message cleared')}>Clear</Btn>} />
        </ul>
      )}
      {l.length > 0 && <h3 class="lg-sub">Today, in order</h3>}
      <ul class="lg-lines">{l.slice(0, allOpen.value ? 20 : 3).map((r, i) => <RowLine key={r.key} r={r} i={i} />)}</ul>
      {l.length > 3 && <Btn tight kind="bare" onClick={() => (allOpen.value = !allOpen.value)}>{allOpen.value ? 'Show fewer' : `Show all ${l.length}`}</Btn>}
      {week.length > 0 && (
        <>
          <h3 class="lg-sub">The week in short</h3>
          <div class="week-short">{week.map((x) => <p key={x}>{x}</p>)}</div>
        </>
      )}
      <div class="row day-foot"><Btn tight onClick={openAI}>Let your AI plan with you</Btn></div>
    </>
  );
} // prettier-ignore
export const poc: Part = {
  id: 'poc', g: 1, n: 'POC, your planner',
  what: 'POC means point of contact: the one who knows your whole plan. Each day it says the one thing that matters most. It works by fixed rules, and your own AI can speak here too.',
  line: () => { const c = call(), r = open()[0]; return c.about === 'exam' ? 'Exam day. Keep it light' : c.about === 'off' ? 'A day off' : c.about === 'start' ? 'Add your first subject' : r ? `Your planner: first, ${cut(r.n, 18)}` : 'Nothing more for today'; },
  key: () => (work().length ? 'One piece for each thing it planned today. A full green piece is finished.' : 'When something is planned for today, each thing is one piece.'),
  small: () => <Small><Pieces l={pieces()} /><Dot a={0} r={0} s={9} c="var(--sun)" /></Small>,
  big: () => { const n = open().length; return <Big label="Today's planned work" a={n ? String(n) : work().length ? 'Done' : 'Free'} b={n ? (n === 1 ? 'thing left' : 'things left') : 'for today'}><Pieces big l={pieces()} /></Big>; },
  body: () => <PocPage />,
}; // prettier-ignore
