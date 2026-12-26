// Practice: the next problem, five lists in one row, and under them today's problems, the steps, the notebook and the code check.
import { signal } from '@preact/signals';
import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { loadTracks } from '../data/parts';
import { mark, todays, views } from '../data/practice';
import { today, world } from '../data/store';
import { long, shortDate } from '../model/dates';
import { TRACK_ORDER } from '../content/tracks';
import { weekLine, type How, type TrackView } from '../model/parts/practice';
import { pageView } from '../model/parts/tune';
import { CodeCheck } from './codecheck';
import { Contests } from './contests';
import { Btn, buzz, glide } from './kit';
import { Out, returns, Sec } from './practice-bits';
import { Notebook, Weak } from './practice-notebook';
import { ComesBack, link, Off, Today } from './practice-today';
import { chosen, current, nameOf, openBefore, shortStep, step, StepPage, Track, wideNow } from './practice-track';
import { view } from './size';
import { PageSwitch, partOf, phone } from './phone';
import { TuneLink } from './tune';
import './practice.css';

const missing = signal(false);
const bring = () =>
  loadTracks().then(
    () => (missing.value = false),
    () => (missing.value = true),
  );

export function Practice() {
  const wide = view.value.w >= 1100;
  useEffect(() => void bring(), []);
  useEffect(() => {
    wideNow.value = wide;
    if (!wide) step.value = 0;
  }, [wide]);
  const at = step.value && wide ? step.value : 0,
    v = current(),
    ids = pageView(world.value, 'practice').parts.map((x) => x.id),
    right = at ? (
      <StepPage key={v.id + at} id={v.id} i={at} />
    ) : (
      ids.filter((x) => RIGHT[x]).map((x) => <Fragment key={x}>{RIGHT[x]()}</Fragment>)
    );
  const lost = missing.value && (
    <p class="notice">
      <span>The other four lists need a connection once. Striver A2Z works without it.</span>
      <Btn kind="bare" tight onClick={() => void bring()}>
        Try again
      </Btn>
    </p>
  );
  if (phone.value) {
    const more = ids.filter((x) => RIGHT[x]),
      l = [['today', 'Today'], ['lists', 'Lists'], ...(ids.includes('back') ? [['back', 'Comes back']] : []), ['more', 'More']] as [string, string][],
      at = partOf('practice', l);
    return (
      <div class="pr ph-parts">
        <PageSwitch page="practice" l={l} say="What to see of your practice" />
        {lost}
        {at === 'today' && <div class="page"><Today /></div>}
        {at === 'lists' && <><Dials v={v} /><div class="page"><Track /></div></>}
        {at === 'back' && <div class="page"><ComesBack /></div>}
        {at === 'more' && more.map((x) => <div class="page" key={x}>{RIGHT[x]()}</div>)}
        {at === 'more' && <TuneLink p="practice" />}
      </div>
    );
  } // prettier-ignore
  return (
    <div class="pr">
      <Head v={v} />
      {lost}
      {wide ? (
        <div class="pr-book">
          <div class="page l">
            <Track />
            <Today />
            {ids.includes('back') && <ComesBack />}
          </div>
          <div class="page r">{right}</div>
          <div class="pr-fold" aria-hidden="true" />
        </div>
      ) : (
        <div class="pr-pages">
          <div class="page">
            <Today />
          </div>
          <div class="page">
            <Track />
          </div>
          {ids
            .filter((x) => x === 'back' || RIGHT[x])
            .map((x) => (
              <div class="page" key={x}>
                {x === 'back' ? <ComesBack /> : RIGHT[x]()}
              </div>
            ))}
        </div>
      )}
      <TuneLink p="practice" />
    </div>
  );
}
const Code = () => (
  <Sec id="code" n="Code check" what="It reads your public GitHub repository and asks how each problem in it went.">
    <CodeCheck />
  </Sec>
);
const Rounds = () => (
  <Sec
    id="contests"
    n="Contests ahead"
    what="The next two weeks, in your own time. The number is the days left, green is in your plan."
  >
    <Contests />
  </Sec>
);
const RIGHT: Record<string, () => ComponentChildren> = {
  mistakes: () => <Notebook />,
  code: () => <Code />,
  weak: () => <Weak />,
  contests: () => <Rounds />,
};

