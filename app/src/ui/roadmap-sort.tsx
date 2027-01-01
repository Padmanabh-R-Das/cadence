// Tasks and the road: the card that proposes where each task belongs, the "Part of" field of a task, and what a step says
// about its tasks. Nothing is linked without a tap. The rules are in model/parts/sort.ts.
import { computed, signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { parts, run } from '../data/parts';
import { allMiles, ladders, stars } from '../data/road';
import { today, world } from '../data/store';
import { near, shortDate } from '../model/dates';
import { moveMile, tasksFrom } from '../model/parts/roadmap';
import { act } from '../model/parts/shared';
import {
  canFinish,
  clashes,
  headOf,
  linkTask,
  moveBefore,
  notOnRoad,
  openSteps,
  proposals,
  setFinishes,
  type Clash,
  type Proposal,
} from '../model/parts/sort';
import { areaName } from '../model/parts/domains';
import type { Star } from '../model/parts/stars';
import type { Task } from '../model/types';
import { openTask } from './forms';
import { Btn, closeSheet, Field, openSheet, val } from './kit';
import { dayWord, other } from './roadmap-bits';
import './sort.css';

const found = computed(() => proposals(world.value, parts.value, stars.value, today.value));
/** Open steps with a task that is planned after their date: they carry the mark of a missed one on the map. */
export const lateStars = computed(
  () =>
    new Set(
      openSteps(stars.value)
        .filter((s) => clashes(world.value, s.id, s.by, today.value).length)
        .map((s) => s.id),
    ),
);
const task = (id: string) => world.value.tasks.find((t) => t.id === id);
const star = (id: string) => stars.value.find((s) => s.id === id);
// a road runs over years, so a day of another year says which
const day = (d: string) => (other(d) ? dayWord(d) : near(d, today.value));
const byHead = (l: Star[]) => {
  const out = new Map<string, Star[]>();
  for (const s of l) out.set(headOf(s, parts.value), [...(out.get(headOf(s, parts.value)) || []), s]);
  return [...out];
};

export const FinBox = ({ on, set }: { on: boolean; set: (on: boolean) => void }) => (
  <label class="fin-box">
    <input type="checkbox" checked={on} onChange={(e) => set(e.currentTarget.checked)} />
    <span>Finishing this completes it</span>
  </label>
);

/** "Part of" in the sheet of a task and in the Add box. */
export function PartOf({ way, fin, repeats, set }: { way: string | null; fin: boolean; repeats: boolean; set: (way: string | null, fin: boolean) => void }) {
  const l = stars.value.filter((s) => !s.seed && (s.k === 'mile' || s.k === 'rung') && (s.is !== 'done' || s.id === way));
  if (!l.length) return null;
  const now = l.some((s) => s.id === way) ? way! : '';
  return (
    <div class="stack tight">
      <Field label="Part of">
        <select class="in" value={now} onChange={(e) => set(val(e) || null, false)}>
          <option value="">Nothing</option>
          {byHead(l).map(([head, x]) => (
            <optgroup key={head} label={head}>
              {x.map((s) => (
                <option key={s.id} value={s.id}>{s.n}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      {now && !repeats && (canFinish(now, parts.value) ? <FinBox on={fin} set={(on) => set(now, on)} /> : <small class="soft">It counts toward this step. Its numbers say when it is reached.</small>)}
    </div>
  );
} // prettier-ignore

// ── sort your tasks ──────────────────────────────────────────────────────
/** Tasks just accepted whose row stays, to ask whether finishing them completes the step. */
const just = signal<string[]>([]);
const finisherOther = (step: string, t: string) => world.value.tasks.some((x) => x.way === step && x.fin && x.id !== t);
function accept(t: Task, s: Star) {
  run(linkTask(t, s));
  if (canFinish(s.id, parts.value) && !t.rep?.length && !finisherOther(s.id, t.id))
    just.value = [...just.value.filter((x) => x !== t.id), t.id];
}

/** Any open step, the closest first, with a search over all of them. */
function Picker({ id, picks }: { id: string; picks: string[] }) {
  const [q, setQ] = useState(''),
    t = task(id),
    l = openSteps(stars.value),
    hit = (s: Star) => `${s.n} ${headOf(s, parts.value)}`.toLowerCase().includes(q.trim().toLowerCase()),
    closest = q.trim() ? [] : picks.flatMap((x) => l.filter((s) => s.id === x)),
    rest = byHead(l.filter((s) => hit(s) && !closest.includes(s)));
  if (!t) return null;
  const List = ({ n, x }: { n: string; x: Star[] }) => (
    <section>
      <h3>{n}</h3>
      <ul>
        {x.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => { accept(t, s); closeSheet(); }}>
              <b>{s.n}</b>
              {s.by && <small>{dayWord(s.by)}</small>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <div class="stack pick-step">
      <p class="soft">{t.n}</p>
      <input class="in" type="search" aria-label="Search your steps" placeholder="Search your steps" value={q} onInput={(e) => setQ(val(e))} />
      {closest.length > 0 && <List n="Closest" x={closest} />}
      {rest.map(([head, x]) => <List key={head} n={head} x={x} />)}
      {!rest.length && !closest.length && <p class="soft">No step has these words.</p>}
    </div>
  );
} // prettier-ignore

const Asked = ({ p }: { p: Proposal }) => {
  const t = task(p.task),
    s = p.star ? star(p.star) : undefined;
  if (!t) return null;
  return (
    <li>
      <b>{t.n}</b>
      <span class="to">{s ? `Part of “${s.n}”?` : p.area === 'other' ? 'Which step is it?' : `${areaName(p.area)}: which step?`}</span>
      <small class="soft">{p.why}</small>
      <div class="row">
        {s && <Btn tight kind="main" onClick={() => accept(t, s)}>Yes, it’s part of this</Btn>}
        <Btn tight onClick={() => openSheet('Which step is it part of?', () => <Picker id={t.id} picks={p.picks} />)}>{s ? 'Another step' : 'Choose a step'}</Btn>
        <Btn tight kind="bare" onClick={() => run(notOnRoad(t))}>Not part of a road</Btn>
      </div>
    </li>
  );
}; // prettier-ignore
const Kept = ({ id }: { id: string }) => {
  const t = task(id),
    s = t?.way ? star(t.way) : undefined;
  if (!t || !s) return null;
  return (
    <li>
      <b>{t.n}</b>
      <span class="to">Part of “{s.n}”</span>
      <div class="row">
        <FinBox on={!!t.fin} set={(on) => run(setFinishes(t, on))} />
        <button type="button" class="mini-btn" onClick={() => (just.value = just.value.filter((x) => x !== id))}>Close</button>
      </div>
    </li>
  );
}; // prettier-ignore
function Sheet() {
  const l = found.value;
  return l.length || just.value.length ? (
    <ul class="sort-list">
      {just.value.map((id) => <Kept key={id} id={id} />)}
      {l.map((p) => <Asked key={p.task} p={p} />)}
    </ul>
  ) : (
    <p class="soft">Every task has its place.</p>
  );
} // prettier-ignore
const FEW = 5;
export function SortCard() {
  useEffect(() => () => void (just.value = []), []);
  const l = found.value,
    kept = just.value.filter((id) => task(id)?.way),
    few = l.slice(0, Math.max(0, FEW - kept.length));
  if (!l.length && !kept.length) return null;
  return (
    <div class="sort-card">
      <header>
        <h3>Sort your tasks</h3>
        {l.length > 0 && <small class="soft">{l.length} to sort</small>}
      </header>
      <ul class="sort-list">
        {kept.map((id) => <Kept key={id} id={id} />)}
        {few.map((p) => <Asked key={p.task} p={p} />)}
      </ul>
      {l.length > few.length && <button type="button" class="mini-btn" onClick={() => openSheet('Sort your tasks', () => <Sheet />)}>Show all</button>}
    </div>
  );
} // prettier-ignore

// ── what a step says about its tasks ─────────────────────────────────────
/** The day a step would move to, so that a task fits: the task's own day, if it is still ahead. */
function moveStep(id: string, to: string) {
  const m = parts.value.miles.find((x) => x.id === id),
    r = parts.value.rungs.find((x) => x.id === id);
  if (m) run(moveMile(m, to, today.value, allMiles.value.find((x) => x.id === id)?.have ?? null));
  else if (r) run(act([{ b: 'setup', id, f: { by: to } }], `${r.n}: now by ${day(to)}`));
}
const Late = ({ id, by, c }: { id: string; by: string; c: Clash }) => (
  <div class="clash-say">
    <p class="late">
      “{c.task.n}” is {c.task.pd ? 'planned for' : 'due'} {day(c.day)}, after this step’s date ({day(by)}). Move the task, or the step.
    </p>
    <div class="row">
      {c.to && <Btn tight onClick={() => run(moveBefore(c, c.to!))}>Move the task to {day(c.to)}</Btn>}
      {c.day > today.value && <Btn tight onClick={() => moveStep(id, c.day)}>Move the step to {day(c.day)}</Btn>}
    </div>
  </div>
); // prettier-ignore
export const Clashes = ({ id, by }: { id: string; by: string | null }) => (
  <>
    {clashes(world.value, id, by, today.value).map((c) => <Late key={c.task.id} id={id} by={by!} c={c} />)}
  </>
); // prettier-ignore
/** The tasks of one step with their ticks, the one that finishes it, and those that don't fit its date. */
export function Linked({ id, by, won }: { id: string; by: string | null; won?: string | null }) {
  const l = tasksFrom(world.value, id),
    reached = won ?? allMiles.value.find((x) => x.id === id)?.won ?? ladders.value.flatMap((x) => x.rungs).find((r) => r.id === id)?.won;
  if (!l.length) return null;
  return (
    <div class="linked">
      <h3>In your days</h3>
      {reached && <p class="ok">Reached when you finished “{reached}”</p>}
      <ul>
        {l.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => openTask(t)}>
              <i class={t.d ? 'done' : ''}>{t.d ? '✓' : ''}</i>
              <span>
                {t.n}
                <small>
                  {[t.d ? `Done on ${shortDate(t.d)}` : t.pd ? `Planned for ${day(t.pd)}` : t.due ? `Due ${day(t.due)}` : 'Any day', t.fin && 'finishes this step'].filter(Boolean).join(', ')}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Clashes id={id} by={by} />
    </div>
  );
} // prettier-ignore
