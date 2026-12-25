// Every part of the day: its name, what it is for, its dial, and its page. All of it is read from the student's own plan.
import { signal } from '@preact/signals';
import type { ComponentChildren, JSX } from 'preact';
import { change, today, world } from '../data/store';
import { minute, plan } from '../data/plan';
import { addDays, clock, dayShort, gap, inDays, long, near, shortDate, weekday } from '../model/dates';
import { floorOf, floorWeek, whyFirst } from '../model/day';
import { readyChange, type Lock } from '../model/planner';
import { stateOf, sureOf, type Known } from '../model/show';
import type { Dated, Task } from '../model/types';
import { AddLine, openAdd, openExam, openTask } from './forms';
import { openMenu } from './menu';
import { Btn, subName } from './kit';
import { Big, Dates, DayRing, Arc, Pieces, Ring, Sieve, Small, Voice, Word, WeekRays } from './dials';
import { changed, doubts, fill, inbox, poc, you } from './log-parts';
import { code, contests } from './practice-parts';
import { results } from './roadmap-parts';
import { colourOf } from './wheel';
import { begin } from './live';
import { HourList, openRow } from './today';
import { openDay } from './weekday';

export interface Part {
  id: string;
  g: number;
  n: string;
  /** what it is for, in one or two sentences */
  what: string;
  /** one line of today's truth, beside the name */
  line: () => string;
  /** how to read the large dial */
  key: () => string;
  small: () => JSX.Element;
  big: () => JSX.Element;
  body: () => ComponentChildren;
}
export const GROUPS = ['Your day', 'Your helpers', 'How it is going', 'Waiting for you'];

