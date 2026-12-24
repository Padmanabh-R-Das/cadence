import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import {
  busyOnce,
  cantToday,
  dayChange,
  dayOff,
  finish,
  lighter,
  moreTime,
  moveTo,
  oneMore,
  pause,
  removeItem,
  saveTask,
  start,
  tickTopic,
  type Recalled,
} from '../data/actions';
import { minute, moved, away, plan } from '../data/plan';
import { buckets, change, history, tick, toast, today, undo, world } from '../data/store';
import { addDays, clock, gap, inDays, long, longDate, mins, near, shortDate } from '../model/dates';
import type { Row } from '../model/planner';
import type { Task } from '../model/types';
import { openExam, openTask } from './forms';
import { openRemind } from './menu/remind';
import { RunRing } from './ring';
import { Btn, buzz, Chips, closeSheet, Field, glide, openSheet, say, subName, Switch, tint } from './kit';

const act = (f: () => void) => {
  buzz();
  glide(f);
};

/** Recalls ask one thing per topic, so that the next recall comes at the right distance. */
export function complete(r: Row) {
  if (r.kind === 'recall') return openSheet('How much came back?', () => <RecallCheck r={r} />);
  if (r.kind === 'code' || r.kind === 'again')
    return openSheet('How did it go?', () => (
      <div class="stack">
        <p class="soft">Solved alone comes back in a week. Solved with help comes back in two days.</p>
        <Btn
          kind="main"
          wide
          onClick={() => {
            closeSheet(true);
            act(() => finish(r));
          }}
        >
          I solved it alone
        </Btn>
        <Btn
          wide
          onClick={() => {
            closeSheet(true);
            act(() => finish(r, { help: true }));
          }}
        >
          I needed help
        </Btn>
      </div>
    ));
  act(() => finish(r));
}
const answers = signal<Record<string, Recalled>>({});
function RecallCheck({ r }: { r: Row }) {
  useEffect(() => {
    answers.value = {};
  }, []);
  return (
    <div class="stack big">
      {(r.ref || []).map((id) => {
        const t = world.value.tops.find((x) => x.id === id);
        return (
          t && (
            <div class="stack tight" key={id}>
              <h3>{t.n}</h3>
              <Chips
                label={t.n}
                options={[
                  ['most', 'Most of it'],
                  ['half', 'About half'],
                  ['blank', 'Almost nothing'],
                ]}
                value={answers.value[id] || null}
                onPick={(v) => {
                  answers.value = { ...answers.value, [id]: v as Recalled };
                }}
              />
            </div>
          )
        );
      })}
      <Btn
        kind="main"
        wide
        onClick={() => {
          closeSheet(true);
          act(() => finish(r, { recalled: answers.value }));
        }}
      >
        Save
      </Btn>
    </div>
  );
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
      {r.how && <p>{r.how}</p>}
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
      {t?.steps?.length ? (
        <ol class="stack tight">
          {t.steps.map((s, i) => (
            <li key={i} class="say">
              {s}
            </li>
          ))}
        </ol>
      ) : null}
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
                act(() => start(r));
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
                onPick={(d) => {
                  closeSheet(true);
                  act(() => moveTo(r, d));
                }}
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
function notToday(r: Row) {
  act(() => {
    cantToday(r);
    const ref = r.ref?.[0],
      day =
        ref &&
        plan.value.days.find((d, i) => i > 0 && d.rows.some((x) => x.type === 'session' && x.ref?.includes(ref)));
    if (day && toast.value) toast.value = { ...toast.value, text: `Moved to ${near(day.d, today.value)}: ${r.n}` };
  });
}

function NowBar({ r }: { r: Row }) {
  const m = minute.value,
    live = !!r.running,
    on = live || (r.a <= m && m < r.b),
    day = world.value.days.get(today.value);
  const spent = live && day?.ra ? (Date.now() - day.ra) / 6e4 : 0,
    whole = r.b - r.a,
    left = Math.ceil(whole - spent),
    over = live && left <= 0;
  const w = world.value,
    due = r.kind === 'task' ? w.tasks.find((t) => t.id === r.ref?.[0])?.due : null,
    late = due && due < today.value ? due : null;
  const names =
    r.kind === 'recall' || r.kind === 'revise'
      ? (r.ref || []).map((id) => w.tops.find((t) => t.id === id)?.n || '').filter(Boolean)
      : [];
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      tick.value = Date.now();
    }, 5000);
    return () => clearInterval(t);
  }, [live]);
  // the browser tab shows the time too, for when Cadence is behind another window
  useEffect(() => {
    document.title = over
      ? 'Time is up. Cadence'
      : live
        ? `${long(left)} left. Cadence`
        : 'Cadence: know what to study today';
    if (over) buzz();
    return () => {
      document.title = 'Cadence: know what to study today';
    };
  }, [live && left, over]);
  return (
    <li class="now-row">
      <section class={`now ${live ? 'live' : ''}`} aria-label="Now">
        {live && <RunRing part={spent / whole} />}
        <p class="when">
          <span>
            {over ? 'Time is up' : live ? 'Running' : on ? `Now, until ${clock(r.b)}` : `Next, at ${clock(r.a)}`}
          </span>
          {!live && <span>{long(whole)}</span>}
        </p>
        {live && !over && (
          <p class="big-time" role="timer">
            {long(left)} <span>left</span>
          </p>
        )}
        <span class="vh" role="status">
          {over ? `Time is up: ${r.n}` : ''}
        </span>
        <h2>
          <button type="button" onClick={() => openRow(r)}>
            {r.n}
          </button>
        </h2>
        {late && (
          <p class="what">
            <b>Was due {near(late, today.value)}.</b>
          </p>
        )}
        {names.length > 1 && (
          <ul class="names">
            {names.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <p class="what">
          {[subName(r.s), r.how].filter(Boolean).join('. ').replace(/\.\. /g, '. ')}
          {r.url && (
            <>
              {' '}
              <a href={r.url} target="_blank" rel="noopener">
                Open
              </a>
            </>
          )}
        </p>
        <div class="row">
          {live ? (
            <>
              <Btn kind="main" onClick={() => complete(r)}>
                Done
              </Btn>
              {over ? (
                <Btn onClick={() => moreTime(10)}>10 more minutes</Btn>
              ) : (
                <Btn onClick={() => act(pause)}>Stop</Btn>
              )}
            </>
          ) : (
            <>
              <Btn kind="main" onClick={() => act(() => start(r))}>
                {on ? 'Start' : 'Start now'}
              </Btn>
              <Btn onClick={() => complete(r)}>Done</Btn>
              <Btn onClick={() => notToday(r)}>Not today</Btn>
            </>
          )}
        </div>
      </section>
    </li>
  );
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

/** The nearest exam, in one line under the date. */
export function Countdown() {
  const p = plan.value,
    w = world.value;
  const next =
      w.dated.find((e) => e.k === 'exam' && e.d > p.today && e.st !== 'skip') ||
      w.dated.find((e) => e.k !== 'break' && e.d > p.today && e.st !== 'skip'),
    short = p.fits.find((f) => !f.fits);
  return next ? (
    <button type="button" class={`countdown ${short ? 'short' : ''}`} onClick={() => openExam(short?.ev || next)}>
      <b>{next.gs ? 'Next exam' : next.n}</b> {inDays(gap(p.today, next.d))}
      {short ? '. Not everything fits yet' : p.fits.length ? '. Everything fits' : ''}
    </button>
  ) : null;
}

export function Today() {
  const p = plan.value,
    d = p.days[0],
    w = world.value,
    m = minute.value;
  const open = d.rows.filter((r) => r.type === 'session' && !r.done),
    now = open.find((r) => r.running) || open[0];
  const first = d.rows.find((r) => r.key1),
    kept = d.rows.some((r) => r.done);
  const here = new Set(d.rows.filter((r) => r.kind === 'task').map((r) => r.ref?.[0]));
  const lates = w.tasks.filter((t) => t.due && t.due < p.today && !t.d && !t.rep && !here.has(t.id)); // one that is in today's plan is shown there
  const pressing = open.some(
    (r) => r.kind === 'task' && (w.tasks.find((t) => t.id === r.ref?.[0])?.due || '9') <= addDays(p.today, 1),
  );
  const msg = Object.values(buckets.value.setup || {}).find(
    (x) => x.id === 'msg' && x.k === 'msg' && !x.del && x.d === p.today,
  );
  const tomorrow = p.days.slice(1).find((x) => x.rows.some((r) => r.type === 'session')),
    first2 = tomorrow?.rows.find((r) => r.type === 'session');
  // the bar sits where it belongs in time: after what is over, before what comes later
  const rows = d.rows.filter((r) => r !== now),
    at = now
      ? rows.findIndex((r) => !(r.done || r.b <= Math.min(m, now.a) || (r.type === 'fixed' && r.a < 0)) && r.a >= now.a)
      : -1;
  const before = now ? (at < 0 ? rows : rows.slice(0, at)) : rows,
    after = now && at >= 0 ? rows.slice(at) : [];
  const rough = pressing ? null : (
    <li class="enough" key="rough">
      {kept ? 'That is enough for today. The rest is a bonus.' : 'Rough day? Just the first one is enough.'}
    </li>
  );
  const lines = (l: Row[]) =>
    l.flatMap((r) => [<Line key={r.key + r.a} r={r} />, ...(r === first && open.length ? [rough] : [])]);
  return (
    <>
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
        moved.value.length > 0 &&
        !kept && (
          <div class="notice">
            <span>
              {moved.value.length === 1
                ? `${moved.value[0].n} moved to ${near(moved.value[0].to, p.today)}.`
                : `Unfinished work moved into the coming days.`}
            </span>
            <Btn kind="bare" tight onClick={() => openSheet('What moved', () => <Moved />)}>
              See
            </Btn>
          </div>
        )
      )}
      {lates.map((t) => (
        <Overdue key={t.id} t={t} />
      ))}
      {d.off ? (
        <div class="card stack" style={{ paddingBlock: '20px' }}>
          <h2>Day off</h2>
          <p class="soft">Everything has moved to the coming days.</p>
          <div>
            <Btn onClick={() => dayOff(p.today, false)}>I want to study after all</Btn>
          </div>
        </div>
      ) : (
        <div class="card day-card">
          <ol class="order" aria-label="Today">
            {lines(before)}
            {now && <NowBar r={now} />}
            {now === first && rough}
            {lines(after)}
            {!open.length && (
              <li style={{ padding: '16px 0 4px' }}>
                <div class="stack tight">
                  <h2>{kept ? 'Done for today.' : 'Nothing left for today.'}</h2>
                  {first2 && tomorrow && (
                    <p class="soft">
                      {near(tomorrow.d, p.today) === 'tomorrow' ? 'Tomorrow' : near(tomorrow.d, p.today)} opens with{' '}
                      {first2.n}, {clock(first2.a)}.
                    </p>
                  )}
                  {!w.subs.length && !w.tasks.length && (
                    <p class="soft">Add a subject in Subjects, or write anything below.</p>
                  )}
                  <div class="row">
                    <Btn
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
                    {!w.me.rem && (
                      <Btn kind="bare" onClick={openRemind}>
                        Remind me every day
                      </Btn>
                    )}
                  </div>
                </div>
              </li>
            )}
          </ol>
          <div class="after">
            <Btn kind="bare" tight onClick={() => openDay(p.today)}>
              Change today
            </Btn>
          </div>
        </div>
      )}
      {d.focus && (
        <p class="soft" style={{ margin: '14px 4px 0' }}>
          Until {shortDate(d.focus.d)}, only {subName(d.focus.s) || d.focus.n} is planned. Everything else waits. You
          can change this in Study times.
        </p>
      )}
    </>
  );
}

/** One day and how it differs from the usual: less work, no work, or some hours taken. */
export function openDay(d: string) {
  hours.value = { a: '16:00', b: '18:00', n: '' };
  openSheet(longDate(d), () => <DaySheet d={d} />);
}
const hours = signal({ a: '16:00', b: '18:00', n: '' });
function DaySheet({ d }: { d: string }) {
  const day = world.value.days.get(d),
    h = hours.value,
    val = (e: Event) => (e.target as HTMLInputElement).value;
  return (
    <div class="stack">
      <div class="row apart keep">
        <span class="grow">
          <b>Light day</b>
          <br />
          <small class="soft">One short session, and what is due.</small>
        </span>
        <Switch label="Light day" on={!!day?.lite} onFlip={() => lighter(d, !day?.lite)} />
      </div>
      <div class="row apart keep">
        <span class="grow">
          <b>Day off</b>
          <br />
          <small class="soft">No study. The work moves on.</small>
        </span>
        <Switch label="Day off" on={!!day?.off} onFlip={() => dayOff(d, !day?.off)} />
      </div>
      <form
        class="stack tight"
        onSubmit={(e) => {
          e.preventDefault();
          if (mins(h.b) <= mins(h.a)) return say('It has to end after it starts.');
          closeSheet(true);
          act(() => busyOnce(d, h.a, h.b, h.n.trim() || 'Busy'));
        }}
      >
        <b>I'm busy for some hours</b>
        <div class="two">
          <Field label="From">
            <input
              class="in"
              type="time"
              value={h.a}
              onChange={(e) => {
                hours.value = { ...h, a: val(e) };
              }}
            />
          </Field>
          <Field label="To">
            <input
              class="in"
              type="time"
              value={h.b}
              onChange={(e) => {
                hours.value = { ...h, b: val(e) };
              }}
            />
          </Field>
        </div>
        <Field label="With what (optional)">
          <input
            class="in"
            maxLength={40}
            value={h.n}
            onInput={(e) => {
              hours.value = { ...h, n: val(e) };
            }}
          />
        </Field>
        <Btn type="submit" wide>
          Don't plan study then
        </Btn>
      </form>
      {(day?.busy || []).map((x) => (
        <div class="row apart" key={x}>
          <span>
            {x.slice(12) || 'Busy'}, {clock(mins(x.slice(0, 5)))} to {clock(mins(x.slice(6, 11)))}
          </span>
          <Btn
            kind="bare"
            tight
            onClick={() => change([dayChange(d, { busy: (day!.busy || []).filter((y) => y !== x) })], 'Removed')}
          >
            Remove
          </Btn>
        </div>
      ))}
    </div>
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
const Moved = () => (
  <ul class="list">
    {moved.value.length ? (
      moved.value.map((x) => (
        <li key={x.n} class="row apart keep">
          <span class="grow">{x.n}</span>
          <span class="soft">{near(x.to, today.value)}</span>
        </li>
      ))
    ) : (
      <li class="empty">Nothing was left over.</li>
    )}
  </ul>
);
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
function Overdue({ t }: { t: Task }) {
  return (
    <div class="notice">
      <span>
        <b class="late">Was due {near(t.due!, today.value)}</b>
        <br />
        {t.n}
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
