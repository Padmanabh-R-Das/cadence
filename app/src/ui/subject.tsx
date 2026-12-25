// One subject, open: where it stands, its next exam and what is at risk, its topics, mistakes, marks, and everything about it that can be changed.
import { signal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { cloud, loadCloud, user } from '../data/account';
import { removeSubject, setReady } from '../data/actions';
import { plan, planned, problems } from '../data/plan';
import { run } from '../data/parts';
import { mistakes, slips } from '../data/session';
import { change, newId, today, world } from '../data/store';
import { gap, inDays, long, near, shortDate } from '../model/dates';
import { isJunk } from '../model/parse';
import { addMarks, courseOf, papersOf, placeTopic, topicsIn, unitsOf } from '../model/parts/subjects';
import { fitLines, makeRoom } from '../model/parts/week';
import { isReady, scopeOf } from '../model/planner';
import { risksOf, stateOf, STATES, sureOf, type Known, type State } from '../model/show';
import type { Dated, Flat, Subject } from '../model/types';
import { Pace } from './addsub';
import { openAdd, openExam } from './forms';
import { Btn, Chips, closeSheet, Field, Icon, openSheet, say, tint, val } from './kit';
import { openTimes } from './menu/times';
import { nowNow } from './move';
import { openShare } from './share';
import { openSource, sourceFor } from './source';
import { openRow } from './today';
import { inkState, lineOf, nextExam, openFar, openMore, openTopic, Pill, TopicRing, topicsSay } from './topics';

const set = (s: Subject, f: Record<string, Flat>, label = `${s.n}: saved`) =>
  change([{ b: 'study', id: s.id, f }], label);
const order = signal('');

/** The next session of this subject in the plan. */
export function nextRow(s: string) {
  for (const x of plan.value.days)
    for (const r of x.rows)
      if (r.type === 'session' && !r.done && r.s === s && r.ref?.length && r.kind !== 'task') return { d: x.d, r };
  return null;
}
export const examSay = (e: Dated) => `${e.n} ${inDays(gap(today.value, e.d))}`;

/** The topics this exam can ask, the biggest risk first. For a quiz whose topics nobody has said, the same guess as in the plan. */
const risky = (e: Dated, l: Known[]) => {
  const in_ = new Set(scopeOf(e, l).tops.map((t) => t.id));
  return risksOf(world.value, e, today.value, slips.value).filter((r) => in_.has(r.t.id));
};

export function SubjectPage({ s, back }: { s: Subject; back?: () => void }) {
  const w = world.value,
    l = topicsIn(w, s.id),
    sure = sureOf(w, s.id),
    begun = sure.total - sure.states[0],
    e = nextExam(s.id),
    src = sourceFor(s.id),
    n = nextRow(s.id),
    risks = e ? risky(e, l) : [],
    weak = risks.filter((r) => r.risk > 0.55 && r.st > 0)[0],
    open = risks.filter((r) => !r.st).length;
  return (
    <article class="page sj-page" style={tint(s.id)} aria-label={s.n}>
      {back && (
        <div class="part-nav">
          <button type="button" onClick={back}>
            All subjects
          </button>
        </div>
      )}
      <header class="sj-head">
        <TopicRing
          l={l}
          size={224}
          big
          label={`${s.n}: ${
            sure.states
              .map((k, i) => (k ? `${k} ${STATES[i].toLowerCase()}` : ''))
              .filter(Boolean)
              .join(', ') || 'no topics yet'
          }`}
        >
          <b>{!l.length ? 'New' : begun ? `${begun} of ${l.length}` : l.length}</b>
          <small>{!l.length ? 'no topics yet' : begun ? 'begun' : l.length === 1 ? 'topic' : 'topics'}</small>
        </TopicRing>
        <div>
          <h2>{s.n}</h2>
          {(s.code || s.off || s.lst) && (
            <p class="hint">
              {[
                s.code,
                s.lst === 'official'
                  ? 'Topics from the official syllabus'
                  : s.lst === 'general'
                    ? 'Topics from a common list, so compare them with yours'
                    : '',
                s.off ? `Paused${s.why ? `: ${s.why}` : ''}` : '',
              ]
                .filter(Boolean)
                .join('. ')}
            </p>
          )}
          <p class="truth">
            {sure.say}
            {e && l.length > 0 && begun > 0 && (open || weak)
              ? ` Before ${e.n}, ${open ? `${topicsSay(open)} ${open === 1 ? 'is' : 'are'} not started` : `${weak.t.n} needs the most care`}.`
              : ''}
          </p>
          <p class="hint">
            {src.n ? 'You study it from ' : 'What do you study it from? '}
            {src.n &&
              (src.url ? (
                <a href={src.url} target="_blank" rel="noopener">
                  {src.n}
                </a>
              ) : (
                <b>{src.n}</b>
              ))}
            {src.n && (
              <button type="button" class="sj-link" onClick={() => openSource(s.id)}>
                Change
              </button>
            )}
          </p>
          <div class="row sj-go">
            {n && n.d === today.value && !s.off ? (
              <Btn kind="main" onClick={() => openRow(n.r)}>
                {n.r.kind === 'learn' ? 'Open today’s topic' : 'Open today’s session'}
              </Btn>
            ) : (
              !l.length && (
                <Btn kind="main" onClick={() => openMore(s.id)}>
                  Add its topics
                </Btn>
              )
            )}
            {src.url && (
              <a class="btn" href={src.url} target="_blank" rel="noopener">
                Open the source
              </a>
            )}
            {!src.n && <Btn onClick={() => openSource(s.id)}>Add a source</Btn>}
          </div>
          {n && n.d !== today.value && !s.off && (
            <p class="hint">
              Next: {n.r.n}, {near(n.d, today.value)}.
            </p>
          )}
        </div>
      </header>
      <ul class="sj-key" aria-hidden="true">
        {STATES.map((x, i) => (
          <li key={x}>
            <i style={{ background: inkState(i as State) }} />
            {x}
          </li>
        ))}
      </ul>
      {!s.off && (s.kd === 'side' ? <Course s={s} /> : <Exam s={s} e={e} l={l} />)}
      <Topics s={s} l={l} />
      <Mistakes s={s} />
      <Papers s={s} />
      <Settings s={s} />
    </article>
  );
}

// ── the next exam, and whether it will go well
function Exam({ s, e, l }: { s: Subject; e?: Dated; l: Known[] }) {
  const w = world.value,
    T = today.value;
  if (!e)
    return (
      <section class="sj-sec">
        <h3>Its next exam</h3>
        <div class="row apart">
          <p class="soft">No date yet. Cadence plans it beside the others, and puts it first once it has a date.</p>
          <Btn tight onClick={() => openAdd({ kind: 'exam', s: s.id })}>
            Add its exam date
          </Btn>
        </div>
      </section>
    );
  const more = w.dated.filter((x) => x.k === 'exam' && x.s === s.id && x.d >= T && x.id !== e.id && x.st !== 'skip'),
    { tops, scope } = scopeOf(e, l),
    fit = fitLines(plan.value, planned.value).find((x) => x.id === e.id),
    lock = plan.value.locks.find((x) => x.id === e.id),
    ready = isReady(e),
    risks = risky(e, l).filter((r) => r.risk > 0.4),
    from = w.me.focus > 0 ? w.me.focus : 0;
  return (
    <section class="sj-sec">
      <h3>{e.n}</h3>
      <div class="sj-exam">
        <span class="bead">{gap(T, e.d)}</span>
        <p>
          <b>
            {gap(T, e.d) < 2 ? near(e.d, T).replace(/^t/, 'T') : `${shortDate(e.d)}, ${inDays(gap(T, e.d))}`}
            {e.gs ? ', a guess' : ''}
          </b>
          {l.length > 0 && (
            <small>
              {scope === 'all' || tops.length === l.length
                ? 'It covers every topic.'
                : `It covers ${topicsSay(tops.length)}${tops.length ? `, ${e.cf ? `from ${tops[0].n} ` : ''}up to ${tops[tops.length - 1].n}` : ''}.${scope === 'guess' ? ' That is a guess, so correct it.' : ''}`}
            </small>
          )}
          {fit && (
            <small class={fit.fits ? '' : 'act'}>{fit.fits ? 'Everything in it fits before that day.' : fit.say}</small>
          )}
        </p>
        <Btn tight onClick={() => openExam(e)}>
          {e.gs || scope === 'guess' ? 'Correct it' : 'Change'}
        </Btn>
      </div>
      {fit && !fit.fits && <Rooms id={e.id} />}
      {risks.length > 0 && !ready && (
        <>
          <h4>What is at risk, the biggest first</h4>
          <ul class="sj-risk">
            {risks.slice(0, 4).map((r) => (
              <li key={r.t.id}>
                <button type="button" onClick={() => openTopic(r.t.id)}>
                  <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
                    <circle cx="13" cy="13" r="9.500" fill="none" stroke="var(--hole)" stroke-width="5" />
                    <circle
                      cx="13"
                      cy="13"
                      r="9.500"
                      fill="none"
                      stroke="var(--sun)"
                      stroke-width="5"
                      stroke-dasharray={`${(r.risk * 59.7).toFixed(1)} 60`}
                      transform="rotate(-90 13 13)"
                    />
                  </svg>
                  <span>
                    <b>{r.t.n}</b>
                    <small>{r.why}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p class="hint">
            The fuller the small ring, the likelier it goes wrong on that day as things stand now.
            {risks.length > 4 ? ` ${risks.length - 4} more behind these.` : ''}
          </p>
        </>
      )}
      <div class="sj-ready">
        <p>
          {ready ? (
            <>
              <b>You said you are ready.</b> The last days are open for your other work.
            </>
          ) : lock ? (
            <>
              <b>These days are kept for it.</b> Only {e.n} is planned until then, the weakest topics first.
            </>
          ) : from ? (
            <>
              From {near(new Date(new Date(e.d + 'T12:00:00Z').getTime() - from * 864e5).toISOString().slice(0, 10), T)}{' '}
              only this exam is planned. Ready before that? Say so, and those days stay open.
            </>
          ) : (
            <>Are you ready? Say so, and its revision steps back.</>
          )}
        </p>
        {ready ? (
          <Btn tight onClick={() => setReady(e, false)}>
            Not ready after all
          </Btn>
        ) : (
          l.length > 0 && (
            <Btn tight onClick={() => openSheet('Ready?', () => <Ready e={e} />)}>
              I am ready
            </Btn>
          )
        )}
      </div>
      {more.map((x) => (
        <div class="row apart keep sj-more" key={x.id}>
          <span>
            <b>{x.n}</b>
            <br />
            <small class="soft">
              {shortDate(x.d)}, {inDays(gap(T, x.d))}
            </small>
          </span>
          <Btn tight onClick={() => openExam(x)}>
            Change
          </Btn>
        </div>
      ))}
      <button type="button" class="mini-btn lean" onClick={() => openAdd({ kind: 'exam', s: s.id })}>
        Add another exam or quiz
      </button>
    </section>
  );
}
function Rooms({ id }: { id: string }) {
  const w = world.value,
    l = useMemo(() => makeRoom(w, nowNow(), problems.value, id), [w]);
  return (
    <div class="row">
      {l.map((x) => (
        <Btn tight key={x.n} onClick={() => run(x.do)}>
          {x.n}
        </Btn>
      ))}
      {!l.length && (
        <Btn tight onClick={openTimes}>
          Change my study times
        </Btn>
      )}
    </div>
  );
}
/** Before the word counts, the student sees what is still weak. */
function Ready({ e }: { e: Dated }) {
  const l = risky(e, topicsIn(world.value, e.s!)).filter((r) => r.risk > 0.4);
  return (
    <div class="stack">
      {l.length ? (
        <>
          <p>Before you say it, look at what is still weak for {e.n}:</p>
          <ul class="wk-cost">
            {l.slice(0, 6).map((r) => (
              <li key={r.t.id}>
                <b>{r.t.n}.</b> {r.why}
              </li>
            ))}
          </ul>
          {l.length > 6 && <p class="soft">And {topicsSay(l.length - 6)} more.</p>}
        </>
      ) : (
        <p>Nothing in {e.n} looks weak. You have shown it.</p>
      )}
      <p class="soft">
        Ready opens the last days for your other work. It counts for this date only: if the exam moves, you are asked
        again. You can take it back any time.
      </p>
      <Btn
        kind="main"
        wide
        onClick={() => {
          closeSheet();
          setReady(e, true);
        }}
      >
        I am ready for {e.n}
      </Btn>
      <Btn wide onClick={() => closeSheet()}>
        Keep the days for it
      </Btn>
    </div>
  );
}

// ── a course at one's own pace
function Course({ s }: { s: Subject }) {
  const w = planned.value,
    c = useMemo(() => courseOf(w, nowNow(), s.id), [w, today.value]),
    weeks = s.need ? Math.max(1, gap(today.value, s.need) / 7) : 0,
    need = weeks ? c.need / weeks : 0,
    most = Math.max(need, c.week, 1);
  return (
    <section class="sj-sec">
      <h3>Your pace</h3>
      <p class={c.late ? 'act' : ''}>{c.say}</p>
      {need > 0 && c.left > 0 && (
        <dl class="sj-bars">
          <dt>Needed each week, to end by {shortDate(s.need!)}</dt>
          <dd>
            <i style={{ width: `${(100 * need) / most}%`, background: 'var(--sun)' }} />
            <b>{long(Math.ceil(need / 5) * 5)}</b>
          </dd>
          <dt>What your plan gives it each week</dt>
          <dd>
            <i style={{ width: `${(100 * c.week) / most}%`, background: 'var(--sky)' }} />
            <b>{long(Math.round(c.week / 5) * 5)}</b>
          </dd>
        </dl>
      )}
      <div class="field">
        <span>Sessions a week</span>
        <Pace value={s.pw || 0} onPick={(pw) => set(s, { pw: pw || null })} />
        <small class="soft">College exams always go first. This is the most it gets in a week.</small>
      </div>
      <Field label="Finished by (optional)">
        <input
          class="in"
          type="date"
          min={today.value}
          value={s.need || ''}
          onChange={(e) => set(s, { need: val(e) || null })}
        />
      </Field>
    </section>
  );
}

// ── the topics
function Topics({ s, l }: { s: Subject; l: Known[] }) {
  const w = world.value,
    moving = order.value === s.id,
    e = nextExam(s.id),
    in_ = new Set((e ? scopeOf(e, l).tops : l).map((t) => t.id));
  let i = 0;
  return (
    <section class="sj-sec">
      <div class="row apart keep">
        <h3>Topics</h3>
        {l.length > 1 && (
          <button
            type="button"
            class="mini-btn"
            aria-pressed={moving}
            onClick={() => (order.value = moving ? '' : s.id)}
          >
            {moving ? 'Finished' : 'Change the order'}
          </button>
        )}
      </div>
      {!l.length && (
        <p class="none">
          Cadence needs them to plan your days. Paste the syllabus, a list of lectures or the chapters of a book: each
          line becomes a topic.
        </p>
      )}
      {l.length > 0 && !l.some((t) => stateOf(t)) && (
        <p class="hint">Already in the middle of it? Tap Where am I, and choose the last topic you studied.</p>
      )}
      {unitsOf(l).map((u, k) => (
        <div class="sj-unit" key={(u.n || '') + k}>
          {u.n && <h4>{u.n}</h4>}
          <ol>
            {u.l.map((t) => {
              const at = i++,
                st = stateOf(t),
                line = lineOf(t);
              return (
                <li key={t.id} class={in_.has(t.id) ? '' : 'outside'}>
                  <button type="button" class="sj-top" onClick={() => openTopic(t.id)}>
                    <b class="no">{at + 1}</b>
                    <span>
                      <b>{t.n}</b>
                      {(line || !in_.has(t.id)) && (
                        <small>{[line, in_.has(t.id) ? '' : `Not in ${e!.n}`].filter(Boolean).join('. ')}</small>
                      )}
                    </span>
                    {!moving && <Pill st={st} word={!t.pf} />}
                  </button>
                  {moving && (
                    <span class="row keep">
                      <button
                        type="button"
                        class="icon"
                        disabled={!at}
                        aria-label={`Move ${t.n} up`}
                        onClick={() => run(placeTopic(w, t.id, at - 1))}
                      >
                        <Icon n="up" size={20} />
                      </button>
                      <button
                        type="button"
                        class="icon"
                        disabled={at === l.length - 1}
                        aria-label={`Move ${t.n} down`}
                        onClick={() => run(placeTopic(w, t.id, at + 1))}
                      >
                        <Icon n="down" size={20} />
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
      <div class="row">
        <Btn tight onClick={() => openMore(s.id)}>
          Add topics
        </Btn>
        {l.length > 0 && (
          <Btn tight onClick={() => openFar(s.id)}>
            Where am I?
          </Btn>
        )}
        <Btn tight onClick={() => openShare(s)}>
          Share with classmates
        </Btn>
      </div>
      {l.length > 0 && (
        <p class="hint">
          Your work moves a topic on. It turns green after you did it alone on a later day. Tap a topic to say it
          yourself.
        </p>
      )}
    </section>
  );
}

function Mistakes({ s }: { s: Subject }) {
  const l = mistakes.value.filter((x) => x.s === s.id),
    open = l.filter((x) => !x.retired),
    name = (id: string) => world.value.tops.find((t) => t.id === id)?.n;
  return (
    <section class="sj-sec">
      <h3>Mistakes that repeat</h3>
      {open.length ? (
        <ul class="sj-slips">
          {open.slice(0, 6).map((x) => (
            <li key={x.key}>
              <b class="times">{x.times}</b>
              <span>
                <b>{x.n}</b>
                <small>
                  {x.tops.map(name).filter(Boolean).slice(0, 2).join(' and ')}.{' '}
                  {x.times === 1 ? 'Seen once' : `Seen ${x.times} times`}, last{' '}
                  {near(x.days[x.days.length - 1], today.value)}.{' '}
                  {x.ok
                    ? 'Right once since, one more puts it away.'
                    : 'Two right answers on different days put it away.'}
                </small>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p class="hint">
          When an answer goes wrong in a session, the kind of mistake is kept here, and it is asked again until it goes
          right on two days.
        </p>
      )}
      {l.length > open.length && <p class="hint">{l.length - open.length} put right for good.</p>}
    </section>
  );
}

// ── marks
const mark = signal({ n: '', d: '', got: '', of: '' });
function Papers({ s }: { s: Subject }) {
  const l = papersOf(world.value, s.id),
    past = world.value.dated
      .filter(
        (e) => e.k === 'exam' && e.s === s.id && e.d < today.value && e.st !== 'skip' && !l.some((p) => p.d === e.d),
      )
      .slice(-1)[0],
    add = (n = '', d = '') => {
      mark.value = { n, d: d || today.value, got: '', of: '' };
      openSheet('Marks of a paper', () => <MarkForm s={s} />);
    };
  return (
    <section class="sj-sec">
      <div class="row apart keep">
        <h3>Papers and marks</h3>
        <button type="button" class="mini-btn" onClick={() => add()}>
          Add marks
        </button>
      </div>
      {past && (
        <div class="notice">
          <span>
            {past.n} was {near(past.d, today.value)}. What did you get?
          </span>
          <Btn tight onClick={() => add(past.n, past.d)}>
            Add
          </Btn>
        </div>
      )}
      {l.length > 0 && (
        <ul class="sj-marks">
          {l.map((p) => (
            <li key={p.id}>
              <span>
                <b>{p.n}</b>
                <small>{shortDate(p.d)}</small>
              </span>
              <i aria-hidden="true">
                <u style={{ width: `${(100 * p.got) / p.of}%` }} />
              </i>
              <b>
                {p.got} of {p.of}
              </b>
              <button
                type="button"
                class="icon"
                aria-label={`Remove the marks of ${p.n}`}
                onClick={() => change([{ b: 'log-' + p.d.slice(0, 7), id: p.id, f: { del: 1 } }], `Removed: ${p.n}`)}
              >
                <Icon n="close" size={17} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!l.length && !past && (
        <p class="hint">Quizzes, internals and papers you solved at home. Marks tell the truth better than ticks do.</p>
      )}
    </section>
  );
}
function MarkForm({ s }: { s: Subject }) {
  const m = mark.value,
    put = (x: Partial<typeof m>) => (mark.value = { ...m, ...x });
  return (
    <form
      class="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (m.got.trim() === '' || m.of.trim() === '') return say('Write your marks, and out of how many.');
        if (!m.d || m.d > today.value) return say('Choose the day you wrote it.');
        const a = addMarks(
          { s: s.id, n: m.n.trim() || 'Paper', d: m.d, got: Number(m.got), of: Number(m.of) },
          newId(''),
        );
        if (!a.changes.length) return say('Your marks can’t be more than the full marks.');
        closeSheet();
        run(a);
      }}
    >
      <Field label="Which paper">
        <input class="in" value={m.n} maxLength={90} placeholder="Internal 1" onInput={(e) => put({ n: val(e) })} />
      </Field>
      <div class="two">
        <Field label="Your marks">
          <input
            class="in"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.5"
            value={m.got}
            onInput={(e) => put({ got: val(e) })}
          />
        </Field>
        <Field label="Out of">
          <input
            class="in"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            value={m.of}
            onInput={(e) => put({ of: val(e) })}
          />
        </Field>
      </div>
      <Field label="Written on">
        <input class="in" type="date" max={today.value} value={m.d} onChange={(e) => put({ d: val(e) })} />
      </Field>
      <Btn kind="main" type="submit" wide>
        Keep them
      </Btn>
    </form>
  );
}

// ── settings
const why = signal('');
function Settings({ s }: { s: Subject }) {
  const id = s.id;
  return (
    <details class="sj-sec sj-set">
      <summary>Name, credits, colour, pausing</summary>
      <div class="stack">
        <div class="two">
          <Field label="Name">
            <input
              class="in"
              value={s.n}
              maxLength={60}
              onChange={(x) => {
                const n = val(x).trim();
                if (!isJunk(n)) set(s, { n }, 'Renamed');
              }}
            />
          </Field>
          <Field label="Course code">
            <input
              class="in"
              value={s.code || ''}
              maxLength={16}
              placeholder="CS301"
              onChange={(x) => set(s, { code: val(x).trim() || null })}
            />
          </Field>
        </div>
        <div class="field">
          <span>How hard does it feel?</span>
          <Chips
            label="How hard"
            options={[
              [1, 'Easy'],
              [2, 'Fine'],
              [3, 'Hard'],
            ]}
            value={s.hard || 2}
            onPick={(hard) => set(s, { hard })}
          />
        </div>
        <div class="field">
          <span>Credits</span>
          <Chips
            label="Credits"
            options={[
              [1, '1'],
              [2, '2'],
              [3, '3'],
              [4, '4'],
              [5, '5'],
            ]}
            value={s.cr || 3}
            onPick={(cr) => set(s, { cr })}
          />
          <small class="soft">A hard subject with many credits gets more of your time.</small>
        </div>
        <div class="field">
          <span>Colour</span>
          <div class="chips">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => (
              <button
                type="button"
                key={c}
                class="icon"
                aria-label={`Colour ${c + 1}`}
                aria-pressed={s.c === c}
                onClick={() => set(s, { c })}
              >
                <span class="swatch" style={{ background: `var(--s${c})` }} />
              </button>
            ))}
          </div>
        </div>
        <div class="field">
          <span>Where it belongs</span>
          <Chips
            label="Where it belongs"
            options={[
              ['col', 'My college'],
              ['side', 'Beside my degree'],
            ]}
            value={s.kd === 'side' ? 'side' : 'col'}
            onPick={(k) =>
              set(s, { kd: k === 'side' ? 'side' : null, ...(k === 'side' ? {} : { pw: null, need: null }) })
            }
          />
        </div>
        {s.off ? (
          <Btn wide onClick={() => set(s, { off: null, why: null }, `${s.n} is back in the plan`)}>
            Bring it back into the plan
          </Btn>
        ) : (
          <Btn
            wide
            onClick={() => {
              why.value = '';
              openSheet(`Pause ${s.n}`, () => <Pause s={s} />);
            }}
          >
            Pause this subject
          </Btn>
        )}
        <Btn
          kind="warn"
          wide
          onClick={() => {
            if (s.share && user.value) {
              const link = String(s.share);
              void loadCloud()
                .then(() => cloud.value?.stopSharing(link))
                .catch(() => {});
            }
            removeSubject(id);
          }}
        >
          Remove this subject
        </Btn>
      </div>
    </details>
  );
}
const Pause = ({ s }: { s: Subject }) => (
  <form
    class="stack"
    onSubmit={(e) => {
      e.preventDefault();
      closeSheet();
      set(s, { off: 1, why: why.value.trim() || null }, `${s.n} is paused`);
    }}
  >
    <p class="soft">It stays with everything you did, but nothing of it is planned. One tap brings it back.</p>
    <Field label="Why (optional)">
      <input
        class="in"
        value={why.value}
        maxLength={90}
        placeholder="After the mid-sems"
        onInput={(e) => (why.value = val(e))}
      />
    </Field>
    <Btn kind="main" type="submit" wide>
      Pause it
    </Btn>
  </form>
);
