// The pages of the Roadmap's book: a goal, a phase, a milestone, a ladder and a year of the course.
// Each has a large dial with its words on the left, and what can be done on the right.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { today, world } from '../data/store';
import { parts, run } from '../data/parts';
import { allMiles, goals, ladders, phases, stars, theRoad, years } from '../data/road';
import { addDays, clock, dayShort, gap, inDays, isDate, long, mins, near, shortDate } from '../model/dates';
import {
  closeRung,
  moveMile,
  papersOf,
  parkMile,
  passMile,
  reachGoal,
  reopenMile,
  reopenRung,
  taskName,
  tasksFrom,
  valuesOf,
  waysOn,
  type EventLine,
  type GoalView,
  type LadderView,
  type MileView,
  type PhaseView,
  type RungView,
} from '../model/parts/roadmap';
import { count } from '../model/parts/shared';
import type { Mile } from '../model/parts/types';
import { domainOf } from '../model/parts/domains';
import { openExplain } from './roadmap-explain';
import type { Task } from '../model/types';
import { Arc, Big, Dot, Pieces, Ray, Ring, Word } from './dials';
import { openTask } from './forms';
import { Btn, Icon, say, val } from './kit';
import { Fact } from './parts';
import { dayWord, far, go, goneOf, inFar, inkOf, mileDial, MileDial, mileInk, monthWord, other } from './roadmap-bits';
import {
  NowField,
  openAnswer,
  openEvent,
  openGoal,
  openHabit,
  openLadder,
  openLate,
  openMarks,
  openMile,
  openPhase,
  openPhaseTask,
  openRung,
  openRungOrder,
  openStep,
} from './roadmap-forms';
import { yearName } from './roadmap-road';
import { openByTask } from '../model/parts/sort';
import { Clashes, Linked } from './roadmap-sort';

export interface PageView {
  n: string;
  dial: () => ComponentChildren;
  what: ComponentChildren;
  how: ComponentChildren;
  body: () => ComponentChildren;
  /** what stands under the dial in the open book, and after the rest on a phone */
  aside?: () => ComponentChildren;
}
const Line = ({ m, act }: { m: MileView; act?: ComponentChildren }) => (
  <li class="road-mile">
    <button type="button" id={`road-mile-${m.id}`} onClick={() => go('mile', m.id)}>
      <span class={`when ${m.state === 'open' || m.state === 'missed' ? '' : 'soft'}`}>
        {dayWord(m.by).slice(0, 6).trim()}
        {other(m.by) && <i>{m.by.slice(0, 4)}</i>}
      </span>
      <span class="t">
        <b>{m.n}</b>
        <small>{m.src === 'yes' && m.state === 'open' && m.left > 60 ? `${far(m.left)} left` : m.say}</small>
      </span>
      <span class="end">
        {m.need && m.state === 'open' && <em>{m.need}</em>}
        <MileDial m={m} />
      </span>
    </button>
    {act && <div class="under-row">{act}</div>}
  </li>
);
export const MileLine = Line;
const Section = ({ n, act, children }: { n: string; act?: ComponentChildren; children: ComponentChildren }) => (
  <section class="road-part">
    <header>
      <h3>{n}</h3>
      {act}
    </header>
    {children}
  </section>
);
const Tasks = ({ l }: { l: Task[] }) => (
  <ul class="facts">
    {l.map((t) => (
      <Fact
        key={t.id}
        k={
          t.d
            ? 'Done'
            : t.pd
              ? near(t.pd, today.value).replace(/^./, (c) => c.toUpperCase())
              : t.due
                ? dayWord(t.due)
                : 'Any day'
        }
        c={t.d ? 'var(--ok)' : undefined}
        t={t.n}
        s={
          t.d
            ? `On ${shortDate(t.d)}`
            : `${long(t.m)}${t.pd && t.pd < today.value ? '. Still open, Today plans it again' : ''}`
        }
        act={
          <Btn tight label={`Open ${t.n}`} onClick={() => openTask(t)}>
            Open
          </Btn>
        }
      />
    ))}
  </ul>
);
/** What to do for a milestone in one sitting: the button that brings the road into a day. */
export const StepBtn = ({ m, main }: { m: MileView; main?: boolean }) => (
  <Btn kind={main ? 'main' : undefined} tight={!main} onClick={() => openStep(m.id, taskName(m))}>
    Put a step into a day
  </Btn>
);

