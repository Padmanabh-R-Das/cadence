// The top of Today: the great wheel, what stands at its top, and the clock it turns into.
import { Inline } from './inline';
import { DESK, panelWidth, room, view } from './size';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { minute, plan } from '../data/plan';
import { clock, dayName, long, near } from '../model/dates';
import { Btn, buzz, Icon, subName } from './kit';
import { Act, asking, Counts, Did, Ending, Face, Middle } from './hour';
import { begin, goOn, large, planned, restOf, running, spent, stepsOf } from './live';
import { knows, atTop, backToNow, dayWord, DAY, Labels, top, turn, turnBy, Wheel } from './wheel';
import { DayPanel, notToday, openRow } from './today';
import { offerTour } from './tour';
import { Hint } from './hint';
import { Close } from './dayclose';
import { dayClose } from '../model/close';
import { buckets, world } from '../data/store';
import { arrived } from '../content/checks';

const part = (m: number) =>
  m < 300 ? 'night' : m < 720 ? 'morning' : m < 1020 ? 'afternoon' : m < 1260 ? 'evening' : 'night';

/** One line on the day: what it still holds, and when it ends. */
function Hello({ room }: { room: number }) {
  const p = plan.value,
    d = p.days[0],
    open = d.rows.filter((r) => r.type === 'session' && !r.done),
    last = open[open.length - 1],
    mins = open.reduce((a, r) => a + r.b - r.a, 0);
  return (
    <div class="hello" style={{ width: `${room}px` }}>
      <h1>
        {dayName(p.today)} {part(minute.value)}
      </h1>
      <p>
        {d.off
          ? 'A day off. Everything has moved on.'
          : open.length
            ? `${long(mins)} of study fits today. It ends at ${clock(last.b)}.`
            : 'Nothing is left for today.'}
      </p>
    </div>
  );
}

/** A session was run since the page opened. */
let ran = false;
const PAD = 28; // the margin of a page beside the column
export function Stage() {
  const r = running.value,
    on = !!r && large.value,
    h = view.value.h,
    desk = view.value.w >= DESK,
    w = room(on),
    phone = view.value.w < 760,
    // a short phone trims the crown of the wheel, so that the day's list still begins on the first screen
    short = phone && h <= 700,
    // on a laptop the wheel rises out of the page itself, and the day lies beside it as a list
    side = panelWidth(w),
    plate = desk ? w - 2 * PAD - side - 20 : w,
    tall = desk ? Math.max(500, Math.min(580, h - 104)) : 0,
    mid = desk ? PAD + plate / 2 : w / 2,
    size = Math.round(
      desk
        ? Math.min(1240, Math.max(700, plate * 1.22))
        : phone
          ? Math.max(600, w * 1.66)
          : Math.min(1400, Math.max(1080, w * 0.972)),
    ),
    band = size * (phone ? 0.042 : 0.032),
    topY = short ? 12 : phone ? 30 : desk ? 84 : 58,
    three = desk,
    high = h - (phone ? 56 + 84 : desk ? 20 : 84),
    D = Math.round(
      three
        ? Math.min(680, Math.max(400, high - 40), w - 660)
        : Math.min(phone ? 316 : 460, w - 28, Math.max(300, high * 0.62)),
    );
  const cy = three ? Math.max(high, D + 20) / 2 - 4 : D / 2 + 6,
    dy = cy - (topY + size / 2);
  useEffect(() => {
    document.body.classList.toggle('in-hour', on);
    if (!on) asking.value = false;
    if (on) scrollTo({ top: 0 });
    if (on) ran = true;
    // after a first session the cards about the clock; never a card while a countdown runs (offerTour sees to that)
    const t = setTimeout(() => {
      if (ran) offerTour('hour');
      offerTour('day');
    }, 900);
    return () => {
      clearTimeout(t);
      document.body.classList.remove('in-hour');
    };
  }, [on, !!r]);
  // the last task stays in the clock while the clock becomes the wheel again
  const last = useRef(r);
  if (r) last.current = r;
  const [gone, setGone] = useState(!on);
  useEffect(() => {
    if (on) return setGone(false);
    const t = setTimeout(() => setGone(true), 420);
    return () => clearTimeout(t);
  }, [on]);
  const c = r || last.current;
  // the lists beside the clock are built a picture after it: together they held a cheap phone too long
  const [rest, setRest] = useState(on);
  useEffect(() => {
    if (!on) return;
    let t = 0;
    const a = requestAnimationFrame(() => (t = window.setTimeout(() => setRest(true))));
    return () => {
      cancelAnimationFrame(a);
      clearTimeout(t);
    };
  }, [on]);
  return (
    <div
      class={`stage ${on ? 'on' : ''} ${phone ? 'phone' : ''}`}
      style={{
        '--D': `${D}px`,
        '--cy': `${cy}px`,
        minHeight: on ? `${three ? Math.max(high, D + 20) : 0}px` : desk ? `${tall + 40}px` : undefined,
        '--mid': `${mid}px`,
        '--plate': `${plate}px`,
        '--tall': `${tall}px`,
        '--rim-y': `${topY + band - 20}px`,
        '--sink': `${90 + (desk ? 20 + tall * 0.5 : phone ? 330 : 420)}px`,
        '--side': `${side}px`,
      }}
    >
      <div class="deep" aria-hidden={on}>
        <div
          class="disc"
          style={{
            width: `${size}px`,
            height: `${size}px`,
            top: `${topY + 90}px`,
            marginLeft: `${-size / 2}px`,
            transform: on && !phone ? `translate(${w / 2 - mid}px, ${dy}px) scale(${D / size})` : 'none',
          }}
        >
          <Wheel size={size} band={band} />
        </div>
      </div>
      {!on && (
        <>
          <svg
            class="needle"
            width="40"
            height="80"
            viewBox="0 0 40 80"
            aria-hidden="true"
            style={{ top: `${topY - (phone ? 20 : 30)}px` }}
          >
            <path d="M20 74V24" stroke="var(--late)" stroke-width="2" stroke-linecap="round" />
            <circle cx="20" cy="20" r="4.500" fill="var(--late)" />
          </svg>
          {!phone && (
            <Labels
              size={size}
              left={mid - size / 2}
              topY={topY}
              band={band}
              wide={desk ? PAD + plate : w}
              onOpen={openRow}
            />
          )}
          {!desk && (
            <Hello
              room={Math.max(
                120,
                Math.min(260, w / 2 - Math.sqrt(Math.max(0, (size / 2) ** 2 - (topY + size / 2 - 118) ** 2)) - 50),
              )}
            />
          )}
          <div class="mids">
            <Centre pad={desk ? 0 : topY + band * (short ? 2.5 : phone ? 3.4 : 2.85)} phone={phone} short={short} rings={short ? 136 : phone ? 196 : desk ? Math.min(220, tall - 330) : 220} />
          </div>
          {desk && <DayPanel />}
        </>
      )}
      {(on || !gone) && c && (
        <div class={`hour ${on ? '' : 'leaving'}`}>
          <div class="clock">
            {phone && (
              <button type="button" class="to-day" aria-label="Back to the day" onClick={() => (large.value = false)}>
                <Icon n="back" size={18} />
                Day
              </button>
            )}
            <Face size={D} secs={spent.value} whole={planned(c)} steps={stepsOf(c)} />
            <Middle r={c} small={!three} />
          </div>
          {!three && (
            <div class={`under ${asking.value ? 'asked' : ''}`}>
              <Act />
              <Ending r={c} />
            </div>
          )}
          {rest && <Did r={c} />}
          {rest && <Counts r={c} />}
        </div>
      )}
    </div>
  );
}

