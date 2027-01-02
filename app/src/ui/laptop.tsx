// The Laptop view: what the companion sees now, the day and the week it measured, what it asks, and its settings. The
// day and the week come from the Log, so a phone shows them too; "now" and the folders are asked of the laptop itself.
import { useEffect, useState } from 'preact/hooks';
import repoVersion from '../../../companion/VERSION?raw';
import * as link_ from '../data/companion';
import { parts } from '../data/parts';
import { plan } from '../data/plan';
import { mine } from '../data/sources';
import { buckets, logOf, tick, today, world } from '../data/store';
import {
  ANSWERS,
  knownHandle,
  laptopPrefs,
  newer,
  stretches,
  talks,
  understands,
  unknownOf,
  type LaptopRule,
} from '../model/companion';
import { addDays, clock, dayShort, long, shortDate } from '../model/dates';
import { pairs, type Screen } from '../model/more';
import { Btn, Chips, val } from './kit';
import './laptop.css';

const INK: Record<string, string> = {
  Study: '--s0',
  Problems: '--s4',
  Research: '--s5',
  Building: '--s5',
  'Side work': '--s3',
  'Claude and system': '--s6',
  Tools: '--s6',
  Fun: '--s2',
  Messages: '--s1',
  Private: '--rim',
  Away: '--hole',
};
const ink = (kind: string) => `var(${INK[kind] || '--edge'})`;
const dot = (kind: string) => ({ '--c': ink(kind) }) as Record<string, string>;
const scr = (d: string) => buckets.value[logOf(d)]?.[`scr-${d}`] as unknown as Screen | undefined;
const ago = (ms: number) => {
  const m = Math.max(0, Math.floor((Math.max(tick.value, Date.now()) - ms) / 6e4));
  return m < 1 ? 'just now' : `${long(m)} ago`;
};

export function Laptop() {
  const on = link_.paired() && link_.link.value !== 'off';
  useEffect(() => {
    const go = () => !document.hidden && void link_.look();
    go();
    const t = setInterval(go, 5000);
    addEventListener('visibilitychange', go);
    return () => {
      clearInterval(t);
      removeEventListener('visibilitychange', go);
    };
  }, [on]);
  return (
    <div class="lp">
      <h1>Laptop</h1>
      <div class="lp-col">
        <Status />
        <Companion />
        <Now />
        <Today />
      </div>
      <div class="lp-col">
        <Confirms />
        <Ask />
        <Week />
        <Settings />
      </div>
    </div>
  );
}

/** The way to the companion's panel, and the last three things said there. */
function Companion() {
  const v = link_.version.value,
    can = link_.paired() && talks(v),
    last = link_.bubbles.value.slice(-3);
  useEffect(() => {
    if (!can) return;
    const go = () => !document.hidden && void link_.say();
    go();
    const t = setInterval(go, 5000);
    return () => clearInterval(t);
  }, [can]);
  return (
    <section class="card" aria-label="Companion">
      <h2>Companion</h2>
      {can && last.length > 0 && (
        <ul class="lp-talk">
          {last.map((b) => (
            <li key={b.id} class={b.who === 'me' ? 'me' : ''}>
              <span class="vh">{b.who === 'me' ? 'You: ' : 'Companion: '}</span>
              {b.text}
            </li>
          ))}
        </ul>
      )}
      {link_.paired() && v && !talks(v) && <p class="soft">Update the laptop app for this.</p>}
      <Btn
        wide
        onClick={() => {
          // on the laptop it opens in a small window of its own, or comes to the front
          if (can && link_.link.value === 'connected') void link_.say({ open: true });
          else location.hash = '#companion';
        }}
      >
        Open the companion
      </Btn>
    </section>
  );
}

