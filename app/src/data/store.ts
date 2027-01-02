// The one place that holds the student's data while the app is open.
// A change is applied to the screen at once, saved on the device, and queued for the cloud if someone is signed in.

import { computed, signal } from '@preact/signals';
import { recovered } from '../model/parts/answers';
import { dayOf } from '../model/dates';
import type {
  Busy,
  Buckets,
  Cant,
  Change,
  Dated,
  Day,
  Did,
  Item,
  Me,
  Problem,
  Subject,
  Task,
  Topic,
  World,
} from '../model/types';
import { list, read, remove, write } from './local';
import { apply, inverse, overlay, type Pending } from './merge';

export const GUEST = 'guest';
export const uid = signal<string>(GUEST);
export const buckets = signal<Buckets>({});
export const ready = signal(false);
export interface Step {
  id: string;
  label: string;
  at: number;
  back: Change[];
  undone?: boolean;
  /** lists as this step left them */ lists?: Change[];
}
export const history = signal<Step[]>([]);
/** what the small message at the bottom says, and the step it can undo */
export const toast = signal<{
  text: string;
  step?: string;
  act?: { label: string; run: () => void };
  at: number;
} | null>(null);

const tab = Math.random().toString(36).slice(2, 10);
let pending: Pending[] = [],
  seq = Date.now();
export const waiting = () => pending;
let onChange: (() => void) | null = null;
export const whenChanged = (f: (() => void) | null) => {
  onChange = f;
};

/** Told about every change made on this device, also in its other tabs. What arrives from elsewhere isn't told. */
export const heard = new Set<(changes: Change[], at: number) => void>();

export const newId = (p = '') =>
  p + Array.from(crypto.getRandomValues(new Uint8Array(9)), (n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');

// ── saving on the device ─────────────────────────────────────────────────
let dirty = new Set<string>(),
  timer = 0;
const K = (rest: string) => `${uid.value}:${rest}`;
/** Changes that the device's store hasn't confirmed yet. It is too slow for a page that is closing, localStorage isn't. */
interface Fresh {
  changes: Change[];
  at: number;
  wait: Pending[];
}
let fresh: Fresh[] = [];
const LAST = 'cadence-last:';
const jot = (list: Fresh[]) => {
  try {
    if (list.length) localStorage.setItem(LAST + tab, JSON.stringify({ who: uid.value, list }));
    else localStorage.removeItem(LAST + tab);
  } catch {
    /* full or refused: the store itself is still written */
  }
};
/** The last seconds of a page that was closed: whatever the store missed is put back, and nothing newer is overwritten. */
function rescue(who: string) {
  try {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith(LAST))) {
      const x = JSON.parse(localStorage.getItem(key) || '{}') as { who?: string; list?: Fresh[] };
      if (x.who !== who) continue;
      for (const { changes, at, wait } of x.list || []) {
        const missed = changes.filter((c) => (buckets.value[c.b]?.[c.id]?.u || 0) < at);
        buckets.value = apply(buckets.value, missed, at);
        for (const c of missed) dirty.add(c.b);
        pending.push(...wait.filter((w) => !pending.some((p) => p.seq === w.seq)));
        fresh.push({ changes, at, wait });
      }
      localStorage.removeItem(key);
    }
  } catch {
    /* not offered, or unreadable */
  }
  jot(fresh);
}
export async function flush() {
  clearTimeout(timer);
  timer = 0;
  const which = [...dirty],
    these = fresh;
  dirty = new Set();
  const jobs = which.map((b) => write(K('b:' + b), buckets.value[b] || {}));
  if (uid.value !== GUEST) jobs.push(write(K('pend:' + tab), pending));
  jobs.push(write(K('hist'), history.value.slice(0, 60)));
  await Promise.all(jobs);
  const had = fresh.length;
  fresh = fresh.filter((x) => !these.includes(x));
  if (had && !fresh.length) jot(fresh);
}
const later = () => {
  if (!timer) timer = window.setTimeout(flush, 60);
};
const closing = () => {
  if (fresh.length) jot(fresh);
  void flush();
};
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') closing();
});
addEventListener('pagehide', closing);

// ── other tabs of the same app ───────────────────────────────────────────
const wire = 'BroadcastChannel' in globalThis ? new BroadcastChannel('cadence') : null;
wire?.addEventListener('message', (e) => {
  const m = e.data as { uid: string; changes?: Change[]; at: number; who?: boolean };
  if (m.who) {
    location.reload();
    return;
  }
  if (m.uid === uid.value && m.changes) {
    buckets.value = apply(buckets.value, m.changes, m.at);
    for (const f of heard) f(m.changes, m.at);
  }
});
/** Tells other tabs that the account changed. */
export const announce = () => wire?.postMessage({ who: true, uid: uid.value, at: Date.now() });