// ── a goal ───────────────────────────────────────────────────────────────
export const cellsOf = (g: GoalView) =>
  g.cells.map((c) => {
    const m = g.miles.find((x) => x.id === c.id)!;
    return { id: c.id, part: c.part, c: mileInk(m) };
  });
export function goalSays(g: GoalView): string {
  if (g.reached) return `Reached on ${shortDate(g.reached)}`;
  if (!g.next)
    return g.miles.some((m) => m.state === 'done')
      ? 'Every step so far is reached. Add the next one.'
      : 'No dated step yet. Add the first one.';
  if (g.next.state === 'missed') return `${g.next.n}: its day has passed`;
  return `Next: ${g.next.n}, ${inFar(g.next.left)}`;
}
function goalPage(id: string): PageView | null {
  const g = goals.value.find((x) => x.id === id),
    row = parts.value.goals.find((x) => x.id === id);
  if (!g || !row) return null;
  const left = g.by ? gap(today.value, g.by) : null,
    m = g.next,
    needs = g.miles.filter((x) => x.state === 'open' && x.need && x.left < 200).slice(0, 3),
    slow = g.part != null && g.due != null && g.part + 0.04 < g.due;
  return {
    n: g.n,
    dial: () => (
      <Big
        label={`${g.n}: ${goalSays(g)}`}
        a={g.reached ? 'Reached' : left == null ? 'No day' : left < 0 ? 'Its day' : far(left).replace('\u00a0', ' ')}
        b={
          g.reached
            ? dayWord(g.reached)
            : left == null
              ? 'set yet'
              : left < 0
                ? 'has passed'
                : `until ${dayWord(g.by!)}`
        }
      >
        <Pieces big l={cellsOf(g).map((c) => ({ f: c.part, c: c.c }))} />
      </Big>
    ),
    what: goalSays(g),
    how: g.cells.length
      ? 'One piece for each dated step, the nearest first, filled as far as it has come. Amber waits for you.'
      : 'Each dated step becomes a piece of this bar.',
    aside:
      needs.length || g.part != null
        ? () => (
            <ul class="facts">
              {needs.length > 0 && (
                <Fact
                  k="It needs"
                  t={needs.map((x) => `${x.need}${x.unit && x.unit !== 'rating' ? ` (${x.unit})` : ''}`).join(', ')}
                  s="From today to each step’s own day. Days off and exam days are left out."
                />
              )}
              {g.part != null && !g.reached && (
                <Fact
                  k="On time?"
                  t={slow ? 'Behind its line' : 'On its line'}
                  s={
                    slow
                      ? 'A little more each week closes it, or a later day for one step.'
                      : 'As far as it should be today, or further.'
                  }
                />
              )}
            </ul>
          )
        : undefined,
    body: () => (
      <>
        <ul class="facts">
          {m && (
            <Fact
              k={m.state === 'missed' ? 'To settle' : 'Next step'}
              c={m.state === 'missed' ? 'var(--act)' : 'var(--sky)'}
              t={m.n}
              s={m.state === 'missed' ? m.say : `By ${shortDate(m.by)}. ${m.say}`}
              act={
                <Btn tight onClick={() => go('mile', m.id)}>
                  {m.state === 'missed' ? 'Go on' : 'Open'}
                </Btn>
              }
            />
          )}
        </ul>
        {m && m.state === 'open' && (
          <div class="row road-act">
            <StepBtn m={m} main />
          </div>
        )}
        <Section
          n="Its dated steps"
          act={
            <Btn tight onClick={() => openMile(null, g.id)}>
              Add a step
            </Btn>
          }
        >
          {g.miles.length ? (
            <ul>
              {[...g.miles]
                .sort((a, b) => Number(a.state === 'parked') - Number(b.state === 'parked') || a.by.localeCompare(b.by))
                .map((x) => (
                  <Line key={x.id} m={x} />
                ))}
            </ul>
          ) : (
            <p class="none">A goal moves when its next step has a day. What would have to be true in a month?</p>
          )}
        </Section>
        <div class="row road-foot">
          <Btn tight onClick={() => openGoal(row)}>
            Change
          </Btn>
          <Btn tight kind="bare" onClick={() => run(reachGoal(row, today.value, !g.reached))}>
            {g.reached ? 'Not reached after all' : 'It is reached'}
          </Btn>
        </div>
      </>
    ),
  };
}

