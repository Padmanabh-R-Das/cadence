// The star map of the Roadmap: every goal, milestone and step is a station on a metro map, and a line says what has to
// come first. The drawing is roadmap-metro.tsx; here are its filters, what is said about a station and what can be done
// from the map. Roads that are not taken yet stand there as seeds.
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
import { ahead, behind, type Branch, type Star } from '../model/parts/stars';
import type { Road, Side } from '../model/parts/metro';
import { loadCatalog } from '../content/catalog';
import { stepKey, plainName } from '../model/parts/explain';
import { areaName, areasFor, DOMAINS, domainOf, layers, sectors, type Layer } from '../model/parts/domains';
import { openExam } from './forms';
import { Btn, closeSheet, Field, openSheet, say, sheets, val } from './kit';
import { openAI } from './menu/ai';
import { Linked, lateStars, SortButton } from './roadmap-sort';
import { ChecksButton, GoalChecks, MilePace, StepChecks } from './roadmap-checks';
import { explainStar, KIND, LIT, openStar } from './roadmap-card';
import { ink, Metro } from './roadmap-metro';
import { openStep } from './roadmap-forms';
import { chosen, isWhole, layer, only, resetAll, tap, undoFilter } from './roadmap-filter';
import { dayWord, go, inFar } from './roadmap-bits';
import { startAim } from './roadmap-start';
import { inWords, NotLoaded, SourcesToggle, useCatalog } from './roadmap-explain';

const ideas = signal(false);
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
      {s.k !== 'exam' && (
        <div class="mt-bar" role="img" aria-label={`${Math.round(s.part * 100)}% done`}>
          <i style={{ width: `${s.part * 100}%` }} />
          <span>{Math.round(s.part * 100)}%</span>
        </div>
      )}
      {!s.seed && s.k === 'goal' && s.is !== 'done' && <GoalChecks id={s.id} />}
      {!s.seed && s.k !== 'goal' && <StepChecks id={s.id} />}
      {!s.seed && s.k === 'mile' && <MilePace id={s.id} />}
      {!s.seed && (s.k === 'mile' || s.k === 'rung') && <Linked id={s.id} by={s.is === 'done' ? null : s.by} />}
      {s.k !== 'exam' && (needs.length ? <List n="Comes first" l={needs} /> : !s.seed && s.k !== 'goal' && s.is !== 'done' && <h3>Nothing has to come first. Begin here.</h3>)}
      <List n="Opens the way to" l={opens} />
      <List n="Leads to" l={leads} />
      {s.k !== 'exam' && (
        <div class="row">
          <Btn tight onClick={() => explainStar(s, all)}>Explain this step</Btn>
          {!s.seed && s.k !== 'goal' && s.is !== 'done' && <Btn tight onClick={() => openStep(s.id, s.n)}>Add to plan</Btn>}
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
            <Btn tight kind="main" onClick={() => { closeSheet(true); openStar(s); }}>Open it</Btn>
            <Btn tight onClick={() => openSheet('What comes first', () => <First s={s} />)}>Change what comes first</Btn>
          </>
        )}
      </div>
      {from && <SourcesToggle key={from} aim={from} />}
      {!s.seed && s.k !== 'exam' && <AreaOf key={s.id} s={s} />}
    </div>
  );
} // prettier-ignore

