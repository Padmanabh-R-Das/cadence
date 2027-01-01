// How a road begins: from one of seven aims, from the usual road of a year, from the student's own plan, or empty.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { parts, run } from '../data/parts';
import { bare, theRoad, years } from '../data/road';
import { apply } from '../data/merge';
import { buckets, newId, today, world } from '../data/store';
import { addDays, dayShort, gap, isDate, long } from '../model/dates';
import { aimDay, aimPlan, AIMS, monthOf, takeAim, type AimPart, type AimPlan } from '../model/parts/aims';
import { readPlan, rowProblem, takePlan, type PlanRow, type RowKind } from '../model/parts/ownplan';
import { road } from '../model/parts/roadmap';
import { count } from '../model/parts/shared';
import { pickParts, templates } from '../model/parts/templates';
import { partsOf } from '../model/parts/types';
import { Arc, Big, Dot, Pieces, Ray, Ring, Small } from './dials';
import { DayPick } from './forms';
import { Btn, Chips, closeSheet, Field, openSheet, say, val } from './kit';
import { Fact } from './parts';
import { dayWord, far, go, home } from './roadmap-bits';
import { AimSources } from './roadmap-explain';
import { openGoal, openLadder, openMile, openPhase } from './roadmap-forms';
import type { PageView } from './roadmap-pages';
import type { Sketch } from './roadmap-road';

const INK = ['var(--s0)', 'var(--s4)', 'var(--s1)', 'var(--s5)', 'var(--s3)', 'var(--s2)'];

// ── what stands on a road, in words ──────────────────────────────────────
const KINDS: [string, string, () => ComponentChildren, () => void][] = [
  ['Goals', 'Where it should lead: an internship, GATE, a product of your own. Each shows how far it is.', () => <Pieces l={[1, 0.6, 0, 0].map((f) => ({ f, c: f === 1 ? 'var(--ok)' : 'var(--sky)' }))} />, () => openGoal()],
  ['Milestones', 'One dated step with a number or a yes. Some count by themselves from your practice, marks or code.', () => <><Ring /><Arc a={0} b={210} c="var(--sky)" /><Ray a={250} r0={28} r1={50} w={5} c="var(--text)" /></>, () => openMile()],
  ['Phases', 'Some weeks with one aim. Their habits and tasks go into your days by themselves.', () => <><Ring w={12} /><Arc a={0} b={130} w={12} c="var(--s1)" /><Ray a={130} r0={27} r1={50} w={6} c="var(--late)" /></>, () => openPhase()],
  ['Ladders', 'Steps that follow each other in your own time, each with the one test that closes it.', () => <Pieces l={[1, 1, 0.99, 0, 0, 0].map((f) => ({ f, c: f === 1 ? 'var(--ok)' : 'var(--sun)' }))} />, () => openLadder()],
]; // prettier-ignore
export const Explained = () => (
  <>
    <header class="road-head">
      <h2>What stands on a road</h2>
    </header>
    <p class="hint">Four things, all of them yours to change. The pictures here are examples.</p>
    <div class="road-kinds">
      {KINDS.map(([n, what, dial, f]) => (
        <div key={n} class="kind">
          <Small>{dial()}</Small>
          <div>
            <b>{n}</b>
            <p>{what}</p>
            <button type="button" class="road-link" onClick={f}>
              Add one yourself
            </button>
          </div>
        </div>
      ))}
    </div>
  </>
);

