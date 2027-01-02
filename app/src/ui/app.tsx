import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { canSignIn, cloud, state, user, wasSignedIn } from '../data/account';
import { durable } from '../data/local';
import { hasPlan, history, ready, today, undo, world } from '../data/store';
import { clock, dayShort, gap, monthShort } from '../model/dates';
import { face, openSignIn } from './account';
import { First } from './first';
import { opened, openPart } from './book';
import { AddLine, openAdd } from './forms';
import { bringAll, later } from './later';
import { LookSwitch } from './look';
import { Btn, closeSheet, Icon, Logo, openSheet, Sheets, sheets, smooth, Toast } from './kit';
import { openMenu } from './menu';
import { large, running } from './live';
import { Mini } from './mini';
import { Thumb } from './thumb';
import { AfterCard } from './after';
import { SAVED, Side } from './side';
import { DESK, folded, view } from './size';
import { phone, showPart } from './phone';
import './phone.css';
import './phonebars';
import { flipSound, soundOn } from './sound';
import { Today } from './today';
import { Sky } from './sky';
import { leftFor, offerTour, Tour } from './tour';
import { Welcome } from './welcome';
import { minute } from '../data/plan';
import { lookName, quietSky } from '../model/look';

const TABS = [
  ['today', 'Today', Today],
  ['briefing', 'Briefing', later(() => import('./briefing'), 'Briefing')],
  ['week', 'Week', later(() => import('./week'), 'Week')],
  ['subjects', 'Subjects', later(() => import('./subjects'), 'Subjects')],
  ['practice', 'Practice', later(() => import('./practice'), 'Practice')],
  ['roadmap', 'Roadmap', later(() => import('./roadmap'), 'Roadmap')],
  ['research', 'Research', later(() => import('./research'), 'Research')],
  ['anchor', 'Cadence-Anchor', later(() => import('./anchor'), 'Anchor')],
  ['log', 'Log', later(() => import('./log'), 'Log')],
  // opened from Today and from Settings, so it stands in no list of parts
  ['laptop', 'Laptop', later(() => import('./laptop'), 'Laptop')],
  // the companion's small window, without the rest of the app around it
  ['companion', 'Cadence companion', later(() => import('./buddy'), 'Buddy')],
] as const;
/** On a phone four parts stand at the thumb. The others are one tap further. */
const THUMB = ['today', 'week', 'subjects', 'practice'];
const SAY: Record<string, string> = {
  briefing: 'Where things stand, what waits for you',
  roadmap: 'Goals, years, milestones',
  research: 'What was found out, and what to do with it',
  anchor: 'What holds you steady beside your degree: health, languages, arts, earning.',
  log: 'What each day became',
};
/** The views inside a page that stands behind More. */
const VIEWS: Record<string, [string, string][]> = {
  roadmap: [['map', 'Star map'], ['next', 'What is next'], ['time', 'Timeline']],
  log: [['days', 'Days'], ['words', 'Your words'], ['week', 'Looking back'], ['share', 'Report']],
}; // prettier-ignore
const Further = ({ at }: { at: string }) => (
  <ul class="menu">
    {NAMES.filter(([k]) => !THUMB.includes(k)).map(([k, n]) => (
      <li key={k}>
        <button type="button" data-at={k} aria-current={k === at ? 'page' : undefined} onClick={() => { closeSheet(true); location.hash = '#' + k; }}>
          <Icon n={k} size={22} />
          <span>
            {n}
            <small>{SAY[k]}</small>
          </span>
          <Icon n="on" size={18} />
        </button>
        {VIEWS[k] && (
          <div class="ph-views" role="group" aria-label={`Views of ${n}`}>
            {VIEWS[k].map(([v, name]) => (
              <button type="button" class="chip" key={v} onClick={() => { closeSheet(true); showPart(k, v); location.hash = '#' + k; }}>{name}</button>
            ))}
          </div>
        )}
      </li>
    ))}
    <li key="settings">
      <button type="button" onClick={() => { closeSheet(true); openMenu(); }}>
        <Icon n="gear" size={22} />
        <span>
          Settings and your data
          <small>Study times, look and sound, your AI, reminders, backup</small>
        </span>
        <Icon n="on" size={18} />
      </button>
    </li>
  </ul>
); // prettier-ignore
const NAMES = TABS.filter(([k]) => k !== 'laptop' && k !== 'companion').map(([k, n]) => [k, n] as const);
type Tab = (typeof TABS)[number][0];
const fromHash = (): Tab => {
  const h = location.hash.slice(1);
  return TABS.some(([k]) => k === h) ? (h as Tab) : 'today';
};
const tab = signal<Tab>(fromHash()),
  about = signal(location.hash === '#about');
