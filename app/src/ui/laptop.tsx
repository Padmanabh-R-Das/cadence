// The Laptop view: what the companion sees now, the day and the week it measured, what it asks, and its settings. The
// day and the week come from the Log, so a phone shows them too; "now" and the folders are asked of the laptop itself.
import { useEffect, useState } from 'preact/hooks';
import repoVersion from '../../../companion/VERSION?raw';
import * as link_ from '../data/companion';
import { plan } from '../data/plan';
import { buckets, logOf, tick, today, world } from '../data/store';
import { laptopPrefs, newer, stretches, unknownOf, type LaptopRule } from '../model/companion';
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

const AS: [LaptopRule['as'], string][] = [
  ['study', 'Study'],
  ['task', 'A task'],
  ['fun', 'Fun'],
  ['tools', 'Tools'],
  ['private', 'Private'],
  ['ignore', 'Ignore'],
];
function Question({ m, v, min }: { m: 'site' | 'app'; v: string; min: number }) {
  const [more, setMore] = useState<'' | 'study' | 'task'>(''),
    subjects = world.value.subs.filter((s) => !s.off).map((s) => s.n),
    tasks = [
      ...new Set([
        ...(plan.value.days[0]?.rows || []).filter((r) => r.type === 'session' && !r.done).map((r) => r.n),
        ...world.value.tasks.filter((t) => !t.d).map((t) => t.n),
      ]),
    ].slice(0, 12),
    list = more === 'study' ? subjects : tasks;
  const pick = (as: LaptopRule['as']) => {
    if ((as === 'study' && subjects.length) || as === 'task')
      return setMore(more === as ? '' : (as as 'study' | 'task'));
    link_.teach({ m, v, as });
  };
  return (
    <div class="lp-ask">
      <p>
        <b>{m === 'app' ? v.replace(/\.exe$/, '') : v}</b>
        <span class="soft">{long(min)}</span>
      </p>
      <Chips label={`What is ${v}?`} options={AS} value={more || null} onPick={pick} />
      {more && (
        <Chips
          label={more === 'study' ? 'For which subject' : 'For which task'}
          value={null}
          options={list.map((n): [string, string] => [n, n])}
          onPick={(n) => link_.teach({ m, v, as: more, ...(more === 'study' ? { subject: n } : { task: n }) })}
        />
      )}
      {more === 'task' && !tasks.length && <p class="soft">No open task to choose.</p>}
    </div>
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
              <li key={r.m + r.v} class="row apart keep">
                <span class="grow">
                  <b>{r.v}</b> <small class="soft">{r.subject || r.task || AS.find(([k]) => k === r.as)?.[1]}</small>
                </span>
                <Btn tight kind="bare" onClick={() => link_.unteach(r)}>
                  Remove
                </Btn>
              </li>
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
    [said, setSaid] = useState('');
  const lines = (t: string) =>
    t
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean);
  return (
    <details class="rules">
      <summary>Folders, repositories and judges</summary>
      <div class="stack tight">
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