// ── the ways to begin ────────────────────────────────────────────────────
const dayOf = (id: string) => aimDay(id, world.value, years.value, today.value);
const AimDial = ({ id }: { id: string }) => {
  // one turn is the time until graduation, or three years for whoever hasn't said when that is
  const r = theRoad.value,
    all = Math.max(gap(today.value, dayOf(id)), r ? gap(today.value, r.end) : 1095, 1),
    a = (360 * gap(today.value, dayOf(id))) / all;
  return (
    <Small>
      <Ring w={7} />
      <Arc a={0} b={a} w={7} c="var(--sky)" />
      <Dot a={Math.min(a, 359)} s={11} c="var(--sun)" />
    </Small>
  );
};
/** short: the star map above shows the ready roads already, so only the other ways are named. */
export const Ways = ({ short }: { short?: boolean }) => (
  <>
    {!short && (
      <>
        <header class="road-head">
          <h2>{bare.value ? 'Where should it lead?' : 'A ready road'}</h2>
        </header>
        <p class="hint">See the whole road to an aim before anything is added. The dot shows how soon it is.</p>
        <div class="road-aims">
          {AIMS.map((a) => (
            <button type="button" class="entry-part" key={a.id} id={`road-aim-${a.id}`} onClick={() => startAim(a.id)}>
              <AimDial id={a.id} />
              <span>
                <b>{a.n}</b>
                <small>{monthOf(dayOf(a.id))}</small>
              </span>
            </button>
          ))}
        </div>
      </>
    )}
    {short ? (
      <header class="road-head">
        <h2>Other ways to begin</h2>
      </header>
    ) : (
      <h3 class="road-or">Or begin another way</h3>
    )}
    <div class="road-aims">
      {(
        [
          ['ready', 'The usual road of my year', 'Phases, habits and steps to pick from', () => go('ready', '')],
          ['paste', 'I have a plan already', 'Paste its lines, Cadence reads them', () => go('paste')],
          ['goal', 'Start with one goal', 'An empty road, filled by you', () => openGoal()],
        ] as [string, string, string, () => void][]
      ).map(([k, n, s, f]) => (
        <button type="button" class="entry-part" key={k} id={`road-${k}-`} onClick={f}>
          <Small>
            {k === 'ready' ? (
              <Pieces
                l={Array.from({ length: years.value }, (_, i) => ({
                  f: theRoad.value?.years[i]?.is === 'now' ? 1 : 0,
                  c: 'var(--s1)',
                }))}
              />
            ) : (
              <>
                <Ring w={7} />
              </>
            )}
          </Small>
          <span>
            <b>{n}</b>
            <small>{s}</small>
          </span>
        </button>
      ))}
    </div>
  </>
);
export const startPage = (): PageView => ({
  n: 'Another way in',
  dial: () => (
    <Big label="Seven ready roads, your year, or your own plan" a="7" b="ready roads">
      <Pieces big l={AIMS.map((_, i) => ({ f: 1, c: INK[i % INK.length] }))} />
    </Big>
  ),
  what: 'A ready road adds a goal with its phases, habits and dated steps. What you have already stays as it is.',
  how: 'Nothing comes twice, and one tap on Undo takes everything back.',
  body: () => <Ways />,
});

// ── one aim, read before it is taken ─────────────────────────────────────
const aim = signal({ id: '', by: '', off: [] as string[], before: '' });
export function startAim(id: string) {
  aim.value = { id, by: dayOf(id), off: [], before: aim.value.before };
  go('aim', id);
}
const beforeOf = () => Math.max(0, Math.min(5000, Math.round(Number(aim.value.before) || 0)));
const planOf = (): AimPlan | null =>
  aimPlan(aim.value.id, aim.value.by, world.value, parts.value, today.value, beforeOf());
