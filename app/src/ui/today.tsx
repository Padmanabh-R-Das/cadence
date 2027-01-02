import { useEffect, useRef, useState } from 'preact/hooks';
import { answerOn, backDay } from '../model/parts/answers';
import { openProblem, SAID } from './practice-bits';
import { mark } from '../data/practice';
import { HOWS } from './record';
import { doneState, oneRowEach, type ListRow } from '../model/todaylist';
import { Inline } from './inline';
import { cantToday, dayOff, oneMore, removeItem, saveTask, tickTopic } from '../data/actions';
import { away, minute, moved, movedNews, plan, readMoves } from '../data/plan';
import { lateNews, sayMoved, semesterOver } from '../model/day';
import { buckets, change, history, toast, today, undo, world } from '../data/store';
import { addDays, clock, dayName, long, monthName, near, shortDate } from '../model/dates';
import type { Row } from '../model/planner';
import type { Task } from '../model/types';
import { openExam, openTask } from './forms';
import type { Word } from '../model/show';
import { Book, opened } from './book';
import { PageSwitch, partOf, phone } from './phone';
import { begin, close, goOn, large, restOf, stepsOf } from './live';
import { backToNow, blocks, colourOf, preview, sample, turn } from './wheel';
import { dayClose } from '../model/close';
import { effect } from '@preact/signals';
import { DESK, view } from './size';
import { SettleRow } from './settle';
import { Stage } from './stage';
import { openMove } from './move';
import { openPlanText } from './plan-text';
import { openDay } from './weekday';
import { Btn, buzz, Chips, closeSheet, Icon, openSheet, say, subName, tint } from './kit';
import { breakNow, breakPicks } from '../model/breaks';
import { breakLen, lastSitting } from '../model/planner';
import { more } from '../data/more';
import { parts } from '../data/parts';
import { clock as running } from '../data/session';
import { openPart } from './book';

// A tick or a move is drawn at once, and the mark fills with its own short motion. A crossfade of the whole page (a view
// transition) took a picture of every pane first, and held a cheap phone for a third of a second.
const act = (f: () => void) => {
  buzz();
  f();
};

/** The problem a row of practice is about. A finished row keeps only its key, not the problem's id. */
function problemOf(r: Row) {
  if (r.kind !== 'code' && r.kind !== 'again') return null;
  const key = r.ref?.[0] || r.key.slice(r.key.indexOf(':') + 1);
  return {
    key,
    n: r.n.replace(/^Solve again: /, ''),
    url: r.url || String(world.value.probs.get(key)?.url || ''),
    lv: '',
  };
}
/** What was answered, and when it returns: the same words as Practice. */
function answeredRow(r: Row) {
  const x = problemOf(r),
    m = x && answerOn(world.value, x.key, today.value),
    nx = x && world.value.probs.get(x.key)?.nx;
  return m ? `${SAID[m]}${nx ? ` · comes back ${backDay(nx, today.value)}` : ''}` : '';
}
/** Finished without the clock: the same one question, so that the topic comes back on the right day. */
export function complete(r: Row) {
  if (r.kind === 'task') return act(() => close(r, 'alone'));
  const prob = problemOf(r);
  if (prob)
    return openSheet('How did it go?', () => (
      <div class="stack">
        <p class="soft">{r.n}</p>
        <div class="answers wide">
          {HOWS.map(([h, n]) => (
            <button
              type="button"
              class="answer"
              key={h}
              onClick={() => {
                closeSheet(true);
                act(() => mark(prob, h));
              }}
            >
              <b>{n}</b>
            </button>
          ))}
        </div>
        <Btn wide onClick={() => closeSheet(true)}>
          Haven't done it
        </Btn>
      </div>
    ));
  openSheet('Could you do this on your own now?', () => (
    <div class="stack">
      <p class="soft">{r.n}</p>
      <div class="answers wide">
        {(
          [
            ['alone', 'Yes, alone', 'It comes back later'],
            ['help', 'With help', 'It comes back in a few days'],
            ['not', 'Not yet', 'It comes back tomorrow'],
          ] as [Word, string, string][]
        ).map(([w, n, d]) => (
          <button
            type="button"
            class="answer"
            key={w}
            onClick={() => {
              closeSheet(true);
              act(() => close(r, w));
            }}
          >
            <b>{n}</b>
            <small>{d}</small>
          </button>
        ))}
      </div>
      <p class="soft">
        Without the clock this rests on your word. Start it next time and show one step, and Cadence knows better when
        to bring it back.
      </p>
    </div>
  ));
}

