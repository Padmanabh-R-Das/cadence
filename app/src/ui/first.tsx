// The first minute: what Cadence does, four questions, and a plan.
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { allSubjects, branch, findBranch, subjectsFor, topicsOf } from '../content';
import { freeColour, subjectChanges } from '../data/actions';
import { bringOld, oldPlan } from '../data/old';
import { canSignIn, wasSignedIn } from '../data/account';
import { change, newId, today } from '../data/store';
import { addDays, gap, inDays, shortDate, weekday } from '../model/dates';
import { isJunk } from '../model/parse';
import { revisionDays } from '../model/planner';
import type { Change } from '../model/types';
import { openSignIn } from './account';
import { restore } from './menu/data';
import { BLOCKS } from './ring';
import { incoming, takeShared } from './shared';
import { Btn, Chips, Field, glide, say, Switch, val } from './kit';

const step = signal(0);
const blank = () => ({
  branch: '',
  sem: 0,
  subs: [] as string[],
  own: '',
  first: '',
  mid: true,
  dates: {} as Record<string, string>,
  each: false,
  win: ['evening'] as string[],
  cap: 120,
  code: true,
  q: '',
});
const a = signal(blank());
const set = (f: Partial<ReturnType<typeof blank>>) => {
  a.value = { ...a.value, ...f };
};

// ── the welcome screen shows the thing itself ────────────────────────────
type Demo = { t: string; s: string; c: number; w: string };
const DEMO: Demo[] = [
  { t: 'Linked lists', s: 'Data Structures', c: 0, w: '7:00 PM' },
  { t: 'SQL joins', s: 'Databases', c: 4, w: '7:55 PM' },
  { t: 'Two sum', s: 'Coding practice', c: 6, w: '9:10 PM' },
];
const demo = signal<{ at: number; moved: string }>({ at: 0, moved: '' });
function Show() {
  const d = demo.value,
    over = d.at >= DEMO.length,
    go = (moved: string) =>
      glide(() => {
        demo.value = { at: d.at + 1, moved };
      });
  return (
    <div class="card demo" aria-label="Try it">
      <ol class="order">
        {DEMO.map((x, i) =>
          i === d.at ? (
            <li key={x.t} class="now-row">
              <section class="now">
                <p class="when">
                  <span>Now, {x.w}</span>
                  <span>45 min</span>
                </p>
                <h2>{x.t}</h2>
                <p class="what">{x.s}</p>
                <div class="row">
                  <Btn kind="main" onClick={() => go('')}>
                    Done
                  </Btn>
                  <Btn onClick={() => go(x.t)}>Not today</Btn>
                </div>
              </section>
            </li>
          ) : (
            <li key={x.t}>
              <div class={`line ${i < d.at ? 'done' : ''}`} style={{ '--c': `var(--s${x.c})` }}>
                <span class="dot" />
                <span>
                  <span class="t">{x.t}</span>
                  <span class="s" style={{ display: 'block' }}>
                    {x.s}
                  </span>
                </span>
                <span class="w">{x.w}</span>
              </div>
            </li>
          ),
        )}
        {over && (
          <li>
            <div class="row apart" style={{ padding: '14px 0' }}>
              <b>Done for today.</b>
              <Btn
                tight
                onClick={() =>
                  glide(() => {
                    demo.value = { at: 0, moved: '' };
                  })
                }
              >
                Again
              </Btn>
            </div>
          </li>
        )}
      </ol>
      <p class="try" role="status">
        {d.moved
          ? `${d.moved} moved to Friday. Your exam plan still fits.`
          : over
            ? 'Tomorrow is already planned.'
            : 'Try it: tap Done or Not today.'}
      </p>
    </div>
  );
}
function Welcome() {
  return (
    <main class="first split">
      <p class="logo">
        <svg class="hero" viewBox="-4 -2 108 108" aria-hidden="true">
          {BLOCKS.map((x, i) => (
            <path key={i} d={x.d} style={{ '--i': i ? i - 1 : 7, '--out': x.out }} />
          ))}
        </svg>{' '}
        Cadence
      </p>
      <div class="stack big">
        <h1>Know what to study today.</h1>
        <p class="lead">Add your subjects and exam dates. Miss a day, and Cadence re-plans the rest.</p>
        <div class="foot">
          <div>
            <Btn
              kind="main"
              onClick={() => {
                step.value = 1;
                scrollTo(0, 0);
              }}
            >
              Make my plan
            </Btn>
            {oldPlan() ? (
              <Btn onClick={bringOld}>Bring my old plan</Btn>
            ) : (
              canSignIn && <Btn onClick={() => openSignIn()}>{wasSignedIn() ? 'Sign in' : 'I have an account'}</Btn>
            )}
          </div>
        </div>
      </div>
      <Show />
      <p class="soft small">
        For students of computer science, AI, data science and IT. Free, works offline, and installs on your phone and
        laptop. <a href="privacy.html">Privacy</a>
        <label class="file">
          I have a backup file
          <input class="vh" type="file" accept="application/json,.json" onChange={restore} />
        </label>
      </p>
    </main>
  );
}

