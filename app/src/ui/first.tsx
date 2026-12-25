// The first minute: what Cadence does, four questions, and a plan.
import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { allSubjects, branch, findBranch, subjectsFor, topicsOf as usualTopics } from '../content';
import { colleges, semester, type Semester, type TopicRow } from '../content/colleges';
import { freeColour, subjectChanges } from '../data/actions';
import { bringOld, oldPlan } from '../data/old';
import { canSignIn } from '../data/account';
import { change, newId, today } from '../data/store';
import { addDays, clock, gap, inDays, mins, shortDate, weekday } from '../model/dates';
import { isJunk } from '../model/parse';
import { revisionDays } from '../model/planner';
import type { Change } from '../model/types';
import { openSignIn } from './account';
import { restore } from './menu/data';
import { LookSwitch } from './look';
import { calm } from './round';
import { Sky } from './skybox';
import { view } from './size';
import { atTop, backToNow, sample, top, turnTo, Wheel, type Block } from './wheel';
import { incoming, takeShared } from './shared';
import { Btn, Chips, Field, Logo, say, Switch, val } from './kit';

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
  /** how many topics of each subject are studied already */
  far: {} as Record<string, number>,
  /** a college whose own subjects and topics Cadence knows, or '' */
  college: '',
});
const a = signal(blank());
/** The official list of the chosen college. The usual one is used until it is there, and where there is none. */
const list = signal<Semester | null>(null);
const offer = (n: string) => list.value?.subjects.find((x) => x.n === n && x.topics.length) || null;
const topicsOf = (n: string): TopicRow[] => offer(n)?.topics || usualTopics(n);
/** What this semester usually holds: from the college when it is known, otherwise the common subjects of the branch. */
const choice = () => {
  const x = a.value,
    l = list.value?.college ? list.value.subjects : null;
  if (!l) return subjectsFor(x.branch, x.sem);
  return {
    likely: l.filter((o) => o.kind === 'core' || o.kind === 'lab').map((o) => o.n),
    rest: l.filter((o) => o.kind !== 'core' && o.kind !== 'lab').map((o) => o.n),
  };
};
async function loadList() {
  const { college, branch: b, sem } = a.value;
  list.value = null;
  if (!college || !b || !sem) return set({ subs: b && sem ? subjectsFor(b, sem).likely : [], far: {} });
  const l = await semester(college, b, sem, today.value);
  if (a.value.college !== college || a.value.sem !== sem || a.value.branch !== b) return;
  list.value = l;
  set({ subs: choice().likely.slice(0, 12), far: {} });
}
const set = (f: Partial<ReturnType<typeof blank>>) => {
  a.value = { ...a.value, ...f };
};

// ── the welcome screen is the thing itself: a wheel that turns ───────────
const demoDay = (l: [number, number, string, string, number, ('busy' | 'session')?][], day = 0): Block[] =>
  l.map(([a, b, n, how, c, type]) => ({
    a: a + day * 1440,
    b: b + day * 1440,
    day,
    d: '',
    r: { key: `${day}${n}`, type: type || 'session', a, b, n, how, s: String(c) },
  }));