/** The road as it would be with this aim, for the drawing above the book. */
export function sketchOf(id: string): Sketch | null {
  const p = aim.value.id === id ? planOf() : null,
    off = new Set(aim.value.off);
  if (!p) return null;
  const a = takeAim(
      id,
      aim.value.by,
      p.parts.filter((q) => !off.has(q.id)).map((q) => q.id),
      world.value,
      parts.value,
      today.value,
      beforeOf(),
    ),
    next = partsOf(apply(buckets.value, a.changes, 1)),
    r = road(world.value, next, years.value, today.value);
  return r && { r, goals: next.goals.map((g) => ({ id: g.id, n: g.n, by: g.by || null, reached: g.done || null })) };
}
const Pick = ({ p, on, flip }: { p: AimPart; on: boolean; flip: () => void }) => (
  <label class={`road-pick ${p.kind} ${p.have ? 'have' : ''}`}>
    <input type="checkbox" checked={on} disabled={p.have} onChange={flip} />
    <span>
      <b>{p.n}</b>
      <small>{p.have ? 'On your road already' : p.kind === 'habit' ? `${p.about} each time` : p.about}</small>
    </span>
  </label>
);
export function aimPage(id: string): PageView | null {
  const x = AIMS.find((a) => a.id === id);
  if (!x) return null;
  if (aim.value.id !== id) aim.value = { id, by: dayOf(id), off: [], before: '' };
  const p = planOf(),
    phases = p?.parts.filter((q) => q.kind === 'phase') || [],
    off = new Set(aim.value.off),
    have = Math.round(
      world.value.me.cap * (7 - world.value.me.offDays.length) +
        world.value.me.capOff * world.value.me.offDays.length || 0,
    ),
    old = parts.value.goals.some((g) => g.id === `am-${id}-goal`);
  const flip = (q: AimPart) => {
    const n = new Set(off),
      on = !n.has(q.id),
      // a phase takes its habits along, and a habit brings its phase back
      own = q.kind === 'phase' ? p!.parts.filter((y) => y.needs === q.id).map((y) => y.id) : [];
    [q.id, ...own].forEach((y) => (on ? n.add(y) : n.delete(y)));
    if (!on && q.needs) n.delete(q.needs);
    aim.value = { ...aim.value, off: [...n] };
  };
  return {
    n: x.n,
    dial: () => (
      <Big
        label={`The road to it: ${phases.map((q) => q.n).join(', ')}`}
        a={p ? far(p.days).replace('\u00a0', ' ') : 'Too near'}
        b={p ? 'from today' : 'choose a later day'}
      >
        <Ring r={41} w={7} />
        {p &&
          phases.map((q, i) => (
            <Arc
              key={q.id}
              a={(360 * gap(today.value, q.a)) / p.days + 1.2}
              b={(360 * (gap(today.value, q.b) + 1)) / (p.days + 1) - 1.2}
              r={41}
              w={7}
              c={off.has(q.id) ? 'var(--hole)' : INK[i % INK.length]}
            />
          ))}
        {p?.parts
          .filter((q) => q.kind === 'mile' && !off.has(q.id))
          .map((q) => (
            <Dot key={q.id} a={Math.min(359, (360 * gap(today.value, q.a)) / p.days)} r={41} s={2.7} c="var(--sun)" />
          ))}
      </Big>
    ),
    what: x.what,
    how: <>Cadence’s advice, not from a source: {x.tip} The bar is the time until then, each colour a phase, each gold dot a dated step.</>,
    body: () => (
      <>
        <div class="road-ask">
          <Field label={x.day}>
            <input
              class="in"
              type="date"
              min={addDays(today.value, 14)}
              value={aim.value.by}
              onChange={(e) => isDate(val(e)) && (aim.value = { ...aim.value, by: val(e) })}
            />
          </Field>
          {['internship', 'placement'].includes(id) && (
            <Field label="Problems solved alone so far">
              <input
                class="in"
                inputMode="numeric"
                maxLength={5}
                placeholder="About how many?"
                value={aim.value.before}
                onInput={(e) => (aim.value = { ...aim.value, before: val(e).replace(/\D/g, '') })}
              />
            </Field>
          )}
        </div>
        <p class="hint">
          {p
            ? `${p.tight ? p.tight + ' ' : ''}At its fullest the habits take ${long(p.most)} a week. You set aside ${long(have)} for all study.`
            : 'Choose a day at least two weeks from now.'}
        </p>
        {p && (
          <>
            <ol class="road-plan">
              {phases.map((q, i) => (
                <li key={q.id} style={{ '--c': INK[i % INK.length] }}>
                  <p class="span">
                    {dayWord(q.a)} to {dayWord(q.b)}
                  </p>
                  <Pick p={q} on={q.have || !off.has(q.id)} flip={() => flip(q)} />
                  {p.parts
                    .filter((y) =>
                      y.kind === 'habit' ? y.needs === q.id : y.kind === 'mile' && y.id.startsWith(q.id + '-'),
                    )
                    .map((y) => (
                      <Pick key={y.id} p={y} on={y.have || !off.has(y.id)} flip={() => flip(y)} />
                    ))}
                </li>
              ))}
            </ol>
            <div class="row road-act stick">
              <Btn
                kind="main"
                onClick={() => {
                  const a = takeAim(
                    id,
                    aim.value.by,
                    p.parts.filter((q) => !off.has(q.id)).map((q) => q.id),
                    world.value,
                    parts.value,
                    today.value,
                    beforeOf(),
                  );
                  if (!a.changes.length) return say('All of this is on your road already.');
                  run(a);
                  home();
                  scrollTo({ top: 0 });
                }}
              >
                {old ? 'Add what is missing' : 'Put it on my road'}
              </Btn>
              <Btn kind="bare" onClick={home}>
                Not this one
              </Btn>
            </div>
          </>
        )}
        <section class="road-part">
          <header>
            <h3>Where this comes from</h3>
          </header>
          <AimSources key={id} aim={id} />
        </section>
      </>
    ),
  };
}