// ── a milestone ──────────────────────────────────────────────────────────
const SOURCE: Record<Mile['src'], string> = {
  yes: 'Your word',
  typed: 'You type it',
  practice: 'Counted from your answers in Practice',
  marks: 'The average of your marks',
  push: 'Counted from your repository',
};
/** The numbers typed so far as one line, with the goal's level above. */
function History({ m, to }: { m: Mile; to: number }) {
  const l = valuesOf(m);
  if (l.length < 2) return null;
  const a = l[0].d,
    all = Math.max(1, gap(a, l[l.length - 1].d)),
    vs = [...l.map((x) => x.v), to],
    lo = Math.min(...vs),
    hi = Math.max(...vs),
    x = (d: string) => 8 + (gap(a, d) / all) * 384,
    y = (v: number) => 62 - ((v - lo) / Math.max(1e-9, hi - lo)) * 52,
    end = l[l.length - 1];
  return (
    <figure class="road-line">
      <svg
        viewBox="0 0 400 72"
        role="img"
        aria-label={`From ${l[0].v} on ${shortDate(a)} to ${end.v} on ${shortDate(end.d)}. The goal is ${to}.`}
      >
        <path d={`M4 ${y(to).toFixed(1)}H396`} stroke="var(--rim)" stroke-width="1.5" stroke-dasharray="3 5" />
        <path
          d={`M${l.map((p) => `${x(p.d).toFixed(1)} ${y(p.v).toFixed(1)}`).join('L')}`}
          fill="none"
          stroke="var(--sky)"
          stroke-width="3"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        {l.map((p) => (
          <circle key={p.d} cx={x(p.d)} cy={y(p.v)} r="4" fill="var(--sky)" />
        ))}
      </svg>
      <figcaption>
        <span>
          {l[0].v} on {dayWord(a)}
        </span>
        <span>
          {end.v} on {dayWord(end.d)}
        </span>
      </figcaption>
    </figure>
  );
}
function NotYet({ m }: { m: Mile }) {
  const [open, set] = useState(false),
    [d, setD] = useState(''),
    [nt, setNt] = useState('');
  return (
    <div class="say stack tight">
      <b>Reached, or not yet?</b>
      {!open ? (
        <div class="row">
          <Btn tight onClick={() => run(passMile(m, today.value))}>
            Reached
          </Btn>
          <Btn tight onClick={() => set(true)}>
            Not yet
          </Btn>
        </div>
      ) : (
        <form
          class="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            const a = moveMile(m, d, today.value, null, nt);
            if (!a.changes.length) return say('Choose a day after today.');
            set(false);
            run(a);
          }}
        >
          <label class="field">
            <span>A new day</span>
            <input class="in" type="date" min={addDays(today.value, 1)} value={d} onChange={(e) => setD(val(e))} />
          </label>
          <label class="field">
            <span>One line: what was missing?</span>
            <input class="in" maxLength={140} value={nt} onInput={(e) => setNt(val(e))} />
          </label>
          <div class="row">
            <Btn tight type="submit">
              Move it
            </Btn>
            <Btn tight kind="bare" onClick={() => set(false)}>
              Cancel
            </Btn>
          </div>
        </form>
      )}
    </div>
  );
}
function milePage(id: string): PageView | null {
  const v = allMiles.value.find((x) => x.id === id),
    m = parts.value.miles.find((x) => x.id === id);
  if (!v || !m) return null;
  const t = today.value,
    goal = goals.value.find((g) => g.id === v.goal),
    yes = v.src === 'yes',
    gone = goneOf(id, v.by),
    a =
      v.state === 'done'
        ? 'Reached'
        : yes || v.have == null
          ? v.left < 0
            ? 'Its day'
            : far(v.left).replace('\u00a0', ' ')
          : `${v.have}${v.unit === '%' ? '%' : ''}`,
    b =
      v.state === 'done'
        ? v.on
          ? dayWord(v.on)
          : 'by the numbers'
        : yes || v.have == null
          ? v.left < 0
            ? 'has passed'
            : `until ${dayWord(v.by)}`
          : `of ${v.to}${v.unit && v.unit !== '%' ? ` ${v.unit}` : v.unit}`;
  return {
    n: v.n,
    dial: () => (
      <Big label={`${v.n}: ${v.say}`} a={a} b={b}>
        {mileDial(v, gone, true)}
      </Big>
    ),
    what:
      v.state === 'missed'
        ? `Its day was ${shortDate(v.by)}. That happens. Three ways on stand here, all of them fine.`
        : v.say.replace(/[^.]$/, '$&.'),
    how:
      v.state === 'done'
        ? 'It stays on the road, behind you.'
        : yes
          ? 'The thin bar is the time that has gone since you set it.'
          : v.have == null
            ? 'The bar fills as soon as a number is known.'
            : 'The bar is what you have. The thin line across it is where you would be on time today.',
    aside: valuesOf(m).length > 1 ? () => <History m={m} to={m.to} /> : undefined,
    body: () => (
      <>
        {v.state === 'missed' && (
          <div class="road-ways">
            {waysOn(m, v, t).map((w, i) => (
              <Btn key={w.id} kind={i ? undefined : 'main'} wide onClick={() => run(w.do)}>
                {w.n}
              </Btn>
            ))}
          </div>
        )}
        {v.state === 'parked' && (
          <p class="say">
            You let this go for now. Nothing asks for it, and it counts nowhere.{' '}
            <button type="button" class="road-link" onClick={() => run(reopenMile(m))}>
              Take it up again
            </button>
          </p>
        )}
        {(v.src === 'typed' || v.src === 'push') && v.state !== 'parked' && <NowField m={m} have={v.have} />}
        <ul class="facts">
          <Fact
            k="Its day"
            t={shortDate(v.by) + (other(v.by) ? ` ${v.by.slice(0, 4)}` : '')}
            s={v.state === 'open' ? inFar(v.left).replace(/^./, (c) => c.toUpperCase()) : undefined}
          />
          {v.need && <Fact k="It needs" t={v.need} s="From here to its day. Days off and exam days are left out." />}
          <Fact
            k="Source"
            t={m.ref?.startsWith('cf:') ? 'Your Codeforces profile' : SOURCE[v.src]}
            s={
              v.at
                ? `Last on ${shortDate(v.at)}`
                : v.src === 'practice'
                  ? m.pre
                    ? `With ${m.pre} from before Cadence`
                    : 'Solved with help does not count yet'
                  : v.src === 'marks'
                    ? papersOf(world.value, m.ref).length
                      ? `From ${count(papersOf(world.value, m.ref).length, 'exam')}`
                      : 'No exam has marks yet'
                    : undefined
            }
            act={
              v.src === 'marks' ? (
                <Btn tight onClick={() => openMarks(m.ref || null)}>
                  Type marks
                </Btn>
              ) : v.src === 'practice' ? (
                <a class="btn tight" href="#practice">
                  Practice
                </a>
              ) : undefined
            }
          />
          {goal && (
            <Fact
              k="Belongs to"
              t={goal.n}
              act={
                <Btn tight onClick={() => go('goal', goal.id)}>
                  Open
                </Btn>
              }
            />
          )}
          {m.nt && <Fact k="Your note" t={m.nt} />}
        </ul>
        {yes && ((v.state === 'open' && v.left <= 14) || v.state === 'missed') && <NotYet m={m} />}
        <div class="row road-act">
          {v.state === 'open' && <StepBtn m={v} main />}
          <Btn
            onClick={() =>
              openExplain({
                id,
                n: v.n,
                by: v.by,
                // as the star map reads it; a milestone let go has no star
                area: domainOf(stars.value.find((x) => x.id === id) || m, goal?.n),
                goal: goal?.n || '',
              })
            }
          >
            Explain this step
          </Btn>
        </div>
        <Linked id={id} by={v.state === 'done' || v.state === 'parked' ? null : v.by} won={v.won} />
        <div class="row road-foot">
          <Btn tight onClick={() => openMile(m)}>
            Change
          </Btn>
          {v.state === 'open' && !(yes && v.left <= 14) && (
            <Btn tight kind="bare" onClick={() => run(passMile(m, t))}>
              It is reached
            </Btn>
          )}
          {(m.st === 'done' || v.won) && (
            <Btn tight kind="bare" onClick={() => run(v.won ? openByTask(world.value, m) : reopenMile(m))}>
              Open it again
            </Btn>
          )}
          {v.state === 'open' && (
            <Btn tight kind="bare" onClick={() => run(parkMile(m))}>
              Let it go for now
            </Btn>
          )}
        </div>
      </>
    ),
  };
}

