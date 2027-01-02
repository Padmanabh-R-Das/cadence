// The link to the companion on the student's own laptop (companion/ in the repository). It is off until the student turns
// it on, so nobody else's browser ever reaches for this computer. Only one open tab talks to it. Absent, nothing happens.

import { effect, signal } from '@preact/signals';
import {
  keptMinutes,
  laptopPrefs,
  ruleId,
  screenChange,
  talks,
  wirePlan,
  type Bubble,
  type Command,
  type LaptopRule,
  type ScreenDay,
  type WirePlan,
} from '../model/companion';
import { solved } from './actions';
import { plan } from './plan';
import { clock, edit, end, more, pause, start, view } from './session';
import { buckets, change, hasPlan, logOf, ready, toast, today, world } from './store';

const HOME = 'http://127.0.0.1:47616',
  TOKEN = 'cadence-companion',
  AT = 'cadence-companion-at';
const local = (k: string) => {
  try {
    return localStorage.getItem(k) || '';
  } catch {
    return '';
  }
};
/** A test may use another port, never another computer. */
export const base = () => (/^http:\/\/127\.0\.0\.1:\d+$/.test(local(AT)) ? local(AT) : HOME);

export type Link = 'off' | 'looking' | 'connected' | 'absent';
export const link = signal<Link>(local(TOKEN) ? 'looking' : 'off');
export const lastSync = signal(0);
export const pairing = signal<{ code: string; say: string } | null>(null);
/** Steps the laptop isn't sure of: one tap answers. */
export const confirms = signal<Extract<Command, { type: 'confirm' }>[]>([]);
/** The companion's version, as it last said. A companion from before it said so is 1.0.0. */
export const version = signal('');
/** What the laptop sees right now, and its own settings. Asked only while the Laptop view is open. */
export interface LaptopView {
  v: string;
  now: { kind?: string; what?: string; where?: string; match?: string; planned?: string; min?: number };
  day: ScreenDay;
  extension: boolean;
  paused: number;
  settings: {
    folders: string[];
    repos: string[];
    codeforces: string;
    leetcode: string;
    quiet: string[];
    nudge: number;
    stop: number;
    /** code on this laptop, offered while a list above is empty (companion 1.1.1) */
    found?: { folders: string[]; repos: string[] };
  };
}
export const laptop = signal<LaptopView | null>(null);
export const paired = () => !!local(TOKEN);

const ask = async (path: string, body?: unknown, ms = 8000) => {
  const stop = new AbortController(),
    t = setTimeout(() => stop.abort(), ms),
    token = local(TOKEN);
  try {
    return await fetch(base() + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: stop.signal,
      cache: 'no-store',
    });
  } finally {
    clearTimeout(t);
  }
};

const todayRows = () => (plan.value.days[0]?.d === today.value ? plan.value.days[0].rows : []);
const current = (): WirePlan => {
  const c = clock.value;
  return wirePlan(
    world.value,
    today.value,
    todayRows(),
    (r) => view(r).steps,
    c && { key: c.key, since: c.since, planned: c.planned },
    plan.value.locks,
    laptopPrefs(buckets.value.setup),
    plan.value.days[1]?.rows.find((r) => r.type === 'session')?.n,
  );
};
const inPanel = () => typeof location === 'object' && location.hash === '#companion';
const row = (key: string) => todayRows().find((r) => r.key === key && r.type === 'session' && !r.done);