const day = () => plan.value.days[0];
const work = () => day().rows.filter((r) => r.type === 'session');
const open = () => work().filter((r) => !r.done);
const mins = (l: { a: number; b: number }[]) => l.reduce((a, r) => a + r.b - r.a, 0);
const many = (n: number, one: string, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const None = ({ children }: { children: ComponentChildren }) => <p class="none">{children}</p>;
export const Fact = ({
  k,
  c,
  t,
  s,
  act,
  children,
}: {
  k: ComponentChildren;
  c?: string;
  t: ComponentChildren;
  s?: ComponentChildren;
  act?: ComponentChildren;
  children?: ComponentChildren;
}) => (
  <li style={c ? { '--c': c } : undefined}>
    <span class="k">{k}</span>
    <span class="t">
      <b>{t}</b>
      {s && <small>{s}</small>}
      {children}
    </span>
    {act}
  </li>
);

// ── your day
const ring = (big?: boolean) => (
  <DayRing
    big={big}
    now={minute.value}
    rows={day()
      .rows.filter((r) => r.a >= 0)
      .map((r) => ({ a: r.a, b: r.b, c: colourOf(r), quiet: r.type === 'busy', done: r.done }))}
  />
);
const hours: Part = {
  id: 'hours', g: 0, n: 'Hour by hour',
  what: 'Every block of today, in order. If you miss one, the rest slide forward by themselves.',
  line: () => (day().off ? 'A day off' : open().length ? `${long(mins(open()))} of study to come` : 'Nothing left today'),
  key: () => 'Midnight is at the top, noon at the bottom. Each colour is a block of today, thin lines are classes and meals. The red hand is now.',
  small: () => <Small>{ring()}</Small>,
  big: () => <Big label="Today in 24 hours" a={open().length ? long(mins(open())) : 'Done'} b={open().length ? 'still to come' : 'for today'}>{ring(true)}</Big>,
  body: () => <HourList />,
}; // prettier-ignore

const least = () => floorOf(world.value, plan.value);
const DAYS = { held: 1, free: 1, open: 0, missed: 0, ahead: 0, none: 0 };
const floorDial = (big?: boolean) => {
  const l = floorWeek(world.value, today.value);
  return (
    <>
      <Pieces big={big} l={l.map((x) => ({ f: DAYS[x.st], c: x.st === 'free' ? 'var(--rim)' : x.d === today.value ? 'var(--sun)' : 'var(--ok)' }))} />
      {big && l.map((x, i) => <Word key={x.d} a={((i + 0.5) * 360) / 7} r={34.5} s={4.6} b={x.d === today.value} c={x.d === today.value ? 'var(--act)' : 'var(--soft)'}>{dayShort(x.d)}</Word>)}
    </>
  );
}; // prettier-ignore
const floor: Part = {
  id: 'floor', g: 0, n: 'Floor',
  what: 'The least that counts. On a bad day do only this, and the day is kept.',
  line: () => { const f = least(); return f.done ? 'Kept for today' : f.row ? `${long(f.m)} keep the day` : 'Nothing is asked today'; },
  key: () => 'One piece for each day of this week. Full: the day counted. Grey is an exam or a day off, and is never held against you.',
  small: () => <Small>{floorDial()}</Small>,
  big: () => { const f = least(); return <Big label="The floor this week" a={f.done ? 'Kept' : f.row ? long(f.m) : 'Free'} b={f.done ? 'today counts' : f.row ? 'keep today' : 'today'}>{floorDial(true)}</Big>; },
  body: () => {
    const f = least(), l = floorWeek(world.value, today.value), kept = l.filter((x) => x.st === 'held').length, free = l.filter((x) => x.st === 'free').length;
    return (
      <ul class="facts">
        <Fact k={f.done ? 'Kept' : 'Today'} c={f.done ? 'var(--ok)' : 'var(--act)'} t={f.n} s={f.done ? 'The floor is done. What follows is a bonus.' : f.why} act={!f.done && f.row && <Btn tight kind="main" onClick={() => { scrollTo({ top: 0 }); begin(f.row!); }}>Start {f.m} min</Btn>} />
        <Fact k="This week" t={kept ? `${many(kept, 'day')} kept so far` : 'No day kept yet this week'} s={free ? `${many(free, 'day')} did not ask anything of you.` : undefined} />
        <Fact k="Bad day?" t="Make today light, or take it off" s="Only what is due stays. The rest finds its place in the coming days." act={<Btn tight onClick={() => openDay(today.value)}>Change today</Btn>} />
      </ul>
    );
  },
}; // prettier-ignore

interface Date1 {
  n: number;
  d: string;
  name: string;
  e: Dated | null;
  t: Task | null;
  c: string;
}
const INK = ['var(--late)', 'var(--act)', 'var(--sky)', 'var(--plum)', 'var(--teal)', 'var(--ok)'];
/** Every date ahead, nearest first: exams, contests, events and tasks with a due day. */
export function datesAhead(): Date1[] {
  const w = world.value, t = today.value;
  return [
    ...w.dated.filter((e) => e.d >= t && e.k !== 'break' && e.st !== 'skip').map((e) => ({ d: e.d, name: e.n, e, t: null as Task | null })),
    ...w.tasks.filter((x) => x.due && x.due >= t && !x.d && !x.rep).map((x) => ({ d: x.due!, name: x.n, e: null as Dated | null, t: x })),
  ]
    .sort((a, b) => a.d.localeCompare(b.d) || Number(!!b.e) - Number(!!a.e))
    .map((x, i) => ({ ...x, n: gap(t, x.d), c: INK[i % INK.length] }));
} // prettier-ignore
const dates: Part = {
  id: 'dates', g: 0, n: 'Dates',
  what: 'What is coming, and whether you will be ready. A few days before an exam, that exam gets the whole day.',
  line: () => { const x = datesAhead()[0]; return x ? `${x.name.length > 22 ? 'The nearest' : x.name} ${inDays(x.n)}` : 'No dates yet'; },
  key: () => (datesAhead().length ? 'One turn is the next 30 days, today at the top. The number in a bead is the days left, and the same bead stands beside its name.' : 'One turn is the next 30 days. Add a date and it appears here.'),
  small: () => <Small><Dates l={datesAhead()} /></Small>,
  big: () => { const x = datesAhead()[0]; return <Big label="The next thirty days" a={x ? (x.n === 0 ? 'Today' : many(x.n, 'day')) : 'Free'} b={x ? (x.n ? 'to the nearest' : 'is a date') : 'no dates yet'}><Dates big l={datesAhead()} /></Big>; },
  body: () => <DatesPage />,
}; // prettier-ignore
/** The last days before a date belong to it alone. One tap says "I am ready", and the rest of the plan comes back. */
const LockLine = ({ x }: { x: Lock }) => {
  const it = world.value.dated.find((e) => e.id === x.id) || world.value.tasks.find((t) => t.id === x.id);
  return (
    <Fact
      k={x.ready ? 'Ready' : 'Lock'}
      c={x.ready ? 'var(--ok)' : 'var(--late)'}
      t={x.n}
      s={
        x.ready
          ? 'You said you are ready, so the rest of your plan runs too.'
          : `Until ${shortDate(x.d)}, only this is planned. Ready earlier? Then the rest comes back.`
      }
      act={
        it && (
          <Btn
            tight
            onClick={() =>
              change([readyChange(it, !x.ready)], x.ready ? `${x.n} has your days again` : `Ready for ${x.n}`)
            }
          >
            {x.ready ? 'Not ready after all' : 'I am ready'}
          </Btn>
        )
      }
    />
  );
};
const longer = signal(false);
function DatesPage() {
  const l = datesAhead(), w = world.value, p = plan.value, cut = longer.value ? l : l.slice(0, 6);
  return (
    <>
      <ul class="facts">
        {p.locks.map((x) => <LockLine key={x.id} x={x} />)}
        {cut.map((x) => {
          const fit = p.fits.find((f) => f.ev.id === x.e?.id),
            tops = x.e?.k === 'exam' && x.e.s ? w.tops.filter((t) => t.s === x.e!.s).slice(0, x.e.cov || undefined) : [],
            known = tops.filter((t) => t.d).length;
          return (
            <Fact
              key={(x.e || x.t)!.id}
              k={<span class="bead">{x.n}</span>}
              c={x.c}
              t={x.name}
              s={
                <>
                  {near(x.d, p.today) === 'today' || x.n < 2 ? near(x.d, p.today).replace(/^t/, 'T') : shortDate(x.d)}
                  {tops.length ? `. ${known} of ${tops.length} topics studied` : ''}
                  {fit && !fit.fits ? <b class="late">. {many(fit.left.length, 'topic')} may not fit</b> : fit ? '. The rest fits' : ''}
                </>
              }
              act={<Btn tight onClick={() => (x.e ? openExam(x.e) : openTask(x.t!))}>Open</Btn>}
            >
              {tops.length > 0 && <span class="cells" aria-hidden="true">{tops.slice(0, 24).map((t) => <i key={t.id} class={t.d ? 'x' : ''} />)}</span>}
            </Fact>
          );
        })}
      </ul>
      {!l.length && <None>Exams, submissions, contests and events stand here with the days left. Your plan is built around them.</None>}
      <div class="row">
        <Btn tight onClick={() => openAdd({ kind: 'exam' })}>Add a date</Btn>
        {l.length > 6 && <Btn tight kind="bare" onClick={() => (longer.value = !longer.value)}>{longer.value ? 'Show fewer' : `Show all ${l.length}`}</Btn>}
      </div>
    </>
  );
} // prettier-ignore

const weekLoad = () => {
  const t = today.value, monday = addDays(t, -((weekday(t) + 6) % 7)), w = world.value;
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i), ahead = plan.value.days.find((x) => x.d === d),
      did = w.did.filter((x) => x.d === d).reduce((a, x) => a + (x.m || 0), 0),
      m = d < t ? did : ahead ? (d === t ? did + mins(open()) : mins(ahead.rows.filter((r) => r.type === 'session'))) : 0;
    return { d, m, n: dayShort(d), now: d === t, off: !!w.days.get(d)?.off, c: d === t ? 'var(--sun)' : d < t ? 'var(--ok)' : 'var(--sky)', rows: ahead?.rows || [] };
  });
}; // prettier-ignore
const week: Part = {
  id: 'week', g: 0, n: 'This week',
  what: 'What each day holds. Move a task to another day, and both days are planned again.',
  line: () => { const l = weekLoad(), left = l.filter((x) => x.d >= today.value).reduce((a, x) => a + x.m, 0); return left ? `${long(left)} planned until Sunday` : 'Nothing planned until Sunday'; },
  key: () => 'Each ray is a day, as long as the hours it holds. Green was done, gold is today, blue is planned.',
  small: () => <Small><WeekRays l={weekLoad()} /></Small>,
  big: () => { const x = weekLoad().find((y) => y.now)!; return <Big label="The hours of this week" a={x.m ? long(x.m) : 'Free'} b="today"><WeekRays big l={weekLoad()} /></Big>; },
  body: () => (
    <>
      <ul class="facts">
        {weekLoad().filter((x) => x.d >= today.value).map((x) => {
          const l = x.rows.filter((r) => r.type !== 'busy' && !r.done);
          return <Fact key={x.d} k={x.now ? 'Today' : `${x.n} ${Number(x.d.slice(8))}`} c={x.now ? 'var(--act)' : undefined} t={x.off ? 'Day off' : l.length ? l.slice(0, 3).map((r) => r.n).join(', ') : 'Free'} s={l.length > 3 ? `and ${l.length - 3} more. ${long(x.m)} in all` : x.m ? long(x.m) : undefined} act={<Btn tight label={`Change ${x.n}`} onClick={() => openDay(x.d)}>Change</Btn>} />;
        })}
      </ul>
      <a class="btn tight" href="#week">Open the whole week</a>
    </>
  ),
}; // prettier-ignore