export function openRow(r: Row, day = plan.value.today) {
  if (r.type === 'fixed') return openExam(r.ev!);
  openSheet(r.n, () => <RowSheet r={r} day={day} />);
}
function RowSheet({ r, day }: { r: Row; day: string }) {
  const w = world.value,
    t = r.kind === 'task' ? w.tasks.find((x) => x.id === r.ref?.[0]) : null,
    isToday = day === today.value,
    canMove = r.kind === 'learn' || (r.kind === 'task' && !t?.rep);
  const days = Array.from({ length: 6 }, (_, i) => addDays(today.value, i + (isToday ? 1 : 0))).filter(
    (d) => d !== day,
  );
  return (
    <div class="stack">
      <p class="soft">
        {[subName(r.s), `${clock(r.a)} to ${clock(r.b)}`, isToday ? '' : near(day, today.value)]
          .filter(Boolean)
          .join(', ')}
      </p>
      {!!r.sp && !r.done && (
        <p>
          <b>{long(r.sp)} done so far.</b> {long(r.b - r.a)} is planned for the rest.
        </p>
      )}
      {(r.why || r.how) && (
        <p>
          {r.why && <b>Why now: </b>}
          {r.why || r.how}
        </p>
      )}
      {r.kind === 'revise' || r.kind === 'recall' ? (
        <ul class="list">
          {(r.ref || []).map((id) => (
            <li key={id} class="line quiet">
              <span class="dot" style={tint(w.tops.find((x) => x.id === id)?.s)} />
              <span class="t">{w.tops.find((x) => x.id === id)?.n}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {!r.done && r.type === 'session' && (
        <ol class="plan-steps">
          {stepsOf(r).map((x, i) => (
            <li key={x.id} class={x.st ? 'did' : ''}>
              <b>{x.st ? <Icon n="tick" size={14} /> : i + 1}</b>
              <span>
                <Inline t={x.n} />
              </span>
            </li>
          ))}
        </ol>
      )}
      {r.url && (
        <a class="btn wide" href={r.url} target="_blank" rel="noopener">
          Open
        </a>
      )}
      {r.done && problemOf(r) && (
        <>
          {answeredRow(r) && <p>{answeredRow(r)}</p>}
          <Btn
            wide
            onClick={() => {
              closeSheet(true);
              openProblem(problemOf(r)!);
            }}
          >
            Change
          </Btn>
        </>
      )}
      {r.done ? (
        <Finished r={r} />
      ) : (
        <>
          {isToday && (
            <Btn
              kind="main"
              wide
              onClick={() => {
                closeSheet(true);
                backToNow();
                begin(r);
              }}
            >
              Start this now
            </Btn>
          )}
          <Btn
            wide
            onClick={() => {
              closeSheet(true);
              complete(r);
            }}
          >
            {isToday ? 'Done' : 'I already did this'}
          </Btn>
          {isToday && (
            <Btn
              wide
              onClick={() => {
                closeSheet(true);
                notToday(r);
              }}
            >
              Not today
            </Btn>
          )}
          {canMove && (
            <div class="stack tight">
              <b>Move it to</b>
              <small class="soft">You see what it changes before it is done.</small>
              <Chips
                label="Move it to"
                options={days.map((d) => [
                  d,
                  near(d, today.value) === 'today'
                    ? 'Today'
                    : near(d, today.value) === 'tomorrow'
                      ? 'Tomorrow'
                      : shortDate(d),
                ])}
                value={null}
                onPick={(d) => openMove(r, day, d)}
              />
            </div>
          )}
          {t && (
            <Btn kind="bare" wide onClick={() => openTask(t)}>
              Edit this task
            </Btn>
          )}
        </>
      )}
    </div>
  );
}
function Finished({ r }: { r: Row }) {
  const step = history.value.find((x) => x.label === `Done: ${r.n}` && !x.undone),
    // a task stopped with "Not yet" is kept, not finished, and its rest can be gone on with at any time
    rest = restOf(r);
  if (rest)
    return (
      <>
        <p>
          <b>Not finished yet.</b> The rest is planned {rest.when}.
        </p>
        <Btn
          kind="main"
          wide
          onClick={() => {
            closeSheet(true);
            backToNow();
            goOn(r);
          }}
        >
          Go on with the rest now
        </Btn>
      </>
    );
  return (
    <>
      <p class="soft">Finished.</p>
      {step && (
        <Btn
          wide
          onClick={() => {
            closeSheet(true);
            act(() => undo(step.id));
          }}
        >
          Undo
        </Btn>
      )}
    </>
  );
}
/** One tap, no reason asked. The message says where it went. */
export function notToday(r: Row) {
  act(() => {
    cantToday(r);
    const ref = r.ref?.[0],
      day =
        ref &&
        plan.value.days.find((d, i) => i > 0 && d.rows.some((x) => x.type === 'session' && x.ref?.includes(ref)));
    if (day && toast.value) toast.value = { ...toast.value, text: `Moved to ${near(day.d, today.value)}: ${r.n}` };
  });
}

/** One thing of today: tick it, or open it. The second line says what it belongs to, the third why it stands here. */
function Line({ r, now }: { r: ListRow; now: boolean }) {
  const [ask, set] = useState(false);
  if (r.type === 'busy')
    return (
      <li class={`dl quiet ${r.b <= minute.value ? 'past' : ''}`}>
        <span class="w">{clock(r.a)}</span>
        <span class="t">{r.n}</span>
      </li>
    );
  const what =
      r.type === 'fixed'
        ? r.ev?.k === 'exam'
          ? 'Exam'
          : r.ev?.k === 'contest'
            ? 'Contest'
            : 'Event'
        : subName(r.s) ||
          (r.kind === 'code' || r.kind === 'again' ? 'Practice' : r.kind === 'recall' ? 'Recall' : 'Task'),
    why = r.why || (r.kind === 'task' ? r.how : ''),
    state = doneState(r, !!r.done && r.kind === 'task' && !!restOf(r)),
    spent = r.dm ?? r.b - r.a,
    prob = problemOf(r),
    said = r.done && prob ? answeredRow(r) : '';
  return (
    <li
      data-row={r.key}
      class={`dl ${r.done ? 'done' : ''} ${state === 'part' ? 'part' : ''} ${now ? 'now' : ''}`}
      style={{ '--c': colourOf(r) }}
    >
      <span class="w">{r.a < 0 ? 'All day' : clock(r.a)}</span>
      <button type="button" class="t" onClick={() => openRow(r)}>
        <b>{r.n}</b>
        <small>
          <i />
          {what}
          {r.a >= 0 &&
            r.b > r.a &&
            `, ${long(spent)}${(r.sits || 1) > 1 ? ` in ${r.sits} sittings` : ''}${r.sp && !r.done ? ` left, ${long(r.sp)} done` : ''}`}
          {state === 'part' && ', not finished yet'}
          {said && `, ${said}`}
        </small>
        {why && !r.done && (now || !phone.value) && <em>{why}</em>}
      </button>
      {r.type === 'session' &&
        (state === 'part' ? (
          <span class="dl-tick part" role="img" aria-label="Stopped for now, not finished">
            <Icon n="tick" size={16} />
          </span>
        ) : r.done ? (
          <span class="dl-tick" role="img" aria-label="Done">
            <Icon n="tick" size={16} />
          </span>
        ) : (
          <button
            type="button"
            class="dl-tick"
            aria-label={`Done: ${r.n}`}
            aria-expanded={prob ? ask : undefined}
            title="Done"
            onClick={() => (prob && !r.running ? set(!ask) : complete(r))}
          >
            <Icon n="tick" size={16} />
          </button>
        ))}
      {ask && prob && !r.done && (
        <span class="dl-ask" role="group" aria-label={`How did ${prob.n} go?`}>
          <span>How did it go?</span>
          {HOWS.map(([h, n]) => (
            <Btn
              tight
              key={h}
              label={`${prob.n}: ${n}`}
              onClick={() => {
                set(false);
                act(() => mark(prob, h));
              }}
            >
              {n}
            </Btn>
          ))}
          <Btn tight kind="bare" onClick={() => set(false)}>
            Haven't done it
          </Btn>
        </span>
      )}
    </li>
  );
}
/** What the plan moved that the student hasn't answered yet. What happened today is news at any time, what yesterday left over
 *  only until the first work is done. */
const unread = () => {
  const p = plan.value,
    kept = p.days[0].rows.some((r) => r.done);
  return { kept, gone: movedNews.value.filter((x) => !kept || x.from.d === p.today) };
};
const seeMoved = () => {
  openSheet('What moved', () => <Moved />);
  readMoves();
};
/** On a phone the notice waits under the list, so the day's header says that something moved. */
function MovedChip() {
  const { kept, gone } = unread();
  if (!phone.value || !gone.length || (away.value >= 2 && !kept)) return null;
  return (
    <button type="button" class="chip moved-chip" onClick={seeMoved}>
      {gone.length} moved · See
    </button>
  );
}
/** The wheel holds the day's close: the list and its header do not say again that nothing is left. */
const useClosed = () => {
  const p = plan.value,
    d = p.days[0];
  return !!dayClose(world.value, p.today, minute.value, d.rows, !!d.off) && !running.value && !turn.value;
};
/** Lights the row of the hour under the wheel's needle while the wheel is away from now. */
function light() {
  // (the row goes by the same minute as the wheel's middle)
  const m = preview.value === null ? null : (sample.value?.now ?? minute.value) + turn.value,
    x = m === null ? null : blocks().find((b) => b.r.type !== 'busy' && b.a <= m && m < b.b),
    key = x?.r.key.split('@')[0];
  // tomorrow's rows only stand here on a laptop
  document.querySelectorAll<HTMLElement>('.day-panel [data-row]').forEach((li) => {
    li.classList.toggle('lit', !!x && x.day === ('next' in li.dataset ? 1 : 0) && li.dataset.row === key);
  });
}
/** The day as a list, beside the wheel on a laptop and under it on a phone. */
export function DayPanel() {
  const p = plan.value,
    d = p.days[0],
    open = d.rows.filter((r) => r.type === 'session' && !r.done),
    mins = open.reduce((a, r) => a + r.b - r.a, 0),
    list = useRef<HTMLDivElement>(null),
    closed = useClosed();
  // the row of the hour under the wheel's needle lights up while the wheel is held. A class, not a redraw: it changes often.
  useEffect(() => effect(light), []);
  // the wheel may stay turned while the list is drawn again, which takes the class off: put it back
  useEffect(light);
  // what is over is above: the list begins with what is now
  useEffect(() => {
    const el = list.current,
      at = el?.querySelector<HTMLElement>('.now');
    if (el && at && el.scrollHeight > el.clientHeight) el.scrollTop = Math.max(0, at.offsetTop - 48);
  }, [open[0]?.key]);
  return (
    <section class="day-panel" aria-label="Today as a list">
      <header>
        <h1>
          {dayName(p.today)}, {Number(p.today.slice(8))} {monthName(p.today)}
        </h1>
        <p>
          {d.off
            ? 'A day off. Everything has moved on.'
            : open.length
              ? `${long(mins)} of study, until ${clock(open[open.length - 1].b)}`
              : closed
                ? '' // the day's close, above, says it
                : 'Nothing is left for today.'}
        </p>
        <MovedChip />
      </header>
      <div class="day-list" ref={list}>
        <HourList />
        {view.value.w >= DESK && <NextRows />}
      </div>
    </section>
  );
}

/** Beside the wheel there is room for what comes after today: the next day that holds study. */
function NextRows() {
  const p = plan.value,
    x = p.days.slice(1).find((d) => d.rows.some((r) => r.type !== 'busy'));
  if (!x) return null;
  return (
    <section class="next-day">
      <h2>{near(x.d, p.today) === 'tomorrow' ? 'Tomorrow' : shortDate(x.d)}</h2>
      <ol class="dls">
        {oneRowEach(x.rows)
          .filter((r) => r.type !== 'busy')
          .map((r) => (
            <li class="dl" data-row={r.key} data-next="" key={r.key + r.a} style={{ '--c': colourOf(r) }}>
              <span class="w">{r.a < 0 ? 'All day' : clock(r.a)}</span>
              <button type="button" class="t" onClick={() => openRow(r, x.d)}>
                <b>{r.n}</b>
                <small>
                  <i />
                  {subName(r.s) || (r.type === 'fixed' ? 'Date' : 'Task')}
                  {r.a >= 0 && r.b > r.a && `, ${long(r.b - r.a)}`}
                </small>
              </button>
            </li>
          ))}
      </ol>
    </section>
  );
}

export function Today() {
  const p = plan.value,
    w = world.value,
    { kept, gone } = unread(),
    over = semesterOver(w, p.today),
    news = lateNews(w, p),
    msg = Object.values(buckets.value.setup || {}).find(
      (x) => x.id === 'msg' && x.k === 'msg' && !x.del && x.d === p.today,
    );
  const ph = phone.value,
    part = ph ? partOf('today', DAY_PARTS) : '',
    alone = ph && !!opened.value; // a part that is open has the whole phone
  if (alone) return <Book wide={false} />;
  return (
    <div class="today-page">
      <Stage />
      <div class="notes">
        <BreakCard />
        {msg && (
          <div class="notice">
            <span>
              <b>From your AI</b>
              <br />
              {String(msg.n)}
            </span>
            <Btn kind="bare" tight onClick={() => change([{ b: 'setup', id: 'msg', f: { del: 1 } }])}>
              OK
            </Btn>
          </div>
        )}
        {away.value >= 2 && !kept ? (
          <WelcomeBack />
        ) : (
          gone.length > 0 && (
            <div class="notice">
              <span>
                {gone.length === 1
                  ? sayMoved(gone[0], p.today)
                  : `${gone[0].n} and ${gone.length - 1} more have found a new place.`}
              </span>
              <span class="row keep" style={{ gap: 0 }}>
                <Btn kind="bare" tight onClick={seeMoved}>
                  See
                </Btn>
                <Btn kind="bare" tight label="OK, I know what moved" onClick={readMoves}>
                  OK
                </Btn>
              </span>
            </div>
          )
        )}
        {news.map((x) => (
          <Overdue key={x.t.id} t={x.t} />
        ))}
        {over && (
          <div class="notice">
            <span>
              <b>The semester is over.</b>
              <br />
              Your last exam was on {shortDate(over.last)}. Practice and your own tasks go on. Add the new subjects when
              you know them.
            </span>
            <a class="btn tight" href="#subjects">
              Subjects
            </a>
          </div>
        )}
      </div>
      {ph && !large.value && <PageSwitch page="today" l={DAY_PARTS} say="What to see of today" />}
      {view.value.w < DESK && !large.value && part !== 'parts' && <DayPanel />}
      {(!ph || (part === 'parts' && !large.value)) && <Book wide={view.value.w >= 960} />}
    </div>
  );
}
const DAY_PARTS: [string, string][] = [
  ['day', 'The day'],
  ['parts', 'Your parts'],
];

/** Today in order, on the page "Hour by hour". */
export function HourList() {
  const p = plan.value,
    d = p.days[0],
    open = d.rows.filter((r) => r.type === 'session' && !r.done),
    next = p.days.slice(1).find((x) => x.rows.some((r) => r.type === 'session')),
    first = next?.rows.find((r) => r.type === 'session'),
    closed = useClosed();
  if (d.off)
    return (
      <div class="stack">
        <p class="none">A day off. Everything has moved to the coming days.</p>
        <div>
          <Btn onClick={() => dayOff(p.today, false)}>I want to study after all</Btn>
        </div>
      </div>
    );
  return (
    <>
      <ol class="dls" aria-label="Today">
        {oneRowEach(d.rows).map((r) => (
          <Line key={r.key + r.a} r={r} now={r === open[0]} />
        ))}
      </ol>
      {!d.rows.length && !closed && (
        <p class="none">
          {world.value.subs.length
            ? 'Nothing left for today.'
            : 'Today is empty. Add a subject in Subjects, or anything with Add.'}
        </p>
      )}
      {!closed && !open.length && first && next && (
        <p class="none">
          {/* past midnight the next day is already here: its time says it, not "tomorrow" */}
          {near(next.d, p.today) !== 'tomorrow'
            ? near(next.d, p.today)
            : minute.value >= 1440
              ? 'The next block'
              : 'Tomorrow'}{' '}
          opens with {first.n}, {clock(first.a)}.
        </p>
      )}
      {d.focus && (
        <p class="none">
          Until {shortDate(d.focus.d)}, only {subName(d.focus.s) || d.focus.n} is planned. Everything else waits. You
          can change this in Study times.
        </p>
      )}
      <SettleRow />
      <div class="row">
        <Btn tight onClick={() => openDay(p.today)}>
          Change today
        </Btn>
        <Btn tight onClick={() => openPlanText('today')}>
          Copy as text
        </Btn>
        {!open.length && (
          <Btn
            tight
            onClick={() =>
              act(() => {
                oneMore();
                if (!plan.value.days[0].rows.some((r) => r.type === 'session' && !r.done))
                  say('Everything you have is already planned or done.');
              })
            }
          >
            One more session
          </Btn>
        )}
      </div>
    </>
  );
}

function WelcomeBack() {
  const p = plan.value,
    bad = p.fits.filter((f) => !f.fits);
  return (
    <div class="card stack tight" style={{ paddingBlock: '16px 18px', marginBottom: '14px' }}>
      <h2>Welcome back</h2>
      <p>
        Your missed work is already spread over the coming days.{' '}
        {bad.length
          ? `Not everything fits before ${bad[0].ev.n}.`
          : p.fits.length
            ? 'Everything still fits before your exams.'
            : ''}{' '}
        Today is short: just start.
      </p>
      <div class="row">
        <Btn tight onClick={() => openSheet('What moved', () => <Moved />)}>
          See what moved
        </Btn>
        <Btn tight onClick={() => openSheet('Already did some of it?', () => <DidAnyway />)}>
          I did some of it
        </Btn>
      </div>
    </div>
  );
}
const placeOf = (d: string, a: number | null) => {
  const n = near(d, today.value);
  return `${n[0].toUpperCase()}${n.slice(1)}${a == null ? '' : `, ${clock(a)}`}`;
};
/** Each with its old place and its new one, in the order in which they come. */
const Moved = () => {
  const l = [...moved.value].sort((x, y) => {
    const at = (m: typeof x) => (m.to ? m.to.d + String(m.to.a).padStart(5, '0') : 'z');
    return at(x) < at(y) ? -1 : 1;
  });
  return (
    <ul class="list">
      {l.length ? (
        l.map((x) => (
          <li key={x.key} class="mv">
            <b>{x.n}</b>
            <s>
              <span class="vh">Before: </span>
              {placeOf(x.from.d, x.from.a)}
            </s>
            {x.to ? (
              <span>
                <span class="vh">Now: </span>
                {placeOf(x.to.d, x.to.a)}
              </span>
            ) : (
              <span class="soft">No longer planned</span>
            )}
          </li>
        ))
      ) : (
        <li class="empty">Nothing was left over.</li>
      )}
    </ul>
  );
};
function DidAnyway() {
  const w = world.value,
    l = w.tops.filter((t) => !t.d && w.subs.some((s) => s.id === t.s && !s.off)),
    next = w.subs.flatMap((s) => l.filter((t) => t.s === s.id).slice(0, 3));
  return (
    <div>
      <p class="soft">Tap what you finished. It leaves the plan and comes back for recall.</p>
      <ul>
        {next.map((t) => (
          <li key={t.id} class="check" style={tint(t.s)}>
            <button
              type="button"
              role="checkbox"
              class="tick"
              aria-checked="false"
              aria-label={t.n}
              onClick={() => tickTopic(t.id, true)}
            />
            <span class="n">
              {t.n}
              <small>{subName(t.s)}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
/** Said once, on the day it becomes late, and never again: it already has its place in the plan. */
const late = (t: Task) => {
  const to = lateNews(world.value, plan.value).find((x) => x.t.id === t.id)?.to;
  return to ? `It is planned for ${near(to, today.value)} now.` : '';
};
function Overdue({ t }: { t: Task }) {
  return (
    <div class="notice">
      <span>
        <b class="late">Was due {near(t.due!, today.value)}</b>
        <br />
        {t.n}. {late(t)}
      </span>
      <span class="row keep" style={{ gap: 0 }}>
        <Btn kind="bare" tight onClick={() => act(() => saveTask(t.id, { d: today.value }, 'Done: ' + t.n))}>
          Done
        </Btn>
        <Btn kind="bare" tight onClick={() => openTask(t)}>
          New date
        </Btn>
        <Btn kind="bare" tight onClick={() => removeItem('tasks', t.id, t.n)}>
          Remove
        </Btn>
      </span>
    </div>
  );
}

/** Free time in a planned break: three small things from the student's own lists, gone when the break ends. */
function BreakCard() {
  const p = plan.value,
    b = breakNow(
      p.days[0].rows,
      minute.value,
      !!running.value && running.value.state !== 'forgotten',
      lastSitting(world.value.days.get(p.today)),
      breakLen(world.value.me.brk, world.value.days.get(p.today)?.sw?.length || 1),
    );
  if (!b) return null;
  const pt = parts.value,
    l = breakPicks(b, {
      finds: more.value.finds,
      doubts: pt.doubts,
      thoughts: pt.thoughts,
      slips: pt.wrongs,
      seed: Number(p.today.replace(/-/g, '')) + b.from,
    });
  return (
    <section class="notice break-card" aria-label="Your break">
      <span>
        <b>A break, until {clock(b.to)}</b>
        <br />
        <small class="soft">{b.m} min. Pick one, or just rest.</small>
      </span>
      <ul class="stack tight">
        {l.map((x) => (
          <li key={x.kind + (x.id || '')} class="row apart keep">
            <span class="grow">
              <b>{x.n}</b>
              <br />
              <small class="soft">{x.say}</small>
            </span>
            {x.part === 'research' ? (
              <Btn tight kind="bare" onClick={() => (location.hash = '#research')}>
                Open
              </Btn>
            ) : x.part ? (
              <Btn tight kind="bare" onClick={() => openPart(x.part!)}>
                Open
              </Btn>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