// ── a phase ──────────────────────────────────────────────────────────────
export const EventRow = ({ e }: { e: EventLine }) => (
  <Fact
    k={dayWord(e.d)}
    c={e.ask ? 'var(--act)' : e.past ? 'var(--soft)' : 'var(--plum)'}
    t={e.n}
    s={
      e.ask
        ? 'Did you go?'
        : e.past
          ? e.went
            ? e.came || 'You went'
            : e.went === false
              ? 'Not this time'
              : 'Over'
          : inDays(gap(today.value, e.d)).replace(/^./, (c) => c.toUpperCase())
    }
    act={
      e.ask ? (
        <span class="row keep">
          <Btn tight label={`Yes, I went to ${e.n}`} onClick={() => openAnswer(e)}>
            Yes
          </Btn>
          <Btn tight label={`No, not to ${e.n}`} onClick={() => openAnswer(e, false)}>
            No
          </Btn>
        </span>
      ) : e.past ? (
        <Btn tight label={`Change what came of ${e.n}`} onClick={() => openAnswer(e, e.went !== false)}>
          Change
        </Btn>
      ) : e.url ? (
        <a class="btn tight" href={e.url} target="_blank" rel="noopener noreferrer">
          Link
        </a>
      ) : undefined
    }
  />
);
export const phaseDial = (p: PhaseView, big?: boolean) => {
  const all = Math.max(1, gap(p.a, p.b) + 1),
    at = (d: string) => Math.max(0, Math.min(1, gap(p.a, d) / all)),
    now = p.is === 'past' ? 1 : p.is === 'ahead' ? 0 : at(today.value),
    ink = inkOf(p.id),
    r = big ? 41 : 40,
    w = big ? 6 : 12;
  return (
    <>
      <Ring r={r} w={w} />
      {now > 0 && <Arc a={0} b={360 * now} r={r} w={w} c={ink} />}
      {p.is === 'now' && (
        <Ray a={360 * now} r0={r - (big ? 6 : 13)} r1={r + (big ? 6 : 10)} w={big ? 1.8 : 6} c="var(--late)" />
      )}
      {big && p.events.map((e) => <Dot key={e.id} a={360 * at(e.d)} r={r} s={2.6} c="var(--plum)" />)}
      {big &&
        p.miles
          .filter((m) => m.state !== 'parked')
          .map((m) => (
            <Dot key={m.id} a={360 * at(m.by)} r={r} s={3.6} c={m.state === 'done' ? 'var(--ok)' : 'var(--sun)'} />
          ))}
    </>
  );
};
export const phaseSays = (p: PhaseView) =>
  p.is === 'now'
    ? `${far(gap(today.value, p.b) + 1)} left, until ${dayWord(p.b)}`
    : p.is === 'ahead'
      ? `Begins ${inFar(gap(today.value, p.a))}`
      : `Over since ${dayWord(p.b)}`;
