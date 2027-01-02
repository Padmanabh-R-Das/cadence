// The Roadmap: the whole road on the sky, and under it a book. Its first page says where everything stands and what comes
// next; a goal, a phase, a milestone, a ladder or a year opens by turning the leaf, as on Today.
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { loadTracks, parts } from '../data/parts';
import { bare, goals, ladders, miles, phases, theRoad } from '../data/road';
import { today, world } from '../data/store';
import { gap } from '../model/dates';
import { eventsToAsk } from '../model/parts/roadmap';
import { Small } from './dials';
import { Btn, Icon } from './kit';
import { calm } from './round';
import { view as win } from './size';
import { PageSwitch, partOf, phone, Seg } from './phone';
import { Bar, dayWord, far, go, home, inkOf, Nav, pages, type Page } from './roadmap-bits';
import { openAddRoad, openCourse, openGoal, openOrder, openPhase } from './roadmap-forms';
import {
  cellsOf,
  EventRow,
  goalSays,
  ladderSays,
  MileLine,
  phaseDial,
  phaseSays,
  StepBtn,
  view,
  type PageView,
} from './roadmap-pages';
import { StarMap } from './roadmap-map';
import { Road } from './roadmap-road';
import { aimPage, Explained, pastePage, readyPage, sketchOf, startPage, Ways } from './roadmap-start';
import './roadmap.css';

const pageOf = (p: Page | undefined): PageView | null =>
  !p
    ? null
    : p.k === 'start'
      ? startPage()
      : p.k === 'aim'
        ? aimPage(p.id)
        : p.k === 'ready'
          ? readyPage(p.id)
          : p.k === 'paste'
            ? pastePage()
            : view(p.k, p.id);

// ── the title on the sky ─────────────────────────────────────────────────
function Title() {
  const r = theRoad.value,
    g = goals.value.find((x) => !x.reached);
  return (
    <div class="road-title">
      <h1>The long road</h1>
      {r ? (
        <p>
          {g && (
            <span>
              It leads to <b>{g.n}</b>
              {g.by && gap(today.value, g.by) > 0 ? `, ${far(gap(today.value, g.by))} from today.` : '.'}
            </span>
          )}
          Day {r.day} of {r.days}.{' '}
          <button type="button" class="road-link" onClick={openCourse}>
            {r.guessed ? 'Is that right?' : 'Change'}
          </button>
        </p>
      ) : (
        <p>
          It runs from the first day of your course to graduation.{' '}
          <button type="button" class="road-link" onClick={openCourse}>
            Say when you began
          </button>
        </p>
      )}
    </div>
  );
}