// ── the usual road of a year ─────────────────────────────────────────────
const year = signal({ y: 0, on: null as string[] | null });
export function readyPage(id: string): PageView {
  const l = templates(world.value, parts.value, years.value, today.value),
    mine = l.find((t) => t.yours)?.year || 1,
    y = year.value.y || Number(id) || mine,
    t = l.find((x) => x.year === y)!,
    fresh = t.parts.filter((p) => !p.have),
    on = new Set(year.value.on || fresh.map((p) => p.id)),
    flip = (p: (typeof fresh)[number]) => {
      const n = new Set(on);
      if (n.delete(p.id)) t.parts.filter((x) => x.needs === p.id).forEach((x) => n.delete(x.id));
      else {
        n.add(p.id);
        if (p.needs) n.add(p.needs);
      }
      year.value = { y, on: [...n] };
    },
    G: [string, string][] = [
      ['phase', 'Phases'],
      ['habit', 'Habits inside them'],
      ['mile', 'Milestones'],
      ['ladder', 'Ladders'],
    ];
  return {
    n: t.n,
    dial: () => (
      <Big label={`Year ${y}`} a={`Year ${y}`} b={t.yours ? 'you are in it' : y < mine ? 'behind you' : 'still ahead'}>
        <Pieces big l={[1, 2, 3, 4].map((i) => ({ f: i === y ? 1 : 0, c: 'var(--sun)' }))} />
      </Big>
    ),
    what: t.what,
    how: 'What many students do in this year, with days that fit yours. Parts that are over are not offered. Everything can be changed later.',
    body: () => (
      <>
        <div class="road-years">
          <Chips
            label="Year"
            options={l.map((x) => [x.year, x.n])}
            value={y}
            onPick={(v) => (year.value = { y: v, on: null })}
          />
        </div>
        {G.map(([k, n]) => {
          const own = t.parts.filter((p) => p.kind === k);
          return (
            own.length > 0 && (
              <section class="road-part" key={k}>
                <header>
                  <h3>{n}</h3>
                </header>
                {own.map((p) => (
                  <label class={`road-pick ${p.have ? 'have' : ''}`} key={p.id}>
                    <input
                      type="checkbox"
                      checked={p.have || on.has(p.id)}
                      disabled={p.have}
                      onChange={() => flip(p)}
                    />
                    <span>
                      <b>{p.n}</b>
                      <small>{p.have ? 'On your road already' : p.about}</small>
                    </span>
                  </label>
                ))}
              </section>
            )
          );
        })}
        {!t.parts.length && <p class="none">This year is over. Look at the next one.</p>}
        <div class="row road-act stick">
          <Btn
            kind="main"
            disabled={!fresh.some((p) => on.has(p.id))}
            onClick={() => {
              const a = pickParts(y, [...on], world.value, parts.value, years.value, today.value);
              if (!a.changes.length) return say('Nothing new was chosen.');
              run(a);
              year.value = { y: 0, on: null };
              home();
              scrollTo({ top: 0 });
            }}
          >
            {on.size
              ? `Put ${count([...on].filter((x) => fresh.some((p) => p.id === x)).length, 'part')} on my road`
              : 'Choose something'}
          </Btn>
          <Btn kind="bare" onClick={home}>
            Not now
          </Btn>
        </div>
      </>
    ),
  };
}

// ── the student's own plan ───────────────────────────────────────────────
const text = signal(''),
  rows = signal<PlanRow[] | null>(null);