const HabitRow = ({ h, p }: { h: PhaseView['habits'][number]; p: PhaseView }) => {
  const row = parts.value.phases.find((x) => x.id === p.id)!;
  return (
    <Fact
      k={
        h.days.length === 7
          ? 'Every day'
          : [...h.days]
              .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
              .map((d) => dayShort(addDays('2026-08-02', d)))
              .join(', ')
      }
      t={h.n}
      s={h.on ? `${long(h.m)} each time` : 'Stopped'}
      act={
        <Btn
          tight
          label={`Change ${h.n}`}
          onClick={() => openHabit(row, world.value.tasks.find((t) => t.id === h.id) || null)}
        >
          Change
        </Btn>
      }
    />
  );
};
function phasePage(id: string): PageView | null {
  const p = phases.value.find((x) => x.id === id),
    row = parts.value.phases.find((x) => x.id === id);
  if (!p || !row) return null;
  const all = gap(p.a, p.b) + 1,
    left = gap(today.value, p.b) + 1,
    on = p.habits.filter((h) => h.on),
    ink = inkOf(id),
    much = p.need > p.have;
  return {
    n: p.n,
    dial: () => (
      <Big
        label={`${p.n}: ${phaseSays(p)}`}
        a={
          p.is === 'now'
            ? far(left).replace('\u00a0', ' ')
            : p.is === 'ahead'
              ? far(all).replace('\u00a0', ' ')
              : 'Over'
        }
        b={
          p.is === 'now' ? `until ${dayWord(p.b)}` : p.is === 'ahead' ? `from ${dayWord(p.a)}` : `since ${dayWord(p.b)}`
        }
      >
        {phaseDial(p, true)}
      </Big>
    ),
    what: p.aim || 'One aim makes a phase easier to follow. Tap Change and write it in a sentence.',
    how: `The bar is the phase, from ${dayWord(p.a)} to ${dayWord(p.b)}. Gold dots are milestones, violet ones events.`,
    aside: () => (
      <>
        {p.miles.length > 0 && (
          <Section n="Milestones in it">
            <ul>
              {p.miles.map((m) => (
                <Line key={m.id} m={m} />
              ))}
            </ul>
          </Section>
        )}
        <Section
          n="Events and contests"
          act={
            <Btn tight onClick={() => openEvent(row)}>
              Add one
            </Btn>
          }
        >
          {p.events.length ? (
            <ul class="facts">
              {[
                ...p.events.filter((e) => e.ask),
                ...p.events.filter((e) => !e.past),
                ...p.events.filter((e) => e.past && !e.ask),
              ].map((e) => (
                <EventRow key={e.id} e={e} />
              ))}
            </ul>
          ) : (
            <p class="none">A hackathon, a contest, a talk. After its day Cadence asks once what came of it.</p>
          )}
        </Section>
      </>
    ),
    body: () => (
      <>
        {p.end && (
          <ul class="facts">
            <Fact k="At its end" c={ink} t={p.end} />
          </ul>
        )}
        <Section
          n="Every week"
          act={
            <Btn tight onClick={() => openHabit(row)}>
              Add a habit
            </Btn>
          }
        >
          {p.habits.length > 0 ? (
            <ul class="facts">
              {p.habits.map((h) => (
                <HabitRow key={h.id} h={h} p={p} />
              ))}
              {on.length > 0 && (
                <Fact
                  k="On average"
                  t={`${long(Math.round(p.need / 7))} a day for these habits`}
                  s={
                    <span class={much ? 'amber' : ''}>
                      {much
                        ? `More than the ${long(Math.round(p.have / 7))} a day you set aside. Make one shorter, or stop one.`
                        : `You set aside ${long(Math.round(p.have / 7))} a day for all study.`}
                    </span>
                  }
                >
                  <span class="road-load" aria-hidden="true" style={{ '--c': ink }}>
                    {on.map((h) => (
                      <i
                        key={h.id}
                        style={{ width: `${Math.min(100, (100 * h.m * h.days.length) / Math.max(p.have, p.need))}%` }}
                      />
                    ))}
                  </span>
                </Fact>
              )}
            </ul>
          ) : (
            <p class="none">
              Something small that repeats, such as one old problem on three evenings. Today finds the time.
            </p>
          )}
        </Section>
        <Section
          n="Once"
          act={
            <Btn tight onClick={() => openPhaseTask(row)}>
              Add a task
            </Btn>
          }
        >
          {p.tasks.late.length > 0 && (
            <ul class="facts">
              {p.tasks.late.map((t) => (
                <Fact
                  key={t.id}
                  k={dayWord(t.due!)}
                  c="var(--act)"
                  t={t.n}
                  s="Its day has passed. Do it, move it, or let it go"
                  act={
                    <Btn tight label={`Go on with ${t.n}`} onClick={() => openLate(t)}>
                      Go on
                    </Btn>
                  }
                />
              ))}
            </ul>
          )}
          <Tasks l={[...p.tasks.open, ...p.tasks.done.slice(-3)]} />
          {!p.tasks.late.length && !p.tasks.open.length && !p.tasks.done.length && (
            <p class="none">Tasks that happen once in this phase, with or without a day.</p>
          )}
        </Section>
        <div class="row road-foot">
          <Btn tight onClick={() => openPhase(row)}>
            Change this phase
          </Btn>
        </div>
      </>
    ),
  };
}

