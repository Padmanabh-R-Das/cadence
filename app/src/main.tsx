import { effect, signal } from '@preact/signals';
import { sheets } from './ui/kit';
import { render } from 'preact';
import './styles.css';
import { emulator } from './config';
import { bridge, canSignIn, cloud, loadCloud, rememberSignedIn, user, wasSignedIn } from './data/account';
import { fromAI } from './data/changes';
import { watchCompanion } from './data/companion';
import { watchAsks } from './ui/companion';
import { askToKeep } from './data/local';
import { takeOld } from './data/old';
import { keepTime, plan } from './data/plan';
import { clock, prepare } from './data/session';
import { buckets, change, GUEST, hasPlan, lastUser, open, ready, toast, today, uid, world } from './data/store';
import { gap } from './model/dates';
import { extract, readOps, snapshot } from './model/ops';
import { watchAddress } from './ui/address';
import { App } from './ui/app';
import { readLink } from './ui/shared';

async function main() {
  takeOld();
  const who = await lastUser();
  await open(who || GUEST); // the last person's copy opens at once, even without a connection
  // The steps of today's work are written from the question bank, which comes in its own files. Wait a moment for them
  // (kept on the device after the first time), so the steps don't change under the reader's eyes; the opening picture
  // covers this wait. Never longer than 450 ms: without a connection the plain steps are shown and nothing waits.
  if (hasPlan.value)
    await Promise.race([
      prepare(plan.value.days[0]?.rows || []).catch(() => {}),
      new Promise((r) => setTimeout(r, 450)),
    ]);
  render(<App />, document.getElementById('root')!);
  void import('./data/ping').then((m) => m.startPings());
  // The opening picture: a large C sweeps in from the left edge of the screen and a large dot from the right, shrinking to
  // the logo as they meet; the tile grows in behind them and the dot sends out one ring. Then the logo swells a little as it
  // fades over the app, which is already there and takes taps and keys at once. Each part is its own layer in index.html, so
  // the browser moves it even while this start-up work keeps the page busy. Any tap or key ends it; it is gone by about
  // 1.6 s. With
  // motion turned off nothing travels: the tile, the C and the dot appear in place one after another, and the dot glows.
  const wait = document.getElementById('wait');
  if (wait) {
    wait.style.pointerEvents = 'none';
    let done = false;
    const gone = () => {
      if (done) return;
      done = true;
      removeEventListener('pointerdown', gone, true);
      removeEventListener('keydown', gone, true);
      wait.classList.add('out'); // the logo swells a little as it fades into the app
      wait.style.opacity = '0';
      setTimeout(() => wait.remove(), 360);
    };
    addEventListener('pointerdown', gone, true);
    addEventListener('keydown', gone, true);
    setTimeout(gone, Math.max(0, (matchMedia('(prefers-reduced-motion: reduce)').matches ? 700 : 1240) - performance.now()));
  }
  keepTime();
  void readLink();
  watchAddress();
  if (canSignIn && (wasSignedIn() || (who && who !== GUEST))) {
    const load = () => loadCloud().catch(() => {});
    void load();
    addEventListener('online', load); // opened without a connection right after an update: the accounts part comes later
  }
  effect(() => {
    const c = cloud.value;
    if (c) c.boot();
  });
  // if this device remembered an account that has since been signed out elsewhere, go back to a clean start
  effect(() => {
    if (user.value) rememberSignedIn(true);
  });
  let asked = false;
  effect(() => {
    if (hasPlan.value && !asked) {
      asked = true;
      askToKeep();
    }
  });
  agent();
  watchCompanion();
  watchAsks();
  counting();
  // short words about what the cursor rests on: only where there is a cursor
  if (matchMedia('(hover: hover)').matches)
    void import('./ui/tips').then(
      (m) => m.watchCursor(),
      () => {},
    );
  if (import.meta.env.PROD && 'serviceWorker' in navigator && !emulator) newest();
}

