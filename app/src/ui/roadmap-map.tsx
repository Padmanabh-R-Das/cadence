// The star map. On a laptop it is a tree: you in the middle, your goals around you, and on the outer ring every step with its name.
// Lines through the middle and along the ring say what has to come first. A phone gets its own drawing: rails that run from today to
// each goal, station by station, under a small picture of the whole. Roads that are not taken yet stand there as seeds.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CatalogPath } from '../content/catalog';
import { CATALOG_INDEX } from '../content/catalog-index';
import { parts, run } from '../data/parts';
import { bare, checks, map, seeds, stars, years } from '../data/road';
import { fitDays, forecast } from '../model/parts/pace';
import { newId, today, world } from '../data/store';
import { addDays, gap, isDate } from '../model/dates';
import { aimDay, aimPlan, AIMS, takeAim } from '../model/parts/aims';
import { grow, plant, type Grown } from '../model/parts/grow';
import { act } from '../model/parts/shared';
import { ahead, behind, tree, type Branch, type Dot, type Star } from '../model/parts/stars';
import { stepKey, plainName } from '../model/parts/explain';
import { areaName, areasFor, DOMAINS, domainOf, layers, sectors, type Layer } from '../model/parts/domains';
import { openExam } from './forms';
import { Btn, closeSheet, Field, openSheet, say, sheets, val } from './kit';
import { openAI } from './menu/ai';
import { Linked, lateStars, SortCard } from './roadmap-sort';
import { CheckCard, GoalChecks, MilePace } from './roadmap-checks';
import { chosen, isWhole, layer, only, resetAll, tap, undoFilter } from './roadmap-filter';
import { dayWord, go, inFar } from './roadmap-bits';
import { startAim } from './roadmap-start';
import { inWords, NotLoaded, openExplain, SourcesToggle, useCatalog } from './roadmap-explain';

const HUES = [0, 4, 2, 1, 5, 7, 3, 6];
const ink = (c: number) => `var(--s${HUES[c % HUES.length]})`;
const ideas = signal(false);
const KIND = { goal: 'A goal', mile: 'A milestone', rung: 'A step', exam: 'An exam' };
const LIT: Record<Star['is'], string> = {
  done: 'Reached',
  next: 'Open to you now',
  later: 'Waits for what comes before',
  missed: 'Its day has passed. Choose how to go on',
};
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
/** Everything that is shown: the student's own branches, and the seeds when they are wanted or when there is nothing else. */
const shown = (): Branch[] => {
  const own = map.value,
    seedy = ideas.value || !own.some((b) => b.id !== 'exams');
  return seedy ? [...own, ...seeds.value] : own;
};

// ── a goal in the student's own words ────────────────────────────────────
const wish = signal('');
export const openGrow = (text = '') => {
  wish.value = text;
  openSheet('A new goal', () => <Grow />);
};
function Grow() {
  const [g, set] = useState<Grown | null>(null),
    [plain, setPlain] = useState(false),
    t = today.value;
  const draw = () => {
    const x = grow(wish.value, t);
    if (!x) return say('Write it in a few words, such as “Learn Rust by June”.');
    set(x);
    setPlain(false);
  };
  const ready = g?.aim ? AIMS.find((a) => a.id === g.aim) : null;
  return (
    <div class="stack">
      <form class="stack" onSubmit={(e) => { e.preventDefault(); draw(); }}>
        <Field label="What do you want to reach?" hint="With a day, if you have one. Cadence draws the steps that lead there.">
          <input class="in" maxLength={140} value={wish.value} placeholder="Learn Rust by June 2027" onInput={(e) => { wish.value = val(e); if (g) set(null); }} />
        </Field>
        {!g && (
          <>
            <Btn kind="main" type="submit">Draw its steps</Btn>
            <div class="chips">
              {['Codeforces 1400 by December', '9 CGPA this year', 'Build my portfolio in 2 months', 'Earn my first ₹5,000', 'Crack an internship'].map((x) => (
                <button type="button" class="chip" key={x} onClick={() => { wish.value = x; draw(); }}>{x}</button>
              ))}
            </div>
          </>
        )}
      </form>
      {g && ready && !plain && (
        <div class="stack">
          <p>There is a ready road for this, made for your year: <b>{ready.n}</b>. {ready.what}</p>
          <Btn kind="main" onClick={() => { closeSheet(true); startAim(ready.id); }}>Look at the ready road</Btn>
          <Btn onClick={() => setPlain(true)}>Only a few steps of my own</Btn>
        </div>
      )}
      {g && (!ready || plain) && (
        <div class="stack">
          <div class="two">
            <Field label="The goal"><input class="in" maxLength={90} value={g.n} onInput={(e) => set({ ...g, n: val(e) })} /></Field>
            <Field label="By"><input class="in" type="date" value={g.by} onChange={(e) => isDate(val(e)) && val(e) > t && set({ ...g, by: val(e) })} /></Field>
          </div>
          <ol class="gr">
            {g.steps.map((x, i) => (
              <li key={i}>
                <input class="in" maxLength={90} aria-label={`Step ${i + 1}`} value={x.n} onInput={(e) => set({ ...g, steps: g.steps.map((y, j) => (j === i ? { ...y, n: val(e) } : y)) })} />
                {g.steps.length > 1 && (
                  <button type="button" class="icon" aria-label={`Leave out step ${i + 1}`} onClick={() => set({ ...g, steps: g.steps.filter((_, j) => j !== i).map((y) => ({ ...y, needs: undefined })) })}>✕</button>
                )}
              </li>
            ))}
          </ol>
          <p class="soft">A first drawing, not advice about your life. You can rename, move and join the stars afterwards.</p>
          <Btn kind="main" onClick={() => {
            const steps = g.steps.filter((x) => x.n.trim().length > 2);
            if (g.n.trim().length < 3 || !steps.length) return say('It needs a name and one step.');
            const a = plant({ ...g, steps }, newId, t, Math.max(-1, ...parts.value.goals.map((x) => x.o || 0)) + 1);
            run(a);
            closeSheet(true);
            only.value = '';
            chosen.value = a.goal;
          }}>Put it on my map</Btn>
          <Btn onClick={() => openAI(`Draw the road to this goal with the "road" change, fitted to my plan: ${g.n}, by ${g.by}.`)}>Let my own AI draw it better</Btn>
        </div>
      )}
    </div>
  );
} // prettier-ignore

