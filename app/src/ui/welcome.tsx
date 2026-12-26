// The first page: what Cadence is, shown with Cadence itself. Everything on it works, nothing on it is a picture.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { canSignIn, user } from '../data/account';
import { oldPlan } from '../data/old';
import { hasPlan } from '../data/store';
import { clock } from '../model/dates';
import { openSignIn } from './account';
import { Btn, buzz, glide, Icon, Logo, openSheet } from './kit';
import { LookSwitch } from './look';
import { Install, installed } from './menu/install';
import { calm } from './round';
import { view } from './size';
import { atTop, backToNow, sample, top, turnTo, Wheel, type Block } from './wheel';

type Demo = [number, number, string, string, number, ('busy' | 'session')?][];
export const demoDay = (l: Demo, day = 0): Block[] =>
  l.map(([a, b, n, how, c, type]) => ({
    a: a + day * 1440,
    b: b + day * 1440,
    day,
    d: '',
    r: { key: `${day}${n}`, type: type || 'session', a, b, n, how, s: String(c) },
  }));
const TODAY: Demo = [
  [540, 780, 'Classes', '', 0, 'busy'],
  [780, 840, 'Lunch', '', 0, 'busy'],
  [1020, 1065, 'Boolean algebra', 'Digital Design', 4],
  [1140, 1185, 'Linked lists', 'Data Structures', 0],
  [1195, 1240, 'SQL joins', 'Databases', 1],
  [1240, 1285, 'Dinner', '', 0, 'busy'],
  [1290, 1330, 'Two sum, from a blank file', 'Practice', 6],
];
const WHY: Record<string, string> = {
  'Boolean algebra': 'The quiz is in 5 days, and this is not started.',
  'Linked lists': 'It is next in Data Structures.',
  'SQL joins': 'You needed help with it last week.',
  'Two sum, from a blank file': 'You solved it a week ago. Now you see whether it stayed.',
};
export const DEMO = {
  now: 18 * 60 + 55,
  l: [
    ...demoDay(TODAY),
    ...demoDay(
      [
        [420, 465, 'Say back linked lists, notes closed', 'It comes back before you forget it', 5],
        [540, 780, 'Classes', '', 0, 'busy'],
        [1020, 1065, 'Normal forms', 'Databases', 1],
        [1140, 1185, 'Conditional probability', 'Applied Probability', 3],
      ],
      1,
    ),
  ],
};
const go = (id: string) => () =>
  document.getElementById(id)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
const getApp = () => openSheet('Get the app', () => <Install />);

/** The app itself in small: the wheel can be dragged, and the list follows it. */
function Show() {
  const phone = view.value.w < 760,
    size = phone ? 560 : 600,
    m = top.value,
    x = atTop(m, true),
    here = x && x.a <= m && m < x.b;
  useEffect(() => {
    sample.value = DEMO;
    if (!calm()) turnTo(DEMO.now - 90);
    const t = setTimeout(() => turnTo(DEMO.now + 15), 350);
    return () => {
      clearTimeout(t);
      sample.value = null;
      backToNow();
    };
  }, []);
  return (
    <div class="wl-show" role="group" aria-label="An example of a day in Cadence">
      <div class="stage wl-stage" style={{ '--sink': '290px' }}>
        <div class="deep">
          <div
            class="disc"
            style={{ width: `${size}px`, height: `${size}px`, top: '138px', marginLeft: `${-size / 2}px` }}
          >
            <Wheel size={size} band={20} />
          </div>
        </div>
        <svg class="needle" width="40" height="80" viewBox="0 0 40 80" aria-hidden="true" style={{ top: '16px' }}>
          <path d="M20 74V24" stroke="var(--late)" stroke-width="2" stroke-linecap="round" />
          <circle cx="20" cy="20" r="4.500" fill="var(--late)" />
        </svg>
        <div class="centre">
          <p class="when">
            {m >= 1440 ? 'Tomorrow, ' : ''}
            {clock(((m % 1440) + 1440) % 1440)}
          </p>
          <h2 class="s">{here ? x.r.n : 'Free time'}</h2>
          <p class="of">
            {(here && x.r.how) || (here && x.r.type === 'busy' ? 'Cadence plans around it' : 'Drag the wheel')}
          </p>
        </div>
      </div>
      <ol class="dls" aria-label="The same day as a list">
        {TODAY.filter((r) => r[5] !== 'busy' || r[2] === 'Dinner').map(([a, b, n, how, c, busy]) =>
          busy ? (
            <li class="dl quiet" key={n}>
              <span class="w">{clock(a)}</span>
              <span class="t">{n}</span>
            </li>
          ) : (
            <li class={`dl ${here && x.r.n === n && m < 1440 ? 'now' : ''}`} key={n} style={{ '--c': `var(--s${c})` }}>
              <span class="w">{clock(a)}</span>
              <span class="t">
                <b>{n}</b>
                <small>
                  <i />
                  {how}, {b - a} min
                </small>
                <em>{WHY[n]}</em>
              </span>
            </li>
          ),
        )}
      </ol>
    </div>
  );
}