// ── the five lists ────────────────────────────────────────────────────────────
const NAMES: Record<string, string> = { cf: 'Codeforces', lc: 'LeetCode', cses: 'CSES', usaco: 'USACO Bronze' };
function Head({ v }: { v: TrackView }) {
  const aims = views.value.some((x) => x.on && x.target);
  return (
    <div class="pr-head">
      <div class="pr-hello">
        <h1>Practice</h1>
        <p>
          {aims
            ? 'The thin mark is where you should be by today.'
            : 'Five lists of problems. A bar fills with what you solve alone.'}
        </p>
        <Next />
      </div>
      <Dials v={v} />
    </div>
  );
}
function Dials({ v }: { v: TrackView }) {
  const l = views.value,
    line = weekLine(world.value, today.value),
    begun = l.some((x) => x.alone + x.help + x.no > 0);
  return (
    <>
      <div class="trks page">
        {TRACK_ORDER.map((id) => {
          const x = l.find((y) => y.id === id);
          return x ? (
            <Dial key={id} v={x} open={x.id === v.id} />
          ) : (
            <div class="trk off" key={id}>
              <b>{NAMES[id]}</b>
              <small>{missing.value ? 'Needs a connection' : 'Coming'}</small>
            </div>
          );
        })}
      </div>
      {(line || !begun) && (
        <p class="week-line">
          {line || (
            <>
              Solved some before?{' '}
              <button type="button" class="sky-link" onClick={() => openBefore()}>
                Say how far you are
              </button>
            </>
          )}
        </p>
      )}
    </>
  );
}
function Dial({ v, open }: { v: TrackView; open: boolean }) {
  const of = v.target ? v.target.to : v.of,
    a = Math.min(1, v.alone / Math.max(1, of)) * 100,
    h = Math.min(100 - a, (v.help / Math.max(1, of)) * 100),
    name = nameOf(v),
    under = v.target
      ? `of ${v.target.to} by ${shortDate(v.target.by).split('\u00a0').slice(1).join('\u00a0')}`
      : `of ${v.of} alone`,
    at = !v.on ? 'Off' : v.step ? shortStep(v.step.n) : 'All tried';
  return (
    <button
      type="button"
      class={`trk ${v.on ? '' : 'off'} ${open ? 'open' : ''}`}
      aria-pressed={open}
      aria-label={`${name}: ${v.alone} ${under}. ${v.on ? (v.step ? `Now at ${v.step.n}` : 'All tried') : 'Switched off'}${v.behind ? `. ${v.behind} behind its line` : ''}`}
      onClick={() => {
        chosen.value = v.id;
        step.value = 0;
        requestAnimationFrame(() => {
          const el = document.getElementById('pr-track'),
            r = el?.getBoundingClientRect();
          if (r && (r.top > innerHeight - 160 || r.top < 0))
            el!.scrollIntoView({
              block: 'start',
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            });
        });
      }}
    >
      <b>{name}</b>
      <span class="num">
        <strong>{v.alone}</strong> {under}
      </span>
      <span class="trk-bar" aria-hidden="true">
        <u style={{ width: `${a}%`, background: 'var(--ok)' }} />
        <u style={{ width: `${h}%`, background: 'var(--sun)' }} />
        {v.on && v.due != null && v.target && <s style={{ left: `${Math.min(99, (v.due / v.target.to) * 100)}%` }} />}
      </span>
      <small>{at}</small>
    </button>
  );
}

/** The one next thing, in sight on every screen size: open it, then say how it went in the same place. */
const wentTo = signal('');
function Next() {
  const p = todays.value,
    x = p.items[0],
    [, again] = useState(0);
  if (!p.on) return <div class="pr-next">{<Off />}</div>;
  if (!x)
    return (
      <div class="pr-next">
        <small>{p.done.length ? 'Done for today' : 'Nothing is due'}</small>
        {p.more && !p.waiting && (
          <>
            <b>{p.more.n}</b>
            <div class="row keep">
              <Out x={link(p.more)} n="Open one more" />
            </div>
          </>
        )}
      </div>
    );
  const asked = wentTo.value === x.key;
  return (
    <div class="pr-next">
      <small>{asked ? 'How did it go?' : `First today, ${long(x.m)}`}</small>
      <b>{x.n}</b>
      {asked ? (
        <div class="row keep">
          {(
            [
              ['alone', 'Alone'],
              ['help', 'With help'],
              ['no', 'Not yet'],
            ] as [How, string][]
          ).map(([h, n]) => (
            <Btn
              tight
              key={h}
              label={`${x.n}: ${n}. ${returns(x.key, h)}`}
              onClick={() => {
                buzz();
                wentTo.value = '';
                glide(() => mark(x, h));
              }}
            >
              {n}
            </Btn>
          ))}
        </div>
      ) : (
        <div class="row keep">
          <Out
            x={link(x)}
            main
            tight={false}
            onOpen={() => {
              // the question comes when the student is back, not while the page is leaving
              setTimeout(() => {
                wentTo.value = x.key;
                again((n) => n + 1);
              }, 400);
            }}
          />
          <Btn onClick={() => (wentTo.value = x.key)}>How it went</Btn>
        </div>
      )}
    </div>
  );
}