/** Which stars have to come first: the student ticks them, or leaves it to Cadence. */
function First({ s }: { s: Star }) {
  const all = stars.value.filter((x) => x.k !== 'exam'),
    me = all.find((x) => x.id === s.id) || s,
    later = ahead(all, s.id),
    may = all.filter((x) => x.id !== s.id && !later.has(x.id)).sort((a, b) => (a.by || '9').localeCompare(b.by || '9'));
  const save = (pq: string[] | null) => run(act([{ b: 'setup', id: s.id, f: { pq } }], `Changed what comes before ${s.n}`));
  return (
    <div class="stack">
      <p class="soft">Tick what has to be reached before you can work on “{s.n}”.</p>
      <ul class="sm-first">
        {may.map((x) => {
          const on = me.needs.includes(x.id);
          return (
            <li key={x.id}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => save(on ? me.needs.filter((y) => y !== x.id) : [...me.needs, x.id])}>
                <i>{on && '✓'}</i>
                <span>{x.n}<small>{x.by ? dayWord(x.by) : KIND[x.k]}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
      {me.own && <Btn onClick={() => save(null)}>Let Cadence decide</Btn>}
      <Btn kind="main" onClick={() => closeSheet()}>Finished</Btn>
    </div>
  );
} // prettier-ignore

// ── areas of the map ─────────────────────────────────────────────────────
/** Which area a star belongs to: read from its words, or set here by the student. */
function AreaOf({ s }: { s: Star }) {
  const now = domainOf(s),
    [open, setOpen] = useState(false),
    save = (area: string | null) => run(act([{ b: 'setup', id: s.id, f: { area } }], area ? `Put ${s.n} under ${areaName(area)}` : `Let Cadence read the area of ${s.n}`));
  return (
    <div class="sm-area">
      <button type="button" class="sm-area-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Area: <b>{areaName(now)}</b></span>
        <i>{open ? 'Close' : 'Change'}</i>
      </button>
      {open && <>
      <div class="chips" role="group" aria-label={`Area of ${s.n}`}>
        {[...DOMAINS.map((d) => d.id), 'other'].map((id) => (
          <button type="button" key={id} class={`chip ${now === id ? 'on' : ''}`} aria-pressed={now === id} onClick={() => now !== id && save(id)}>{areaName(id)}</button>
        ))}
      </div>
      <small class="soft">{s.area ? 'Set by you. ' : 'Read from its words. '}{s.area && <button type="button" class="road-link" onClick={() => save(null)}>Let Cadence read it</button>}</small>
      </>}
    </div>
  );
} // prettier-ignore
/** Steps of one area offered for the map; the student ticks which go on it. */
/** from: the catalog path the steps are of, as "areaId/pathId"; each step added remembers its place in it. */
/** goal: put under it. before: the steps end before this day. last: later steps of the path don't belong before it. */
export function TakeSteps({ id, steps: all, intro, from, goal, before, last }: { id: string; steps: [string, number][]; intro: string; from?: string; goal?: string; before?: string; last?: string }) {
  const end = last ? all.findIndex(([n]) => n === last) + 1 : 0,
    steps = fitDays(end ? all.slice(0, end) : all, today.value, before),
    goals = parts.value.goals.filter((g) => !g.done),
    [to, setTo] = useState(goal || '');
  // a step already on the map (the same words) is shown, not added twice
  const have = new Set(parts.value.miles.filter((m) => m.st !== 'parked').map((m) => plainName(m.n))),
    there = steps.map(([n]) => have.has(plainName(n))),
    [on, setOn] = useState<boolean[]>(there.map((x) => !x)),
    t = today.value;
  const put = () => {
    const l = steps.map(([n, days]) => ({ n, days, cat: from && `${from}/${stepKey(n)}` })).filter((_, i) => on[i]);
    if (!l.length) return say('Tick one first.');
    const ids = l.map(() => newId('m'));
    run(act(l.map(({ n, days, cat }, i) => ({ b: 'setup', id: ids[i], f: { k: 'mile', n, g: to, src: 'yes', to: 1, from: t, by: addDays(t, days), area: id, cat, pq: i ? [ids[i - 1]] : [] } })), `Added ${l.length} ${l.length === 1 ? 'step' : 'steps'} in ${areaName(id)}`));
    closeSheet(true);
    // a goal or road that is picked would hide the new steps
    if (only.value) tap('only', only.value);
    // a road added for a goal is seen on the whole map, beside that goal
    if (!goal && layer.value !== id) tap('layer', id);
    if (goal && layer.value) tap('layer', layer.value);
  };
  return (
    <div class="stack">
      <p class="soft">{intro}</p>
      {goals.length > 0 && (
        <Field label="Leads to">
          <select class="in" value={to} onChange={(e) => setTo(val(e))}>
            <option value="">No goal</option>
            {goals.map((g) => <option key={g.id} value={g.id}>{g.n}</option>)}
          </select>
        </Field>
      )}
      <ul class="sm-first">
        {steps.map(([n, days], i) => (
          <li key={i}>
            <button type="button" role="checkbox" aria-checked={on[i]} disabled={there[i]} onClick={() => setOn(on.map((x, j) => (j === i ? !x : x)))}>
              <i>{on[i] && '✓'}</i>
              <span>{n}<small>{there[i] ? 'Already on your map' : dayWord(addDays(t, days))}</small></span>
            </button>
          </li>
        ))}
      </ul>
      {there.every(Boolean) ? <p class="soft">Every step of it is on your map already.</p> : <Btn kind="main" onClick={put}>Put them on my map</Btn>}
    </div>
  );
} // prettier-ignore
const firstSteps = (id: string) => {
  // an area of the catalog takes them from its first path; Electronics' are written by hand
  const path = CATALOG_INDEX.find((a) => a.id === id)?.paths[0];
  openSheet(`First steps in ${areaName(id)}`, () => (
    <TakeSteps id={id} from={path && `${id}/${path.id}`} steps={DOMAINS.find((d) => d.id === id)!.first} intro={`Your map has nothing in ${areaName(id)} yet. These are common first steps; tick the ones you want. Each gets a day you can change.`} />
  ));
}; // prettier-ignore
/** Each step of a path with the day it would fall on, counted from today. */
export const dated = (p: CatalogPath): [string, number][] => {
  let days = 0;
  return p.steps.map((s) => [s.n, (days += s.days)]);
};
/** Every area and every path of the catalog, whether or not the map has anything in it. */
export function AllAreas() {
  const { cat, failed, load } = useCatalog(),
    [seen, setSeen] = useState<string[]>([]),
    t = today.value;
  return (
    <div class="stack sm-all">
      {failed && <NotLoaded failed load={load} />}
      {areasFor(world.value.me.branch).map((id) => {
        const a = CATALOG_INDEX.find((x) => x.id === id);
        if (!a)
          return (
            <section key={id}>
              <h3>{areaName(id)}</h3>
              <button type="button" class="mini-btn" onClick={() => firstSteps(id)}>See first steps</button>
            </section>
          );
        return (
          <section key={id}>
            <h3>{a.n}</h3>
            <p>{a.what}</p>
            {a.paths.map((p) => {
              const key = `${a.id}/${p.id}`,
                open = seen.includes(key),
                full = cat?.areas.find((x) => x.id === a.id)?.paths.find((x) => x.id === p.id);
              return (
                <div class="sm-path" key={p.id}>
                  <h4>{p.n}</h4>
                  <p class="soft">{p.for}</p>
                  <div class="row">
                    <Btn tight disabled={!full} onClick={() => full && openSheet(p.n, () => <TakeSteps id={a.id} from={key} steps={dated(full)} intro="Untick what you don’t want. Each step gets a day you can change." />)}>Put this path on my map</Btn>
                    <button type="button" class="mini-btn" aria-expanded={open} onClick={() => setSeen(open ? seen.filter((x) => x !== key) : [...seen, key])}>{open ? 'Hide the steps' : 'See the steps'}</button>
                  </div>
                  {open && (full ? (
                    <ol>
                      {dated(full).map(([n, days], i) => (
                        <li key={i}><b>{n}</b><span>{full.steps[i].what}</span><small class="soft">{dayWord(addDays(t, days))}</small></li>
                      ))}
                    </ol>
                  ) : !failed && <p class="soft">Loading…</p>)}
                  {full && <SourcesToggle path={full} />}
                </div>
              );
            })}
          </section>
        );
      })}
      {cat && <p class="soft">Areas follow the ACM/IEEE CS2023 curriculum, with the tracks students in India need added. Checked {inWords(cat.version)}.</p>}
    </div>
  );
} // prettier-ignore
/** The areas as one ring: each a slice the size of its share of stars, filled as far as it is lit. A tap shows only that area. */
function AreaRing({ l }: { l: Layer[] }) {
  const R = 22, C = 28, arc = (a: number, b: number, r: number) => {
    const p = (d: number) => [C + r * Math.sin((d * Math.PI) / 180), C - r * Math.cos((d * Math.PI) / 180)];
    const [x0, y0] = p(a), [x1, y1] = p(Math.max(a + 0.01, b - 0.01));
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  return (
    <svg class="sm-ring" viewBox="0 0 56 56" width="56" height="56" role="img" aria-label={l.map((x) => `${x.n}, ${x.lit} of ${x.all} lit`).join('; ')}>
      {sectors(l).map((x, i) => {
        const gapD = l.length > 1 ? 3 : 0, a = x.a + gapD / 2, b = x.b - gapD / 2;
        return (
          <g key={x.id} class={`sr-${i % 8} ${layer.value && layer.value !== x.id ? 'dim' : ''}`} onClick={() => tap('layer', x.id)}>
            <path d={arc(a, b, R)} class="sr-all" />
            {x.lit > 0 && <path d={arc(a, a + (b - a) * x.lit, R)} class="sr-lit" />}
          </g>
        );
      })}
    </svg>
  );
} // prettier-ignore

// ── what is said about one star ──────────────────────────────────────────
const aimOf = (g: string) => g.match(/^am-(.+)-goal$/)?.[1] || '';
/** Takes a seed's road as it is drawn, in one step. */
const take = (id: string) => {
  const w = world.value, t = today.value, by = aimDay(id, w, years.value, t), p = aimPlan(id, by, w, parts.value, t);
  if (p) run(takeAim(id, by, p.parts.map((x) => x.id), w, parts.value, t));
  resetAll();
  chosen.value = `am-${id}-goal`;
}; // prettier-ignore
function About({ s, all, pick, over }: { s: Star; all: Star[]; pick: (id: string) => void; over?: (id: string) => void }) {
  const t = today.value,
    by = new Map(all.map((x) => [x.id, x])),
    needs = s.needs.map((x) => by.get(x)!).filter(Boolean),
    opens = all.filter((x) => x.needs.includes(s.id)),
    on = ahead(all, s.id),
    leads = all.filter((x) => x.k === 'goal' && on.has(x.id) && !opens.includes(x)),
    back = [...behind(all, s.id)].map((x) => by.get(x)!),
    aim = s.seed ? AIMS.find((a) => a.id === aimOf(s.g)) : null,
    // the ready road behind this star: a seed's, or the goal of one that was taken
    from = aim ? aim.id : s.k === 'goal' ? AIMS.find((a) => a.id === aimOf(s.id))?.id : undefined;
  const explain = () => {
    const goal = s.k === 'goal' ? '' : (all.find((x) => x.k === 'goal' && on.has(x.id)) || all.find((x) => x.k === 'goal' && x.id === s.g))?.n || '',
      line = goal || parts.value.ladders.find((x) => x.id === s.g)?.n || (s.k === 'goal' ? s.n : '');
    openExplain({ id: s.id, n: s.n, by: s.by, area: domainOf(s, line), goal });
  };
  const List = ({ l, n }: { l: Star[]; n: string }) =>
    l.length ? (
      <>
        <h3>{n}</h3>
        <ul>
          {l.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => pick(x.id)} onPointerEnter={() => over?.(x.id)} onPointerLeave={() => over?.('')}>
                <i class={x.is} />
                <span>{x.n}</span>
                <small>{x.is === 'done' ? 'Reached' : x.by ? dayWord(x.by) : ''}</small>
              </button>
            </li>
          ))}
        </ul>
      </>
    ) : null;
  return (
    <div class="sm-say" aria-live="polite">
      <small class="soft">{[(over || s.seed) && (s.seed ? (s.k === 'goal' ? 'A road you could take' : 'A step on a road you could take') : KIND[s.k]), s.by && dayWord(s.by)].filter(Boolean).join(', ')}</small>
      <h2>{s.n}</h2>
      {aim ? (
        <p class="soft">{s.k === 'goal' ? `${aim.what} ${back.length} dated steps, drawn for your year.` : `It belongs to “${aim.n}”.`}</p>
      ) : (
        <p class={`sm-is ${s.is}`}>
          {s.k === 'exam' ? `${Math.round(s.part * 100)}% of its topics studied` : s.k === 'goal' && s.is !== 'done' ? (back.length ? `${back.filter((x) => x.is === 'done').length} of ${back.length} stars before it are lit` : 'No step leads here yet') : LIT[s.is]}
          {s.by && s.is !== 'done' && gap(t, s.by) > 0 ? `, ${s.k === 'goal' || s.k === 'exam' ? '' : 'due '}${inFar(gap(t, s.by))}` : ''}
        </p>
      )}
      {!s.seed && s.k === 'goal' && s.is !== 'done' && <GoalChecks id={s.id} />}
      {!s.seed && s.k === 'mile' && <MilePace id={s.id} />}
      {!s.seed && (s.k === 'mile' || s.k === 'rung') && <Linked id={s.id} by={s.is === 'done' ? null : s.by} />}
      {s.k !== 'exam' && (needs.length ? <List n="Comes first" l={needs} /> : !s.seed && s.k !== 'goal' && s.is !== 'done' && <h3>Nothing has to come first. Begin here.</h3>)}
      <List n="Opens the way to" l={opens} />
      <List n="Leads to" l={leads} />
      {s.k !== 'exam' && (
        <div class="row">
          <Btn tight onClick={explain}>Explain this step</Btn>
        </div>
      )}
      <div class="row">
        {aim ? (
          <>
            <Btn tight kind="main" onClick={() => { closeSheet(true); take(aim.id); }}>Take this road</Btn>
            <Btn tight onClick={() => { closeSheet(true); startAim(aim.id); }}>Look closer first</Btn>
          </>
        ) : s.k === 'exam' ? (
          <Btn tight kind="main" onClick={() => { const e = world.value.dated.find((x) => x.id === s.id); if (e) openExam(e); }}>Open it</Btn>
        ) : (
          <>
            <Btn tight kind="main" onClick={() => { closeSheet(true); if (s.k === 'rung') go('ladder', s.g); else go(s.k as 'goal' | 'mile', s.id); }}>Open it</Btn>
            <Btn tight onClick={() => openSheet('What comes first', () => <First s={s} />)}>Change what comes first</Btn>
          </>
        )}
      </div>
      {from && <SourcesToggle key={from} aim={from} />}
      {!s.seed && s.k !== 'exam' && <AreaOf key={s.id} s={s} />}
    </div>
  );
} // prettier-ignore

/**
 * Where the names inside the ring stand. Each tries its places around its dot, the best one first, and takes the one that covers least.
 */
type Spot = { x: number; y: number; side: 'start' | 'middle' | 'end'; l: string[] };
const linesOf = (t: string) => {
  const w = t.split(' '),
    i = t.length > 17 ? w.findIndex((_, k) => w.slice(0, k + 1).join(' ').length >= t.length / 2 - 2) + 1 : w.length;
  return [w.slice(0, i).join(' '), w.slice(i).join(' ')].filter(Boolean).map((q) => cut(q, 24));
};
function spots(all: Dot[], lines: boolean, pos: Map<string, [number, number]>, middle: string, edge: number): Map<string, Spot> {
  const dots = all.filter((d) => d.k !== 'star' && (lines || d.k !== 'line') && (d.k === 'root' ? middle : d.n)),
    out = new Map<string, Spot>(),
    boxes = new Map<string, number[]>(),
    // how far a name is from a dot: it must not stand closer to another goal than to its own
    away = (b: number[], [x, y]: [number, number]) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])),
    over = (b: number[], x0: number, y0: number, x1: number, y1: number) => Math.max(0, Math.min(b[2], x1) - Math.max(b[0], x0)) * Math.max(0, Math.min(b[3], y1) - Math.max(b[1], y0));
  // each name looks for its place a few times, because the ones after it may have taken a better one for both
  for (let round = 0; round < 5; round++)
    for (const d of dots) {
      const big = d.k !== 'line',
        l = d.k === 'root' ? [cut(middle, 28)] : big ? linesOf(d.n) : [cut(d.n, 22)],
        wide = Math.max(...l.map((q) => q.length)) * (big ? 8.7 : 6.7),
        [X, Y] = pos.get(d.id)!,
        right = Math.cos(d.a) >= 0,
        up = Math.sin(d.a) < 0,
        gapX = big ? 14 : 9,
        tall = l.length * (big ? 18 : 14),
        at = (side: Spot['side'], y: number): Spot => ({ side, x: side === 'start' ? gapX : side === 'end' ? -gapX : 0, y, l }),
        side1 = right ? 'start' : 'end',
        side2 = right ? 'end' : 'start',
        below = 14 + tall / 2 + (big ? 3 : 0),
        out1 = up ? -below : below,
        near = (up ? -1 : 1) * (below - 8),
        tries = d.k === 'root' ? [at('middle', below + 6), at('middle', -below - 6)] : [at(side1, 0), at('middle', out1), at('middle', -out1), at(side1, near), at(side2, 0), at(side2, near), at(side1, -near), at(side2, -near)];
      let least = Infinity;
      tries.forEach((q, i) => {
        const x0 = X + q.x - (q.side === 'end' ? wide : q.side === 'middle' ? wide / 2 : 0),
          b = [x0, Y + q.y - tall / 2, x0 + wide, Y + q.y + tall / 2];
        let cost = i * 6;
        for (const o of all) {
          const [x, y] = pos.get(o.id)!;
          cost += over(b, x - 8, y - 8, x + 8, y + 8) * 6;
          if (o !== d && o.k !== 'star' && away(b, [x, y]) < (o.k === d.k ? 20 : 9)) cost += 700;
        }
        for (const [id, o] of boxes) if (id !== d.id) cost += over(b, o[0] - 4, o[1], o[2] + 4, o[3]) * 2;
        for (const x of [b[0], b[2]]) cost += Math.max(0, Math.hypot(x, Math.abs(Y + q.y)) - edge + 14) * 30;
        if (cost < least) {
          least = cost;
          out.set(d.id, q);
          boxes.set(d.id, b);
        }
      });
    }
  return out;
} // prettier-ignore