// ── a missed day ─────────────────────────────────────────────────────────
const missed = signal(false);
type Bit = [string, number, 'new'?];
const WEEK: [string, Bit[], Bit[]][] = [
  ['Mon', [['K-maps', 4], ['Linked lists', 0]], []],
  ['Tue', [['Adders', 4], ['SQL joins', 1]], [['K-maps', 4, 'new'], ['Adders', 4]]],
  ['Wed', [['Flip-flops', 4]], [['Flip-flops', 4], ['SQL joins', 1, 'new']]],
  ['Thu', [['Revise all three', 4]], [['Revise all three', 4]]],
  ['Fri', [['Digital Design quiz', 2]], [['Digital Design quiz', 2]]],
  ['Sat', [], [['Linked lists', 0, 'new']]],
]; // prettier-ignore
const Missed = () => (
  <section class="wl-sec" aria-labelledby="wl-missed">
    <h2 id="wl-missed">Miss a day, and see what happens</h2>
    <p>A normal plan breaks the first time you are ill or tired. This one is made again.</p>
    <div class="page wl-week">
      {WEEK.map(([d, a, b], i) => {
        const l = missed.value ? b : a;
        return (
          <div key={d} class={missed.value && !i ? 'out' : ''}>
            <b>{d}</b>
            {missed.value && !i ? <small>Missed</small> : null}
            {l.map(([n, c, k]) => (
              <span key={n} class={k || ''} style={{ '--c': `var(--s${c})` }}>
                {n}
              </span>
            ))}
          </div>
        );
      })}
    </div>
    <div class="row">
      <Btn
        kind={missed.value ? undefined : 'main'}
        onClick={() => {
          buzz();
          glide(() => (missed.value = !missed.value));
        }}
      >
        {missed.value ? 'Show the week as it was' : 'Miss Monday'}
      </Btn>
      <p class="soft wl-say" role="status">
        {missed.value
          ? 'K-maps comes first, because the quiz is on Friday. Linked lists has no date near, so it waits until Saturday. Everything still fits.'
          : 'An example week with a quiz on Friday.'}
      </p>
    </div>
  </section>
);

// ── does it stay? ────────────────────────────────────────────────────────
const picked = signal(-1);
const OPTS = [
  'It depends on the length of the list',
  'The same small time, however long the list is',
  'It doubles with every node',
];
const Check = () => (
  <section class="wl-sec" aria-labelledby="wl-check">
    <h2 id="wl-check">Time alone never closes a topic</h2>
    <p>After a topic, Cadence asks. What you know comes back later, what you don’t comes back tomorrow. Try one.</p>
    <div class="page wl-ask">
      <p>
        You hold a pointer to a node in a singly linked list. How long does it take to insert a new node right after it?
      </p>
      <div class="opts">
        {OPTS.map((o, i) => (
          <button
            type="button"
            key={o}
            class={`opt ${picked.value === i ? 'on' : ''} ${picked.value >= 0 && i === 1 ? 'right' : ''}`}
            aria-pressed={picked.value === i}
            onClick={() => (picked.value = i)}
          >
            {o}
          </button>
        ))}
      </div>
      <p role="status" class={picked.value < 0 ? 'soft' : ''}>
        {picked.value < 0
          ? 'Choose an answer.'
          : `${picked.value === 1 ? 'Right. ' : 'Not quite. '}You change two links and never walk the list. ${picked.value === 1 ? 'In Cadence this topic would now come back later.' : 'In Cadence it would come back tomorrow.'}`}
      </p>
    </div>
  </section>
);

