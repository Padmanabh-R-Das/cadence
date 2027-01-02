// Week: seven days at one look, each with its own dial and its real load; moving work; the timetable; what fits; what comes later.
import { signal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import type { JSX } from 'preact';
import { saveDated, saveTask } from '../data/actions';
import { plan, planned, problems } from '../data/plan';
import { run } from '../data/parts';
import { change, today, world } from '../data/store';
import { clock, dayShort, gap, long, monthShort, shortDate } from '../model/dates';
import { movedSince, sayMoved } from '../model/day';
import {
  fitLines,
  makeRoom,
  mondayOf,
  moveWarning,
  refOf,
  setAim,
  setLevel,
  skipDate,
  weeksAhead,
  weekView,
  type Level,
  type WeekView,
} from '../model/parts/week';
import { pageView } from '../model/parts/tune';
import type { DayPlan, Row } from '../model/planner';
import { Arc, Dates, DayRing, Dot, Pieces, Ring, Small, WeekRays } from './dials';
import { openAdd, openExam, openTask } from './forms';
import { Btn, Chips, closeSheet, Field, openSheet, val } from './kit';
import { tooMuch, openTimes } from './menu/times';
import { canMove, nowNow, openMove, ringRows, studyMin } from './move';
import { datesAhead, Fact } from './parts';
import { view } from './size';
import { PageSwitch, partOf, phone } from './phone';
import { openRow } from './today';
import { FixedList, WeekGrid } from './timetable';
import { Sec, TuneLink } from './tune';
import { DayPage, openDay } from './weekday';
import { colourOf } from './wheel';
import './week.css';

/** The first of the seven days in sight, and the day whose page is open on a phone. */
const from = signal(''),
  pick = signal('');
const start = () => (from.value && from.value > today.value ? from.value : today.value);
const many = (n: number, one: string, more = one + 's') => `${n}\u00a0${n === 1 ? one : more}`;
const hrs = (m: number) => (m < 60 ? `${m} min` : `${Math.round(m / 6) / 10} h`);

// ── dragging, with a mouse only. On a phone "Move it" does the same.
const drag = signal<{ r: Row; from: string; x: number; y: number; w: number; over: string } | null>(null);
let dragged = false;
function grab(e: PointerEvent, r: Row, d: string) {
  if (e.pointerType !== 'mouse' || e.button || !canMove(r)) return;
  const el = e.currentTarget as HTMLElement,
    w = el.offsetWidth,
    [x0, y0] = [e.clientX, e.clientY];
  dragged = false;
  const move = (v: PointerEvent) => {
    if (!drag.value && Math.hypot(v.clientX - x0, v.clientY - y0) < 7) return;
    dragged = true;
    getSelection()?.removeAllRanges();
    const over = document.elementFromPoint(v.clientX, v.clientY)?.closest<HTMLElement>('[data-day]')?.dataset.day || '';
    drag.value = { r, from: d, x: v.clientX, y: v.clientY, w, over: over === d ? '' : over };
  };
  const stop = (drop: boolean) => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('keydown', esc);
    const g = drag.value;
    drag.value = null;
    if (drop && g?.over) openMove(r, d, g.over);
    setTimeout(() => (dragged = false), 0);
  };
  const up = () => stop(true),
    esc = (k: KeyboardEvent) => k.key === 'Escape' && stop(false);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('keydown', esc);
}
const Ghost = () => {
  const g = drag.value;
  return g ? (
    <div
      class="wk-ghost"
      style={{ left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, '--c': colourOf(g.r) }}
      aria-hidden="true"
    >
      <i />
      <span>{g.r.n}</span>
    </div>
  ) : null;
};