// ── a ladder ─────────────────────────────────────────────────────────────
export const ladderSays = (l: LadderView) =>
  !l.rungs.length
    ? 'No steps yet'
    : l.now
      ? `Step ${l.rungs.findIndex((r) => r.id === l.now!.id) + 1} of ${l.rungs.length}: ${l.now.n}`
      : 'Every step is closed';
const RungRow = ({ r, i, l }: { r: RungView; i: number; l: LadderView }) => (
  <li class={`rung ${r.is}`}>
    <span class="bead" aria-hidden="true">
      {r.is === 'done' ? <Icon n="tick" size={20} /> : i + 1}
    </span>
    <div class="grow">
      <b>{r.n}</b>
      {r.is === 'done' && r.d && <small>{r.won ? `Reached when you finished “${r.won}”, on ${shortDate(r.d)}` : `Closed on ${shortDate(r.d)}`}</small>}
      {r.is !== 'done' && <Clashes id={r.id} by={r.by} />}
      {r.is !== 'done' && r.by && (
        <small class={r.late ? 'amber' : ''}>
          {r.late
            ? `Planned for ${dayWord(r.by)}. Take the time it needs, or give it a new day.`
            : `By ${dayWord(r.by)}`}
        </small>
      )}
      {r.is === 'now' && r.act && <p>{r.act}</p>}
      {r.is !== 'done' && r.closes && (
        <p class="test">
          <b>Its test:</b> {r.closes}
        </p>
      )}
      <div class="row">
        {r.is === 'now' ? (
          <>
            <Btn
              kind="main"
              onClick={() => openStep(r.id, r.act && r.act.length < 60 ? r.act.replace(/\.$/, '') : r.n)}
            >
              Put it into a day
            </Btn>
            <Btn tight onClick={() => run(closeRung(r, today.value))}>
              Test passed
            </Btn>
          </>
        ) : r.is === 'ahead' ? (
          <Btn tight kind="bare" label={`Test passed already: ${r.n}`} onClick={() => run(closeRung(r, today.value))}>
            Passed already
          </Btn>
        ) : (
          <Btn tight kind="bare" label={`Open again: ${r.n}`} onClick={() => run(r.won ? openByTask(world.value, r) : reopenRung(r))}>
            Open again
          </Btn>
        )}
        {r.url && (
          <a class="btn tight bare" href={r.url} target="_blank" rel="noopener noreferrer">
            Its link
          </a>
        )}
        <Btn tight kind="bare" label={`Change ${r.n}`} onClick={() => openRung(l.id, r)}>
          Change
        </Btn>
      </div>
    </div>
  </li>
);
function ladderPage(id: string): PageView | null {
  const l = ladders.value.find((x) => x.id === id),
    row = parts.value.ladders.find((x) => x.id === id);
  if (!l || !row) return null;
  const at = l.now ? l.rungs.findIndex((r) => r.id === l.now!.id) + 1 : 0,
    tasks = l.rungs.flatMap((r) => tasksFrom(world.value, r.id));
  return {
    n: l.n,
    dial: () => (
      <Big
        label={`${l.n}: ${ladderSays(l)}`}
        a={at ? `Step ${at}` : l.rungs.length ? 'All' : 'Empty'}
        b={at ? `of ${l.rungs.length}` : l.rungs.length ? 'steps closed' : 'so far'}
      >
        <Pieces big l={l.rungs.map((r) => ({ f: r.is === 'done' ? 1 : 0, c: 'var(--ok)' }))} />
        {at > 0 && (
          <Arc
            a={((at - 1) * 360) / l.rungs.length + 3}
            b={(at * 360) / l.rungs.length - 3}
            r={43}
            w={7}
            c="var(--sun)"
          />
        )}
      </Big>
    ),
    what: l.why || 'Steps that follow each other, in your own time.',
    how: 'One piece for each step. Gold is the one you are on, green is closed. Each step has one test, and you say when it is passed.',
    aside: tasks.length
      ? () => (
          <Section n="In your days">
            <Tasks l={tasks} />
          </Section>
        )
      : undefined,
    body: () => (
      <>
        <ol class="rungs">
          {l.rungs.map((r, i) => (
            <RungRow key={r.id} r={r} i={i} l={l} />
          ))}
        </ol>
        {!l.rungs.length && (
          <p class="none">Add the first step. A good one takes two weeks, and says in one sentence when it is done.</p>
        )}
        <div class="row road-foot">
          <Btn tight onClick={() => openRung(l.id)}>
            Add a step
          </Btn>
          {l.rungs.length > 1 && (
            <Btn tight kind="bare" onClick={() => openRungOrder(l)}>
              Change the order
            </Btn>
          )}
          <Btn tight kind="bare" onClick={() => openLadder(row)}>
            Change the ladder
          </Btn>
        </div>
      </>
    ),
  };
}