/** Does one thing the laptop asks for. Anything that no longer fits what is on the screen is left alone. */
export function obey(c: Command) {
  if (c.type === 'start') {
    const r = row(c.key);
    if (!r || clock.value) return;
    start(r);
    // in the companion's panel the conversation says it, and Stop is right there
    if (!inPanel())
      toast.value = { text: `Your laptop started: ${r.n}`, act: { label: 'Stop', run: () => pause(0) }, at: Date.now() };
  } else if (c.type === 'stop') {
    const now = clock.value;
    if (!now || now.key !== c.key || now.since !== c.since) return;
    const m = keptMinutes(now.since, c.until, now.ran),
      step = pause(m),
      why = c.why === 'asked' ? 'Stopped, as you asked' : 'Stopped by your laptop: you were away';
    if (!(c.why === 'asked' && inPanel())) toast.value = { text: `${why}. ${m} min kept`, step, at: Date.now() };
  } else if (c.type === 'step') {
    const r = row(c.key),
      s = r && view(r).steps.find((x) => x.id === c.step && x.n === c.name);
    if (!r || !s || s.st >= (c.word ? 1 : 2)) return;
    edit(r, { do: 'mark', id: s.id, st: c.word ? 1 : 2 });
  } else if (c.type === 'end') {
    const now = clock.value,
      r = row(c.key);
    if (!now || now.key !== c.key || now.since !== c.since) return;
    if (c.how === 'more') more(10);
    else if (c.how === 'stop' || !r) pause();
    else end(r, { word: null, whole: r.kind === 'task' });
  } else if (c.type === 'pause') {
    if ((laptopPrefs(buckets.value.setup).pauseUntil || 0) !== c.until) setLaptop({ pu: c.until });
  } else if (c.type === 'teach') {
    teach(c.rule);
  } else if (c.type === 'answered') {
    confirms.value = confirms.value.filter((x) => x.key !== c.key || x.step !== c.step);
  } else if (c.type === 'confirm') {
    if (!confirms.value.some((x) => x.key === c.key && x.step === c.step)) confirms.value = [...confirms.value, c];
  } else if (c.type === 'solved') {
    if (!/^[a-z]{2,5}-[\w-]+$/i.test(c.problem) || world.value.probs.get(c.problem)?.d === today.value) return;
    change([solved(c.problem, c.title, null, c.alone ? 'alone' : 'help')], `Solved: ${c.title}`);
  } else if (c.type === 'screen') {
    const d = c.day?.date,
      had = d ? buckets.value[logOf(d)]?.[`scr-${d}`] : undefined,
      x = screenChange(c.day, had);
    if (x) change([x]);
  }
}
export function answer(c: Extract<Command, { type: 'confirm' }>, yes: boolean) {
  confirms.value = confirms.value.filter((x) => x !== c);
  if (yes) obey({ id: c.id, type: 'step', key: c.key, step: c.step, name: c.name });
  // the same question in the companion's panel is answered with it
  if (talks(version.value)) void say({ reply: { id: `step-${c.key}-${c.step}`, choice: yes ? 'yes' : 'no' } });
}

/** The conversation with the companion (1.2.0 and later), as its laptop keeps it. */
export const bubbles = signal<Bubble[]>([]);
export const coachThere = signal(false);
export const laptopPause = signal(0);
/** Reads the messages, or says something first: a typed line, a chip, a button's name, a question for the coach. */
export async function say(
  body?: { say: string } | { did: string } | { ask: string } | { open: true } | { reply: { id: string; choice: string } },
): Promise<{ ok: boolean; url: string } | null> {
  if (!local(TOKEN)) return null;
  try {
    const r = await ask('/cadence/talk', body);
    if (r.status === 401) forget();
    if (r.status === 404 && !body) await look(); // an older companion: learn its version
    if (!r.ok) return null;
    const j = (await r.json()) as {
      v: string;
      ok: boolean;
      url: string;
      ai: boolean;
      paused: number;
      bubbles: Bubble[];
    };
    version.value = j.v;
    bubbles.value = j.bubbles;
    coachThere.value = j.ai;
    laptopPause.value = j.paused;
    return j;
  } catch {
    return null;
  }
}

let running = false,
  sent = '',
  first = true;
/** Only one tab talks to the laptop. It tells the other tabs how the link stands, so none of them waits on "looking". */
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('cadence-companion') : null;
const tell = () => tabs?.postMessage({ link: link.value, at: lastSync.value, v: version.value });
tabs?.addEventListener('message', (e: MessageEvent) => {
  const m = e.data as { link?: Link; at?: number; v?: string; ask?: 1 };
  if (m.ask) return running && tell();
  if (!running && m.link) {
    link.value = m.link;
    if (m.v) version.value = m.v;
    if (m.at) lastSync.value = m.at;
  }
});
const done: string[] = [];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The pause after a failure ends early when the computer wakes, the network returns or the page is looked at. */
let wake = () => {};
const pauseFor = (ms: number) =>
  new Promise<void>((r) => {
    wake = r;
    setTimeout(r, ms);
  });
if (typeof addEventListener === 'function')
  for (const k of ['online', 'focus', 'visibilitychange']) addEventListener(k, () => wake());

/** Asks the companion, which holds the question until it has something to say. Nothing here depends on a quick timer,
 *  which a tab in the background would not get. */