function Centre({ pad, phone, short, rings }: { pad: number; phone: boolean; short: boolean; rings: number }) {
  const t = turn.value,
    m = top.value,
    x = atTop(),
    r = x?.r,
    run = running.value,
    here = t === 0,
    mine = !!r && r.type === 'session' && !r.done,
    // worked out again only for another block or new data, not for every step of a turning wheel
    steps = useMemo(() => (r && mine ? stepsOf(r) : []), [r?.key, x?.d, mine, world.value, buckets.value, arrived.value]),
    n = r?.n || '',
    fit = n.length > 46 ? 's' : n.length > 26 ? 'm' : 'l',
    todo = steps.map((s, i) => ({ s, i })).filter((x) => !x.s.st),
    // three steps in full; a phone opens the others in place, a laptop counts them
    [opened, setOpened] = useState(''),
    [one, setOne] = useState(''),
    all = phone && opened === r?.key,
    // a short phone says the first step in full and numbers the next ones: a tap on a number says that step in its place
    row = short && !all && todo.length > 1,
    shown = all ? todo : todo.slice(0, row ? 1 : 3),
    left = todo.length - shown.length,
    picked = row ? todo.slice(1, 3).find((x) => x.s.id === one) : undefined;
  // another day: its name and the two times, said short, so that the line stays clear of the wheel's numbers
  const span = (a: number, b: number) => {
    const A = clock(a),
      B = clock(b);
    return `${A.slice(-2) === B.slice(-2) ? A.slice(0, -3) : A}–${B}`;
  };
  const other = !!x && x.day > 0 && !(x.day === 1 && minute.value >= 1440),
    day = other ? near(x.d, plan.value.today) : '';
  const when = !x
    ? ''
    : r!.running
      ? 'Running now'
      : here
        ? other
          ? `${day[0].toUpperCase()}${day.slice(1)}, ${span(r!.a, r!.b)}`
          : `${x.day === 0 && x.r.a <= minute.value && minute.value < x.r.b ? 'Now' : 'Next'}, ${clock(r!.a)} to ${clock(r!.b)}`
        : x.a <= m && m < x.b
          ? `${dayWord(m)}, ${span(r!.a, r!.b)}` // the block under the needle: its name below, its own times here
          : `${dayWord(m)}, ${clock(((m % DAY) + DAY) % DAY)}`;
  const inside = x && (here || (x.a <= m && m < x.b));
  // the day is over: the wheel holds what it became. Turned away from now, the middle reads the wheel again.
  const over = here && !run ? dayClose(world.value, plan.value.today, minute.value, plan.value.days[0].rows, !!plan.value.days[0].off) : null;
  if (over)
    return (
      <div class="centre closing" style={{ paddingTop: `${pad}px` }}>
        <Close c={over} size={rings} />
      </div>
    );
  return (
    <div class="centre" style={{ paddingTop: `${pad}px` }}>
      <div class="turner">
        <button type="button" class="icon" aria-label="Turn back" onClick={() => turnBy(-30)}>
          <Icon n="back" size={20} />
        </button>
        <p class="when" aria-live="polite">
          {when || 'Nothing more is planned'}
        </p>
        <button type="button" class="icon" aria-label="Turn on" onClick={() => turnBy(30)}>
          <Icon n="on" size={20} />
        </button>
      </div>
      {inside && r ? (
        <>
          <h2 class={fit}>
            <button type="button" onClick={() => openRow(r, x.d)}>
              {n}
            </button>
          </h2>
          {subName(r.s) && !n.includes(subName(r.s)) && <p class="of">{subName(r.s)}</p>}
          {mine && (!!r.sp || steps.some((s) => s.st)) && (
            <p class="of progress">
              {[
                r.sp ? `${long(r.sp)} done` : '',
                steps.length ? `${steps.filter((s) => s.st).length} of ${steps.length} steps` : '',
                `${long(r.b - r.a)} left`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {steps.length > 0 && (
            <ol class="plan-steps">
              {shown.map(({ s, i }) => (
                <li key={s.id}>
                  <b>{i + 1}</b>
                  <span>
                    <Inline t={s.n} />
                  </span>
                </li>
              ))}
              {picked && (
                <li key={picked.s.id} id="step-said">
                  <b>{picked.i + 1}</b>
                  <span>
                    <Inline t={picked.s.n} />
                  </span>
                </li>
              )}
              {row && (
                <li class="step-row">
                  {todo.slice(1, 3).map(({ s, i }) => (
                    <button type="button" key={s.id} aria-expanded={one === s.id} aria-label={`Step ${i + 1}: ${s.n}`} onClick={() => setOne(one === s.id ? '' : s.id)}>
                      {i + 1}
                    </button>
                  ))}
                  {todo.length > 3 && (
                    <button type="button" aria-label={`${todo.length - 3} more ${todo.length === 4 ? 'step' : 'steps'}`} onClick={() => setOpened(r!.key)}>
                      +{todo.length - 3}
                    </button>
                  )}
                </li>
              )}
              {!row && left > 0 && (
                <li class="more">
                  <b>+</b>
                  {phone ? (
                    <button type="button" onClick={() => setOpened(r!.key)}>
                      {left} more {left === 1 ? 'step' : 'steps'}
                    </button>
                  ) : (
                    <span>{left} more</span>
                  )}
                </li>
              )}
            </ol>
          )}
        </>
      ) : (
        <h2 class="m">{here ? 'Done for today' : 'Free time'}</h2>
      )}
      <div class="row go">
        {run && run === r ? (
          <Btn kind="main" onClick={() => (large.value = true)}>
            Open the clock
          </Btn>
        ) : mine && x!.day === 0 ? (
          <>
            <Btn
              kind="main"
              onClick={() => {
                buzz();
                backToNow();
                begin(r!);
              }}
            >
              {r!.sp ? 'Go on' : 'Start now'}
            </Btn>
            {(here || !phone) && <Btn onClick={() => notToday(r!)}>Not today</Btn>}
          </>
        ) : r?.done && x!.day === 0 && restOf(r) ? (
          // turned back to a task stopped with "Not yet": its rest can be gone on with from here
          <Btn
            kind="main"
            onClick={() => {
              buzz();
              backToNow();
              goOn(r);
            }}
          >
            Go on with the rest
          </Btn>
        ) : null}
        {!here && <Btn onClick={backToNow}>Back to now</Btn>}
      </div>
      {here && mine && (
        <Hint id="swipe" days={3} known={knows.value} cls="turn-hint" about="How to look ahead">
          {phone ? 'Swipe the wheel to look ahead' : 'Drag the wheel, or Shift + scroll, to look ahead'}
        </Hint>
      )}
    </div>
  );
}