const WINDOWS: [string, string, string][] = [
  ['early', 'Early morning, 5\u00a0to\u00a08', '05:00-08:00'],
  ['day', 'Between classes, 11\u00a0to\u00a02', '11:00-14:00'],
  ['late', 'After classes, 4\u00a0to\u00a07', '16:00-19:00'],
  ['evening', 'Evening, 7\u00a0to\u00a010', '19:00-22:00'],
  ['night', 'Late night, 10\u00a0to\u00a01', '22:00-01:00'],
];
const HOURS: [number, string][] = [
  [60, '1 h'],
  [90, '1 h 30 min'],
  [120, '2 h'],
  [180, '3 h'],
  [240, '4 h'],
  [360, '6 h'],
];
const COMMON = ['cse', 'aiml', 'ai', 'it', 'bca', 'mca'];
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

function Setup() {
  const s = step.value,
    x = a.value,
    b = branch(x.branch);
  const next = () => {
    if (s === 1) {
      if (!b) return say('Choose your branch. The closest one is fine.');
      if (!x.sem) return say('Choose your semester.');
      if (!x.subs.length) set({ subs: subjectsFor(x.branch, x.sem).likely });
    }
    if (s === 2 && !x.subs.length) return say('Choose at least one subject.');
    if (s === 3 && x.first && x.first <= today.value) return say('The first exam has to be after today.');
    if (s === 4) {
      if (!x.win.length) return say('Choose at least one time.');
      return build();
    }
    step.value = s + 1;
    scrollTo(0, 0);
  };
  // a new question: start reading at its heading
  useEffect(() => {
    const h = document.querySelector<HTMLElement>('main h1');
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }, [s]);
  return (
    <main class="first" key={s}>
      <div class="row apart" style={{ marginBottom: '26px' }}>
        <div class="steps" role="img" aria-label={`Question ${s} of 4`}>
          {[1, 2, 3, 4].map((i) => (
            <i key={i} class={i === s ? 'at' : i < s ? 'was' : ''} />
          ))}
        </div>
        <Btn
          kind="bare"
          tight
          onClick={() => {
            step.value = s - 1;
          }}
        >
          Back
        </Btn>
      </div>
      {s === 1 && <Branch />}
      {s === 2 && <Pick />}
      {s === 3 && <Exams />}
      {s === 4 && <When />}
      <div class="foot">
        <div>
          <Btn kind="main" onClick={next}>
            {s === 4
              ? 'Make my plan'
              : s === 3 && !x.first && !Object.values(x.dates).some(Boolean)
                ? "I don't know yet"
                : 'Next'}
          </Btn>
        </div>
      </div>
    </main>
  );
}
function Branch() {
  const x = a.value,
    hits = findBranch(x.q).slice(0, 7),
    b = branch(x.branch),
    list =
      x.q.trim().length > 1 ? hits : [...COMMON.map((id) => branch(id)!), ...(b && !COMMON.includes(b.id) ? [b] : [])],
    junk = x.q.trim().length > 2 && !hits.length;
  return (
    <div class="stack big">
      <div class="stack">
        <h1>What are you studying?</h1>
        <Chips
          label="Branch"
          options={list.map((y) => [y.id, y.n])}
          value={x.branch}
          onPick={(v) =>
            set({ branch: v === x.branch ? '' : v, subs: [], sem: x.sem > (branch(v)?.len || 4) * 2 ? 0 : x.sem })
          }
        />
        <Field label="Search all branches">
          <input
            class="in"
            type="search"
            value={x.q}
            maxLength={60}
            autocomplete="off"
            placeholder="Cyber security, BSc IT, Maths and Computing"
            onInput={(e) => set({ q: val(e) })}
          />
        </Field>
        {junk && (
          <p class="soft">
            {/mech|civil|chem|mbbs|law|b\.?com|bba|pharm/i.test(x.q)
              ? 'Cadence is only for computing branches for now.'
              : 'No match. Choose the closest one above; you can change every subject next.'}
          </p>
        )}
      </div>
      {b && (
        <div class="stack">
          <h2>Which semester?</h2>
          <Chips
            label="Semester"
            options={Array.from({ length: b.len * 2 }, (_, i) => [i + 1, ord(i + 1)] as [number, string])}
            value={x.sem}
            onPick={(sem) => set({ sem, subs: subjectsFor(x.branch, sem).likely })}
          />
        </div>
      )}
    </div>
  );
}
function Pick() {
  const x = a.value,
    { likely, rest } = subjectsFor(x.branch, x.sem),
    extra = x.subs.filter((n) => !likely.includes(n) && !rest.includes(n)),
    flip = (n: string) =>
      set({
        subs: x.subs.includes(n)
          ? x.subs.filter((y) => y !== n)
          : x.subs.length >= 12
            ? (say('Twelve is the most that fits in a semester.'), x.subs)
            : [...x.subs, n],
      });
  const q = x.own.trim().toLowerCase(),
    hits =
      q.length > 1 ? allSubjects.filter((n) => n.toLowerCase().includes(q) && !x.subs.includes(n)).slice(0, 4) : [];
  const add = () => {
    const n = x.own.trim();
    if (!n) return;
    if (isJunk(n)) return say("Write the subject's name.");
    if (x.subs.some((y) => y.toLowerCase() === n.toLowerCase())) return set({ own: '' });
    set({ subs: [...x.subs, n[0].toUpperCase() + n.slice(1)], own: '' });
  };
  return (
    <div class="stack big">
      <div class="stack">
        <h1>Your subjects this semester</h1>
        <p class="lead">Tap to remove any you don't have. Each one comes with its topics.</p>
        <Chips label="Subjects" options={[...likely, ...extra].map((n) => [n, n])} value={x.subs} onPick={flip} />
      </div>
      <div class="stack">
        <b>Maybe also</b>
        <Chips label="More subjects" options={rest.map((n) => [n, n])} value={x.subs} onPick={flip} />
        <form
          class="row keep"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <label class="grow">
            <span class="vh">Add your own subject</span>
            <input
              class="in"
              value={x.own}
              maxLength={60}
              autocomplete="off"
              placeholder="Add your own"
              onInput={(e) => set({ own: val(e) })}
            />
          </label>
          <Btn type="submit">Add</Btn>
        </form>
        {hits.length > 0 && (
          <Chips
            label="Suggestions"
            options={hits.map((h) => [h, h])}
            value={null}
            onPick={(h) => set({ subs: [...x.subs, h], own: '' })}
          />
        )}
      </div>
    </div>
  );
}
function Exams() {
  const x = a.value,
    min = addDays(today.value, 1);
  return (
    <div class="stack big">
      <div class="stack">
        <h1>When is your first exam?</h1>
        <p class="lead">The next mid-semester, end-semester or quiz that matters. A rough date is fine.</p>
        <Field label="First exam day" hint={x.first ? inDays(gap(today.value, x.first)) : undefined}>
          <input
            class="in"
            type="date"
            min={min}
            max={addDays(today.value, 365)}
            value={x.first}
            onChange={(e) => set({ first: val(e) })}
          />
        </Field>
        <div class="field">
          <span>How much of the syllabus does it cover?</span>
          <Chips
            label="What it covers"
            options={[
              ['mid', 'About half, like a mid-semester'],
              ['end', 'All of it'],
            ]}
            value={x.mid ? 'mid' : 'end'}
            onPick={(v) => set({ mid: v === 'mid' })}
          />
        </div>
      </div>
      {x.each ? (
        <div class="stack">
          <h2>Each subject</h2>
          {x.subs.map((n) => (
            <Field key={n} label={n}>
              <input
                class="in"
                type="date"
                min={min}
                max={addDays(today.value, 365)}
                value={x.dates[n] || ''}
                onChange={(e) => set({ dates: { ...x.dates, [n]: val(e) } })}
              />
            </Field>
          ))}
        </div>
      ) : (
        <div>
          <Btn onClick={() => set({ each: true })}>I know the date of each subject</Btn>
        </div>
      )}
    </div>
  );
}
function When() {
  const x = a.value;
  return (
    <div class="stack big">
      <div class="stack">
        <h1>When can you study?</h1>
        <p class="lead">On a normal class day. Tap all that fit.</p>
        <Chips
          label="Times"
          options={WINDOWS.map(([k, n]) => [k, n])}
          value={x.win}
          onPick={(k) => set({ win: x.win.includes(k) ? x.win.filter((y) => y !== k) : [...x.win, k] })}
        />
      </div>
      <div class="stack">
        <h2>For how long?</h2>
        <Chips label="How long" options={HOURS} value={x.cap} onPick={(cap) => set({ cap })} />
      </div>
      <div class="row apart keep">
        <span class="grow">
          <b>Coding practice</b>
          <br />
          <small class="soft">
            Up to one problem a day, in the order of Striver's A2Z sheet. For placements and internships.
          </small>
        </span>
        <Switch label="Coding practice" on={x.code} onFlip={() => set({ code: !x.code })} />
      </div>
    </div>
  );
}