const DEMO = {
  now: 18 * 60 + 55,
  l: [
    ...demoDay([
      [540, 780, 'Classes', '', 0, 'busy'],
      [780, 840, 'Lunch', '', 0, 'busy'],
      [1020, 1065, 'Boolean algebra', 'Digital Design', 4],
      [1140, 1185, 'Linked lists', 'Data Structures', 0],
      [1195, 1240, 'SQL joins', 'Databases', 1],
      [1240, 1285, 'Dinner', '', 0, 'busy'],
      [1290, 1330, 'Two sum, from a blank file', 'Coding practice', 6],
    ]),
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
/** While the student answers, the wheel already fills with their own hours and subjects. */
function preview() {
  const x = a.value,
    win = WINDOWS.filter(([k]) => x.win.includes(k)).map(([, , w]) => w),
    names = x.subs.length ? x.subs : ['A topic'];
  let left = x.cap,
    i = 0;
  const l: Parameters<typeof demoDay>[0] = [];
  for (const w of [...win].sort()) {
    let at = mins(w.slice(0, 5));
    const to = mins(w.slice(6)) <= at ? mins(w.slice(6)) + 1440 : mins(w.slice(6));
    while (left >= 25 && at + Math.min(45, left) <= to) {
      const m = Math.min(45, left);
      l.push([at, at + m, names[i % names.length], '', i % 8]);
      at += m + 10;
      left -= m;
      i++;
    }
  }
  return { now: l[0] ? l[0][0] - 10 : DEMO.now, l: demoDay(l) };
}
const FACTS: [string, string][] = [
  ['One thing at a time', 'What to do now stands at the top, with its steps. The rest of the day waits behind it.'],
  [
    'A missed day costs nothing',
    'The work is placed again before your exams. When something no longer fits, Cadence says so early.',
  ],
  [
    'It knows what you know',
    'Three questions after a topic, and it comes back before you would forget it. Time alone never closes a task.',
  ],
];
const Top = ({ children }: { children?: ComponentChildren }) => (
  <header class="bar">
    <span class="logo">
      <Logo /> Cadence
    </span>
    <span class="space" />
    {children}
    <LookSwitch />
  </header>
);
function Welcome() {
  const { w } = view.value,
    phone = w < 760,
    size = Math.round(phone ? Math.max(600, w * 1.66) : Math.min(1300, Math.max(1080, w * 0.9))),
    band = size * (phone ? 0.04 : 0.0315),
    m = top.value,
    x = atTop(m, true),
    here = x && x.a <= m && m < x.b;
  useEffect(() => {
    sample.value = DEMO;
    // one slow quarter turn when it opens, so that nobody needs to be told that it turns
    if (!calm()) turnTo(DEMO.now - 90);
    const t = setTimeout(() => turnTo(DEMO.now + 15), 350);
    return () => {
      clearTimeout(t);
      sample.value = null;
      backToNow();
    };
  }, []);
  return (
    <>
      <Sky />
      <div class="app today welcome">
        <Top />
        <main>
          <div class="promise">
            <h1>Know what to study today.</h1>
            <p>Add your subjects and exam dates. Miss a day, and Cadence re-plans the rest.</p>
          </div>
          <div class={`stage ${phone ? 'phone' : ''}`}>
            <div class="deep">
              <div
                class="disc"
                style={{ width: `${size}px`, height: `${size}px`, top: '126px', marginLeft: `${-size / 2}px` }}
              >
                <Wheel size={size} band={band} />
              </div>
            </div>
            <svg
              class="needle"
              width="40"
              height="80"
              viewBox="0 0 40 80"
              aria-hidden="true"
              style={{ top: `${phone ? 14 : 6}px` }}
            >
              <path d="M20 76V20" stroke="var(--late)" stroke-width="4.500" stroke-linecap="round" />
              <circle cx="20" cy="14" r="8.500" fill="var(--late)" />
            </svg>
            <div class="centre" style={{ paddingTop: `${36 + band * (phone ? 3.15 : 2.85)}px` }}>
              <p class="when">
                {m >= 1440 ? 'Tomorrow, ' : ''}
                {clock(((m % 1440) + 1440) % 1440)}
              </p>
              <h2 class={here && x.r.n.length > 26 ? 's' : 'm'}>{here ? x.r.n : 'Free time'}</h2>
              <p class="of">
                {(here && x.r.how) || (here && x.r.type === 'busy' ? 'Cadence plans around it' : 'Turn the wheel')}
              </p>
              <div class="row go">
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
                  canSignIn && <Btn onClick={() => openSignIn()}>Sign in</Btn>
                )}
              </div>
              <p class="turn-hint">Five short questions, about two minutes</p>
            </div>
          </div>
          <div class="page facts-page">
            {FACTS.map(([t, s]) => (
              <section key={t}>
                <h2>{t}</h2>
                <p>{s}</p>
              </section>
            ))}
            <p class="soft small">
              For students of computer science, AI, data science and IT. Free, works offline, and installs on your phone
              and laptop. <a href="privacy.html">Privacy</a>
              <label class="file">
                I have a backup file
                <input class="vh" type="file" accept="application/json,.json" onChange={restore} />
              </label>
            </p>
          </div>
        </main>
      </div>
    </>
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
const LAST = 5;
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

function Setup() {
  const s = step.value,
    x = a.value,
    b = branch(x.branch);
  const next = () => {
    if (s === 1) {
      if (!b) return say('Choose your branch. The closest one is fine.');
      if (!x.sem) return say('Choose your semester.');
      if (!x.subs.length) set({ subs: choice().likely.slice(0, 12) });
    }
    if (s === 2 && !x.subs.length) return say('Choose at least one subject.');
    if (s === 4 && x.first && x.first <= today.value) return say('The first exam has to be after today.');
    if (s === LAST) {
      if (!x.win.length) return say('Choose at least one time.');
      return build();
    }
    step.value = s + 1;
    scrollTo(0, 0);
  };
  useEffect(() => {
    sample.value = preview();
    return () => {
      sample.value = null;
    };
  }, [x.win, x.cap, x.subs]);
  // a new question: start reading at its heading
  useEffect(() => {
    const h = document.querySelector<HTMLElement>('main h1');
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }, [s]);
  const { w } = view.value,
    size = Math.round(w < 760 ? 640 : 1180);
  return (
    <>
      <Sky />
      <div class="app setup">
        <Top>
          <Btn
            tight
            onClick={() => {
              step.value = s - 1;
            }}
          >
            Back
          </Btn>
        </Top>
        <main key={s}>
          <div class="steps" role="img" aria-label={`Question ${s} of ${LAST}`}>
            {Array.from({ length: LAST }, (_, i) => (
              <i key={i} class={i + 1 === s ? 'at' : i + 1 < s ? 'was' : ''} />
            ))}
          </div>
          <div class="page ask-page">
            {s === 1 && <Branch />}
            {s === 2 && <Pick />}
            {s === 3 && <Far />}
            {s === 4 && <Exams />}
            {s === 5 && <When />}
            <div class="foot">
              <Btn kind="main" onClick={next}>
                {s === LAST
                  ? 'Make my plan'
                  : s === 4 && !x.first && !Object.values(x.dates).some(Boolean)
                    ? "I don't know yet"
                    : s === 3 && !Object.values(x.far).some(Boolean)
                      ? 'I am at the beginning'
                      : 'Next'}
              </Btn>
            </div>
          </div>
        </main>
        {w >= 760 && (
          <div class="peek" aria-hidden="true">
            <div class="disc" style={{ width: `${size}px`, height: `${size}px`, marginLeft: `${-size / 2}px` }}>
              <Wheel size={size} band={size * 0.036} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
/** For a student in the middle of the semester: one tap on the last topic they have studied, for each subject. */
function Far() {
  const x = a.value;
  return (
    <div class="stack big">
      <div class="stack tight">
        <h1>How far have you come?</h1>
        <p class="lead">
          Tap the last topic you have studied. What lies before it is not planned as new: it comes back as short
          recalls.
        </p>
      </div>
      <ul class="far">
        {x.subs.map((n) => {
          const l = topicsOf(n),
            at = x.far[n] || 0,
            put = (k: number) => set({ far: { ...x.far, [n]: k === at ? 0 : k } });
          return l.length ? (
            <li key={n}>
              <p class="row apart keep">
                <b>{n}</b>
                <span class="soft">{at ? (at === l.length ? 'All of it' : `Until ${l[at - 1][0]}`) : 'Not begun'}</span>
              </p>
              <div class="far-cells" role="group" aria-label={n}>
                {l.map(([t], i) => (
                  <button
                    key={t}
                    type="button"
                    class={i < at ? 'x' : ''}
                    aria-pressed={i < at}
                    aria-label={t}
                    title={t}
                    onClick={() => put(i + 1)}
                  />
                ))}
              </div>
              <label class="far-pick">
                <span class="vh">{n}: the last topic studied</span>
                <select
                  class="in"
                  value={at}
                  onChange={(e) => set({ far: { ...x.far, [n]: Number((e.target as HTMLSelectElement).value) } })}
                >
                  <option value={0}>Not begun</option>
                  {l.map(([t], i) => (
                    <option key={t} value={i + 1}>
                      {i + 1}. {t}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ) : null;
        })}
      </ul>
    </div>
  );
}
function Branch() {
  const x = a.value,
    hits = findBranch(x.q).slice(0, 7),
    b = branch(x.branch),
    shown =
      x.q.trim().length > 1 ? hits : [...COMMON.map((id) => branch(id)!), ...(b && !COMMON.includes(b.id) ? [b] : [])],
    near = colleges.filter((c) => c.branches[x.branch]),
    junk = x.q.trim().length > 2 && !hits.length;
  return (
    <div class="stack big">
      <div class="stack">
        <h1>What are you studying?</h1>
        <Chips
          label="Branch"
          options={shown.map((y) => [y.id, y.n])}
          value={x.branch}
          onPick={(v) => {
            set({ branch: v === x.branch ? '' : v, subs: [], sem: x.sem > (branch(v)?.len || 4) * 2 ? 0 : x.sem });
            void loadList();
          }}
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
            onPick={(sem) => {
              set({ sem });
              void loadList();
            }}
          />
        </div>
      )}
      {b && near.length > 0 && (
        <div class="stack">
          <h2>Is yours one of these?</h2>
          <Chips
            label="College or university"
            options={[...near.map((c) => [c.id, c.short] as [string, string]), ['', 'Another one']]}
            value={x.college}
            onPick={(college) => {
              set({ college });
              void loadList();
            }}
          />
          <p class="soft">
            For these, Cadence knows the college's own subjects and topics. For all others it brings the usual ones, and
            you change what is different.
          </p>
        </div>
      )}
    </div>
  );
}
function Pick() {
  const x = a.value,
    { likely, rest } = choice(),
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
        <p class="lead">
          {list.value?.college ? list.value.say : "Tap to remove any you don't have. Each one comes with its topics."}
        </p>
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
      focus: 4,
      made: t,
    },
  });
  // one date only: the papers are spaced every second day from there, Sundays left out, and marked as guesses
  let day = x.first || '',
    back = 0;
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
    const l = subjectChanges(n, topicsOf(n), {
        order: i,
        colour: c,
        from: offer(n)?.from || (usualTopics(n).length ? 'general' : null),
        code: offer(n)?.code || undefined,
        cr: offer(n)?.cr || undefined,
      }),
      id = l[0].id,
      d = own || (guess ? day : '');
    // studied already: they come back as recalls, two a day, the oldest first
    let k = 0;
    for (const c2 of l)
      if (c2.f.k === 'top' && k < (x.far[n] || 0)) {
        Object.assign(c2.f, {
          x: c2.f.m,
          d: addDays(t, -7),
          st: 1,
          pf: 0,
          fd: addDays(t, -7),
          ld: addDays(t, -7),
          r: 0,
          rn: addDays(t, 1 + Math.floor(back++ / 2)),
        });
        k++;
      }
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
  list.value = null;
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