// ── changing things ──────────────────────────────────────────────────────
/** Applies changes everywhere. With a label the student can undo them. */
/** Puts everything this device holds of one bucket back in the queue. */
export function sendAll(b: string) {
  const at = Date.now();
  for (const x of Object.values(buckets.value[b] || {})) {
    const { id, u: _u, ...f } = x;
    void _u;
    pending.push({ b, id, f, seq: ++seq, at, was: {} });
  }
  later();
}
export function change(changes: Change[], label = '', say = !!label): string {
  if (!changes.length) return '';
  // doing something again after Undo: the item is still marked as deleted, so clear the mark
  changes = changes.map((c) =>
    c.f.k && !('del' in c.f) && buckets.value[c.b]?.[c.id]?.del ? { ...c, f: { ...c.f, del: null } } : c,
  );
  const at = Date.now(),
    before = buckets.value,
    back = inverse(before, changes);
  buckets.value = apply(before, changes, at);
  for (const c of changes) dirty.add(c.b);
  for (const f of heard) f(changes, at);
  const wait: Pending[] =
    uid.value === GUEST
      ? []
      : changes.map((c) => ({
          ...c,
          f: { ...c.f },
          seq: ++seq,
          at,
          was: Object.fromEntries(Object.keys(c.f).map((k) => [k, before[c.b]?.[c.id]?.[k] ?? null])),
        }));
  pending.push(...wait);
  fresh.push({ changes, at, wait });
  let id = '';
  if (label) {
    id = newId('h');
    const lists = changes.flatMap((c) => {
      const f = Object.fromEntries(Object.entries(c.f).filter(([, v]) => Array.isArray(v) && typeof v[0] === 'string'));
      return Object.keys(f).length ? [{ ...c, f }] : [];
    });
    history.value = [{ id, label, at, back, ...(lists.length ? { lists } : {}) }, ...history.value].slice(0, 60);
  }
  if (say) toast.value = { text: label, step: id, at };
  later();
  wire?.postMessage({ uid: uid.value, changes, at });
  onChange?.();
  return id;
}
export function undo(id: string) {
  const s = history.value.find((x) => x.id === id);
  if (!s || s.undone) return;
  history.value = history.value.map((x) => (x.id === id ? { ...x, undone: true } : x));
  // a list may have grown since: take out only what this step added, and put back only what it removed
  const back = s.back.map((c) => {
    const l = s.lists?.find((x) => x.b === c.b && x.id === c.id);
    if (!l || c.f.del) return c;
    const f = { ...c.f };
    for (const [k, v] of Object.entries(l.f)) {
      const set = v as string[],
        was = (c.f[k] || []) as string[],
        now = (buckets.value[c.b]?.[c.id]?.[k] || []) as string[];
      f[k] = [
        ...now.filter((x) => !set.includes(x) || was.includes(x)),
        ...was.filter((x) => !set.includes(x) && !now.includes(x)),
      ];
    }
    return { ...c, f };
  });
  change(back);
  toast.value = { text: 'Undone', at: Date.now() };
}
/** Cloud data arrived for one bucket. */
export function receive(b: string, items: Record<string, Item>) {
  buckets.value = {
    ...buckets.value,
    [b]: overlay(
      items,
      pending.filter((p) => p.b === b),
    ),
  };
  dirty.add(b);
  later();
}
export function sent(seqs: Set<number>) {
  pending = pending.filter((p) => !seqs.has(p.seq));
  later();
}

// ── opening the data of one person ───────────────────────────────────────
export async function open(who: string) {
  if (ready.value) await flush();
  uid.value = who;
  pending = [];
  dirty = new Set();
  fresh = [];
  const all = await list(who + ':'),
    b: Buckets = {};
  for (const [k, v] of all) if (k.startsWith(who + ':b:')) b[k.slice(who.length + 3)] = v as Record<string, Item>;
  buckets.value = b;
  history.value = (await read<Step[]>(K('hist'))) || [];
  // changes that a closed tab never managed to send
  const held = new Set<string>();
  try {
    for (const l of (await navigator.locks.query()).held || []) held.add(l.name || '');
  } catch {
    /* not offered */
  }
  for (const [k, v] of all)
    if (k.startsWith(who + ':pend:')) {
      const t = k.slice(who.length + 6);
      if (t !== tab && !held.has('cad-' + t)) {
        pending.push(...(v as Pending[]));
        await remove(k);
      }
    }
  rescue(who);
  pending.sort((x, y) => x.at - y.at || x.seq - y.seq);
  await write('who', who);
  if (pending.length || dirty.size) later();
  ready.value = true;
}
try {
  void navigator.locks?.request('cad-' + tab, () => new Promise(() => {}));
} catch {
  /* not offered */
}