// ── the first page ───────────────────────────────────────────────────────
function Stands() {
  const g = goals.value,
    l = ladders.value,
    p = phases.value,
    due = g.some((x) => x.due != null) || l.some((x) => x.due != null);
  return (
    <>
      <header class="road-head">
        <h2>Where this stands</h2>
        {due && <small>The thin line is where it should be today</small>}
      </header>
      <ul class="road-goals">
        {[...g.filter((x) => !x.reached), ...g.filter((x) => x.reached)].map((x) => (
          <li key={x.id}>
            <button type="button" id={`road-goal-${x.id}`} onClick={() => go('goal', x.id)}>
              <span class="top-line">
                <b>{x.n}</b>
                {x.by && <span>{x.reached ? 'Reached' : `by ${dayWord(x.by)}`}</span>}
              </span>
              <Bar l={cellsOf(x)} due={x.reached ? null : x.due} />
              <small>{goalSays(x)}</small>
            </button>
          </li>
        ))}
        {!g.length && (
          <li class="none">
            No long goal yet. It is the reason behind the steps.{' '}
            <button type="button" class="road-link" onClick={() => openGoal()}>
              Add one
            </button>
          </li>
        )}
        {l.map((x) => (
          <li key={x.id}>
            <button type="button" id={`road-ladder-${x.id}`} onClick={() => go('ladder', x.id)}>
              <span class="top-line">
                <b>{x.n}</b>
                <span>A ladder</span>
              </span>
              <Bar
                l={x.rungs.map((r) => ({ id: r.id, part: r.is === 'done' ? 1 : 0, c: 'var(--ok)' }))}
                due={x.due && x.rungs.length ? x.due / x.rungs.length : null}
              />
              <small>{ladderSays(x)}</small>
            </button>
          </li>
        ))}
      </ul>
      <header class="road-head two-nd">
        <h2>Its phases</h2>
        <small>The bar is the time that has gone</small>
      </header>
      {p.length ? (
        <div class="road-phases">
          {[
            ...p.filter((x) => x.is === 'now'),
            ...p.filter((x) => x.is === 'ahead'),
            ...p.filter((x) => x.is === 'past').reverse(),
          ].map((x) => (
            <button
              type="button"
              key={x.id}
              class="entry-part"
              id={`road-phase-${x.id}`}
              onClick={() => go('phase', x.id)}
            >
              <Small>{phaseDial(x)}</Small>
              <span>
                <b style={{ '--c': inkOf(x.id) }}>{x.n}</b>
                <small>{phaseSays(x)}</small>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p class="none">
          A phase is some weeks with one aim, and its habits go into your days by themselves.{' '}
          <button type="button" class="road-link" onClick={() => openPhase()}>
            Add one
          </button>
        </p>
      )}
      <div class="row road-foot">
        <Btn tight onClick={openAddRoad}>
          <Icon n="plus" size={18} />
          Add to your road
        </Btn>
        {g.length + l.length > 1 && (
          <Btn tight kind="bare" onClick={openOrder}>
            Change the order
          </Btn>
        )}
      </div>
    </>
  );
}
const show = signal<'open' | 'done' | 'all'>('open'),
  choosing = signal(false),
  whole = signal(false);
function Next() {
  const m = miles.value,
    ask = eventsToAsk(world.value, today.value).slice(0, 2),
    closed = [...m.done, ...m.parked],
    list = show.value === 'open' ? m.open : show.value === 'done' ? closed : [...m.open, ...closed],
    cut = whole.value ? list : list.slice(0, 5),
    words = [`${m.open.length + m.missed.length} open`, closed.length ? `${closed.length} done or let go` : '']
      .filter(Boolean)
      .join(', ');
  return (
    <>
      <header class="road-head">
        <h2>The next milestones</h2>
        {m.open.length + m.missed.length + closed.length > 0 && (
          <button
            type="button"
            class="mini-btn"
            aria-expanded={choosing.value}
            onClick={() => (choosing.value = !choosing.value)}
          >
            {words}
          </button>
        )}
      </header>
      {choosing.value && (
        <div class="chips road-filter" role="group" aria-label="Which milestones">
          {(
            [
              ['open', 'Open'],
              ['done', 'Done or let go'],
              ['all', 'All'],
            ] as const
          ).map(([k, n]) => (
            <button
              type="button"
              key={k}
              class={`chip ${show.value === k ? 'on' : ''}`}
              aria-pressed={show.value === k}
              onClick={() => ((show.value = k), (whole.value = false))}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {ask.length > 0 && show.value !== 'done' && (
        <ul class="facts road-asks">
          {ask.map((e) => (
            <EventRow key={e.id} e={e} />
          ))}
        </ul>
      )}
      <ul class="road-list">
        {show.value !== 'done' &&
          m.missed.map((x) => (
            <MileLine
              key={x.id}
              m={x}
              act={
                <Btn tight onClick={() => go('mile', x.id)}>
                  Choose how to go on
                </Btn>
              }
            />
          ))}
        {cut.map((x, i) => (
          <MileLine
            key={x.id}
            m={x}
            act={!i && x.state === 'open' && show.value !== 'done' ? <StepBtn m={x} main /> : undefined}
          />
        ))}
      </ul>
      {!list.length && !(m.missed.length && show.value !== 'done') && (
        <p class="none">
          {show.value === 'done'
            ? 'What you reach stands here, and what you let go.'
            : 'No milestone is open. A milestone is one step with a day, such as “100 problems solved alone by 30 April”.'}
        </p>
      )}
      {(list.length > 5 || show.value === 'open') && (
        <div class="row road-foot">
          {list.length > 5 && (
            <Btn tight onClick={() => (whole.value = !whole.value)}>
              {whole.value ? 'Show fewer' : `Show all ${list.length}`}
            </Btn>
          )}
        </div>
      )}
    </>
  );
}

// ── the book ─────────────────────────────────────────────────────────────
function RoadBook({ wide }: { wide: boolean }) {
  const p = pages.value[pages.value.length - 1],
    at = pageOf(p),
    key = at ? `${p!.k}-${p!.id}` : '',
    kept = useRef<{ key: string; v: PageView } | null>(null),
    box = useRef<HTMLDivElement>(null),
    was = useRef(''),
    [, again] = useState(0);
  if (at) kept.current = { key, v: at };
  // what was open may have been removed, here or on another device
  useEffect(() => {
    if (p && !at) pages.value = pages.value.filter((x) => pageOf(x));
  });
  useEffect(() => {
    if (!key && !was.current) return;
    const from = was.current;
    was.current = key;
    const top = box.current!.getBoundingClientRect().top;
    if (key && (top < 0 || top > innerHeight * (wide ? 0.6 : 0.3)))
      box.current!.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
    if (!key && from) document.getElementById(`road-${from}`)?.focus({ preventScroll: true });
    if (key) return;
    const t = setTimeout(() => ((kept.current = null), again((n) => n + 1)), 600);
    return () => clearTimeout(t);
  }, [key]);
  const v = at || kept.current?.v,
    left = bare.value ? <Explained /> : <Stands />,
    right = bare.value ? <Ways short={!phone.value && kind.value === 'map'} /> : <Next />;
  const intro = v && (
    <>
      {v.dial()}
      <div>
        <h2>{v.n}</h2>
        <p class="what">{v.what}</p>
        <p class="how">{v.how}</p>
      </div>
    </>
  );
  if (!wide)
    return (
      <div class="book road-book" ref={box}>
        {at ? (
          <div class="page" key={key}>
            <Nav />
            <div class="intro">{intro}</div>
            <div class="road-body">{at.body()}</div>
            {at.aside && <div class="road-body road-aside">{at.aside()}</div>}
          </div>
        ) : (
          <div class="page home-page" key="home">
            {right}
            <div class="road-gap">{left}</div>
          </div>
        )}
      </div>
    );
  return (
    <div class={`book road-book ${at ? 'open' : ''}`} ref={box}>
      <div class="page left" inert={!!at}>
        {left}
      </div>
      <div class="page right" inert={!at}>
        {v && (
          <>
            <Nav />
            <div class="road-body">{v.body()}</div>
          </>
        )}
      </div>
      <div class="leaf-turn">
        <div class="page front" inert={!!at}>
          {right}
        </div>
        <div class={`page back intro ${v?.aside ? 'more' : ''}`} inert={!at}>
          {intro}
          {v?.aside && <div class="road-body road-aside">{v.aside()}</div>}
        </div>
      </div>
      <div class="fold" aria-hidden="true" />
    </div>
  );
}

const kind = signal('map'),
  zoom = signal(4); // a year at first: every name has room, and it scrolls from today
export function Roadmap() {
  const wide = win.value.w >= 960,
    last = pages.value[pages.value.length - 1];
  useEffect(() => {
    home();
    // only a milestone on another track than A2Z needs the large file
    if (parts.value.miles.some((m) => m.src === 'practice' && m.ref && m.ref !== 'a2z'))
      void loadTracks().catch(() => {});
  }, []);
  const map = last?.k !== 'aim',
    ph = phone.value,
    l: [string, string][] = [
      ['map', 'Star map'],
      ...(ph ? [['next', bare.value ? 'Begin' : 'What is next'] as [string, string]] : []),
      ['time', 'Timeline'],
    ],
    at = ph ? partOf('road', l) : kind.value;
  // on a phone a goal or a milestone that is open has the whole page
  if (ph && last && last.k !== 'aim')
    return (
      <div class="road-page">
        <RoadBook wide={false} />
      </div>
    );
  return (
    <div class="road-page">
      {ph && map && <PageSwitch page="road" l={l} say="How to see your road" />}
      {(!ph || at !== 'map') && <Title />}
      {map && (!ph || at === 'time') && (
        <div class="road-kind">
          {!ph && <Seg l={l} v={kind.value} set={(v) => (kind.value = v)} say="How to see your road" />}
          {at === 'time' && (
            <Seg
              l={[
                ['1', 'Whole course'],
                ['4', 'A year'],
                ['14', 'Three months'],
              ]}
              v={String(zoom.value)}
              set={(v) => (zoom.value = Number(v))}
              say="How close"
            />
          )}
          <small class="soft">
            {at === 'map' ? 'What has to come first, and what it opens.' : 'When everything comes.'}
          </small>
        </div>
      )}
      {map && at === 'next' ? null : map ? (
        // one page for both forms: only the drawing differs
        <StarMap zoom={at === 'time' ? zoom.value : undefined} whole={() => (zoom.value = 1)} />
      ) : (
        <Road sketch={last?.k === 'aim' ? sketchOf(last.id) : null} />
      )}
      {!(map && at !== 'time') && (goals.value.some((g) => g.by) || (theRoad.value?.dots.length || 0) > 0) && (
        <p class="road-key" aria-hidden="true">
          <span class="goal">Goal</span>
          <span class="mile">Milestone</span>
          <span class="event">Event</span>
        </p>
      )}
      {(!ph || !map || at === 'next') && <RoadBook wide={wide} />}
    </div>
  );
}