// ── your helpers
const tell: Part = {
  id: 'tell', g: 1, n: 'Tell the POC',
  what: 'A change, a new date, hours you are busy, a task that came up. Write it as you would say it.',
  line: () => 'One sentence changes the plan',
  key: () => 'Cadence shows what it understood before anything changes, and every change can be taken back.',
  small: () => <Small><Voice /></Small>,
  big: () => <Big label="Tell the POC"><Voice big /></Big>,
  body: () => (
    <div class="stack" style={{ paddingTop: '8px' }}>
      <AddLine />
      <ul class="facts">
        <Fact k="A date" t="Maths quiz 12 Jan, chapters 1 to 3" />
        <Fact k="Busy" t="Busy Saturday 4 to 6 pm" />
        <Fact k="A task" t="Lab record, 45 min, due Friday" />
        <Fact k="A break" t="Day off on Sunday" />
      </ul>
    </div>
  ),
}; // prettier-ignore
// ── how it is going
const didToday = () => world.value.did.filter((x) => x.d === today.value);
const bySubject = () => {
  const m = new Map<string, number>();
  for (const x of world.value.did.filter((y) => gap(y.d, today.value) < 7))
    m.set(x.s || '', (m.get(x.s || '') || 0) + (x.m || 0));
  return [...m].sort((a, b) => b[1] - a[1]);
};
const inkOf = (s: string) => {
  const x = world.value.subs.find((y) => y.id === s);
  return x ? `var(--s${(x.c || 0) % 8})` : 'var(--teal)';
};
const timeDial = (big?: boolean) => {
  const l = bySubject(),
    sum = l.reduce((a, x) => a + x[1], 0);
  let at = 0;
  return (
    <>
      <Ring r={big ? 42 : 41} w={big ? 7 : 12} />
      {l.map(([s, m]) => {
        const a = at;
        at += (m / sum) * 360;
        return <Arc key={s} a={a + 1} b={at - 1} r={big ? 42 : 41} w={big ? 7 : 12} c={inkOf(s)} />;
      })}
    </>
  );
};
const track: Part = {
  id: 'track', g: 2, n: 'Where your time went',
  what: 'The minutes you worked with the clock, by subject. Time is only half of the truth: the other half is what you showed.',
  line: () => { const m = didToday().reduce((a, x) => a + (x.m || 0), 0); return m ? `${long(m)} worked today` : 'Nothing measured today'; },
  key: () => 'One turn is all you worked in the last seven days. Each colour is a subject.',
  small: () => <Small>{timeDial()}</Small>,
  big: () => { const m = bySubject().reduce((a, x) => a + x[1], 0); return <Big label="Time by subject" a={m ? long(m) : '0'} b="in seven days">{timeDial(true)}</Big>; },
  body: () => {
    const l = bySubject(), most = l[0]?.[1] || 1;
    return l.length ? (
      <ul class="facts">{l.map(([s, m]) => <Fact key={s} k={long(m)} c={inkOf(s)} t={subName(s) || 'Tasks and practice'}><span class="cells"><i class="x" style={{ maxWidth: 'none', flex: `0 0 ${(m / most) * 100}%` }} /></span></Fact>)}</ul>
    ) : <None>Start a task with Start now. Cadence measures the time, and shows here where the week went.</None>;
  },
}; // prettier-ignore

