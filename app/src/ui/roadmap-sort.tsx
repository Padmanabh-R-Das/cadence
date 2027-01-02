// Tasks and the road: the few that Cadence could not place by itself, the "Part of" field of a task, and what a step says
// about its tasks. A sure task is placed without asking and can be moved from its own card. The rules are in model/parts/sort.ts.
import { computed, signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { parts, run } from '../data/parts';
import { allMiles, ladders, roadWorld, sorted, stars } from '../data/road';
import { today, world } from '../data/store';
import { near, shortDate } from '../model/dates';
import { moveMile, tasksFrom } from '../model/parts/roadmap';
import { act } from '../model/parts/shared';
import {
  answerAll,
  canFinish,
  clashes,
  headOf,
  linkTask,
  moveBefore,
  notOnRoad,
  openSteps,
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

/** Open steps with a task that is planned after their date: they carry the mark of a missed one on the map. */
export const lateStars = computed(
  () =>
    new Set(
      openSteps(stars.value)
        .filter((s) => clashes(roadWorld.value, s.id, s.by, today.value).length)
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
export function PartOf({ task: id, way: said, fin, repeats, set }: { task?: string; way: string | null; fin: boolean; repeats: boolean; set: (way: string | null, fin: boolean) => void }) {
  // a task that Cadence placed shows where, until the student says otherwise
  const auto = id && !said && !task(id)?.nw ? sorted.value.auto.get(id) : undefined,
    way = said || auto?.way || null;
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
      {auto && now && <small class="soft">Sorted by Cadence. {auto.why}</small>}
      {now && !repeats && (canFinish(now, parts.value) ? <FinBox on={fin} set={(on) => set(now, on)} /> : <small class="soft">It counts toward this step. Its numbers say when it is reached.</small>)}
    </div>
  );
} // prettier-ignore

// ── sort your tasks ──────────────────────────────────────────────────────
/** Tasks just accepted whose row stays, to ask whether finishing them completes the step. */
const just = signal<string[]>([]);
const finisherOther = (step: string, t: string) => world.value.tasks.some((x) => x.way === step && x.fin && x.id !== t);
/** One answer for the task and every other of its name; asked about finishing only where there is one. */
function accept(t: Task, s: Star, also: string[] = []) {
  const all = [t.id, ...also].map((id) => task(id)!).filter(Boolean);
  run(all.length > 1 ? answerAll(all, { way: s.id, nw: null }, `${all.length} tasks are part of ${s.n}`) : linkTask(t, s));
  if (all.length === 1 && canFinish(s.id, parts.value) && !t.rep?.length && !finisherOther(s.id, t.id))
    just.value = [...just.value.filter((x) => x !== t.id), t.id];
}
const none = (t: Task, also: string[] = []) => {
  const all = [t, ...also.map((id) => task(id)!).filter(Boolean)];
  run(all.length > 1 ? answerAll(all, { way: null, nw: 1 }, `${all.length} tasks are part of no road`) : notOnRoad(t));
};

/** Any open step, the closest first, with a search over all of them. */
function Picker({ id, picks, also = [] }: { id: string; picks: string[]; also?: string[] }) {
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
            <button type="button" onClick={() => { accept(t, s, also); closeSheet(); }}>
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

const pickFor = (t: Task, picks: string[], also?: string[]) =>
  openSheet('Which step is it part of?', () => <Picker id={t.id} picks={picks} also={also} />);
/** One row, one tap: yes to the step Cadence thinks of, another one, or none. */
const Asked = ({ p }: { p: Proposal & { also: string[] } }) => {
  const t = task(p.task),
    s = p.star ? star(p.star) : undefined;
  if (!t) return null;
  return (
    <li>
      <b>{t.n}{p.also.length > 0 && <small class="soft"> · {p.also.length + 1} alike</small>}</b>
      <span class="to" title={p.why}>{s ? `Part of “${s.n}”?` : p.area === 'other' ? 'Which step is it?' : `${areaName(p.area)}: which step?`}</span>
      <div class="row">
        {s && <Btn tight kind="main" label={`Yes, ${t.n} is part of ${s.n}`} onClick={() => accept(t, s, p.also)}>Yes</Btn>}
        <Btn tight label={`Choose a step for ${t.n}`} onClick={() => pickFor(t, p.picks, p.also)}>{s ? 'Another' : 'Choose'}</Btn>
        <Btn tight kind="bare" label={`${t.n} is part of no road`} onClick={() => none(t, p.also)}>None</Btn>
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
/** What Cadence placed by itself, each with its way out. */
function Placed() {
  const [open, setOpen] = useState(false),
    l = [...sorted.value.auto].filter(([id]) => task(id) && !task(id)!.d);
  if (!l.length) return null;
  return (
    <>
      <button type="button" class="mini-btn" aria-expanded={open} onClick={() => setOpen(!open)}>Sorted by Cadence · {l.length}</button>
      {open && (
        <ul class="sort-list">
          {l.map(([id, x]) => {
            const t = task(id)!;
            return (
              <li key={id}>
                <b>{t.n}</b>
                <span class="to">{star(x.way)?.n}</span>
                <div class="row">
                  <Btn tight label={`Change the step of ${t.n}`} onClick={() => pickFor(t, [x.way])}>Change</Btn>
                  <Btn tight kind="bare" label={`${t.n} is part of no road`} onClick={() => none(t)}>None</Btn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
} // prettier-ignore
function Sheet() {
  useEffect(() => () => void (just.value = []), []);
  const l = sorted.value.ask,
    kept = just.value.filter((id) => task(id)?.way);
  return (
    <div class="stack sort-sheet">
      {l.length || kept.length ? (
        <ul class="sort-list">
          {kept.map((id) => <Kept key={id} id={id} />)}
          {l.map((p) => <Asked key={p.task} p={p} />)}
        </ul>
      ) : (
        <p class="soft">Every task has its place.</p>
      )}
      <Placed />
    </div>
  );
} // prettier-ignore
const placedAny = computed(() => sorted.value.auto.size > 0);
/** "N to check" in the head of the map: only what Cadence is not sure of is asked. */
export function SortButton() {
  const n = sorted.value.ask.length;
  if (!n && !placedAny.value) return null;
  return (
    <button type="button" class={`chip sort-btn ${n ? '' : 'calm'}`} onClick={() => openSheet('Your tasks on the road', () => <Sheet />)}>
      {n ? `${n} to check` : 'Tasks ✓'}
    </button>
  );
}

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
    {clashes(roadWorld.value, id, by, today.value).map((c) => <Late key={c.task.id} id={id} by={by!} c={c} />)}
  </>
); // prettier-ignore
/** The tasks of one step with their ticks, the one that finishes it, and those that don't fit its date. */
export function Linked({ id, by, won }: { id: string; by: string | null; won?: string | null }) {
  const l = tasksFrom(roadWorld.value, id),
    reached = won ?? allMiles.value.find((x) => x.id === id)?.won ?? ladders.value.flatMap((x) => x.rungs).find((r) => r.id === id)?.won;
  if (!l.length) return null;
  return (
    <div class="linked">
      <h3>In your days</h3>
      {reached && <p class="ok">Reached when you finished “{reached}”</p>}
      <ul>
        {l.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => openTask(task(t.id)!)}>
              <i class={t.d ? 'done' : ''}>{t.d ? '✓' : ''}</i>
              <span>
                {t.n}
                <small>
                  {[t.d ? `Done on ${shortDate(t.d)}` : t.pd ? `Planned for ${day(t.pd)}` : t.due ? `Due ${day(t.due)}` : 'Any day', t.fin && 'finishes this step', sorted.value.auto.has(t.id) && 'sorted by Cadence'].filter(Boolean).join(', ')}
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
