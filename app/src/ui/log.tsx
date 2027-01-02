// Log: what the days became. Four weeks as rays, any day looked up, a small diary, what was shown, the week that ended,
// what changed, and a report to hand to someone. An honest record, never a score.
import { computed, signal } from '@preact/signals';
import { Fragment, type ComponentChildren } from 'preact';
import { parts } from '../data/parts';
import { today, world } from '../data/store';
import { addDays, dayShort, gap, long, monthShort } from '../model/dates';
import { lastWeek, rays, showed } from '../model/parts/log';
import { pageView } from '../model/parts/tune';
import { Arc, Dot, Ring, Small, WeekRays } from './dials';
import { Btn, closeSheet, Icon, openSheet } from './kit';
import { FillList, gaps, reports, Line, many, None, PastWork } from './log-bits';
import { ChangedList } from './log-changed';
import { chosen, DateField, DayPage, Diary } from './log-day';
import { DayBars, Key } from './log-rays';
import { Share } from './log-share';
import { calm } from './round';
import { ScreenTime } from './screen';
import { Synced } from './sources';
import { view } from './size';
import { PageSwitch, partOf, phone, showPart } from './phone';
import { TuneLink } from './tune';

/** How many times four weeks the circle looks back. */
const back = signal(0);
const circle = computed(() => rays(world.value, parts.value, today.value, 28, addDays(today.value, -28 * back.value)));
/** Without a choice: the last day that holds something. */
const day = computed(
  () => chosen.value || [...circle.value.days].reverse().find((x) => x.is === 'work')?.d || today.value,
);
const short = (d: string) => `${Number(d.slice(8))}\u00a0${monthShort(d)}`;
/** Chooses a day, and turns the circle to the weeks it belongs to. */
function pick(d: string, scroll = false) {
  chosen.value = d;
  back.value = Math.max(0, Math.floor(gap(d, today.value) / 28));
  if (phone.value) showPart('log', 'days');
  requestAnimationFrame(() => {
    const el = document.querySelector('.day-page'),
      stage = document.querySelector('.log-days'),
      behavior = calm() ? 'auto' : 'smooth';
    if (!el) return;
    if (scroll) el.scrollIntoView({ behavior, block: 'start' });
    // on a laptop the circle stays in sight while the day comes up under it
    else if (stage && el.getBoundingClientRect().top > innerHeight * 0.72 && stage.getBoundingClientRect().top > 12)
      scrollBy({ top: stage.getBoundingClientRect().top - 12, behavior });
  });
}

function Showed() {
  const r = circle.value.days,
    all = showed(world.value, r[0].d, r[27].d),
    l = more.value ? all : all.slice(0, 3);
  return (
    <section class="panel" aria-label="What you showed">
      <header class="lg-head">
        <h2>What you showed</h2>
        <span>{back.value ? `${short(r[0].d)} to ${short(r[27].d)}` : 'In four weeks'}</span>
      </header>
      <ul class="shown">
        {l.map((x) => (
          <li key={x.n + x.from} style={{ '--c': x.sure ? 'var(--ok)' : 'var(--sun)' }}>
            <i />
            <span><b>{x.n}</b><small>{x.from}</small></span>
          </li>
        ))}
      </ul>
      {all.length > 3 && <Btn tight kind="bare" onClick={() => (more.value = !more.value)}>{more.value ? 'Show fewer' : `Show all ${all.length}`}</Btn>}
      {!all.length && <None>Problems solved, papers with marks, topics you explained: what others could see comes first here, each with where it was read.</None>}
      {all.length > 0 && <p class="hint">Green was shown, gold rests on your word. Both count.</p>}
    </section>
  );
} // prettier-ignore
const more = signal(false);
function LastWeek() {
  const w = world.value,
    x = lastWeek(w, parts.value, today.value),
    r = x && rays(w, parts.value, today.value, 7, x.to);
  return (
    <section class="panel" aria-label="The week that ended">
      <header class="lg-head">
        <h2>{x ? 'Last week' : 'The week that ended'}</h2>
        {x && <span>{x.title.replace('Last week, ', '')}</span>}
      </header>
      {x && r ? (
        <ul class="lg-lines light">
          <Line dial={<Small><WeekRays l={r.days.map((d) => ({ m: d.m, c: 'var(--sun)', n: dayShort(d.d) }))} /></Small>} n={x.lines[0]} />
          <Line dial={<Small><Ring /><Arc a={0} b={r.minutes ? (r.shown / r.minutes) * 360 : 0} c={r.shown ? 'var(--ok)' : 'transparent'} /></Small>} n={x.lines[1]} s={r.shown ? `${long(r.shown)} of the time was shown` : undefined} />
          <Line dial={<Small><Ring w={7} />{x.lines[2] && <Dot a={0} r={0} s={15} c="var(--act)">1</Dot>}</Small>} tag="One thing to change" n={x.lines[2] || 'Nothing in these numbers asks for a change'} />
        </ul>
      ) : (
        <None>Every Monday, three lines on the week before: the hours, what you showed, and one thing to change if the numbers ask for it.</None>
      )}
    </section>
  );
} // prettier-ignore
const Turn = () => {
  const r = circle.value.days;
  return (
    <div class="turn-weeks">
      <button type="button" class="icon" aria-label="Four weeks earlier" onClick={() => back.value++}><Icon n="back" size={20} /></button>
      <span aria-live="polite">{short(r[0].d)} to {short(r[27].d)}{r[27].d.slice(0, 4) !== today.value.slice(0, 4) ? ` ${r[27].d.slice(0, 4)}` : ''}</span>
      <button type="button" class="icon" aria-label="Four weeks later" disabled={!back.value} onClick={() => back.value--}><Icon n="on" size={20} /></button>
    </div>
  );
}; // prettier-ignore