bringAll();
/** On a phone each part is found again where it was left, and the change is at once: two pages must never shine through each other. */
const left: Partial<Record<Tab, number>> = {};
addEventListener('hashchange', () => {
  const go = () => {
    tab.value = fromHash();
    about.value = location.hash === '#about';
    scrollTo(0, 0);
  };
  if (!phone.value) {
    go();
    // the new page fades in. Only it is faded: a view transition takes a picture of the whole page, column and sky too
    requestAnimationFrame(() =>
      document
        .querySelector('main')
        ?.animate?.({ opacity: [0, 1] }, { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' }),
    );
    return;
  }
  left[tab.value] = scrollY;
  go();
  const y = (!opened.value && !(tab.value === 'today' && large.value && running.value) && left[tab.value]) || 0; // the clock is shown from its head
  if (y) requestAnimationFrame(() => requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' })));
});

/** On a laptop: N adds something, Ctrl+Z takes the last change back. */
addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
  if (typing || !hasPlan.value) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    const s = history.value.find((x) => x.label && !x.undone);
    if (s) {
      e.preventDefault();
      undo(s.id);
    }
  } else if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !sheets.value.length) {
    e.preventDefault();
    openSheet('Add anything', () => <Adding />);
    setTimeout(() => document.getElementById('add')?.focus(), 60);
  }
});