const INSIDE: [string, string, string][] = [
  ['today', 'Today', 'One thing at the top with its steps, and the day in order beside it.'],
  ['week', 'Week', 'Seven days. Drag a task to another day, and the rest makes room.'],
  ['subjects', 'Subjects', 'Every topic of your semester, and how well you know it before the exam.'],
  ['practice', 'Practice', 'Striver A2Z, Codeforces, LeetCode, CSES and USACO, with what to repeat and when.'],
  ['roadmap', 'Roadmap', 'From this semester to an internship, GATE or your own product, in dated steps.'],
  ['log', 'Log', 'What each day became, in hours and in work you can show.'],
  ['briefing', 'Briefing', 'One page each morning: where things stand, what waits for you, what is near.'],
  [
    'anchor',
    'Research and Cadence-Anchor',
    'Findings with one step each, and areas beside your degree with pages of their own.',
  ],
];
const Plan = ({ n, price, children }: { n: string; price: string; children: ComponentChildren }) => (
  <div class="page wl-plan">
    <h3>{n}</h3>
    <p class="price">{price}</p>
    {children}
  </div>
);

export function Welcome({
  start,
  bring,
  restore,
}: {
  start: () => void;
  bring: () => void;
  restore: (e: Event) => void;
}) {
  const mine = hasPlan.value,
    begin = mine ? (
      <a class="btn main" href="#today">
        Open my plan
      </a>
    ) : (
      <Btn kind="main" onClick={start}>
        Make my plan
      </Btn>
    );
  return (
    <div class="wl">
      <header class="wl-bar">
        <a class="logo" href="#about" onClick={() => scrollTo({ top: 0 })}>
          <Logo /> Cadence
        </a>
        <nav aria-label="On this page">
          <button type="button" onClick={go('wl-inside')}>
            What is inside
          </button>
          <button type="button" onClick={go('wl-plans')}>
            Plans
          </button>
        </nav>
        <span class="space" />
        {!mine && canSignIn && !user.value && (
          <Btn tight onClick={() => openSignIn()}>
            Sign in
          </Btn>
        )}
        <LookSwitch />
      </header>
      <main>
        <div class="wl-hero">
          <div>
            <h1>Know what to study today.</h1>
            <p>
              Give Cadence your subjects and exam dates. It plans every day until the exam, and when you miss one, it
              plans again.
            </p>
            <div class="row">
              {begin}
              {!mine && oldPlan() ? (
                <Btn onClick={bring}>Bring my old plan</Btn>
              ) : (
                !installed() && <Btn onClick={getApp}>Get the app</Btn>
              )}
            </div>
            <p class="soft small">
              {mine
                ? 'Your plan is on this device.'
                : 'Five short questions, about two minutes. You need no account to begin.'}
            </p>
          </div>
          <Show />
        </div>
        <div class="wl-two">
          <Missed />
          <Check />
        </div>
        <section class="wl-sec" id="wl-inside" aria-labelledby="wl-in">
          <h2 id="wl-in">What is inside</h2>
          <p>For students of computer science, AI, data science and IT.</p>
          <ul class="page wl-inside">
            {INSIDE.map(([k, n, s]) => (
              <li key={k}>
                <Icon n={k} size={20} />
                <b>{n}</b>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </section>
        <section class="wl-sec" aria-labelledby="wl-get">
          <h2 id="wl-get">On your laptop and your phone</h2>
          <p>
            Sign in with the same account on both, and the plan is the same. Without a connection it goes on working.
          </p>
          <div class="page wl-get">
            <Install />
          </div>
        </section>
        <section class="wl-sec" id="wl-plans" aria-labelledby="wl-pl">
          <h2 id="wl-pl">Plans</h2>
          <p>Nothing on Cadence costs money today, and nothing asks for a card.</p>
          <div class="wl-plans">
            <Plan n="Free" price="Everything, now">
              <ul>
                {[
                  'All six parts, without a limit',
                  'Laptop, phone and offline',
                  'Works with the AI you already use',
                  'Your data as a file, any time',
                ].map((x) => (
                  <li key={x}>
                    <Icon n="tick" size={17} />
                    {x}
                  </li>
                ))}
              </ul>
              {begin}
            </Plan>
            <Plan n="Plus" price="Not for sale yet">
              <p>
                A paid plan is being prepared. Its contents and its price are not decided, so there is nothing to buy
                here. You will see both before you are asked for anything.
              </p>
            </Plan>
          </div>
        </section>
        <footer class="wl-foot">
          <p>
            Your plan belongs to you. Cadence shows no ads and sells no data. <a href="privacy.html">Privacy</a>{' '}
            <a href="https://github.com/Padmanabh-R-Das/cadence" target="_blank" rel="noopener">
              Source on GitHub
            </a>
          </p>
          {!mine && (
            <label class="file">
              I have a backup file
              <input class="vh" type="file" accept="application/json,.json" onChange={restore} />
            </label>
          )}
        </footer>
      </main>
    </div>
  );
}