const subjects = () => world.value.subs.filter((x) => !x.off);
const known: Part = {
  id: 'known', g: 2, n: 'What you know',
  what: 'Every topic stands at one of four places: not started, studied, practised, or something you can do alone. Only work you showed moves it far.',
  line: () => {
    const l = subjects().map((x) => sureOf(world.value, x.id).states), up = l.reduce((a, x) => a + x[1] + x[2] + x[3], 0), alone = l.reduce((a, x) => a + x[3], 0);
    return alone ? `${many(alone, 'topic')} you can do alone` : up ? `${many(up, 'topic')} begun` : 'Begins with your first topic';
  },
  key: () => 'One piece for each subject, in its colour. It fills as its topics move from studied to practised to alone.',
  small: () => <Small><Pieces l={subjects().map(share)} /></Small>,
  big: () => {
    const l = subjects().map((x) => sureOf(world.value, x.id).states), up = l.reduce((a, x) => a + x[1] + x[2] + x[3], 0);
    return <Big label="How far each subject is" a={up ? String(up) : 'Soon'} b={up ? (up === 1 ? 'topic begun' : 'topics begun') : 'after the first topic'}><Pieces big l={subjects().map(share)} /></Big>;
  },
  body: () => (
    <ul class="facts">
      {subjects().map((x) => (
        <Fact key={x.id} k={x.sh} c={`var(--s${(x.c || 0) % 8})`} t={x.n} s={sureOf(world.value, x.id).say}>
          <span class="cells" aria-hidden="true">
            {world.value.tops.filter((t) => t.s === x.id).slice(0, 26).map((t) => <i key={t.id} class={`x st${stateOf(t as Known)}`} />)}
          </span>
        </Fact>
      ))}
      {!subjects().length && <None>Add a subject, and its topics stand here with how well you know each.</None>}
    </ul>
  ),
}; // prettier-ignore
function share(x: { id: string; c?: number }) {
  const s = sureOf(world.value, x.id);
  return {
    f: s.total ? (s.states[1] * 0.34 + s.states[2] * 0.67 + s.states[3]) / s.total : 0,
    c: `var(--s${(x.c || 0) % 8})`,
  };
}