/** A new version is shown at once when the page has only just opened, and otherwise as soon as nobody is looking. */
function newest() {
  const sw = navigator.serviceWorker;
  let had = !!sw.controller,
    touched = false,
    asked = Date.now();
  for (const k of ['pointerdown', 'keydown'])
    addEventListener(k, () => (touched = true), { once: true, capture: true });
  const busy = () => !!sheets.value.length || !!(document.activeElement as HTMLInputElement | null)?.value;
  sw.addEventListener('controllerchange', () => {
    if (!had) return void (had = true); // the very first visit
    if (!touched && !busy() && performance.now() < 20000) return location.reload();
    addEventListener('visibilitychange', () => document.hidden && !busy() && location.reload());
    // say so, so nobody wonders why nothing changed
    toast.value = {
      text: 'A new version of Cadence is ready.',
      act: { label: 'Show it', run: () => location.reload() },
      at: Date.now(),
    };
  });
  sw.register('sw.js', { updateViaCache: 'none' })
    .then((r) =>
      // an app that stays open asks again when it is looked at, at most every five minutes
      addEventListener('visibilitychange', () => {
        if (document.hidden || Date.now() - asked < 3e5) return;
        asked = Date.now();
        r.update().catch(() => {});
      }),
    )
    .catch(() => {});
}

/** What came of the last messages, kept with the agent's copy of the plan so that it can check what was refused. */
const receipts = signal<{ at: string; ok: string[]; bad: string[] }[]>(savedReceipts());
function savedReceipts(): { at: string; ok: string[]; bad: string[] }[] {
  try {
    return JSON.parse(localStorage.getItem('cadence-receipts') || '[]');
  } catch {
    return [];
  }
}
function receipt(r: ReturnType<typeof readOps>) {
  const short = (l: string[]) => l.slice(0, 12).map((x) => x.slice(0, 120));
  receipts.value = [{ at: new Date().toISOString().slice(0, 16), ok: short(r.ok.map((x) => x.say)), bad: short(r.bad) }, ...receipts.value].slice(0, 5);
  try {
    localStorage.setItem('cadence-receipts', JSON.stringify(receipts.value));
  } catch {
    /* fine */
  }
}

/** Keeps a connected AI agent's copy fresh, and applies what it asked for. */
function agent() {
  let t = 0;
  effect(() => {
    const c = cloud.value,
      u = user.value,
      b = world.value;
    if (!c || !u || uid.value !== u.uid) return;
    void b;
    void c.loadBridge();
  });
  effect(() => {
    const c = cloud.value,
      k = bridge.value?.key;
    // not before the plan is here: a message is taken out of the inbox as it is read
    if (!c || !k || !ready.value) return;
    c.watchInbox((ops) => {
      const r = readOps(extract(ops) || []);
      receipt(r);
      if (r.ok.length + r.lost.length)
        fromAI(
          r.ok,
          r.ok.length === 1
            ? `Your AI: ${r.ok[0].say}`
            : r.ok.length
              ? 'Changed by your AI'
              : 'Your AI reported finished work',
          r.lost,
        );
    });
  });
  effect(() => {
    const c = cloud.value,
      b = bridge.value;
    if (!c || !b || !ready.value) return;
    const s = JSON.stringify(snapshot(world.value, plan.value, { last_changes: receipts.value }));
    clearTimeout(t);
    t = window.setTimeout(() => void c.refreshSnapshot(s), 6000);
  });
}

/** In the first eight weeks: on how many days of each week Cadence was opened, under a random number that is never linked to the account. */
function counting() {
  effect(() => {
    const c = cloud.value,
      d = today.value,
      w = world.value;
    if (!c || !user.value || !hasPlan.value || w.me.count === 0) return;
    const week = Math.floor(gap(w.me.made, d) / 7);
    if (week < 0 || week > 7) return;
    try {
      const x = JSON.parse(localStorage.getItem('cadence-count') || 'null') as {
        id: string;
        days: Record<string, number>;
        last: string;
        back: boolean;
      } | null;
      if (x?.last === d) return;
      const k = `w${week + 1}`,
        days = { ...(x?.days || {}), [k]: ((x?.days || {})[k] || 0) + 1 };
      const id =
          x?.id ||
          Array.from(
            crypto.getRandomValues(new Uint8Array(22)),
            (n) => '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36],
          ).join(''),
        back = x?.back || (!!x && gap(x.last, d) > 1);
      localStorage.setItem('cadence-count', JSON.stringify({ id, days, last: d, back }));
      void c.pulse({ id, made: w.me.made, from: w.me.src === 'share' ? 'share' : 'direct', days, back });
    } catch {
      /* it doesn't matter */
    }
  });
}
void main();
if (emulator || import.meta.env.DEV)
  Object.assign(globalThis, { __cad: { loadCloud, world, plan, uid, change, buckets, clock } });