export function Log() {
  const { w } = view.value,
    three = w >= 1180,
    r = circle.value,
    open = gaps().length + reports().length,
    picked = day.value;
  const hello = (
    <div class="log-hello">
      <h1>What the days became</h1>
      <p>{back.value ? 'Each bar is a day. Gold is time, the green end is work you could show.' : r.minutes ? r.say : 'Each bar is a day. Gold is time, the green end is work you could show. Yours begin with the first thing you finish.'}</p>
    </div>
  );
  const fill = open > 0 && (
    <div class="log-fill">
      <Btn kind="main" onClick={() => openSheet('The last two days', () => <FillList />)}>{open === 1 ? 'Fill in one thing' : `Fill in ${many(open, 'thing')}`}</Btn>
      <p>From the last two days, forgotten or not done. One tap each.</p>
    </div>
  );
  const begin = !open && !world.value.did.length && (
    <div class="log-fill">
      <a class="btn main" href="#today">Start with today’s first task</a>
      <p>Studied before you had Cadence? Add it to its own day, and it counts in full.</p>
      <Btn tight onClick={() => openSheet('Work from before', () => <PastWork done={() => closeSheet()} />)}>Add past work</Btn>
    </div>
  );
  const disc = (
    <section class="panel log-days" aria-label="Four weeks">
      <header>
        <div>
          <h2>{r.minutes ? `${long(r.minutes)} in four weeks` : 'Four weeks'}</h2>
        </div>
        <Turn />
      </header>
      <DayBars r={r} picked={chosen.value ? picked : ''} onPick={(d) => pick(d)} />
      <Key r={r} />
    </section>
  );
  const look = <DayPage d={picked} onPick={(d) => pick(d)} field={!three} />;
  const words = <Diary onPick={(d) => pick(d, true)} main={!open} first={8} />;
  const what = (
    <section aria-label="What changed">
      <header class="lg-head"><h2>What changed</h2><span>Each can be taken back</span></header>
      <ChangedList />
    </section>
  );
  const all: Record<string, () => ComponentChildren> = {
      look: () => look,
      line: () => words,
      showed: () => <Showed />,
      week: () => <LastWeek />,
      changed: () => what,
      share: () => <Share />,
    },
    ids = pageView(world.value, 'log').parts.map((x) => x.id).filter((x) => all[x]),
    beside = ['showed', 'week']; // these two are cards by themselves
  if (phone.value) {
    const l = [['days', 'Days'], ...(ids.includes('line') ? [['words', 'Your words']] : []), ['week', 'Looking back'], ...(ids.includes('share') ? [['share', 'Report']] : [])] as [string, string][],
      at = partOf('log', l);
    return (
      <div class="log-page">
        <PageSwitch page="log" l={l} say="What to see of your log" />
        {at === 'days' && <>{fill}{begin}{disc}{ids.includes('look') && <div class="panel">{look}</div>}</>}
        {at === 'words' && <div class="panel">{words}</div>}
        {at === 'week' && (
          <>
            {ids.filter((x) => beside.includes(x)).map((x) => <Fragment key={x}>{all[x]()}</Fragment>)}
            {ids.includes('changed') && <div class="panel">{what}</div>}
            <ScreenTime />
            <Synced />
            <TuneLink p="log" />
          </>
        )}
        {at === 'share' && <div class="panel"><Share /></div>}
      </div>
    );
  }
  // the diary lies left of the day it belongs to, whatever else is chosen
  const under = ids.filter((x) => !beside.includes(x));
  if (under[0] === 'look' && under[1] === 'line') under.splice(0, 2, 'line', 'look');
  return (
    <div class="log-page">
      <header class="log-top">
        {hello}
        {three && <DateField id="look-date" value={picked} onPick={(d) => pick(d, true)} />}
      </header>
      {fill}
      {begin}
      {disc}
      <div class="log-right">{ids.filter((x) => beside.includes(x)).map((x) => <Fragment key={x}>{all[x]()}</Fragment>)}</div>
      {under.map((x, i) =>
        i % 2 ? null : (
          <div class={`spread ${under[i + 1] ? '' : 'one'}`} key={x}>
            <div class="page">{all[x]()}</div>
            {under[i + 1] && <div class="page">{all[under[i + 1]]()}</div>}
            {under[i + 1] && <div class="fold" aria-hidden="true" />}
          </div>
        ),
      )}
      <ScreenTime />
      <Synced />
      <TuneLink p="log" />
    </div>
  );
} // prettier-ignore