// ── the tree, for a laptop ───────────────────────────────────────────────
const f = (n: number) => n.toFixed(1);
function Tree({ l, one, all, at, pick, over, setOver, size, small, keep }: { l: Branch[]; one: boolean; all: Star[]; at: string; pick: (id: string) => void; over: string; setOver: (id: string) => void; size: number; small?: boolean; keep?: Set<string> | null }) {
  const dots = useMemo(() => tree(l, one), [l, one]),
    // with many lines on the map their names wait until one goal is chosen
    crowd = dots.filter((d) => d.k === 'line').length > 8,
    half = size / 2,
    R = small ? half - 14 : half - Math.min(178, size * 0.235),
    pos = new Map(dots.map((d) => [d.id, [d.r * R * Math.cos(d.a), d.r * R * Math.sin(d.a)] as [number, number]])),
    names = useMemo(() => (small ? new Map<string, Spot>() : spots(dots, !crowd || one, pos, one ? l[0].n : 'Today', R)), [dots, R]),
    room = Math.floor((half - R - 14) / 6.5),
    seen = over || (one && at === l[0].id ? '' : at),
    back = seen ? behind(all, seen) : new Set<string>(),
    next = seen ? ahead(all, seen) : new Set<string>(),
    way = (id: string) => id === seen || back.has(id),
    by = new Map(dots.map((d) => [d.id, d])),
    root = one ? l[0] : null;
  // a goal with a check on it carries the same mark as a step in trouble
  const flagged = new Set(checks.value.map((v) => v.goal)),
    late = new Set([...lateStars.value, ...flagged]);
  const calm = by.get(seen)?.k === 'branch'; // a whole goal lights up softly, a single step clearly
  const goalHere = (id: string) => (root && id === root.id ? 'root' : id);
  const ties = dots.flatMap((d) =>
    (d.star?.needs || []).map((n) => ({ a: goalHere(n), b: goalHere(d.id), A: n, B: d.id })).filter((x) => pos.has(x.a) && pos.has(x.b)),
  );
  const curve = (x: Dot) => {
    const u = by.get(x.up)!, m = ((u.r + x.r) / 2) * R, a0 = u.k === 'root' ? x.a : u.a, [x0, y0] = pos.get(u.id)!, [x1, y1] = pos.get(x.id)!;
    return `M${f(x0)} ${f(y0)}C${f(m * Math.cos(a0))} ${f(m * Math.sin(a0))} ${f(m * Math.cos(x.a))} ${f(m * Math.sin(x.a))} ${f(x1)} ${f(y1)}`;
  };
  // from a step to the next one along the ring, everything else in a wide bow through the middle
  const tie = (a: string, b: string) => {
    const [x0, y0] = pos.get(a)!, [x1, y1] = pos.get(b)!, turn = Math.abs(Math.atan2(Math.sin(by.get(b)!.a - by.get(a)!.a), Math.cos(by.get(b)!.a - by.get(a)!.a))), k = by.get(a)!.r === 1 && by.get(b)!.r === 1 && turn < 1.45 ? 0.87 / Math.cos(turn / 2) ** 2 : 0.16;
    return `M${f(x0)} ${f(y0)}Q${f(((x0 + x1) / 2) * k)} ${f(((y0 + y1) / 2) * k)} ${f(x1)} ${f(y1)}`;
  };
  const say1 = (d: Dot) => (d.star ? `${d.star.n}. ${d.seed ? 'A road you could take' : LIT[d.star.is]}${d.star.by ? `, ${dayWord(d.star.by)}` : ''}${late.has(d.id) ? (flagged.has(d.id) ? '. Check on this road' : '. A task is planned after its date') : ''}` : d.n);
  return (
    <svg class={`tr ${small ? 'small' : ''} ${over ? 'hot' : ''} ${calm ? 'calm' : ''}`} width={size} height={size} viewBox={`${-half} ${-half} ${size} ${size}`} role="group" aria-label="Map of your goals and their steps">
      {dots.filter((d) => d.up).map((d) => <path key={'t' + d.id} d={curve(d)} class={`tr-e ${d.seed ? 'seed' : ''} ${way(d.id) || (d.k !== 'star' && dots.some((y) => y.up === d.id && way(y.id))) ? 'way' : ''}`} style={{ '--c': ink(d.c) }} />)}
      {ties.map((x) => <path key={x.A + x.B} d={tie(x.a, x.b)} class={`tr-x ${way(x.A) && way(x.B) ? 'way' : next.has(x.B) && (x.A === seen || next.has(x.A)) ? 'on' : ''}`} style={{ '--c': ink(by.get(x.A)?.c || 0) }} />)}
      {dots.map((d) => {
        const [X, Y] = pos.get(d.id)!, s = d.k === 'root' ? root?.star : d.star, right = Math.cos(d.a) >= 0, deg = (d.a * 180) / Math.PI,
          r = small ? (d.k === 'root' ? 6 : d.k === 'branch' ? 5 : d.k === 'line' ? 2.4 : 3.4) : d.k === 'root' ? 11 : d.k === 'branch' ? 8.5 : d.k === 'line' ? 4 : 5.6,
          id = d.k === 'root' ? root?.id || '' : s ? d.id : d.k === 'branch' ? d.id : '',
          name = d.k === 'line' && crowd && !one ? undefined : names.get(d.id),
          hit = !!id && d.k !== 'line';
        return (
          <g key={d.id} transform={`translate(${f(X)} ${f(Y)})`} style={{ '--c': d.k === 'root' ? 'var(--sun-mark)' : ink(d.c) }}
            class={`tr-n n-${d.k} s-${s?.is || 'none'} ${d.seed ? 'seed' : ''} ${way(id) || next.has(id) ? 'near' : ''} ${id && id === at ? 'at' : ''} ${keep && d.star && !keep.has(d.id) ? 'dim' : ''} ${late.has(id) ? 'clash' : ''}`}
            {...(hit ? { tabIndex: 0, role: 'button', 'aria-label': s ? say1({ ...d, star: s }) : d.n, onClick: () => pick(id), onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(id)) } : {})}
            {...(hit && !small ? { 'data-tip': s ? say1({ ...d, star: s }) : '', onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && setOver(id), onPointerLeave: () => setOver(''), onFocus: (e: FocusEvent) => (e.target as Element).matches(':focus-visible') && setOver(id), onBlur: () => setOver('') } : {})}>
            {hit && <circle r={r + (small ? 8 : 10)} fill="transparent" />}
            {id && id === at && <circle r={r + 6} class="ring" />}
            <circle r={r} class="body" />
            {s && s.is !== 'done' && s.part > 0.02 && d.k !== 'root' && <circle r={r} class="part" pathLength={100} stroke-dasharray={`${s.part * 100} 100`} transform="rotate(-90)" />}
            {!small && d.k === 'star' && <text class="lt" transform={`rotate(${f(right ? deg : deg + 180)})`} x={right ? r + 7 : -(r + 7)} dy="0.33em" text-anchor={right ? 'start' : 'end'}>{cut(d.n, room)}</text>}
            {name && <text class={`${d.k === 'root' ? 'rt' : d.k === 'branch' ? 'bt' : 'it'} halo`} text-anchor={name.side}>{name.l.map((q, k) => <tspan key={q} x={name.x} y={name.y + 5 + (k - (name.l.length - 1) / 2) * 18}>{q}</tspan>)}</text>}
          </g>
        );
      })}
    </svg>
  );
} // prettier-ignore