// ── the roads as a list ──────────────────────────────────────────────────
const listed = signal(false),
  unfolded = signal<string[]>([]);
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
        <ChecksButton />
        <SortButton />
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
/** For each road, one path of the catalog in its main area that the road has nothing of yet. */
function sideTracks(roads: Road[]): Side[] {
  const have = new Set(parts.value.miles.map((m) => plainName(m.n))),
    cats = parts.value.miles.map((m) => m.cat || ''),
    used = new Set<string>(),
    out: Side[] = [];
  for (const r of roads) {
    if (r.seed || r.id === 'exams' || !r.goal) continue;
    const count = new Map<string, Star[]>();
    for (const s of r.stars.filter((x) => x.is !== 'done')) {
      const area = domainOf(s, r.n);
      count.set(area, [...(count.get(area) || []), s]);
    }
    for (const [area, l] of [...count].sort((a, b) => b[1].length - a[1].length)) {
      const path = CATALOG_INDEX.find((a) => a.id === area)?.paths.find(
        (p) => !used.has(`${area}/${p.id}`) && !cats.some((c) => c.startsWith(`${area}/${p.id}/`)) && !p.first.some(([n]) => have.has(plainName(n))),
      );
      if (!path) continue;
      used.add(`${area}/${path.id}`);
      const after = [...l].sort((a, b) => (a.by || '9').localeCompare(b.by || '9'))[0];
      out.push({ road: r.id, after: after.id, id: `side:${area}/${path.id}:${r.id}`, n: path.n });
      break;
    }
  }
  return out;
}
/** Two roads that need the same skill next are joined there. */
function sharedSkills(roads: Road[]): [string, string][] {
  const out: [string, string][] = [],
    first = (r: Road) => {
      const m = new Map<string, string>();
      for (const s of [...r.stars].filter((x) => x.is !== 'done').sort((a, b) => (a.by || '9').localeCompare(b.by || '9'))) {
        const area = domainOf(s, r.n);
        if (area !== 'other' && area !== 'career' && !m.has(area)) m.set(area, s.id);
      }
      return m;
    };
  const own = roads.filter((r) => !r.seed && r.id !== 'exams');
  own.forEach((r, i) => {
    if (!i) return;
    const a = first(own[i - 1]),
      hit = [...first(r)].find(([area]) => a.has(area));
    if (hit) out.push([a.get(hit[0])!, hit[1]]);
  });
  return out;
}
function openSide(side: Side, goal: string) {
  const [area, path] = side.id.split(':')[1].split('/');
  void loadCatalog().then(
    (c) => {
      const p = c.areas.find((a) => a.id === area)?.paths.find((x) => x.id === path);
      if (p)
        openSheet(p.n, () => (
          <TakeSteps id={area} from={`${area}/${path}`} steps={dated(p)} goal={goal} intro="A side track for this road. Untick what you don’t want; each step gets a day you can change." />
        ));
    },
    () => say('This could not be loaded. Try again with a connection.'),
  );
}
export function StarMap() {
  const box = useRef<HTMLElement>(null),
    [w, setW] = useState(0),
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
    // the student's own goals and exams are drawn; a ready-made road when it is picked or pointed at, or while there is nothing else
    mine = every.filter((b) => !b.seed),
    roads = every.filter((b) => b.seed && b.all.length > 2),
    fresh = !map.value.some((b) => b.id !== 'exams'),
    peek = peekRoad || (fresh && !focus ? roads[0]?.id || '' : ''),
    l = useMemo(
      () => (focus ? [focus] : [...mine, ...roads.filter((b) => b.id === peek)]),
      [focus, map.value, seeds.value, ideas.value, peek],
    ),
    all = useMemo(() => every.flatMap((b) => [...(b.star ? [{ ...b.star, seed: b.seed }] : []), ...b.all]), [map.value, seeds.value, ideas.value]),
    phone = w > 0 && w < 760,
    t = today.value,
    open = all.filter((s) => !s.seed && s.k !== 'goal' && s.k !== 'exam' && (s.is === 'missed' || s.is === 'next')).sort((a, b) => (a.by || '9').localeCompare(b.by || '9')),
    first = (fresh && all.find((s) => s.seed && s.k === 'goal')) || open.find((s) => s.is === 'missed') || open.find((s) => s.by && s.by >= t) || open[0] || all[0],
    at = all.find((s) => s.id === chosen.value) || (focus?.star && all.find((s) => s.id === focus.id)) || first,
    lit = all.filter((x) => !x.seed && x.is === 'done').length,
    own = all.filter((x) => !x.seed).length,
    goalName = (id: string) => every.find((b) => b.id === all.find((x) => x.id === id)?.g)?.n || '',
    areas = layers(all, goalName),
    empty = fresh ? [] : areasFor(world.value.me.branch).filter((id) => !areas.some((a) => a.id === id)),
    keep = layer.value && areas.some((a) => a.id === layer.value) ? new Set(all.filter((x) => domainOf(x, goalName(x.id)) === layer.value).map((x) => x.id)) : null;
  // the roads as the drawing takes them. Exams wait for nothing, but stand in one line by their dates.
  const drawn = useMemo(
      (): Road[] =>
        l.map((b) => {
          const own = b.all.filter((x) => x.k !== 'goal');
          return {
            id: b.id,
            n: b.n,
            seed: b.seed,
            goal: b.star && { ...b.star, seed: b.seed },
            stars: b.id === 'exams' ? own.map((s, i) => ({ ...s, needs: i ? [own[i - 1].id] : [] })) : own.map((s) => ({ ...s, seed: b.seed })),
          };
        }),
      [l],
    ),
    sides = useMemo(() => sideTracks(drawn), [drawn, parts.value.miles]),
    shared = useMemo(() => sharedSkills(drawn), [drawn]),
    colours = useMemo(() => [...mine, ...roads].map((b) => b.id), [map.value, seeds.value, ideas.value]);
  const pick = (id: string) => {
    const s = all.find((x) => x.id === id);
    if (!s) return;
    chosen.value = id;
    openSheet(KIND[s.k], () => <About s={all.find((x) => x.id === chosen.value) || s} all={all} pick={(x) => (chosen.value = x)} />);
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
  // a goal or road and an area are both picked, and none of the shown stars is in that area
  const none = !!only.value && !!keep && !l.some((b) => (b.star && keep.has(b.star.id)) || b.all.some((x) => keep.has(x.id)));
  // a goal or road that is no longer drawn (removed, or Ideas turned off) is no filter: forget it, so "Whole map" tells the truth
  useEffect(() => {
    if (only.value && !focus) only.value = '';
    if (layer.value && !areas.some((a) => a.id === layer.value)) layer.value = '';
  }, [only.value, focus?.id, layer.value, areas.map((a) => a.id).join()]);
  // the rows scroll sideways: bring the chip that is on into sight
  useEffect(() => {
    box.current?.querySelectorAll<HTMLElement>('.sm-top .chip.on').forEach((c) => c.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }, [layer.value, only.value]);
  // Escape takes off the last filter, when no sheet is open
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || sheets.value.length || isWhole() || document.querySelector('.mt-card')) return;
      e.preventDefault();
      undoFilter();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  const ways = roads.length > 0 && (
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
  );
  return (
    <section class={`page sm ${phone ? 'phone' : ''}`} aria-label="Star map of your goals" ref={box}>
      {hello}
      {(!fresh || !phone || roads.length > 0) && (
        <Head fresh={fresh}>
          <div class="chips sm-goals" role="group" aria-label="Which goal">
            {!fresh && (mine.some((b) => b.all.length > 2 && b.id) || roads.length > 0 || areas.length > 1 || empty.length > 0) && (
              <>
                <button type="button" class={`chip ${isWhole() ? 'on' : ''}`} aria-pressed={isWhole()} onClick={resetAll}>Whole map</button>
                {mine.filter((b) => b.all.length > 2 && b.id).map((g) => (
                  <button type="button" key={g.id} class={`chip ${only.value === g.id ? 'on' : ''}`} aria-pressed={only.value === g.id} title={g.n} onClick={() => tap('only', g.id)}>{cut(g.n, 26)}</button>
                ))}
              </>
            )}
          </div>
        </Head>
      )}
      {fresh && ways}
      {!all.length ? (
        <p class="none">Your map begins with one goal.</p>
      ) : none ? (
        <p class="none">Nothing in {areaName(layer.value)} on this road yet. <button type="button" class="mini-btn" onClick={resetAll}>Show the whole map</button></p>
      ) : (
        w > 0 && drawn.length > 0 && (
          <Metro roads={drawn} sides={sides} shared={shared} all={all} here={fresh ? '' : first?.id || ''} at={at?.id || ''}
            late={new Set(lateStars.value)} keep={keep} phone={phone} hue={(id) => Math.max(0, colours.indexOf(id))} pick={pick}
            open={(r) => (r.goal ? pick(r.goal.id) : r.id && r.id !== 'exams' && go('ladder', r.id))}
            side={(x) => openSide(x, x.road.startsWith('am-') || parts.value.goals.some((g) => g.id === x.road) ? x.road : '')} />
        )
      )}
      {all.length > 0 && (
        <p class="sm-key" aria-hidden="true">
          <span class="k-done">Reached</span><span class="k-next">Open now</span><span class="k-later">Waits</span><span class="k-warn">Check</span>
          {own > 0 && <em>{lit} of {own} lit</em>}
        </p>
      )}
      <div class="sm-under">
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
        {!fresh && ways}
        {own > 0 && (
          <button type="button" class="mini-btn" aria-expanded={listed.value} onClick={() => (listed.value = !listed.value)}>
            {listed.value ? 'Hide the list' : 'Roads as a list'}
          </button>
        )}
      </div>
      {listed.value && (
        <div class="rl-all">
          {l.map((b) => ({ ...b, all: keep ? b.all.filter((x) => keep.has(x.id)) : b.all, lines: keep ? b.lines.map((y) => ({ ...y, l: y.l.filter((x) => keep.has(x.id)) })).filter((y) => y.l.length) : b.lines })).filter((b) => !keep || b.all.length).map((b) => <Rail key={b.id} b={b} c={Math.max(0, colours.indexOf(b.id))} pick={pick} at={at?.id || ''} />)}
        </div>
      )}
    </section>
  );
} // prettier-ignore