const KIND: Record<RowKind, string> = {
  goal: 'Goal',
  phase: 'Phase',
  mile: 'Milestone',
  habit: 'Habit',
  step: 'Step',
  list: 'Heading',
  event: 'Event',
  skip: 'Left out',
};
const INKS: Record<RowKind, string> = {
  goal: 'var(--act)',
  phase: 'var(--s1)',
  mile: 'var(--sky)',
  habit: 'var(--ok)',
  step: 'var(--teal)',
  list: 'var(--soft)',
  event: 'var(--plum)',
  skip: 'var(--faint)',
};
const EXAMPLE = `Goal: internship by June ${Number(new Date().getFullYear()) + 1}
Jan to Mar: trees and graphs
- 200 problems by 31 March
- one old problem every Mon, Wed, Fri, 30 min
Resume read by two seniors by 15 Feb
Learning path:
1. Python basics
2. NumPy and Pandas`;
const says = (r: PlanRow) => {
  const by = r.b ? `by ${dayWord(r.b)}` : '';
  if (r.kind === 'phase') return r.a && r.b ? `${dayWord(r.a)} to ${dayWord(r.b)}` : 'needs its days';
  if (r.kind === 'habit')
    return `${r.days?.length === 7 ? 'every day' : (r.days || []).map((d) => dayShort(addDays('2026-08-02', d))).join(', ')}, ${long(r.m)}`;
  if (r.kind === 'mile')
    return [
      r.src === 'practice' ? 'counted from Practice' : r.src === 'typed' ? `you type the ${r.un || 'number'}` : '',
      by,
    ]
      .filter(Boolean)
      .join(', ');
  if (r.kind === 'event') return r.b ? dayWord(r.b) : 'needs a day';
  if (r.kind === 'list') return 'the steps below become a ladder';
  if (r.kind === 'step') return [r.done ? 'done already' : '', by].filter(Boolean).join(', ') || 'in your own time';
  if (r.kind === 'skip') return r.b && r.b < today.value ? 'its time is over' : 'nothing happens with it';
  return by || 'no day yet';
};
const setRow = (i: number, f: Partial<PlanRow>) =>
  (rows.value = rows.value!.map((r) => (r.i === i ? { ...r, ...f } : r)));