// ── the seven days
/** How much a day holds, against eight hours. */
const DayBar = ({ x }: { x: DayPlan }) => {
  const m = studyMin(x.rows),
    did = Math.min(
      m,
      x.rows.filter((r) => r.done).reduce((a, r) => a + r.b - r.a, 0),
    );
  return (
    <span class="wk-bar" aria-hidden="true">
      <u style={{ width: `${(Math.min(480, did) / 480) * 100}%`, background: 'var(--ok)' }} />
      <u style={{ width: `${(Math.min(480 - did, m - did) / 480) * 100}%` }} />
    </span>
  );
};
const holds = (x: DayPlan) => (x.off ? 'Day off' : studyMin(x.rows) ? hrs(studyMin(x.rows)) : 'Free');
const dayLabel = (x: DayPlan) => {
  const m = studyMin(x.rows),
    exam = x.rows.find((r) => r.ev?.k === 'exam');
  return `${shortDate(x.d)}: ${x.off ? 'day off' : m ? `${long(m)} of study` : 'free'}${exam ? `, ${exam.n}` : ''}`;
};
const Card = ({ r, d }: { r: Row; d: string }) => {
  const can = canMove(r),
    f = r.ev?.k === 'exam' ? fitLines(plan.value, planned.value).find((x) => x.id === r.ev!.id) : null;
  return (
    <button
      type="button"
      class={`wk-card ${can ? 'can' : ''} ${r.done ? 'done' : ''} ${drag.value?.r === r ? 'gone' : ''}`}
      style={{ '--c': colourOf(r) }}
      title={can ? 'Drag it to another day' : undefined}
      onPointerDown={(e) => grab(e, r, d)}
      onClick={() => !dragged && openRow(r, d)}
    >
      <i />
      <span>
        <b>{r.n}</b>
        <small>
          {r.done
            ? 'Done'
            : r.a < 0
              ? 'All day'
              : r.type === 'fixed'
                ? `${clock(r.a)} to ${clock(r.b)}`
                : `${clock(r.a)}, ${long(r.b - r.a)}`}
        </small>
        {f && (
          <small class={f.fits ? 'ok' : 'warn'}>
            {f.fits ? 'Everything fits' : `${many(f.left.length, 'topic')} may not fit`}
          </small>
        )}
      </span>
    </button>
  );
};
function Columns({ v, days }: { v: WeekView; days: DayPlan[] }) {
  const g = drag.value,
    w = planned.value;
  return (
    <div class="page wk-cols">
      {days.map((x, i) => {
        const day = v.days[i],
          over = g?.over === x.d,
          ref = over ? refOf(g.r, w) : null,
          warn = ref && moveWarning(w, ref, x.d);
        return (
          <section key={x.d} data-day={x.d} class={over ? 'over' : ''} aria-label={shortDate(x.d)}>
            <button
              type="button"
              class={`wk-top ${x.d === today.value ? 'is' : ''}`}
              aria-label={`${dayLabel(x)}. ${day.why} Change this day`}
              title="Change this day"
              onClick={() => openDay(x.d)}
            >
              <b>
                {dayShort(x.d)} {Number(x.d.slice(8))}
              </b>
              <span>{holds(x)}</span>
              <DayBar x={x} />
              <small>
                {/a usual day\.$/.test(day.why)
                  ? 'A usual day'
                  : day.why.replace(/^\d+ ?h?[^.]*\. (?=\S)/, '').replace(/ \d+[^.]*\.$/, '')}
              </small>
            </button>
            <div>
              {day.blocks.map((b, j) => {
                const r = x.rows[j];
                if (r.type !== 'busy') return <Card key={r.key + r.a} r={r} d={x.d} />;
                if (w.busy.find((y) => y.id === r.key.slice(5))?.t === 'meal') return null;
                return (
                  <p class="wk-fixed" key={r.key + r.a}>
                    <span>
                      {r.n}, {clock(r.a)} to {clock(r.b)}
                    </span>
                    {b.url && (
                      <a href={b.url} target="_blank" rel="noopener">
                        Join
                      </a>
                    )}
                  </p>
                );
              })}
              {day.gone.map((y) => (
                <p class="wk-fixed" key={y.id}>
                  <s>{y.n}</s> is cancelled
                </p>
              ))}
              {!x.off && !x.rows.some((r) => r.type !== 'busy') && !over && <p class="wk-fixed">No study planned</p>}
              {over && <p class="wk-drop">{warn || 'Drop it here'}</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
/** A phone shows one day: the next one that holds something is named under its list, one tap away. */
function NextDay({ days, at }: { days: DayPlan[]; at: string }) {
  const x = days.filter((y) => y.d > at).find((y) => y.rows.some((r) => r.type !== 'busy')),
    r = x?.rows.find((y) => y.type !== 'busy');
  if (!x || !r) return null;
  return (
    <button
      type="button"
      class="wk-next"
      onClick={() => {
        pick.value = x.d;
        const el = document.querySelector('.wk-strip') as HTMLElement | null;
        if (el) scrollTo({ top: 0, behavior: 'instant' });
      }}
    >
      <b>
        {dayShort(x.d)} {Number(x.d.slice(8))}
      </b>
      <span>
        {r.n}
        {r.a >= 0 ? `, ${clock(r.a)}` : ''}
      </span>
      <i aria-hidden="true">→</i>
    </button>
  );
}
function Strip({ days }: { days: DayPlan[] }) {
  const at = days.some((x) => x.d === pick.value) ? pick.value : days[0].d;
  return (
    <>
      <div class="page wk-strip">
        {days.map((x) => (
          <button
            type="button"
            key={x.d}
            class={`${x.d === at ? 'at' : ''} ${x.d === today.value ? 'is' : ''}`}
            aria-pressed={x.d === at}
            aria-label={dayLabel(x)}
            onClick={() => (pick.value = x.d)}
          >
            <small>{x.d === today.value && !phone.value ? 'Today' : dayShort(x.d)}</small>
            <b>{Number(x.d.slice(8))}</b>
            <DayBar x={x} />
            <small class="n">{phone.value ? '' : x.off ? 'Off' : holds(x).replace(' min', ' m')}</small>
          </button>
        ))}
      </div>
      <div class="page wk-one" key={at}>
        <DayPage d={at} head after={phone.value && <NextDay days={days} at={at} />} />
      </div>
    </>
  );
}

// ── the parts below the days
const LEVEL: Record<string, string> = { '-1': 'A lighter week', '0': 'A normal week', '1': 'A fuller week' };
const level = (n: number, big?: boolean) => {
  const f = n < 0 ? 0.42 : n > 0 ? 0.96 : 0.7;
  return (
    <>
      <Ring w={big ? 8 : 12} />
      <Arc a={0} b={360 * f} w={big ? 8 : 12} c={n < 0 ? 'var(--ok)' : n > 0 ? 'var(--plum)' : 'var(--sky)'} />
    </>
  );
};
const LoadPick = ({ v }: { v: WeekView }) => (
  <Chips<Level>
    label="How full this week is"
    options={[
      [-1, 'Lighter'],
      [0, 'Normal'],
      [1, 'Fuller'],
    ]}
    value={v.load.level}
    onPick={(n) => n !== v.load.level && run(setLevel(n, today.value))}
  />
);

function Fits({ v }: { v: WeekView }) {
  const p = plan.value,
    l = v.fits,
    bad = l.filter((x) => !x.fits).length;
  return (
    <Sec
      id="fits"
      n="Does it fit?"
      lead={!l.length && !p.short.length ? 'No exam date yet.' : bad || p.short.length ? 'Not all of it ends in time.' : `All ${l.length} fit.`}
      why={l.length > 0 && <p class="hint">The number is the days left. A piece of the bar is full when that exam fits.</p>}
      what={
        !l.length && !p.short.length
          ? 'Add an exam date to a subject, and Cadence says early whether its topics end in time.'
          : bad || p.short.length
            ? 'Not everything ends in time yet. There is a way to make room.'
            : 'Everything you have to learn ends before its exam.'
      }
      dial={
        <Small>
          <Pieces l={l.map((x) => ({ f: x.fits ? 1 : 0.4, c: x.fits ? 'var(--ok)' : 'var(--sun)' }))} />
        </Small>
      }
    >
      <ul class="facts">
        {l.map((x) => (
          <Fact
            key={x.id}
            k={<span class="bead">{gap(today.value, x.d)}</span>}
            c={x.fits ? 'var(--ok)' : 'var(--act)'}
            t={x.n}
            s={x.say}
            act={
              !x.fits && (
                <Btn tight onClick={() => openSheet('Make room', () => <Room id={x.id} />)}>
                  Make room
                </Btn>
              )
            }
          />
        ))}
        {p.short.map((x) => (
          <Fact
            key={x.t.id}
            k={<span class="bead">{gap(today.value, x.t.due!)}</span>}
            c="var(--act)"
            t={x.t.n}
            s={`${long(x.m)} are missing before ${shortDate(x.t.due!)}, in the hours you chose.`}
            act={
              <Btn tight onClick={() => openTask(x.t)}>
                Open
              </Btn>
            }
          />
        ))}
        {p.eased.map((x) => (
          <Fact
            key={x.t.id}
            k="Moved"
            t={x.t.n}
            s={`Your own target was ${shortDate(x.t.due!)}. It doesn't fit, so it is now planned ${x.to ? `by ${shortDate(x.to)}` : 'later'}.`}
            act={
              <Btn tight onClick={() => openTask(x.t)}>
                Open
              </Btn>
            }
          />
        ))}
      </ul>
      {!l.length && !p.short.length && (
        <div class="row">
          <Btn tight onClick={() => openAdd({ kind: 'exam' })}>
            Add an exam date
          </Btn>
        </div>
      )}
    </Sec>
  );
}
function Room({ id }: { id: string }) {
  const f = fitLines(plan.value, planned.value).find((x) => x.id === id),
    w = world.value,
    e = w.dated.find((x) => x.id === id),
    l = useMemo(() => makeRoom(w, nowNow(), problems.value, id), [w]);
  if (!f || !e) return null;
  return (
    <div class="stack">
      <p>{f.say}</p>
      {!f.fits && l.length > 0 && (
        <>
          <p class="soft">Each of these was tried on a copy of your plan. With any one of them, everything fits.</p>
          <ul class="opts">
            {l.map((x) => (
              <li key={x.n}>
                <button
                  type="button"
                  class="opt wk-opt"
                  onClick={() => {
                    closeSheet(true);
                    run(x.do);
                  }}
                >
                  <b>{x.n}</b>
                  <span>Do this</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {!f.fits && !l.length && (
        <p class="soft">
          No single change is enough. Choose what matters most: the first topics of a list are planned first, and what
          is left out is said here and not hidden.
        </p>
      )}
      {!f.fits && (
        <>
          <Btn wide onClick={() => openExam(e)}>
            Change what it covers, or its date
          </Btn>
          <Btn wide onClick={openTimes}>
            Change my study times
          </Btn>
        </>
      )}
    </div>
  );
}
function Aim({ v }: { v: WeekView }) {
  return (
    <Sec
      id="aim"
      n="This week is for"
      lead={v.aim ? null : 'Not written yet.'}
      why={v.kept && <p class="hint">{v.kept.say} Everything else waits until then.</p>}
      what={
        v.aim
          ? v.aim.own
            ? 'In your own words.'
            : v.aim.from === 'most'
              ? 'The subject with the most sessions in these days. You can write your own.'
              : 'Worked out from your nearest exam. You can write your own.'
          : 'One line that says what matters most in these days.'
      }
      dial={
        <Small>
          <Ring w={7} />
          <Ring r={24} w={7} />
          <Dot a={0} r={0} s={9} c={v.aim ? 'var(--sun)' : 'var(--rim)'} />
        </Small>
      }
      act={
        <Btn tight onClick={() => openSheet('This week is for', () => <AimForm />)}>
          {v.aim?.own ? 'Change' : 'Write it'}
        </Btn>
      }
    >
      {v.aim && <p class="wk-aim">{v.aim.say}</p>}
    </Sec>
  );
}
const aim = signal('');
function AimForm() {
  const w = world.value,
    own = w.me.wk2 === mondayOf(today.value) ? String(w.me.aim || '') : '';
  useMemo(() => (aim.value = own), []);
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        closeSheet();
        if (aim.value.trim() !== own) run(setAim(aim.value, today.value));
      }}
    >
      <p class="soft">One aim you could check on Sunday. It stands on this page until the week is over.</p>
      <Field label="My aim" hint="Leave it empty, and Cadence works it out again.">
        <input
          class="in"
          maxLength={140}
          value={aim.value}
          placeholder="Trees and graphs solved alone"
          onInput={(e) => (aim.value = val(e))}
        />
      </Field>
      <Btn kind="main" type="submit" wide>
        Keep it
      </Btn>
    </form>
  );
}
const Load = ({ v }: { v: WeekView }) => (
  <Sec
    id="load"
    n="How full this week is"
    what={v.load.say}
    dial={<Small>{level(v.load.level)}</Small>}
    // a suggestion to change is said without a tap; the rest of the explanation waits behind "?"
    lead={v.load.suggest == null ? null : <p class="hint">{v.load.say}</p>}
    why={<p class="hint">Lighter means one session less each day, fuller one more. On Monday it is a normal week again.</p>}
  >
    <LoadPick v={v} />
  </Sec>
);
const Hours = () => {
  const n = world.value.busy.length,
    c = tooMuch();
  return (
    <Sec
      id="hours"
      n="Your timetable"
      what={
        n
          ? 'Classes, meals and what else repeats. Study is planned around them.'
          : 'Enter your classes once. Study is then planned around them, every week.'
      }
      dial={
        <Small>
          <DayRing
            now={-1}
            rows={ringRows(
              (
                plan.value.days.find((d) => d.d > today.value && d.rows.some((r) => r.type === 'busy')) ||
                plan.value.days[0]
              ).rows.filter((r) => r.type === 'busy'),
            ).map((r) => ({ ...r, quiet: false, c: 'var(--sky)' }))}
          />
        </Small>
      }
      act={
        <Btn tight onClick={openTimes}>
          Study times
        </Btn>
      }
    >
      <WeekGrid />
      <FixedList />
      {c && (
        <p class="hint">
          You chose {long(c.asked)} a day. On {many(c.n, 'day')} of the next week only {long(c.fits)} fit into your
          study hours.
        </p>
      )}
      <p class="hint">A class that is cancelled once: tap that day above, then Cancel it beside the class.</p>
    </Sec>
  );
};
const allDates = signal(false);
function Later() {
  const l = datesAhead(),
    cut = allDates.value ? l : l.slice(0, phone.value ? 4 : 6),
    gs = guesses(),
    w = world.value;
  return (
    <Sec
      id="later"
      n="Dates ahead"
      lead={l.length ? null : 'No date yet.'}
      what={
        l.length
          ? 'The bar is the next 30 days. The number is the days left.'
          : 'Exams, submissions, contests and events. Your plan is built around them.'
      }
      dial={
        <Small>
          <Dates l={l} />
        </Small>
      }
      act={
        <Btn tight onClick={() => openAdd({ kind: 'exam' })}>
          Add a date
        </Btn>
      }
    >
      {gs.length > 0 && (
        <div class="notice">
          <span>{gs.length === 1 ? 'One exam date is a guess.' : `${gs.length} exam dates are guesses.`}</span>
          <Btn tight onClick={openGuesses}>
            Set them
          </Btn>
        </div>
      )}
      <ul class="facts">
        {cut.map((x) => (
          <Fact
            key={(x.e || x.t)!.id}
            k={<span class="bead">{x.n}</span>}
            c={x.c}
            t={x.name}
            s={`${x.n < 2 ? ['Today', 'Tomorrow'][x.n] : shortDate(x.d)}${x.t ? (x.t.own ? ', your own target' : ', due') : x.e?.k === 'exam' ? (x.e.gs ? ', a guess' : ', exam') : x.e?.k === 'contest' ? ', contest' : ', event'}`}
            act={
              <span class="row keep wk-two">
                {x.t && (
                  <Btn tight kind="bare" onClick={() => saveTask(x.t!.id, { d: today.value }, 'Done: ' + x.name)}>
                    Done
                  </Btn>
                )}
                {x.e && x.e.k !== 'exam' && (
                  <Btn tight kind="bare" onClick={() => run(skipDate(x.e!, true))}>
                    Skip
                  </Btn>
                )}
                <Btn tight label={`Open ${x.name}`} onClick={() => (x.e ? openExam(x.e) : openTask(x.t!))}>
                  Open
                </Btn>
              </span>
            }
          />
        ))}
      </ul>
      {l.length > 6 && (
        <button type="button" class="mini-btn lean" onClick={() => (allDates.value = !allDates.value)}>
          {allDates.value ? 'Show fewer' : `Show all ${l.length}`}
        </button>
      )}
      {!l.length && w.subs.length > 0 && (
        <p class="none">No dates yet. The day of the first exam is enough to begin with.</p>
      )}
    </Sec>
  );
}
const Weeks = () => {
  const l = weeksAhead(plan.value, planned.value),
    s = start();
  return (
    <Sec
      id="weeks"
      n="The weeks after this one"
      lead={null}
      what="Each stroke is one day, from Monday on. The taller it is, the more it holds."
      dial={
        <Small>
          <WeekRays l={(l[0]?.mins || []).map((m) => ({ m: m || 0, c: 'var(--sky)', n: '' }))} />
        </Small>
      }
    >
      <ul>
        {l.map((x) => {
          const open = x.mins.some((m) => m != null),
            on = s === x.from;
          return (
            <li key={x.from}>
              <button
                type="button"
                class="entry-part wk-week"
                disabled={!open}
                aria-pressed={on}
                onClick={() => {
                  from.value = on ? '' : x.from;
                  pick.value = '';
                  scrollTo({ top: 0 });
                }}
              >
                <Small>
                  <WeekRays l={x.mins.map((m) => ({ m: m || 0, c: 'var(--sky)', n: '' }))} />
                </Small>
                <span class="grow">
                  <b>
                    {Number(x.from.slice(8))} {monthShort(x.from) !== monthShort(x.to) ? monthShort(x.from) + ' ' : ''}
                    to {Number(x.to.slice(8))} {monthShort(x.to)}
                  </b>
                  <small>{x.say}</small>
                  {x.dates.length > 0 && (
                    <small class="wk-dates">
                      {x.dates
                        .slice(0, 3)
                        .map((y) => `${y.n}, ${shortDate(y.d).slice(0, 6).trim()}`)
                        .join('. ')}
                      {x.dates.length > 3 ? `. ${x.dates.length - 3} more` : ''}
                    </small>
                  )}
                </span>
                {open && <em>{on ? 'In sight' : 'Look'}</em>}
              </button>
            </li>
          );
        })}
      </ul>
    </Sec>
  );
};
const Missed = () => {
  const w = planned.value,
    p = plan.value,
    l = useMemo(() => movedSince(w, p), [w, p.today]);
  return (
    <Sec
      id="missed"
      n="Work you missed"
      lead={l.length ? `${many(l.length, 'thing')} moved to a later day.` : 'Nothing has moved.'}
      what={
        l.length
          ? 'It has a new place already. You need to do nothing.'
          : 'When something isn’t done, it moves to a later day by itself, and this page says where it went.'
      }
      dial={
        <Small>
          <Ring w={7} />
          {l.slice(0, 6).map((_, i) => (
            <Dot key={i} a={(i * 360) / Math.max(6, l.length)} s={8} c="var(--plum)" />
          ))}
        </Small>
      }
    >
      {l.length > 0 && (
        <ul class="wk-moved">
          {l.slice(0, 8).map((x) => (
            <li key={x.key}>{sayMoved(x, today.value)}</li>
          ))}
        </ul>
      )}
    </Sec>
  );
};
const Out = ({ v }: { v: WeekView }) => (
  <Sec
    id="out"
    n="Left out on purpose"
    lead={v.out.length ? null : 'Nothing is left out.'}
    what={
      v.out.length
        ? 'Not in the plan, because you said so. One tap brings it back.'
        : 'What you skip or pause is named here, so that nothing vanishes without a word.'
    }
    dial={
      <Small>
        <Pieces l={v.out.map(() => ({ f: 1, c: 'var(--rim)', dash: true }))} />
      </Small>
    }
  >
    {v.out.length > 0 && (
      <ul class="facts wk-out">
        {v.out.map((x) => (
          <li key={x.n + x.why}>
            <span class="t">
              <b>{x.n}</b>
              <small>{x.why[0].toUpperCase() + x.why.slice(1)}</small>
            </span>
            <Btn
              tight
              onClick={() => {
                const e = x.k === 'date' && world.value.dated.find((y) => y.id === x.id);
                if (e) run(skipDate(e, false));
                else if (x.k === 'sub')
                  change([{ b: 'study', id: x.id!, f: { off: null, why: null } }], `${x.n} is back in the plan`);
                else if (x.k === 'code')
                  change([{ b: 'setup', id: 'me', f: { k: 'me', nocode: null } }], 'Coding practice is back');
              }}
            >
              Bring back
            </Btn>
          </li>
        ))}
      </ul>
    )}
  </Sec>
);

export function Week() {
  const w = planned.value,
    p = plan.value,
    s = start(),
    days = p.days.filter((x) => x.d >= s).slice(0, 7),
    v = useMemo(() => weekView(p, w, s), [p, w, s]),
    wide = view.value.w >= 1100,
    away = s !== today.value,
    P: Record<string, () => JSX.Element> = {
      fits: () => <Fits v={v} />,
      aim: () => <Aim v={v} />,
      load: () => <Load v={v} />,
      hours: () => <Hours />,
      later: () => <Later />,
      weeks: () => <Weeks />,
      missed: () => <Missed />,
      out: () => <Out v={v} />,
    },
    ids = pageView(w, 'week')
      .parts.filter((x) => P[x.id])
      .map((x) => x.id),
    left = ['fits', 'aim', 'load', 'missed', 'weeks', 'out'];
  const sum = v.days.reduce((a, x) => a + x.plan + x.did, 0);
  if (phone.value) {
    const l = WEEK_PARTS,
      at = partOf('week', l),
      X = P.hours;
    return (
      <div class="wk">
        <PageSwitch page="week" l={l} say="What to see of the week" />
        {away && (
          <div class="row apart ph-away">
            <b>The week of {Number(s.slice(8))} {monthShort(s)}</b>
            <Btn tight onClick={() => { from.value = ''; pick.value = ''; }}>Back to this week</Btn>
          </div>
        )}
        {at === 'day' && (days.length ? <Strip days={days} /> : <div class="page wk-one"><p class="none">The plan doesn't reach these days yet.</p></div>)}
        {at === 'week' && (
          <div class="page wk-under">
            <p class="ph-say">{sum ? <><b>{long(sum)}</b> of study in these seven days.</> : 'Nothing is planned in these seven days yet.'}</p>
            <div>{ids.filter((x) => x !== 'hours').map((x) => { const Y = P[x]; return <Y key={x} />; })}</div>
            <TuneLink p="week" />
          </div>
        )}
        {at === 'hours' && <div class="page wk-under"><div><X /></div></div>}
      </div>
    );
  } // prettier-ignore
  return (
    <div class="wk">
      <header class="wk-title">
        <div>
          <h1>{away ? `The week of ${Number(s.slice(8))} ${monthShort(s)}` : 'The week ahead'}</h1>
          <p>
            {sum ? `${long(sum)} of study in these seven days. ` : 'Nothing is planned in these seven days yet. '}
            {wide ? 'Drag a task to another day, and the rest makes room.' : 'Tap a day to see it and to change it.'}
          </p>
        </div>
        {away ? (
          <Btn
            onClick={() => {
              from.value = '';
              pick.value = '';
            }}
          >
            Back to this week
          </Btn>
        ) : (
          <button
            type="button"
            class="wk-level"
            onClick={() => openSheet('How full this week is', () => <LoadSheet />)}
          >
            <Small>{level(v.load.level)}</Small>
            <span>
              <b>{LEVEL[v.load.level]}</b>
              <small>
                {v.load.suggest == null
                  ? 'Tap to change it'
                  : v.load.suggest < 0
                    ? 'A lighter one may suit you'
                    : v.load.suggest > 0
                      ? 'A little more would fit'
                      : 'A normal one fits again'}
              </small>
            </span>
          </button>
        )}
      </header>
      {!days.length ? (
        <div class="page wk-one">
          <p class="none">The plan doesn't reach these days yet.</p>
        </div>
      ) : wide ? (
        <>
          <Columns v={v} days={days} />
        </>
      ) : (
        <Strip days={days} />
      )}
      <div class="page wk-under">
        {wide ? (
          <>
            <div>
              {ids
                .filter((x) => left.includes(x))
                .map((x) => {
                  const X = P[x];
                  return <X key={x} />;
                })}
            </div>
            <div>
              {ids
                .filter((x) => !left.includes(x))
                .map((x) => {
                  const X = P[x];
                  return <X key={x} />;
                })}
            </div>
          </>
        ) : (
          <div>
            {ids.map((x) => {
              const X = P[x];
              return <X key={x} />;
            })}
          </div>
        )}
        <TuneLink p="week" />
      </div>
      <Ghost />
    </div>
  );
}
const WEEK_PARTS: [string, string][] = [
  ['day', 'Day by day'],
  ['week', 'This week'],
  ['hours', 'Timetable'],
];
const LoadSheet = () => {
  const v = weekView(plan.value, planned.value);
  return (
    <div class="stack">
      <p>{v.load.say}</p>
      <LoadPick v={v} />
      <p class="soft">
        Lighter means one session less each day, fuller one more. What is due stays. It is for this week only, and on
        Monday a normal week begins.
      </p>
      <Btn wide onClick={openTimes}>
        Change my hours for every week
      </Btn>
    </div>
  );
};

// ── exam dates that Cadence spaced out by itself
const guesses = () => world.value.dated.filter((e) => e.k === 'exam' && e.gs && e.d >= today.value);
export const openGuesses = () => openSheet('Exam dates', () => <Guesses />);
function Guesses() {
  const l = guesses();
  return (
    <div class="stack">
      <p class="soft">Cadence spaced these out from the first exam day. Correct them when the timetable is out.</p>
      {l.map((e) => (
        <Field label={e.n} key={e.id}>
          <input
            class="in"
            type="date"
            min={today.value}
            value={e.d}
            onChange={(x) =>
              val(x) >= today.value && saveDated(e, { d: val(x), gs: null }, `${e.n}: ${shortDate(val(x))}`)
            }
          />
        </Field>
      ))}
      {l.length ? (
        <Btn
          wide
          kind="main"
          onClick={() => {
            closeSheet(true);
            change(
              l.map((e) => ({ b: 'events', id: e.id, f: { gs: null } })),
              'Exam dates confirmed',
            );
          }}
        >
          {l.length === 1 ? 'This date is right' : 'These dates are right'}
        </Btn>
      ) : (
        <p>All dates are set.</p>
      )}
    </div>
  );
}