function build() {
  const x = a.value,
    t = today.value,
    out: Change[] = [],
    used: number[] = [];
  const win = WINDOWS.filter(([k]) => x.win.includes(k)).map(([, , w]) => w);
  out.push({
    b: 'setup',
    id: 'me',
    f: {
      k: 'me',
      branch: x.branch,
      sem: x.sem,
      cap: x.cap,
      capOff: Math.min(420, Math.round((x.cap * 1.5) / 15) * 15),
      len: 45,
      win,
      winOff: [
        ...new Set(['10:00-13:00', '16:00-19:00', ...win.filter((w) => !['11:00-14:00', '16:00-19:00'].includes(w))]),
      ],
      offDays: [0, 6],
      flip: '03:00',
      practice: x.code ? 'a2z' : 'off',
      focus: 3,
      made: t,
    },
  });
  // one date only: the papers are spaced every second day from there, Sundays left out, and marked as guesses
  let day = x.first || '';
  x.subs.forEach((n, i) => {
    const c = freeColour(used);
    used.push(c);
    const own = x.dates[n],
      guess = !own && !!x.first;
    if (guess && i) {
      do day = addDays(day, 1);
      while (weekday(day) === 0);
      if (weekday(addDays(day, 1)) !== 0) day = addDays(day, 1);
    }
    const l = subjectChanges(n, topicsOf(n), { order: i, colour: c }),
      id = l[0].id,
      d = own || (guess ? day : '');
    out.push(...l);
    if (d)
      out.push({
        b: 'events',
        id: newId('e'),
        f: {
          k: 'exam',
          n: `${n} exam`,
          s: id,
          d,
          rv: revisionDays(t, d),
          gs: guess ? 1 : null,
          cov: x.mid && topicsOf(n).length > 3 ? Math.ceil(topicsOf(n).length / 2) : null,
        },
      });
  });
  change(out);
  step.value = 0;
  a.value = blank();
  scrollTo(0, 0);
  say(x.first ? `Your plan is ready, up to ${shortDate(day)}.` : 'Your plan is ready.');
}
export const First = () =>
  incoming.value && !step.value ? (
    takeShared(() => {
      step.value = 0;
    })
  ) : step.value ? (
    <Setup />
  ) : (
    <Welcome />
  );