const openPlanRow = (i: number) => openSheet('This line', () => <RowForm i={i} />);
function RowForm({ i }: { i: number }) {
  const r = rows.value?.find((x) => x.i === i);
  if (!r) return null;
  const put = (f: Partial<PlanRow>) => setRow(i, f);
  return (
    <div class="stack">
      <Field label="Name">
        <input class="in" value={r.n} maxLength={90} onInput={(e) => put({ n: val(e) })} />
      </Field>
      <div class="field">
        <span>What is it?</span>
        <Chips
          label="What is it"
          options={(['goal', 'phase', 'mile', 'habit', 'step', 'event', 'skip'] as RowKind[]).map((k) => [k, KIND[k]])}
          value={r.kind}
          onPick={(kind) =>
            put({
              kind,
              ...(kind === 'habit' && !r.days ? { days: [1, 3, 5] } : {}),
              ...(kind === 'phase' && !r.a ? { a: today.value } : {}),
            })
          }
        />
      </div>
      {r.kind === 'habit' ? (
        <>
          <DayPick value={r.days || []} onPick={(days) => put({ days })} />
          <Chips
            label="How long"
            options={[20, 30, 45, 60, 90].map((m) => [m, long(m)])}
            value={r.m}
            onPick={(m) => put({ m })}
          />
        </>
      ) : (
        r.kind !== 'skip' &&
        r.kind !== 'list' && (
          <div class="two">
            {r.kind === 'phase' && (
              <Field label="First day">
                <input class="in" type="date" value={r.a || ''} onChange={(e) => put({ a: val(e) || null })} />
              </Field>
            )}
            <Field label={r.kind === 'phase' ? 'Last day' : r.kind === 'event' ? 'Day' : 'By'}>
              <input class="in" type="date" value={r.b || ''} onChange={(e) => put({ b: val(e) || null })} />
            </Field>
          </div>
        )
      )}
      {r.kind === 'mile' && (
        <Chips
          label="How is it known"
          options={[
            ['yes', 'Reached or not'],
            ['typed', 'A number I type'],
            ['practice', 'Problems solved alone'],
          ]}
          value={r.src}
          onPick={(src) => put({ src })}
        />
      )}
      {r.kind === 'mile' && r.src !== 'yes' && (
        <Field label="Number to reach">
          <input
            class="in"
            inputMode="decimal"
            value={r.to > 1 ? String(r.to) : ''}
            onInput={(e) => put({ to: Number(val(e)) || 1 })}
          />
        </Field>
      )}
      {rowProblem(r, today.value) && <p class="amber">{rowProblem(r, today.value)}</p>}
      <Btn kind="main" wide onClick={() => closeSheet()}>
        That is right
      </Btn>
    </div>
  );
}
export function pastePage(): PageView {
  const l = rows.value,
    use = l?.filter((r) => r.kind !== 'skip' && r.kind !== 'list') || [],
    wrong = l?.filter((r) => rowProblem(r, today.value)) || [],
    kinds = (['goal', 'phase', 'mile', 'habit', 'step', 'event'] as RowKind[])
      .map((k) => ({ k, n: use.filter((r) => r.kind === k).length }))
      .filter((x) => x.n);
  let at = 0;
  return {
    n: 'Your own plan',
    dial: () => (
      <Big
        label="The lines of your plan by kind"
        a={l ? String(use.length) : 'Paste'}
        b={l ? (use.length === 1 ? 'line understood' : 'lines understood') : 'your lines'}
      >
        <Ring r={42} w={7} />
        {kinds.map(({ k, n }) => {
          const a = at;
          at += (360 * n) / use.length;
          return <Arc key={k} a={a + 1.5} b={at - 1.5} r={42} w={7} c={INKS[k]} />;
        })}
      </Big>
    ),
    what: 'From a note, a sheet, a senior or a chat with an AI. Cadence reads the lines and shows what each one became.',
    how: 'A month or two dates make a phase, a day makes a milestone, "every Monday" a habit. Lines without a day become steps of a ladder. A ticked line counts as done.',
    body: () =>
      !l ? (
        <form
          class="stack road-paste"
          onSubmit={(e) => {
            e.preventDefault();
            const r = readPlan(text.value, today.value, world.value, years.value);
            if (!r.length) return say('Paste a few lines first.');
            rows.value = r;
          }}
        >
          <Field label="One thing on each line">
            <textarea
              class="in"
              rows={11}
              maxLength={9000}
              placeholder={EXAMPLE}
              value={text.value}
              onInput={(e) => (text.value = val(e))}
            />
          </Field>
          <div class="row">
            <Btn kind="main" type="submit" disabled={!text.value.trim()}>
              Read my plan
            </Btn>
            <Btn kind="bare" onClick={() => (text.value = EXAMPLE)}>
              Try the example
            </Btn>
          </div>
        </form>
      ) : (
        <>
          <p class="hint">
            {wrong.length
              ? `${count(wrong.length, 'line')} still ${wrong.length === 1 ? 'needs' : 'need'} something. Tap Change.`
              : 'Nothing is saved yet. Tap Change where Cadence misread a line.'}
          </p>
          <ul class="facts road-rows">
            {l.map((r) => (
              <Fact
                key={r.i}
                k={KIND[r.kind]}
                c={INKS[r.kind]}
                t={<span class={r.kind === 'skip' ? 'soft' : ''}>{r.n}</span>}
                s={rowProblem(r, today.value) ? <span class="amber">{rowProblem(r, today.value)}</span> : says(r)}
                act={
                  <Btn tight label={`Change ${r.n}`} onClick={() => openPlanRow(r.i)}>
                    Change
                  </Btn>
                }
              />
            ))}
          </ul>
          <div class="row road-act stick">
            <Btn
              kind="main"
              disabled={!use.length || wrong.length > 0}
              onClick={() => {
                run(takePlan(l, newId, world.value, parts.value, today.value));
                rows.value = null;
                text.value = '';
                home();
                scrollTo({ top: 0 });
              }}
            >
              Put it on my road
            </Btn>
            <Btn kind="bare" onClick={() => (rows.value = null)}>
              Back to the text
            </Btn>
          </div>
        </>
      ),
  };
}