/** What was made on this device without an account, read from the device itself: another tab may hold a newer copy than this one. */
export async function guestCopy(): Promise<Buckets> {
  if (uid.value === GUEST) await flush();
  const b: Buckets = {};
  for (const [k, v] of await list(GUEST + ':b:')) b[k.slice(GUEST.length + 3)] = v as Record<string, Item>;
  return b;
}
/** Empties the plan made without an account, on the screen and on the device. */
export async function clearGuest() {
  clearTimeout(timer);
  timer = 0;
  dirty = new Set();
  fresh = [];
  buckets.value = {};
  history.value = [];
  await forget(GUEST);
  await open(GUEST);
}
/** Removes everything this device holds for one person. */
export async function forget(who: string) {
  fresh = [];
  try {
    for (const k of Object.keys(localStorage))
      if (k.startsWith(LAST) && (JSON.parse(localStorage.getItem(k) || '{}') as { who?: string }).who === who)
        localStorage.removeItem(k);
  } catch {
    /* not offered */
  }
  for (const [k] of await list(who + ':')) await remove(k);
}

export const lastUser = () => read<string>('who');

// ── the same data, sorted for the planner and the screens ────────────────
const live = (b: Record<string, Item> | undefined) => Object.values(b || {}).filter((x) => !x.del && x.k);
export const DEFAULT_ME: Me = {
  id: 'me',
  k: 'me',
  name: '',
  branch: '',
  sem: 1,
  cap: 120,
  capOff: 180,
  len: 45,
  win: ['19:00-22:00'],
  winOff: ['10:00-13:00', '19:00-22:00'],
  offDays: [0, 6],
  flip: '03:00',
  practice: 'a2z',
  theme: 'system',
  made: '',
  focus: 4,
};

function toWorld(b: Buckets): World {
  const setup = live(b.setup),
    study = live(b.study),
    logs = Object.keys(b)
      .filter((k) => k.startsWith('log-'))
      .flatMap((k) => live(b[k]));
  const by = <T extends Item>(l: Item[], k: string) =>
    l.filter((x) => x.k === k && (k === 'me' || x.n !== undefined || ['day', 'did', 'cant'].includes(k))) as T[];
  const order = (x: Item, y: Item) => ((x.o as number) || 0) - ((y.o as number) || 0) || x.id.localeCompare(y.id);
  const me = { ...DEFAULT_ME, ...(setup.find((x) => x.k === 'me') as Me | undefined) };
  return {
    me,
    busy: by<Busy>(setup, 'busy').sort((x, y) => x.a.localeCompare(y.a)),
    goals: by<Item>(setup, 'goal').sort(order),
    subs: by<Subject>(study, 'sub').sort(order),
    tops: by<Topic>(study, 'top').sort(order),
    tasks: by<Task>(live(b.tasks), 'task').sort(
      (x, y) => (x.due || '9').localeCompare(y.due || '9') || x.id.localeCompare(y.id),
    ),
    dated: (live(b.events) as Dated[])
      .filter((x) => x.d && x.n)
      .sort((x, y) => (x.d + (x.a || '')).localeCompare(y.d + (y.a || ''))),
    probs: new Map(
      [...(live(b.practice) as Problem[]), ...recovered(by<Did>(logs, 'did'), b.practice)].map((x) => [x.id, x]),
    ),
    days: new Map(by<Day>(logs, 'day').map((x) => [x.d, x])),
    did: by<Did>(logs, 'did').sort((x, y) => (x.u || 0) - (y.u || 0)),
    cant: by<Cant>(logs, 'cant'),
  };
}
export const world = computed(() => toWorld(buckets.value));
export const hasPlan = computed(() => !!world.value.me.made);

/** The clock, as a signal, so that the plan follows the time of day. */
export const tick = signal(Date.now());
setInterval(() => {
  if (document.visibilityState === 'visible') tick.value = Date.now();
}, 15000);
addEventListener('visibilitychange', () => {
  tick.value = Date.now();
});
export const today = computed(() => dayOf(new Date(tick.value), world.value.me.flip));
export const logOf = (d: string) => 'log-' + d.slice(0, 7);
