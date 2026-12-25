import { cantToday, dayOff, oneMore, removeItem, saveTask, tickTopic } from '../data/actions';
import { away, minute, moved, plan } from '../data/plan';
import { lateNews, sayMoved, semesterOver } from '../model/day';
import { buckets, change, history, toast, today, undo, world } from '../data/store';
import { addDays, clock, near, shortDate } from '../model/dates';
import type { Row } from '../model/planner';
import type { Task } from '../model/types';
import { openExam, openTask } from './forms';
import type { Word } from '../model/show';
import { Book } from './book';
import { begin, close, stepsOf } from './live';
import { backToNow } from './wheel';
import { view } from './size';
import { Stage } from './stage';
import { openMove } from './move';
import { openDay } from './weekday';
import { Btn, buzz, Chips, closeSheet, glide, openSheet, say, subName, tint } from './kit';

const act = (f: () => void) => {
  buzz();
  glide(f);
};

/** Finished without the clock: the same one question, so that the topic comes back on the right day. */
export function complete(r: Row) {
  if (r.kind === 'task') return act(() => close(r, 'alone'));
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
            <li key={x.id}>
              <b>{i + 1}</b>
              <span>{x.n}</span>
            </li>
          ))}
        </ol>
      )}
      {r.url && (
        <a class="btn wide" href={r.url} target="_blank" rel="noopener">
          Open
        </a>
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
  const step = history.value.find((x) => x.label === `Done: ${r.n}` && !x.undone);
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

function Line({ r, day }: { r: Row; day?: string }) {
  const m = minute.value,
    isToday = !day || day === today.value,
    past = isToday && r.type === 'busy' && r.b <= m;
  if (r.type === 'busy')
    return (
      <li>
        <div class={`line quiet ${past ? 'past' : ''}`}>
          <span />
          <span class="t">{r.n}</span>
          <span class="w">{clock(r.a)}</span>
        </div>
      </li>
    );
  return (
    <li>
      <button type="button" class={`line ${r.done ? 'done' : ''}`} style={tint(r.s)} onClick={() => openRow(r, day)}>
        <span class="dot" />
        <span>
          <span class="t">
            {r.n}
            {r.done && <span class="vh"> (done)</span>}
          </span>
          <span class="s" style={{ display: 'block' }}>
            {r.type === 'fixed'
              ? r.ev?.k === 'exam'
                ? 'Exam'
                : r.ev?.k === 'contest'
                  ? 'Contest'
                  : 'Event'
              : subName(r.s) ||
                (r.kind === 'code' || r.kind === 'again' ? 'Coding practice' : r.kind === 'recall' ? 'Recall' : 'Task')}
          </span>
        </span>
        <span class="w">{r.a < 0 ? 'All day' : clock(r.a)}</span>
      </button>
    </li>
  );
}

export function Today() {
  const p = plan.value,
    w = world.value,
    kept = p.days[0].rows.some((r) => r.done),
    gone = moved.value,
    over = semesterOver(w, p.today),
    news = lateNews(w, p),
    msg = Object.values(buckets.value.setup || {}).find(
      (x) => x.id === 'msg' && x.k === 'msg' && !x.del && x.d === p.today,
    );
  return (
    <div class="today-page">
      <Stage />
      <div class="notes">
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
          gone.length > 0 &&
          !kept && (
            <div class="notice">
              <span>
                {gone.length === 1
                  ? sayMoved(gone[0], p.today)
                  : `${gone[0].n} and ${gone.length - 1} more have found a new place.`}
              </span>
              <Btn kind="bare" tight onClick={() => openSheet('What moved', () => <Moved />)}>
                See
              </Btn>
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
      <Book wide={view.value.w >= 960} />
    </div>
  );
}

/** Today in order, on the page "Hour by hour". */
export function HourList() {
  const p = plan.value,
    d = p.days[0],
    open = d.rows.filter((r) => r.type === 'session' && !r.done),
    next = p.days.slice(1).find((x) => x.rows.some((r) => r.type === 'session')),
    first = next?.rows.find((r) => r.type === 'session');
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
      <ol class="order" aria-label="Today">
        {d.rows.map((r) => (
          <Line key={r.key + r.a} r={r} />
        ))}
      </ol>
      {!d.rows.length && <p class="none">Today is empty. Add a subject in Subjects, or anything with Add.</p>}
      {!open.length && first && next && (
        <p class="none">
          {near(next.d, p.today) === 'tomorrow' ? 'Tomorrow' : near(next.d, p.today)} opens with {first.n},{' '}
          {clock(first.a)}.
        </p>
      )}
      {d.focus && (
        <p class="none">
          Until {shortDate(d.focus.d)}, only {subName(d.focus.s) || d.focus.n} is planned. Everything else waits. You
          can change this in Study times.
        </p>
      )}
      <div class="row">
        <Btn tight onClick={() => openDay(p.today)}>
          Change today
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
const Moved = () => {
  const l = moved.value;
  return (
    <ul class="list">
      {l.length ? (
        l.map((x) => (
          <li key={x.key} class="line quiet">
            <span class="t">{sayMoved(x, today.value)}</span>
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