function Status() {
  const l = link_.link.value,
    p = link_.pairing.value,
    v = link_.version.value,
    on = l === 'connected',
    behind = on && v && newer(repoVersion, v),
    measured = scr(today.value)?.at;
  return (
    <section class="card" aria-label="The link to your laptop">
      <div class="lp-link" role="status">
        <span class={`lp-dot ${on ? 'on' : ''}`} />
        <b class="grow">
          {on
            ? 'Connected'
            : l === 'absent'
              ? 'Not answering'
              : l === 'looking'
                ? 'Looking…'
                : 'Not connected on this device'}
        </b>
        {link_.lastSync.value > 0 && <span class="soft">Last seen {ago(link_.lastSync.value)}</span>}
        {on && v && <span class="soft">v{v}</span>}
      </div>
      {l === 'off' && measured ? <p class="soft">Your laptop last sent today's time {ago(measured)}.</p> : null}
      {p && (
        <div class="say stack tight" role="status">
          {p.code && <b class="count-big">{p.code.slice(0, 3) + ' ' + p.code.slice(3)}</b>}
          <span>{p.say}</span>
        </div>
      )}
      {(l === 'off' || l === 'looking') && (
        <>
          <p class="soft">
            A small program on your own laptop. It starts and stops the clock with your work and shows where the day
            went. Window titles and addresses stay on the laptop.
          </p>
          <Btn kind="main" wide disabled={l === 'looking'} onClick={() => void link_.pair()}>
            Connect this computer
          </Btn>
        </>
      )}
      {l === 'absent' && <p class="soft">It tries again by itself. Check that the laptop is on.</p>}
      {behind && (
        <div class="say stack tight">
          <b>A newer companion is available: {repoVersion.trim()}</b>
          <span>On the laptop, in the Cadence folder, run:</span>
          <code>git pull</code>
          <code>powershell -ExecutionPolicy Bypass -File companion\install.ps1</code>
          <span>Then in chrome://extensions, reload Cadence Companion.</span>
        </div>
      )}
      {on && link_.laptop.value && !link_.laptop.value.extension && (
        <p class="say">
          Chrome is not telling it which site is open. In chrome://extensions, turn on or reload Cadence Companion.
        </p>
      )}
    </section>
  );
}

const FIT: Record<string, [string, string]> = {
  on: ['on', 'Matches the planned block'],
  off: ['off', 'Not the planned block'],
  free: ['', 'Nothing planned right now'],
  away: ['', 'Away from the screen'],
  private: ['', 'Private, not recorded'],
};
function Now() {
  const v = link_.laptop.value;
  if (!v?.now.kind) return null;
  const n = v.now,
    [tone, say] = FIT[n.match || 'free'] || FIT.free;
  return (
    <section class="card" aria-label="Now">
      <h2>Now</h2>
      <div class="lp-now" style={dot(n.kind!)}>
        <i />
        <span>
          <b>{n.what || n.kind}</b>
          <small>{[n.what ? n.kind : '', n.where].filter(Boolean).join(' · ')}</small>
        </span>
        <span class="lp-min">{long(n.min || 0)}</span>
      </div>
      <span class={`lp-fit ${tone}`}>
        {v.paused
          ? 'Paused: no messages, no automatic clock'
          : n.planned && tone === 'off'
            ? `Planned: ${n.planned}`
            : say}
      </span>
    </section>
  );
}

const Arcs = ({ r, w, parts, sum }: { r: number; w: number; parts: [string, number][]; sum: number }) => {
  const c = 2 * Math.PI * r;
  let at = 0;
  return (
    <g transform="rotate(-90 70 70)">
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--hole)" stroke-width={w} />
      {sum > 0 &&
        parts.map(([colour, m], i) => {
          const len = (m / sum) * c,
            from = at;
          at += len;
          return (
            <circle
              key={i}
              cx="70"
              cy="70"
              r={r}
              fill="none"
              stroke={colour}
              stroke-width={w}
              stroke-dasharray={`${Math.max(0.5, len - 1.5)} ${c}`}
              stroke-dashoffset={-from}
            />
          );
        })}
    </g>
  );
};