/** While the plan is on its way. After ten seconds it says why it may take longer, and offers two ways on. */
function Getting() {
  const [long, set] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => set(true), 10000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{ marginTop: '30px' }} class="stack">
      <p role="status">{long ? "Your plan hasn't arrived yet. The connection may be slow." : 'Getting your plan…'}</p>
      {long && (
        <>
          <Btn wide kind="main" onClick={() => location.reload()}>
            Try again
          </Btn>
          <Btn wide onClick={() => void cloud.value?.signOut(true)}>
            Sign out, and go on without it
          </Btn>
        </>
      )}
    </div>
  );
}
export function App() {
  const theme = world.value.me.theme,
    dark = matchMedia('(prefers-color-scheme: dark)'),
    kept = lookName(world.value.me),
    // high contrast asked of the device: no sky, whatever is kept. Less transparency keeps the sky with solid surfaces
    plain = matchMedia('(forced-colors: active)'),
    solid = matchMedia('(prefers-reduced-transparency: reduce)'),
    look = plain.matches ? 'plain' : kept,
    [, again] = useState(0),
    [night, setNight] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    const set = () => {
      const on = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme === 'dark' ? 'dark' : 'light';
      document.documentElement.dataset.theme = on;
      document.documentElement.dataset.look = look;
      document.documentElement.toggleAttribute('data-solid', solid.matches);
      setNight(on === 'dark');
      // under the living sky the colour of the browser's bar follows the sky (sky.tsx)
      if (look === 'plain')
        document
          .querySelector('meta[name=theme-color]')
          ?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--ground').trim());
      try {
        localStorage.setItem('cadence-theme', theme);
        localStorage.setItem('cadence-look', kept);
      } catch {
        /* fine */
      }
    };
    set();
    const redo = () => again((n) => n + 1);
    dark.addEventListener('change', set);
    plain.addEventListener('change', redo);
    solid.addEventListener('change', set);
    return () => {
      dark.removeEventListener('change', set);
      plain.removeEventListener('change', redo);
      solid.removeEventListener('change', set);
    };
  }, [theme, kept, look, ready.value]);
  // the first visit to each part: two or three cards about it, once (Today has its own, from the wheel)
  const at = tab.value,
    planned = hasPlan.value;
  useEffect(() => {
    leftFor(at);
    if (!planned || at === 'today') return;
    const t = setTimeout(() => offerTour(at), 900);
    return () => clearTimeout(t);
  }, [at, planned]);
  // a locked plan on a device without its code: it asks once, and nothing is sent meanwhile
  useEffect(() => {
    if (state.value === 'locked')
      import('./menu/data').then(({ Unlock }) => openSheet('Open your locked plan', () => <Unlock />));
  }, [state.value === 'locked']);
  // each part has its own title, so a tab, a bookmark and a screen reader say where you are
  useEffect(() => {
    const n = TABS.find(([k]) => k === at)?.[1];
    // the laptop finds the companion's open window again by this exact title
    if (at === 'companion') document.title = 'Cadence companion';
    else document.title = !planned || at === 'today' || !n ? 'Cadence: know what to study today' : `${n} · Cadence`;
  }, [at, planned]);
  if (!ready.value) return null;
  const over = (
    <>
      {look === 'living' && (
        <Sky
          dark={night}
          quiet={quietSky(world.value.me) && !!running.value}
          at={
            !hasPlan.value || about.value || tab.value !== 'today'
              ? 'other'
              : large.value && running.value
                ? 'live'
                : 'day'
          }
        />
      )}
      <Sheets />
      {!sheets.value.length && <Toast />}
    </>
  );
  if (about.value && hasPlan.value)
    return (
      <>
        <Welcome start={() => {}} bring={() => {}} restore={() => {}} />
        {over}
      </>
    );
  if (!hasPlan.value)
    return (
      <>
        {user.value && state.value === 'starting' ? (
          <main class="first">
            <p class="logo">
              <Logo /> Cadence
            </p>
            <Getting />
          </main>
        ) : (
          <First />
        )}
        {over}
      </>
    );
  const t = tab.value,
    [, , View] = TABS.find(([k]) => k === t)!,
    u = user.value;
  if (t === 'companion')
    return (
      <>
        <View />
        <AfterCard />
        {over}
      </>
    );
  const nudge =
    canSignIn && !u && !wasSignedIn() && t === 'today' && gap(world.value.me.made, today.value) >= 2 && !hushed.value;
  const tabs = (
    <nav class="tabs" aria-label="Parts of Cadence">
                  {TABS.filter(([k]) => THUMB.includes(k)).map(([k, n]) => (
                    <a
                      key={k}
                      class="tab"
                      href={`#${k}`}
                      aria-current={k === t ? 'page' : undefined}
                      onClick={() => {
                        // a second tap on the part that is open leads back to its beginning
                        if (k !== t) return;
                        if (opened.value) openPart('');
                        scrollTo({ top: 0, behavior: smooth() });
                      }}
                    >
                      <Icon n={k} />
                      {n}
                    </a>
                  ))}
                  <button
                    type="button"
                    class="tab"
                    data-at={THUMB.includes(t) ? undefined : t}
                    aria-current={THUMB.includes(t) ? undefined : 'page'}
                    onClick={() => openSheet('More of Cadence', () => <Further at={t} />)}
                  >
                    <Icon n="more" />
                    More
                  </button>
                </nav>
  );
  const now = today.value,
    desk = view.value.w >= DESK,
    small = desk && (folded.value || (t === 'today' && large.value && !!running.value));
  return (
    <>
      <div class={`app ${t} ${phone.value ? 'ph' : ''} ${desk ? 'desk' : ''} ${small ? 'folded' : ''}`}>
        {desk ? (
          <Side tabs={NAMES} at={t} small={small} add={() => openSheet('Add anything', () => <Adding />)} />
        ) : (
          <header class="bar">
            <a class="home" href="#today" aria-label="Cadence, Today">
              <Logo />
            </a>
            {!phone.value && tabs}
            {(phone.value ? t !== 'today' : !THUMB.includes(t)) && (
              <b class="bar-n">{TABS.find(([k]) => k === t)![1]}</b>
            )}
            <span class="space" />
            <button type="button" class="tool add-btn" onClick={() => openSheet('Add anything', () => <Adding />)}>
              <Icon n="plus" size={20} />
              <span>Add</span>
            </button>
            {!phone.value && <LookSwitch />}
            <button
              type="button"
              class="tool sound"
              aria-pressed={soundOn.value}
              aria-label="Sound of the wheel"
              title={soundOn.value ? 'Sound is on' : 'Sound is off'}
              onClick={flipSound}
            >
              <Icon n={soundOn.value ? 'sound' : 'mute'} size={21} />
            </button>
            {(!phone.value || t === 'today') && (
              <time class="clock-now" dateTime={now}>
                <i>{dayShort(now)} </i>
                {Number(now.slice(8))} {monthShort(now)}, {clock(minute.value)}
              </time>
            )}
            <button
              type="button"
              class="me"
              onClick={openMenu}
              aria-label={u ? `Settings, ${u.name || u.email}. ${SAVED[state.value]}` : 'Settings'}
              title="Settings"
            >
              <span class="face">{face() || <Icon n="gear" size={22} />}</span>
            </button>
          </header>
        )}
        <main tabIndex={-1}>
          {!durable.value && (
            <p class="notice" role="alert">
              <span>This browser isn't keeping your data. Open Settings, Your data, and save a backup file.</span>
            </p>
          )}
          {state.value === 'refused' && (
            <p class="notice" role="status">
              <span>Your last changes are safe here but haven't reached your account. Reload the page.</span>
            </p>
          )}
          <View />
          {nudge && !large.value && (
            <div class="notice" style={{ marginTop: '14px' }}>
              <span>Saved only on this device</span>
              <span class="row keep" style={{ gap: 0 }}>
                <Btn kind="bare" tight onClick={openSignIn}>
                  Sign in
                </Btn>
                <Btn
                  kind="bare"
                  tight
                  onClick={() => {
                    hushed.value = true;
                    try {
                      localStorage.setItem('cadence-hush', '1');
                    } catch {
                      /* fine */
                    }
                  }}
                >
                  Later
                </Btn>
              </span>
            </div>
          )}
        </main>
        {phone.value && tabs}
      </div>
      {phone.value ? <Thumb here={t === 'today' && !opened.value} /> : <Mini here={t === 'today'} />}
      <AfterCard />
      <Tour />
      {over}
    </>
  );
}
/** One line for everything. Under it, what else can be added, each with its own short form. */
const Adding = () => {
  const go = (f: () => void) => () => {
    closeSheet(true);
    f();
  };
  const L: [string, string, () => void][] = [
    ['A task', 'Lab record, resume, a form to send', go(() => openAdd({ kind: 'task' }))],
    ['An exam or a date', 'Your days before it are planned around it', go(() => openAdd({ kind: 'exam' }))],
    ['A subject or a course', 'With its topics, in one go', go(() => (location.hash = '#subjects'))],
    ['A doubt or a thought', 'It waits in the book, you go on working', go(() => { location.hash = '#today'; openPart('doubts'); })],
    ['Work you did already', 'It counts on its own day', go(() => { location.hash = '#today'; openPart('fill'); })],
  ]; // prettier-ignore
  return (
    <div class="stack">
      <AddLine />
      <p class="soft">
        Write it as you would say it: "Maths quiz 12 Jan, chapters 1 to 3" or "busy Saturday 4 to 6". Cadence shows what
        it understood before anything changes.
      </p>
      <ul class="menu">
        {L.map(([n, d, f]) => (
          <li key={n}>
            <button type="button" onClick={f}>
              <span>
                {n}
                <small>{d}</small>
              </span>
              <Icon n="on" size={18} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
const hushed = signal(
  (() => {
    try {
      return localStorage.getItem('cadence-hush') === '1';
    } catch {
      return false;
    }
  })(),
);