async function talk() {
  let pause_ = 5000;
  while (local(TOKEN)) {
    try {
      const p = current();
      sent = JSON.stringify(p);
      const r = await ask('/cadence/sync', { plan: p, done: done.splice(0), wait: first ? 0 : 25 }, 40000);
      first = false;
      if (r.status === 401) {
        forget();
        break;
      }
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { commands?: Command[]; v?: string };
      version.value = j.v || '1.0.0';
      link.value = 'connected';
      lastSync.value = Date.now();
      tell();
      pause_ = 5000;
      for (const c of j.commands || []) {
        try {
          obey(c);
        } finally {
          done.push(c.id);
        }
      }
      await wait(250);
    } catch {
      link.value = 'absent';
      tell();
      await pauseFor(pause_);
      pause_ = Math.min(60000, pause_ * 2);
    }
  }
  running = false;
}
let queued = false;
function run() {
  if (running || queued || !local(TOKEN)) return;
  if (navigator.locks) {
    queued = true;
    // another tab may hold the link: ask it how things stand, and take over when it closes
    tabs?.postMessage({ ask: 1 });
    void navigator.locks.request('cadence-companion', () => {
      queued = false;
      running = true;
      first = true;
      return talk();
    });
  } else {
    running = true;
    void talk();
  }
}
/** Called once at the start. */
export function watchCompanion() {
  let t = 0;
  effect(() => {
    if (!ready.value || !hasPlan.value) return;
    run();
    // a change of the plan goes out at once, beside the question that is waiting
    const s = JSON.stringify(current());
    clearTimeout(t);
    t = window.setTimeout(() => {
      if (link.value !== 'connected' || s === sent) return;
      sent = s;
      void ask('/cadence/plan', { plan: JSON.parse(s) }).catch(() => {});
    }, 800);
  });
}
/** The Laptop view's question. Nothing is kept of the "now", only the day's totals go into the Log as always. */
export async function look() {
  if (!local(TOKEN)) return;
  try {
    const r = await ask('/cadence/view', {});
    if (r.status === 401) return forget();
    if (!r.ok) return;
    const x = (await r.json()) as LaptopView;
    laptop.value = x;
    version.value = x.v;
    obey({ id: 'view', type: 'screen', day: x.day });
  } catch {
    laptop.value = null;
  }
}
/** Folders, repositories and judge names live on the laptop itself: their paths don't go into the plan. */
export async function saveFolders(x: { folders: string[]; repos: string[]; codeforces: string; leetcode: string }) {
  try {
    const r = await ask('/cadence/settings', x);
    if (!r.ok) return 'The laptop did not take it. Is the companion the newest version?';
    const j = (await r.json()) as { missing: string[] };
    await look();
    return j.missing.length ? `Not found on the laptop: ${j.missing.join(', ')}` : 'Saved on the laptop.';
  } catch {
    return 'The laptop is not answering.';
  }
}
/** "What is this?": one answer, kept in the plan so that it reaches the laptop from any device, with Undo. */
export function teach(r: LaptopRule) {
  change(
    [
      {
        b: 'setup',
        id: ruleId(r.m, r.v),
        f: { k: 'lrule', m: r.m, v: r.v, as: r.as, subject: r.subject || null, task: r.task || null },
      },
    ],
    `Learned: ${r.v} is ${r.subject || r.task || r.as}`,
  );
}
export const unteach = (r: LaptopRule) =>
  change([{ b: 'setup', id: ruleId(r.m, r.v), f: { del: 1 } }], `Forgotten: ${r.v}`);
export const setLaptop = (f: { q?: string[]; nu?: number; st?: number; pu?: number }) =>
  change([{ b: 'setup', id: 'lset', f: { k: 'lset', ...f } }]);

export function forget() {
  try {
    localStorage.removeItem(TOKEN);
  } catch {
    /* fine */
  }
  link.value = 'off';
  laptop.value = null;
  confirms.value = [];
  bubbles.value = [];
}
/** Pairs with the companion: a code is shown here and on the laptop, and the student says yes there. */
export async function pair() {
  link.value = 'looking';
  pairing.value = { code: '', say: 'Looking for the companion on this computer…' };
  const fail = (say: string) => {
    pairing.value = { code: '', say };
    link.value = local(TOKEN) ? 'absent' : 'off';
    return false;
  };
  try {
    const r = await ask('/cadence/pair/start', {});
    if (r.status === 429) return fail('The laptop is already asking. Answer there, or wait a minute and try again.');
    if (!r.ok) return fail('The companion answered, but refused. Is it the newest version?');
    const { id, code } = (await r.json()) as { id: string; code: string };
    pairing.value = { code, say: 'Your laptop asks the same. If it shows this code, answer Yes there.' };
    for (let i = 0; i < 80; i++) {
      await wait(1500);
      const s = (await (await ask(`/cadence/pair/status?id=${encodeURIComponent(id)}`)).json()) as {
        state: string;
        token?: string;
      };
      if (s.state === 'ok' && s.token) {
        localStorage.setItem(TOKEN, s.token);
        pairing.value = null;
        link.value = 'connected';
        run();
        return true;
      }
      if (s.state !== 'waiting') return fail('Not paired: the answer on the laptop was No, or it came too late.');
    }
    return fail('Not paired: nobody answered on the laptop.');
  } catch {
    return fail(
      'Not found. Start the companion on this computer, and allow Cadence if your browser asks about your local network.',
    );
  }
}
export async function unpair() {
  await ask('/cadence/unpair', {}).catch(() => {});
  forget();
}