function Today() {
  const [said, setSaid] = useState(''),
    x = scr(today.value),
    kinds = pairs(x?.ki).sort((a, b) => b[1] - a[1]),
    sum = kinds.reduce((a, k) => a + k[1], 0),
    drift = x?.dr || 0,
    line = stretches(x?.tl),
    tasks = pairs(x?.ta).slice(0, 5);
  if (!x || !sum)
    return (
      <section class="card" aria-label="Today">
        <h2>Today</h2>
        <p class="none">Nothing from the laptop yet today.</p>
      </section>
    );
  const from = Math.floor(Math.min(...line.map((s) => s.a), 1440 * 2) / 60) * 60,
    to = Math.max(from + 60, Math.ceil(Math.max(0, ...line.map((s) => s.a + s.m)) / 60) * 60),
    place = (m: number) => `${((m - from) / (to - from)) * 100}%`,
    words = (s: (typeof line)[number]) =>
      `${clock(s.a % 1440)}, ${long(s.m)}: ${[s.label, s.kind].filter(Boolean).join(', ')}${s.off ? ', away from the plan' : ''}`;
  return (
    <section class="card" aria-label="Today">
      <h2>Today</h2>
      <div class="lp-day">
        <svg
          class="lp-ring"
          viewBox="0 0 140 140"
          role="img"
          aria-label={`${long(x.m)} at the screen, ${long(drift)} away from the plan`}
        >
          <Arcs r={62} w={12} sum={sum} parts={kinds.map(([k, m]) => [ink(k), m])} />
          <Arcs
            r={47}
            w={6}
            sum={x.m}
            parts={[
              ['var(--ok)', Math.max(0, x.m - drift)],
              ['var(--late)', drift],
            ]}
          />
          <text x="70" y="70" class="big">
            {long(x.m)}
          </text>
          <text x="70" y="86" class="little">
            {drift ? `${long(drift)} drift` : 'no drift'}
          </text>
        </svg>
        <ul class="lp-keys">
          {kinds.map(([k, m]) => (
            <li key={k} style={dot(k)}>
              <i />
              <span>{k}</span>
              <b>{long(m)}</b>
            </li>
          ))}
        </ul>
      </div>
      {line.length > 0 && (
        <>
          <div class="lp-line" role="list" aria-label="The day, stretch by stretch" onPointerLeave={() => setSaid('')}>
            {line.map((s, i) => (
              <i
                key={i}
                role="listitem"
                aria-label={words(s)}
                class={s.off ? 'off' : ''}
                style={{ ...dot(s.kind), left: place(s.a), width: `${(s.m / (to - from)) * 100}%` }}
                onPointerEnter={() => setSaid(words(s))}
                onClick={() => setSaid(words(s))}
              />
            ))}
          </div>
          <div class="lp-hours" aria-hidden="true">
            <span>{clock(from % 1440)}</span>
            <span>{clock(Math.round((from + to) / 2) % 1440)}</span>
            <span>{clock(to % 1440)}</span>
          </div>
          <p class="lp-said" aria-live="polite">
            {said || 'Red underneath: away from the plan. Tap a stretch.'}
          </p>
        </>
      )}
      {tasks.length > 0 && (
        <ul class="lp-tasks" aria-label="By task">
          {tasks.map(([n, m]) => (
            <li key={n}>
              <span>{n}</span>
              <b>{long(m)}</b>
              <i style={{ width: `${(m / tasks[0][1]) * 100}%` }} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Week() {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today.value, i - 6)),
    rows = days.map((d) => ({ d, x: scr(d) })),
    most = Math.max(60, ...rows.map((r) => r.x?.m || 0));
  return (
    <section class="card" aria-label="This week">
      <h2>Seven days</h2>
      <div class="lp-week">
        {rows.map(({ d, x }) => (
          <div
            key={d}
            class={d === today.value ? 'is' : ''}
            role="img"
            aria-label={`${shortDate(d)}: ${x ? `${long(x.m)} at the screen, ${long(x.dr || 0)} away from the plan` : 'nothing measured'}`}
          >
            <span class="col">
              {pairs(x?.ki)
                .sort((a, b) => b[1] - a[1])
                .map(([k, m]) => (
                  <i key={k} style={{ ...dot(k), height: `${(m / most) * 100}%` }} />
                ))}
            </span>
            <span class="dr" style={{ width: `${Math.min(30, ((x?.dr || 0) / most) * 60)}px` }} />
            <span>{dayShort(d)}</span>
            <span>{x?.m ? `${Math.round(x.m / 6) / 10} h` : '–'}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The answers for one site or program, with the second row for a subject or a task. */
function Pick({ m, v, now, done }: { m: 'site' | 'app'; v: string; now?: LaptopRule; done?: () => void }) {
  const [more, setMore] = useState<'' | 'study' | 'task'>(''),
    [other, setOther] = useState(''),
    version = link_.version.value || link_.laptop.value?.v || '',
    off = ANSWERS.map(([k]) => k).filter((k) => !understands(k, version)),
    subjects = world.value.subs.filter((s) => !s.off).map((s) => s.n),
    tasks = [
      ...new Set([
        ...(plan.value.days[0]?.rows || []).filter((r) => r.type === 'session' && !r.done).map((r) => r.n),
        ...world.value.tasks.filter((t) => !t.d).map((t) => t.n),
      ]),
    ].slice(0, 12),
    list = more === 'task' ? tasks : subjects;
  const teach = (r: Partial<LaptopRule> & Pick<LaptopRule, 'as'>) => {
    link_.teach({ m, v, ...r });
    done?.();
  };
  const pick = (as: LaptopRule['as']) => {
    if (as === 'study' || as === 'task') return setMore(more === as ? '' : as);
    teach({ as });
  };
  return (
    <>
      <Chips label={`What is ${v}?`} options={ANSWERS} off={off} value={more || now?.as || null} onPick={pick} />
      {off.length > 0 && (
        <p class="soft">{version ? 'Update the laptop app to use these' : 'Connect the laptop app to use these'}: the faded ones.</p>
      )}
      {more && (
        <Chips
          label={more === 'study' ? 'For which subject' : 'For which task'}
          value={(more === 'study' ? now?.subject : now?.task) || null}
          options={list.map((n): [string, string] => [n, n])}
          onPick={(n) => teach({ as: more, ...(more === 'study' ? { subject: n } : { task: n }) })}
        />
      )}
      {more === 'study' && (
        <form
          class="lp-other"
          onSubmit={(e) => {
            e.preventDefault();
            if (other.trim()) teach({ as: 'study', subject: other.trim().slice(0, 60) });
          }}
        >
          <input
            class="in"
            aria-label="Another subject"
            placeholder="Another subject"
            maxLength={60}
            value={other}
            onInput={(e) => setOther(val(e))}
          />
          <Btn tight onClick={() => other.trim() && teach({ as: 'study', subject: other.trim().slice(0, 60) })}>
            Add
          </Btn>
          {!subjects.length && (
            <Btn tight kind="bare" onClick={() => teach({ as: 'study' })}>
              No subject
            </Btn>
          )}
        </form>
      )}
      {more === 'task' && !tasks.length && <p class="soft">No open task to choose.</p>}
    </>
  );
}
const named = (m: string, v: string) => (m === 'app' ? v.replace(/\.exe$/, '') : v);
function Question({ m, v, min }: { m: 'site' | 'app'; v: string; min: number }) {
  return (
    <div class="lp-ask">
      <p>
        <b>{named(m, v)}</b>
        <span class="soft">{long(min)}</span>
      </p>
      <Pick m={m} v={v} />
    </div>
  );
}
function Answer({ r }: { r: LaptopRule }) {
  const [open, setOpen] = useState(false);
  return (
    <li class="stack tight">
      <div class="row apart keep">
        <button type="button" class="lp-was grow" aria-expanded={open} onClick={() => setOpen(!open)}>
          <b>{named(r.m, r.v)}</b>{' '}
          <small class="soft">{r.subject || r.task || ANSWERS.find(([k]) => k === r.as)?.[1]}</small>
          <small class="lp-change">Change</small>
        </button>
        <Btn tight kind="bare" onClick={() => link_.unteach(r)}>
          Remove
        </Btn>
      </div>
      {open && (
        <div class="lp-ask">
          <Pick m={r.m} v={r.v} now={r} done={() => setOpen(false)} />
        </div>
      )}
    </li>
  );
}
function Ask() {
  const rules = laptopPrefs(buckets.value.setup).rules,
    open = unknownOf(pairs(scr(today.value)?.un), rules);
  if (!open.length && !rules.length) return null;
  return (
    <section class="card" aria-label="What is this?">
      <h2>What is this?</h2>
      {open.map((x) => (
        <Question key={x.m + x.v} {...x} />
      ))}
      {!open.length && <p class="soft">Nothing unplaced today.</p>}
      {rules.length > 0 && (
        <details class="rules">
          <summary>Your answers · {rules.length}</summary>
          <ul class="stack tight">
            {rules.map((r) => (
              <Answer key={r.m + r.v} r={r} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Confirms() {
  const l = link_.confirms.value;
  if (!l.length) return null;
  return (
    <section class="card" aria-label="Did you do these steps?">
      <h2>Did you do these steps?</h2>
      {l.map((c) => (
        <div class="lp-ask" key={c.key + c.step}>
          <p>
            <b>{c.name}</b>
          </p>
          <small class="soft">{c.evidence}</small>
          <div class="row">
            <Btn kind="main" tight onClick={() => link_.answer(c, true)}>
              Yes
            </Btn>
            <Btn tight onClick={() => link_.answer(c, false)}>
              No
            </Btn>
          </div>
        </div>
      ))}
    </section>
  );
}

function Settings() {
  const v = link_.laptop.value,
    prefs = laptopPrefs(buckets.value.setup),
    quiet = prefs.quiet ?? v?.settings.quiet ?? [],
    nudge = prefs.nudge ?? v?.settings.nudge ?? 3,
    stop = prefs.stop ?? v?.settings.stop ?? 5,
    until = prefs.pauseUntil || 0,
    paused = until > Date.now(),
    at = new Date(until);
  const setQuiet = (i: number, side: 0 | 1, t: string) =>
    t &&
    link_.setLaptop({
      q: quiet.map((q, j) =>
        j === i
          ? q
              .split('-')
              .map((x, k) => (k === side ? t : x))
              .join('-')
          : q,
      ),
    });
  const pad = (t: string) => t.padStart(5, '0');
  return (
    <section class="card" aria-label="Laptop settings">
      <h2>Settings</h2>
      <div class="row">
        <span class="grow">
          <b>Pause</b>
          <br />
          <small class="soft">
            {paused
              ? `Paused until ${clock(at.getHours() * 60 + at.getMinutes())}`
              : 'No messages and no automatic clock'}
          </small>
        </span>
        {paused ? (
          <Btn tight onClick={() => link_.setLaptop({ pu: 0 })}>
            Resume
          </Btn>
        ) : (
          [30, 60].map((m) => (
            <Btn key={m} tight onClick={() => link_.setLaptop({ pu: Date.now() + m * 6e4 })}>
              {long(m)}
            </Btn>
          ))
        )}
      </div>
      <div class="lp-two">
        {(
          [
            ['nu', 'Message after, min', nudge, 1],
            ['st', 'Stop after, min', stop, 2],
          ] as const
        ).map(([k, label, n, min]) => (
          <label class="field" key={k}>
            <span>{label}</span>
            <input
              class="in"
              type="number"
              min={min}
              max={60}
              value={n}
              onChange={(e) => Number(val(e)) >= min && link_.setLaptop({ [k]: Math.round(Number(val(e))) })}
            />
          </label>
        ))}
      </div>
      <div class="stack tight">
        <b>Quiet times</b>
        {quiet.map((q, i) => (
          <div class="lp-quiet" key={i}>
            <input
              class="in"
              type="time"
              aria-label={`Quiet time ${i + 1} from`}
              value={pad(q.split('-')[0])}
              onChange={(e) => setQuiet(i, 0, val(e))}
            />
            <input
              class="in"
              type="time"
              aria-label={`Quiet time ${i + 1} to`}
              value={pad(q.split('-')[1])}
              onChange={(e) => setQuiet(i, 1, val(e))}
            />
            <button
              type="button"
              class="icon"
              aria-label={`Remove quiet time ${i + 1}`}
              onClick={() => link_.setLaptop({ q: quiet.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </div>
        ))}
        <Btn tight onClick={() => link_.setLaptop({ q: [...quiet, '18:00-19:00'] })}>
          Add a quiet time
        </Btn>
      </div>
      {v ? (
        <Folders
          key={JSON.stringify([v.settings.folders, v.settings.repos, v.settings.codeforces, v.settings.leetcode])}
        />
      ) : (
        <p class="soft">Folders, repositories and judge names are changed on the laptop, while it is connected.</p>
      )}
      {link_.paired() && (
        <Btn wide onClick={() => void link_.unpair()}>
          Disconnect
        </Btn>
      )}
    </section>
  );
}
function Folders() {
  const s = link_.laptop.value!.settings,
    [f, setF] = useState(s.folders.join('\n')),
    [r, setR] = useState(s.repos.join('\n')),
    [cf, setCf] = useState(s.codeforces),
    [lc, setLc] = useState(s.leetcode),
    [said, setSaid] = useState(''),
    // offered only for a list the laptop has nothing in
    found = [
      ...(s.folders.length ? [] : (s.found?.folders ?? []).map((p) => ['f', p] as const)),
      ...(s.repos.length ? [] : (s.found?.repos ?? []).map((p) => ['r', p] as const)),
    ],
    [left, setLeft] = useState<string[]>([]),
    handle = knownHandle(mine.value.cf, parts.value.miles);
  const use = () => {
    const add = (kind: 'f' | 'r', had: string) =>
      [...new Set([...lines(had), ...found.filter(([k, p]) => k === kind && !left.includes(k + p)).map((x) => x[1])])].join(
        '\n',
      );
    setF(add('f', f));
    setR(add('r', r));
    setSaid('Added below. Press "Save on the laptop" to keep them.');
  };
  const lines = (t: string) =>
    t
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  return (
    <details class="rules" open={found.length > 0}>
      <summary>Folders, repositories and judges</summary>
      <div class="stack tight">
        {found.length > 0 && (
          <div class="say stack tight" role="group" aria-label="Found on this laptop">
            <b>Found on this laptop</b>
            {found.map(([k, p]) => (
              <label class="lp-found" key={k + p}>
                <input
                  type="checkbox"
                  checked={!left.includes(k + p)}
                  onChange={() => setLeft(left.includes(k + p) ? left.filter((x) => x !== k + p) : [...left, k + p])}
                />
                <span>
                  {p}
                  <small class="soft">{k === 'f' ? 'Folder' : 'Git repository'}</small>
                </span>
              </label>
            ))}
            <Btn tight onClick={use}>
              Use these
            </Btn>
          </div>
        )}
        <label class="field">
          <span>Folders whose saved files count, one a line</span>
          <textarea class="in" value={f} onInput={(e) => setF(val(e))} />
        </label>
        <label class="field">
          <span>Git repositories, one a line</span>
          <textarea class="in" value={r} onInput={(e) => setR(val(e))} />
        </label>
        <div class="lp-two">
          <label class="field">
            <span>Codeforces handle</span>
            <input class="in" value={cf} onInput={(e) => setCf(val(e))} />
          </label>
          <label class="field">
            <span>LeetCode name</span>
            <input class="in" value={lc} onInput={(e) => setLc(val(e))} />
          </label>
        </div>
        {!cf.trim() && handle && (
          <Btn tight onClick={() => setCf(handle)}>
            Use your Codeforces handle: {handle}
          </Btn>
        )}
        <Btn
          onClick={() =>
            void link_.saveFolders({ folders: lines(f), repos: lines(r), codeforces: cf, leetcode: lc }).then(setSaid)
          }
        >
          Save on the laptop
        </Btn>
        {said && <p role="status">{said}</p>}
      </div>
    </details>
  );
}