// ── waiting for you
const waits = () => {
  const w = world.value, t = today.value;
  const allOf = w.tops.filter((x) => !x.d && w.subs.some((s) => s.id === x.s && !s.off)).length + w.tasks.filter((x) => !x.d && !x.rep).length;
  const due = open().filter((r) => r.kind === 'recall' || (r.kind === 'task' && (w.tasks.find((y) => y.id === r.ref?.[0])?.due || '9') <= addDays(t, 2))).length;
  return [Math.max(allOf, open().length), open().length, due];
}; // prettier-ignore
const why: Part = {
  id: 'why', g: 3, n: 'How Today decides',
  what: 'Why this task is first, and the rules behind it.',
  line: () => (open()[0] ? 'Why this one is first' : 'The rules behind your plan'),
  key: () => 'From outside in: everything that waits, what fits into today, and what is due now. The number in the middle is all that waits.',
  small: () => <Small><Sieve l={waits()} /></Small>,
  big: () => <Big label="From everything that waits to the first task" a={String(waits()[0])} b={`wait, ${waits()[1]} fit today`}><Sieve big l={waits()} /></Big>,
  body: () => {
    const p = plan.value, l = open();
    return (
      <>
        <ul class="facts">
          {l.slice(0, 5).map((r, i) => (
            <Fact key={r.key} k={i ? clock(r.a) : 'First'} c={i ? undefined : 'var(--act)'} t={r.n} s={i ? r.why || r.how : whyFirst(world.value, p)?.say || r.why || r.how} act={!i && <Btn tight onClick={() => openRow(r)}>Open</Btn>} />
          ))}
          {p.locks.map((x) => <LockLine key={x.id} x={x} />)}
          {p.waits.length > 0 && <Fact k="Waits" t={p.waits.slice(0, 6).join(', ')} s={p.waits.length > 6 ? `and ${p.waits.length - 6} more, until ${p.locks.find((x) => !x.ready)?.n || 'the exam'} is over` : 'Until the exam is over.'} />}
          {p.short.map((x) => <Fact key={x.t.id} k="Tight" c="var(--late)" t={x.t.n} s={`${long(x.m)} are missing before its day. Give it more time, or make it smaller.`} act={<Btn tight onClick={() => openTask(x.t)}>Open</Btn>} />)}
        </ul>
        <details class="rules">
          <summary>The rules, in their order</summary>
          <ol>
            <li>What you fixed yourself: an hour, a day, a weekday.</li>
            <li>What is due, so that nothing is missed.</li>
            <li>In the last {many(world.value.me.focus, 'day')} before an exam, only that exam, until you say Ready.</li>
            <li>A recall on its day, because what fades costs an hour later.</li>
            <li>The subject whose exam needs it most: topics left against days left.</li>
            <li>Then the next topic of each subject in turn, and coding practice.</li>
          </ol>
          <Btn tight onClick={openMenu}>Change the times and the days before an exam</Btn>
        </details>
      </>
    );
  },
}; // prettier-ignore

export const PARTS: Part[] = [
  hours,
  floor,
  dates,
  week,
  poc,
  tell,
  changed,
  code,
  known,
  results,
  { ...contests, g: 2 },
  track,
  why,
  fill,
  doubts,
  inbox,
  you,
];
