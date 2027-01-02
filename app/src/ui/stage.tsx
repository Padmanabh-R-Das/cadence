// The top of Today: the great wheel, what stands at its top, and the clock it turns into.
import { Inline } from './inline';
import { DESK, panelWidth, room, view } from './size';
import { useEffect, useRef, useState } from 'preact/hooks';
import { minute, plan } from '../data/plan';
import { clock, dayName, long, near } from '../model/dates';
import { Btn, buzz, Icon, subName } from './kit';
import { Act, asking, Counts, Did, Ending, Face, Middle } from './hour';
import { begin, goOn, large, planned, restOf, running, spent, stepsOf } from './live';
import { knows, atTop, backToNow, dayWord, DAY, Labels, top, turn, turnBy, Wheel } from './wheel';
import { DayPanel, notToday, openRow } from './today';
import { offerTour } from './tour';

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
    // on a laptop the wheel rises out of the page itself, and the day lies beside it as a list
    side = panelWidth(w),
    plate = desk ? w - 2 * PAD - side - 20 : w,
    tall = desk ? Math.max(500, Math.min(660, h - 104)) : 0,
    mid = desk ? PAD + plate / 2 : w / 2,
    size = Math.round(
      desk
        ? Math.min(1240, Math.max(700, plate * 1.22))
        : phone
          ? Math.max(600, w * 1.66)
          : Math.min(1400, Math.max(1080, w * 0.972)),
    ),
    band = size * (phone ? 0.042 : 0.032),
    topY = phone ? 30 : desk ? 84 : 58,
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
            <Centre pad={desk ? 0 : topY + band * (phone ? 3.4 : 2.85)} phone={phone} />
          </div>
          {desk && <DayPanel />}
        </>
      )}
      {(on || !gone) && c && (
        <div class={`hour ${on ? '' : 'leaving'}`}>
          <div class="clock">
            <Face size={D} secs={spent.value} whole={planned(c)} steps={stepsOf(c)} />
            <Middle r={c} small={!three} />
          </div>
          {!three && (
            <div class={`under ${asking.value ? 'asked' : ''}`}>
              <Act />
              <Ending r={c} />
            </div>
          )}
          <Did r={c} />
          <Counts r={c} />
        </div>
      )}
    </div>
  );
}

function Centre({ pad, phone }: { pad: number; phone: boolean }) {
  const t = turn.value,
    m = top.value,
    x = atTop(),
    r = x?.r,
    run = running.value,
    here = t === 0,
    mine = !!r && r.type === 'session' && !r.done,
    steps = r && mine ? stepsOf(r) : [],
    n = r?.n || '',
    fit = n.length > 46 ? 's' : n.length > 26 ? 'm' : 'l',
    todo = steps.map((s, i) => ({ s, i })).filter((x) => !x.s.st),
    // a phone shows two steps, so that the day's list is on the first screen; a tap opens the others in place
    [opened, setOpened] = useState(''),
    shown = phone ? (opened === r?.key ? todo : todo.slice(0, 2)) : todo.slice(0, 3),
    left = todo.length - shown.length;
  const when = !x
    ? ''
    : r!.running
      ? 'Running now'
      : here
        ? `${x.day === 0 && x.r.a <= minute.value && minute.value < x.r.b ? 'Now' : 'Next'}, ${x.day && !(x.day === 1 && minute.value >= 1440) ? near(x.d, plan.value.today) + ' ' : ''}${clock(r!.a)} to ${clock(r!.b)}`
        : `${dayWord(m)}, ${clock(((m % DAY) + DAY) % DAY)}`;
  const inside = x && (here || (x.a <= m && m < x.b));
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
            <ol class={`plan-steps ${opened === r.key ? 'all' : ''}`}>
              {shown.map(({ s, i }) => (
                <li key={s.id}>
                  <b>{i + 1}</b>
                  <span>
                    <Inline t={s.n} />
                  </span>
                </li>
              ))}
              {left > 0 && (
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
      {here && mine && !knows.value && (
        <p class="turn-hint">{phone ? 'Swipe the wheel to look ahead' : 'Drag the wheel, or Shift + scroll, to look ahead'}</p>
      )}
    </div>
  );
}