// ── the rails, for a phone ───────────────────────────────────────────────
const unfolded = signal<string[]>([]);
function Rail({ b, c, pick, at }: { b: Branch; c: number; pick: (id: string) => void; at: string }) {
  const lit = b.all.filter((x) => x.is === 'done').length,
    full = unfolded.value.includes(b.id),
    goal = !b.seed && b.star && b.star.is !== 'done' ? b.star : null,
    pace = goal && forecast(goal, stars.value, today.value),
    off = !!goal && checks.value.some((v) => v.goal === goal.id);
  const Stop = ({ s }: { s: Star }) => (
    <li class={`${s.is} ${s.id === at ? 'at' : ''} ${lateStars.value.has(s.id) ? 'clash' : ''}`}>
      <button type="button" onClick={() => pick(s.id)}>
        <i>{s.is === 'done' ? '✓' : ''}</i>
        <span>
          <b>{s.n}</b>
          <small>{s.is === 'done' ? 'Reached' : [s.by && dayWord(s.by), !b.seed && s.is !== 'later' && (s.k === 'exam' ? `${Math.round(s.part * 100)}% studied` : LIT[s.is].split('.')[0]), lateStars.value.has(s.id) && 'a task is planned after its date'].filter(Boolean).join(', ')}</small>
        </span>
      </button>
    </li>
  );
  // folded, a goal shows what can be worked on now, the nearest first: the rest unfolds
  const rank = { missed: 0, next: 1, later: 2, done: 3 },
    few = [...b.all].sort((p, q) => rank[p.is] - rank[q.is] || (p.by || '9').localeCompare(q.by || '9')).slice(0, b.seed ? 3 : 2),
    hid = b.all.length - few.length;
  return (
    <section class={`rl ${b.seed ? 'seed' : ''} ${off ? 'clash' : ''}`} style={{ '--c': ink(c) }} id={`rl-${b.id}`}>
      <header>
        <button type="button" onClick={() => (b.star ? pick(b.id) : b.id && b.id !== 'exams' && go('ladder', b.id))}>
          <b>{b.n}</b>
          <small>{b.seed ? `A road you could take${b.star?.by ? `, until ${dayWord(b.star.by)}` : ''}` : [b.star?.by && `by ${dayWord(b.star.by)}`, b.all.length ? `${lit} of ${b.all.length} lit` : 'no step yet'].filter(Boolean).join(', ')}</small>
          {pace?.basis && <small class={pace.late ? 'late' : ''}>{pace.basis}</small>}
          {off && <small class="late">A check on this road: tap to read it.</small>}
        </button>
      </header>
      {(!full ? [{ id: 'few', n: '', l: few }] : b.lines).map((x) => {
        const l = x.l;
        return (
          <div class="rl-line" key={x.id}>
            {x.n && b.lines.length > 1 && <h4>{x.n}</h4>}
            <ol>{l.map((s) => <Stop key={s.id} s={s} />)}</ol>
          </div>
        );
      })}
      <div class="rl-foot">
      {(hid > 0 || full) && (
        <button type="button" class="mini-btn" aria-expanded={full} onClick={() => (unfolded.value = full ? unfolded.value.filter((y) => y !== b.id) : [...unfolded.value, b.id])}>
          {full ? 'Show less' : `${hid} more`}
        </button>
      )}
      {b.seed && <Btn tight onClick={() => take(aimOf(b.id))}>Take this road</Btn>}
      </div>
      {b.star && !b.seed && b.all.length > 0 && <p class="rl-end"><i />{b.n}</p>}
    </section>
  );
} // prettier-ignore