// ── a year of the course ─────────────────────────────────────────────────
function yearPage(id: string): PageView | null {
  const y = theRoad.value?.years.find((x) => x.i === Number(id));
  if (!y) return null;
  const all = gap(y.a, y.b) + 1,
    at = (d: string) => (360 * Math.max(0, Math.min(all, gap(y.a, d)))) / all,
    ph = phases.value.filter((p) => p.a <= y.b && p.b >= y.a),
    ms = allMiles.value
      .filter((m) => m.by >= y.a && m.by <= y.b && m.state !== 'parked')
      .sort((a, b) => a.by.localeCompare(b.by)),
    gs = goals.value.filter((g) => g.by && g.by >= y.a && g.by <= y.b),
    ev = world.value.dated.filter(
      (e) => (e.k === 'event' || e.k === 'contest' || e.k === 'exam') && e.st !== 'skip' && e.d >= y.a && e.d <= y.b,
    ),
    m0 = Number(y.a.slice(5, 7)) - 1,
    M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    n: yearName(y.i),
    dial: () => (
      <Big
        label={`${yearName(y.i)}, month by month`}
        a={y.is === 'now' ? far(gap(today.value, y.b) + 1).replace('\u00a0', ' ') : `Year ${y.i}`}
        b={y.is === 'now' ? 'of it are left' : `of ${years.value}`}
      >
        <Ring r={36} w={5} />
        {ph.map((p) => (
          <Arc
            key={p.id}
            a={at(p.a < y.a ? y.a : p.a) + 1}
            b={at(p.b > y.b ? addDays(y.b, 1) : p.b) - 1}
            r={36}
            w={5}
            c={inkOf(p.id)}
          />
        ))}
        {ms.map((m) => (
          <Dot key={m.id} a={at(m.by)} r={36} s={2.8} c={m.state === 'done' ? 'var(--ok)' : 'var(--sun)'} />
        ))}
        {y.is === 'now' && <Ray a={at(today.value)} r0={30} r1={42} w={1.8} c="var(--late)" />}
        {Array.from({ length: 12 }, (_, i) => (
          <Word key={i} a={i * 30 + 15} r={46.4} s={4.6}>
            {M[(m0 + i) % 12]}
          </Word>
        ))}
      </Big>
    ),
    what: `From ${monthWord(y.a)} to ${monthWord(y.b)}${y.is === 'now' ? '. You are in it now.' : y.is === 'past' ? '. It lies behind you.' : '.'}`,
    how: 'The bar is the year. Colours are phases, gold dots are milestones.',
    aside:
      ms.length || ev.length
        ? () => (
            <>
              {ms.length > 0 && (
                <Section n="Milestones">
                  <ul>
                    {ms.map((m) => (
                      <Line key={m.id} m={m} />
                    ))}
                  </ul>
                </Section>
              )}
              {ev.length > 0 && (
                <Section n="Dates">
                  <ul class="facts">
                    {ev.slice(0, 12).map((e) => (
                      <Fact
                        key={e.id}
                        k={dayWord(e.d)}
                        t={e.n}
                        s={e.a && isDate(e.d) ? `At ${clock(mins(e.a))}` : undefined}
                      />
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )
        : undefined,
    body: () => (
      <>
        {gs.length > 0 && (
          <Section n="It leads to">
            <ul class="facts">
              {gs.map((g) => (
                <Fact
                  key={g.id}
                  k={dayWord(g.by!)}
                  c="var(--act)"
                  t={g.n}
                  s={goalSays(g)}
                  act={
                    <Btn tight onClick={() => go('goal', g.id)}>
                      Open
                    </Btn>
                  }
                />
              ))}
            </ul>
          </Section>
        )}
        <Section
          n="Phases"
          act={
            y.is !== 'past' ? (
              <Btn tight onClick={() => openPhase()}>
                Add a phase
              </Btn>
            ) : undefined
          }
        >
          {ph.length ? (
            <ul class="facts">
              {ph.map((p) => (
                <Fact
                  key={p.id}
                  k={monthWord(p.a).slice(0, 3)}
                  c={inkOf(p.id)}
                  t={p.n}
                  s={phaseSays(p)}
                  act={
                    <Btn tight onClick={() => go('phase', p.id)}>
                      Open
                    </Btn>
                  }
                />
              ))}
            </ul>
          ) : (
            <p class="none">Nothing is planned for this year. That is fine while it is far away.</p>
          )}
        </Section>
        <div class="row road-foot">
          <Btn tight onClick={() => go('ready', String(y.i === years.value ? 4 : Math.min(3, y.i)))}>
            The usual road of this year
          </Btn>
        </div>
      </>
    ),
  };
}
export const view = (k: string, id: string): PageView | null =>
  k === 'goal'
    ? goalPage(id)
    : k === 'phase'
      ? phasePage(id)
      : k === 'mile'
        ? milePage(id)
        : k === 'ladder'
          ? ladderPage(id)
          : k === 'year'
            ? yearPage(id)
            : null;