const Head = ({ children, fresh }: { children?: ComponentChildren; fresh: boolean }) => (
  <header class="sm-top">
    {children}
    {!fresh && (
      <span class="row keep">
        {!bare.value && (
          <button
            type="button"
            class={`chip ${ideas.value ? 'on' : ''}`}
            aria-pressed={ideas.value}
            onClick={() => (ideas.value = !ideas.value)}
          >
            Ideas
          </button>
        )}
        <Btn tight onClick={() => openGrow()}>
          Add a goal
        </Btn>
      </span>
    )}
  </header>
);
export function StarMap() {
  const box = useRef<HTMLDivElement>(null),
    [w, setW] = useState(0),
    [over, setOver] = useState(''),
    [peekRoad, setPeekRoad] = useState('');
  useEffect(() => {
    const read = () => box.current && setW(box.current.clientWidth),
      see = new ResizeObserver(read);
    read();
    see.observe(box.current!);
    return () => see.disconnect();
  }, []);
  const every = shown(),
    // the steps without a goal are a branch with no id: with nothing picked, no branch is in focus
    focus = every.find((b) => only.value && b.id === only.value && b.all.length > 2),
    // the student's own goals and exams are drawn; a ready-made road only when it is picked, or pointed at in its list
    mine = every.filter((b) => !b.seed),
    roads = every.filter((b) => b.seed && b.all.length > 2),
    l = useMemo(
      () => (focus ? [focus] : [...mine, ...roads.filter((b) => b.id === peekRoad)]),
      [focus, map.value, seeds.value, ideas.value, peekRoad],
    ),
    all = useMemo(() => every.flatMap((b) => [...(b.star ? [{ ...b.star, seed: b.seed }] : []), ...b.all]), [map.value, seeds.value, ideas.value]),
    phone = w > 0 && w < 760,
    t = today.value,
    open = all.filter((s) => !s.seed && s.k !== 'goal' && (s.is === 'missed' || s.is === 'next')).sort((a, b) => (a.by || '9').localeCompare(b.by || '9')),
    fresh = !map.value.some((b) => b.id !== 'exams'),
    first = (fresh && all.find((s) => s.seed && s.k === 'goal')) || open.find((s) => s.is === 'missed') || open.find((s) => s.by && s.by >= t) || open[0] || all[0],
    at = all.find((s) => s.id === chosen.value) || (focus?.star && all.find((s) => s.id === focus.id)) || first,
    lit = all.filter((x) => !x.seed && x.is === 'done').length,
    own = all.filter((x) => !x.seed).length,
    goalName = (id: string) => every.find((b) => b.id === all.find((x) => x.id === id)?.g)?.n || '',
    areas = layers(all, goalName),
    empty = fresh ? [] : areasFor(world.value.me.branch).filter((id) => !areas.some((a) => a.id === id)),
    keep = layer.value && areas.some((a) => a.id === layer.value) ? new Set(all.filter((x) => domainOf(x, goalName(x.id)) === layer.value).map((x) => x.id)) : null;
  const pickW = (id: string) => (chosen.value = id),
    pickP = (id: string) => {
      const s = all.find((x) => x.id === id);
      if (!s) return;
      chosen.value = id;
      openSheet(KIND[s.k], () => <About s={all.find((x) => x.id === chosen.value) || s} all={all} pick={pickW} />);
    };
  // on the phone's small map a star opens what is said about it; a goal without a star of its own leads down to its rail
  const pickMap = (id: string) => {
    if (all.some((x) => x.id === id)) return pickP(id);
    const r = document.getElementById(`rl-${id}`);
    if (!r) return;
    r.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    r.querySelector<HTMLElement>('header button')?.focus({ preventScroll: true });
  };
  const hello = fresh && (
    <div class="sm-hello">
      <h2>Where should it lead?</h2>
      <p>Say it in your own words and Cadence draws the steps, or pick one of the roads below, made for your year.</p>
      <form onSubmit={(e) => { e.preventDefault(); openGrow(wish.value); }}>
        <input class="in" aria-label="Your goal" maxLength={140} placeholder="An internship by June 2028" value={wish.value} onInput={(e) => (wish.value = val(e))} />
        <Btn kind="main" type="submit">Draw it</Btn>
      </form>
    </div>
  );
  const size = Math.max(560, Math.min(860, w - 330)),
    // a goal or road and an area are both picked, and none of the shown stars is in that area
    none = !!only.value && !!keep && !l.some((b) => (b.star && keep.has(b.star.id)) || b.all.some((x) => keep.has(x.id)));
  // a goal or road that is no longer drawn (removed, or Ideas turned off) is no filter: forget it, so "Whole map" tells the truth
  useEffect(() => {
    if (only.value && !focus) only.value = '';
    if (layer.value && !areas.some((a) => a.id === layer.value)) layer.value = '';
  }, [only.value, focus?.id, layer.value, areas.map((a) => a.id).join()]);
  // on a phone the rows scroll sideways: bring the chip that is on into sight
  useEffect(() => {
    box.current?.querySelectorAll<HTMLElement>('.sm-top .chip.on').forEach((c) => c.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }, [layer.value, only.value]);
  // Escape takes off the last filter, when no sheet is open
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || sheets.value.length || isWhole()) return;
      e.preventDefault();
      undoFilter();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  return (
    <section class={`page sm ${phone ? 'phone' : ''}`} aria-label="Star map of your goals" ref={box}>
      {hello}
      {(!fresh || !phone || roads.length > 0) && (
        <Head fresh={fresh}>
          <div class="chips" role="group" aria-label="Which goal">
            {!fresh && (mine.some((b) => b.all.length > 2 && b.id) || roads.length > 0 || areas.length > 1 || empty.length > 0) && (
              <>
                <button type="button" class={`chip ${isWhole() ? 'on' : ''}`} aria-pressed={isWhole()} onClick={resetAll}>Whole map</button>
                {mine.filter((b) => b.all.length > 2 && b.id).map((g) => (
                  <button type="button" key={g.id} class={`chip ${only.value === g.id ? 'on' : ''}`} aria-pressed={only.value === g.id} onClick={() => tap('only', g.id)}>{g.n}</button>
                ))}
              </>
            )}
          </div>
          {/* somebody new has no areas yet, but may look through all of them */}
          <div class="sm-layers">
              <b>Areas</b>
              <div class="sm-layers-row">
              {areas.length > 1 && <AreaRing l={areas} />}
              <div class="chips" role="group" aria-label="Areas of your map">
                {areas.map((a, i) => (
                  <button type="button" key={a.id} class={`chip ${layer.value === a.id ? 'on' : ''}`} aria-pressed={layer.value === a.id}
                    aria-label={`${a.n}: ${a.lit} of ${a.all} stars lit`} onClick={() => tap('layer', a.id)}>
                    {areas.length > 1 && <i class={`sm-dot sd-${i % 8}`} aria-hidden="true" />}{a.n} <small>{a.lit}/{a.all}</small>
                  </button>
                ))}
                {empty.slice(0, 3).map((id) => (
                  <button type="button" key={id} class="chip add" aria-label={`${areaName(id)}: nothing yet, see first steps`} onClick={() => firstSteps(id)}>
                    + {areaName(id)}
                  </button>
                ))}
                <button type="button" class="chip add" onClick={() => openSheet('All of computer science', () => <AllAreas />)}>All areas</button>
              </div>
                </div>
            </div>
          {roads.length > 0 && (
            <div class="sm-roads">
              <b>Roads you could take</b>
              <div class="chips" role="group" aria-label="Roads you could take" onPointerLeave={() => setPeekRoad('')}>
                {roads.map((g) => (
                  <button type="button" key={g.id} class={`chip seed ${focus?.id === g.id ? 'on' : ''}`} aria-pressed={focus?.id === g.id}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setPeekRoad(g.id)} onFocus={() => setPeekRoad(g.id)} onBlur={() => setPeekRoad('')}
                    onClick={() => tap('only', g.id)}>{g.n}</button>
                ))}
              </div>
            </div>
          )}
        </Head>
      )}
      <CheckCard />
      <SortCard />
      {!all.length ? (
        <p class="none">Your map begins with one goal.</p>
      ) : none ? (
        <p class="none">Nothing in {areaName(layer.value)} on this road yet. <button type="button" class="mini-btn" onClick={resetAll}>Show the whole map</button></p>
      ) : phone ? (
        <div class="rl-all">
          <div class="rl-map"><Tree l={l} one={!!focus} all={all} at={at?.id || ''} pick={pickMap} over="" setOver={() => {}} size={Math.min(330, w - 32)} small keep={keep} /></div>
          {own > 0 && <p class="soft rl-sum">{lit} of {own} stars lit. Tap a star or a stop to see what comes first.</p>}
          {l.map((b, i) => ({ b: keep ? { ...b, all: b.all.filter((x) => keep.has(x.id)), lines: b.lines.map((y) => ({ ...y, l: y.l.filter((x) => keep.has(x.id)) })).filter((y) => y.l.length) } : b, i })).filter(({ b }) => !keep || b.all.length).map(({ b, i }) => <Rail key={b.id} b={b} c={i} pick={pickP} at={at?.id || ''} />)}
        </div>
      ) : (
        w > 0 && (
          <div class="sm-two">
            <div class="sm-sky"><Tree l={l} one={!!focus} all={all} at={at?.id || ''} pick={pickW} over={over} setOver={setOver} size={size} keep={keep} /></div>
            {at && <About s={at} all={all} pick={pickW} over={setOver} />}
          </div>
        )
      )}
      {!phone && all.length > 0 && (
        <p class="sm-key" aria-hidden="true">
          <span class="k-done">Reached</span><span class="k-next">Open to you now</span><span class="k-later">Waits for another</span>{all.some((x) => x.seed) && <span class="k-seed">An idea, not on your road</span>}
          <em>{own > 0 && `${lit} of ${own} stars lit. `}The outer ring holds the steps; a bow leads from one to what it opens.</em>
        </p>
      )}
    </section>
  );
} // prettier-ignore
