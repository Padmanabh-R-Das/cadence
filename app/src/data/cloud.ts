// Accounts and sync. Loaded only when someone signs in, so that the app itself stays small and fast.
//
// How sync works: the device always holds its own copy (store.ts). Changes wait in a queue. When the cloud's version of a
// bucket has arrived once, the queue is sent as "set these fields of these items", so two devices never overwrite each other's work.

import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  deleteUser,
  getAdditionalUserInfo,
  GithubAuthProvider,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut as fbSignOut,
  type AuthCredential,
  type AuthError,
  type User,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getDocsFromServer,
  getDocFromServer,
  getDoc,
  collection,
  initializeFirestore,
  onSnapshot,
  runTransaction,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import { emulator, firebaseConfig, SCHEMA } from '../config';
import { addDays, dayOf } from '../model/dates';
import type { Buckets, Item } from '../model/types';
import { bridge, checked, lockOn, rememberSignedIn, state, user } from './account';
import { read, remove, write } from './local';
import { joinGuest, keepable } from './merge';
import { isSealed, keepKey, keyFrom, LOCK_ID, lockItem, newCode, newSalt, openAll, opens, same, seal, sealAll, takeKey, type LockItem } from './lock';
import { create, derive, drop, linkOf, opened, refresh, retire, type Io } from './bridge';
import * as store from './store';
import { forget } from './store';

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
if (emulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8180);
}

const show = (u: User | null) => {
  user.value = u && {
    uid: u.uid,
    name: u.displayName || '',
    email: u.email || u.providerData[0]?.email || '',
    photo: u.photoURL || '',
    ways: u.providerData.map((p) => p.providerId),
  };
};

// Google and GitHub only: both have already checked that the email belongs to the person.
// With a password, someone could open an account under a friend's address and wait for the friend's plan to arrive in it.

// ── signing in ───────────────────────────────────────────────────────────
export type Way = 'google' | 'github';
const provider = (w: Way) => {
  if (w === 'google') {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    return p;
  }
  return new GithubAuthProvider();
};
let held: { cred: AuthCredential; email: string; way: Way } | null = null;

export class SignInError extends Error {
  constructor(
    message: string,
    public code = '',
    public quiet = false,
  ) {
    super(message);
  }
}
function explain(e: unknown, way?: Way): SignInError {
  const x = e as AuthError,
    code = x.code || '';
  if (code === 'auth/account-exists-with-different-credential') {
    const cred =
      way === 'github' ? GithubAuthProvider.credentialFromError(x) : GoogleAuthProvider.credentialFromError(x);
    if (cred && way) held = { cred, email: String(x.customData?.email || '').toLowerCase(), way };
    return new SignInError(
      `You already have a Cadence account with ${x.customData?.email || 'this email'}. Sign in the way you did before, and ${way === 'github' ? 'GitHub' : 'Google'} will be added to it.`,
      code,
    );
  }
  const say: Record<string, string> = {
    'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this site, then tap again.',
    'auth/operation-not-supported-in-this-environment':
      "This in-app browser can't open a sign-in window. Open Cadence in Chrome or Safari.",
    'auth/network-request-failed': 'No connection. Your plan is safe on this device. Try again when you are online.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes.',
    'auth/operation-not-allowed': "This way of signing in isn't switched on yet. Try another one.",
    'auth/user-disabled': 'This account has been switched off.',
    'auth/requires-recent-login': 'Sign in again first, then repeat this.',
    'auth/unauthorized-domain': "Sign-in isn't allowed from this address yet.",
    'auth/credential-already-in-use': 'That login already belongs to another Cadence account.',
  };
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/user-cancelled')
    return new SignInError('Sign-in was closed.', code, true);
  return new SignInError(say[code] || `Sign-in didn't work (${code || 'unknown reason'}). Try again.`, code);
}
/** After signing in the old way, attach the login that was waiting. */
async function attachHeld(u: User) {
  if (!held) return '';
  const h = held;
  held = null;
  if (h.email && u.email && h.email !== u.email.toLowerCase()) return '';
  try {
    await linkWithCredential(u, h.cred);
    show(auth.currentUser);
    return h.way === 'github' ? 'GitHub' : 'Google';
  } catch {
    return '';
  }
}
/** Must run directly inside a tap, or browsers block the window. */
export async function signIn(way: Way): Promise<{ fresh: boolean; added: string }> {
  try {
    const r = await signInWithPopup(auth, provider(way));
    const added = await attachHeld(r.user);
    return { fresh: !!getAdditionalUserInfo(r)?.isNewUser, added };
  } catch (e) {
    throw explain(e, way);
  }
}
export async function addWay(way: Way) {
  try {
    await linkWithPopup(auth.currentUser!, provider(way));
    show(auth.currentUser);
  } catch (e) {
    throw explain(e, way);
  }
}
/** Only for tests against the local emulator. */
export async function testSignIn(email: string, way: Way = 'google') {
  const claim = JSON.stringify({ sub: way + email, email, email_verified: true, name: email.split('@')[0] });
  const r = await signInWithCredential(
    auth,
    way === 'google' ? GoogleAuthProvider.credential(claim) : GithubAuthProvider.credential(claim),
  );
  return r.user.uid;
}

// ── sync ─────────────────────────────────────────────────────────────────
let stops: Unsubscribe[] = [],
  cloud: Buckets = {},
  arrived = new Set<string>(),
  asked = new Set<string>(),
  holding = false,
  sending = false,
  timer = 0,
  refused = false,
  current = '',
  known = false,
  /** the plan's lock, as the server holds it (setup's "lock" item), and this device's key for it */
  lockSeen: LockItem | null = null,
  key: CryptoKey | null = null,
  lockedOut = false,
  /** the buckets' answers are taken one after another, since opening a sealed one takes a moment */
  chain: Promise<void> = Promise.resolve();
const KEYNAME = () => `${current}:lock-key`;
/** Sealing applies once the plan is locked and this device holds the key. */
const sealing = () => !!(key && lockSeen);
/** Remembers that this account had a plan online, so that its disappearance means it was deleted. */
const KNOWN = () => `${current}:known`;
const ref2 = (who: string, b: string) => doc(db, 'users', who, 'b', b);
const ref = (b: string) => ref2(current, b);
/** Last month to four months ahead: far enough for a day off that is already known. */
const months = () => {
  let m = addDays(dayOf(new Date()).slice(0, 7) + '-01', -1).slice(0, 7);
  return Array.from({ length: 6 }, () => {
    const x = m;
    m = addDays(m + '-28', 7).slice(0, 7);
    return x;
  });
};
const names = () => ['setup', 'study', 'tasks', 'events', 'practice', ...months().map((m) => 'log-' + m)];
const clean = (items: unknown) =>
  Object.fromEntries(
    Object.entries((items || {}) as Record<string, Item>)
      .filter(([, x]) => x && typeof x === 'object')
      .map(([id, x]) => [id, { ...x, id }]),
  );

function listen(b: string) {
  if (asked.has(b)) return;
  asked.add(b);
  stops.push(
    onSnapshot(
      ref(b),
      // told as well when the copy on the device is confirmed by the server: without it, a device opened offline
      // never learns that it is up to date, and keeps its changes to itself until it is opened again
      { includeMetadataChanges: true },
      (s) => {
        if (s.metadata.fromCache && !s.exists()) return;
        if (s.metadata.hasPendingWrites) return;
        const who = current;
        chain = chain.then(() => (current === who ? got(b, s) : undefined)).catch(() => {});
      },
      () => {
        state.value = navigator.onLine ? 'refused' : 'offline';
      },
    ),
  );
}
async function got(b: string, s: { exists: () => boolean; data: () => unknown }) {
        const v = s.data() as { v?: number; items?: unknown } | undefined;
        if (v?.v && v.v > SCHEMA) {
          state.value = 'refused';
          refused = true;
          return;
        }
        if (b === 'setup') {
          if (s.exists()) restoring = false;
          if (s.exists() && !known) {
            known = true;
            void write(KNOWN(), 1);
          } else if (!s.exists() && known) {
            void gone();
            return;
          }
        }
        const raw = (v?.items || {}) as Record<string, unknown>;
        if (b === 'setup') {
          lockSeen = (raw[LOCK_ID] as LockItem | undefined)?.check ? (raw[LOCK_ID] as LockItem) : null;
          lockOn.value = !!lockSeen;
        }
        let items: Record<string, unknown>;
        try {
          items = await openAll(key, raw);
        } catch {
          // a locked plan, and this device has no key for it yet (or an old one): it waits for the code, and sends nothing
          lockedOut = true;
          state.value = 'locked';
          return;
        }
        cloud[b] = clean(items);
        arrived.add(b);
        if (!holding) store.receive(b, cloud[b]);
        settle();
        push();
}
/**
 * The account's first row has vanished. Only if the account itself is gone does this device let go of the plan.
 * Another device deletes the rows first and the account a moment later, so one look right away would find the account still
 * there, and this device would put a deleted plan back. It waits, looks twice, and sends nothing meanwhile.
 */
let doubting = false,
  restoring = false;
async function gone() {
  if (doubting) return;
  const who = current;
  doubting = true;
  try {
    for (const ms of [2500, 7500]) {
      await new Promise((r) => setTimeout(r, ms));
      if (current !== who) return;
      await auth.currentUser?.reload();
    }
  } catch (e) {
    const code = (e as { code?: string }).code || '';
    // the sign-in itself may have been dropped already by this answer, so what counts is whose plan is open here
    if (/user-not-found|user-token-expired|invalid-user-token|user-disabled/.test(code) && store.uid.value === who)
      await leave('Your account was deleted on another device.', who);
    return; // otherwise no connection: the next change asks again
  } finally {
    doubting = false;
  }
  restoring = true;
  if (current !== who) return;
  // the account is there, only the row is missing: this device has it, so it goes up again
  cloud.setup = {};
  arrived.add('setup');
  store.sendAll('setup');
  settle();
  push(true);
}
function settle() {
  if (refused) return;
  if (lockedOut) {
    state.value = 'locked';
    return;
  }
  const left = store.waiting().length;
  state.value = !navigator.onLine
    ? 'offline'
    : names().some((b) => !arrived.has(b))
      ? 'starting'
      : left
        ? 'saving'
        : 'synced';
}

function push(soon = false) {
  clearTimeout(timer);
  timer = window.setTimeout(send, soon ? 0 : 900);
}
async function send() {
  if (sending || !current || refused || holding || doubting || lockedOut) return;
  for (const p of store.waiting()) listen(p.b); // an older or a later month than the usual ones
  const all = store.waiting().filter((p) => arrived.has(p.b));
  if (!all.length) {
    settle();
    return;
  }
  if (!navigator.onLine) {
    settle();
    return;
  }
  sending = true;
  settle();
  const b = all[0].b,
    mine = all.filter((p) => p.b === b).slice(0, 300);
  let again = 0;
  try {
    // Looks at the server's version in the same step as writing, so that an edit made offline days ago can't undo a newer one.
    await runTransaction(
      db,
      async (tx) => {
        const s = await tx.get(ref(b));
        // a plan that was deleted elsewhere is never started again by what this device still had to say
        if (known && !restoring && !(b === 'setup' ? s : await tx.get(ref('setup'))).exists())
          throw Object.assign(new Error('gone'), { code: 'gone' });
        const raw = (s.data()?.items || {}) as Record<string, unknown>,
          now = clean(await openAll(key, raw)),
          seals = sealing() && !(b === 'setup' && mine.every((p) => p.id === LOCK_ID)),
          items: Record<string, Record<string, unknown>> = {};
        if (Number(s.data()?.v || 0) > SCHEMA) throw Object.assign(new Error('newer'), { code: 'permission-denied' });
        const whole = new Map<string, Record<string, unknown>>();
        for (const p of mine) {
          const f = keepable(p, now[p.id]);
          if (!Object.keys(f).length) continue;
          if (now[p.id]) now[p.id] = { ...now[p.id], ...f } as Item; // the next edit of the same field builds on this one
          if (seals && !(b === 'setup' && p.id === LOCK_ID)) {
            // a sealed item is written whole: the server can't merge fields it can't read
            const x = { ...(whole.get(p.id) || now[p.id] || {}), ...f } as Record<string, unknown>;
            for (const k of Object.keys(x)) if (x[k] == null) delete x[k];
            x.u = Math.max(Number(x.u) || 0, p.at);
            whole.set(p.id, x);
            continue;
          }
          const at = (items[p.id] ||= {});
          for (const [k, v] of Object.entries(f)) at[k] = v == null ? deleteField() : v;
          at.u = Math.max(Number(at.u) || 0, p.at);
        }
        for (const [id, x] of whole) {
          const sealed = await seal(key!, x);
          // every field is named: the old ones of a plain item go, and a deletion that was taken back goes too
          const old = raw[id] && typeof raw[id] === 'object' ? Object.keys(raw[id] as object) : [];
          items[id] = { ...Object.fromEntries(old.map((k) => [k, deleteField()])), ...sealed, ...(sealed.del ? {} : { del: deleteField() }) };
        }
        // things deleted more than a month ago leave for good, a few at a time
        for (const x of Object.values(now)
          .filter((y) => y.del && (y.u || 0) < Date.now() - 30 * 864e5 && !items[y.id])
          .slice(0, 40))
          items[x.id] = deleteField() as never;
        // a bucket stays at 2 once it held sealed items, so an older app can't write plain text into it
        const v = Math.max(Number(s.data()?.v || 1), seals || Object.values(raw).some(isSealed) ? 2 : 1);
        if (Object.keys(items).length) tx.set(ref(b), { v, at: serverTimestamp(), items }, { merge: true });
      },
      { maxAttempts: 4 },
    );
    store.sent(new Set(mine.map((p) => p.seq)));
    wait = 2000;
  } catch (e) {
    const code = (e as { code?: string }).code || '';
    if (code === 'gone') {
      sending = false;
      void gone();
      return;
    }
    if (code === 'permission-denied' || code === 'invalid-argument') {
      refused = true;
      state.value = 'refused';
    } else {
      again = wait;
      wait = Math.min(60000, wait * 2);
    } // no connection, or the server is busy: try again later
  }
  sending = false;
  settle();
  if (!refused && store.waiting().length) {
    clearTimeout(timer);
    timer = window.setTimeout(send, again);
  }
}
let wait = 2000;
/** Waits until everything has reached the cloud, or gives up after a few seconds. */
export async function drain(ms = 6000) {
  push(true);
  const end = Date.now() + ms;
  while (store.waiting().length && Date.now() < end && !refused) await new Promise((r) => setTimeout(r, 120));
  return !store.waiting().length;
}
export function retry() {
  refused = false;
  settle();
  push(true);
}

addEventListener('online', () => {
  wait = 2000;
  settle();
  push(true);
});
addEventListener('offline', settle);
addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && store.waiting().length) void send();
});

function stop() {
  for (const f of stops) f();
  stops = [];
  cloud = {};
  arrived = new Set();
  asked = new Set();
  holding = false;
  refused = false;
  current = '';
  lockSeen = null;
  lockOn.value = false;
  key = null;
  lockedOut = false;
  chain = Promise.resolve();
  store.whenChanged(null);
  clearTimeout(timer);
  unwatch();
  lastSnap = '';
}

/** Opens the plan of whoever is signed in, bringing along what was made on this device before signing in. */
async function begin(u: User) {
  if (current === u.uid) return;
  stop();
  current = u.uid;
  restoring = false;
  state.value = 'starting';
  known = !!(await read(KNOWN()));
  const kept = await read<string>(KEYNAME());
  key = kept ? await takeKey(kept).catch(() => null) : null;
  const made = (g: Buckets) => Object.values(g).some((b) => Object.values(b).some((x) => !x.del));
  const guest = made(await store.guestCopy());
  // With a plan made here, that plan stays on the screen until the account's own has arrived. Without a connection nothing changes.
  holding = guest;
  if (!guest) await enter(u.uid);
  for (const b of names()) listen(b);
  if (guest) {
    await new Promise<void>((ok) => {
      const t = setInterval(() => {
        if (current !== u.uid || refused || names().every((b) => arrived.has(b))) {
          clearInterval(t);
          ok();
        }
      }, 60);
    });
    if (current !== u.uid || refused) return;
    const mine = await store.guestCopy();
    await enter(u.uid);
    holding = false;
    for (const [b, items] of Object.entries(cloud)) store.receive(b, items);
    const join = joinGuest(mine, cloud);
    if (join.length) {
      store.change(join);
      await store.flush();
    }
    await forget(store.GUEST);
    store.announce();
    push(true);
  }
  settle();
}
async function enter(who: string) {
  if (store.uid.value !== who) await store.open(who);
  store.whenChanged(() => {
    settle();
    push();
  });
}

/** Starts with the account this device knows, even without a connection. */
export function boot() {
  onAuthStateChanged(auth, async (u) => {
    show(u);
    rememberSignedIn(!!u);
    if (u) await begin(u);
    else if (current) {
      stop();
      state.value = 'off';
    }
    checked.value = true;
  });
}
/** Leaves the account on this device and clears its copy here. */
async function leave(text = '', who = current) {
  stop();
  state.value = 'off';
  bridge.value = null;
  await fbSignOut(auth);
  await store.open(store.GUEST);
  await forget(who);
  store.announce();
  if (text) store.toast.value = { text, at: Date.now() };
}
/** Refuses while something hasn't been saved online, unless the student has kept a backup file. */
export async function signOut(anyway = false) {
  if (!anyway && !(await drain()))
    throw new SignInError("Some of your last changes haven't reached your account yet.", 'unsent');
  await leave();
}
/** Removes the plan from the cloud, then the account itself, then this device's copy. */
export async function deleteAccount() {
  const u = auth.currentUser!,
    who = u.uid;
  try {
    if (!emulator)
      await reauthenticateWithPopup(
        u,
        provider(u.providerData.some((p) => p.providerId === 'google.com') ? 'google' : 'github'),
      );
  } catch (e) {
    throw explain(e);
  }
  // Looked up at the server, then removed in one step. Never as an ordinary write: those wait on the device and go out when
  // the connection is back, after the student has been told that nothing was deleted.
  let over = false;
  const slow = <T>(p: Promise<T>) =>
    Promise.race([
      p,
      new Promise<never>((_, no) =>
        setTimeout(() => {
          over = true;
          no(new SignInError('No connection. Nothing was deleted. Try again when you are online.'));
        }, 20000),
      ),
    ]);
  let shares: string[], rows: DocumentReference[];
  try {
    shares = (await slow(getDocsFromServer(query(collection(db, 'shareOwners'), where('uid', '==', who))))).docs.map(
      (d) => d.id,
    );
    rows = (await slow(getDocsFromServer(collection(db, 'users', who, 'b')))).docs.map((d) => d.ref);
  } catch {
    throw new SignInError('No connection. Nothing was deleted. Try again when you are online.');
  }
  await disconnectAI();
  for (const s of shares) await stopSharing(s);
  stop();
  try {
    await slow(
      runTransaction(
        db,
        async (tx) => {
          await tx.get(ref2(who, 'setup'));
          if (over) throw new Error('too late');
          for (const r of rows) tx.delete(r);
          tx.delete(doc(db, 'push', who)); // the morning nudge's address, if there is one
        },
        { maxAttempts: 1 },
      ),
    );
    await slow(deleteUser(u));
  } catch (e) {
    await begin(u); // the plan is still on this device, and goes back if the account stayed
    throw e instanceof SignInError ? e : explain(e);
  }
  state.value = 'off';
  await store.open(store.GUEST);
  await forget(who);
  store.announce();
}

// ── connect your AI ──────────────────────────────────────────────────────
const KEY = 'bridge';
let lastSnap = '',
  stopInbox: (() => void) | null = null,
  watching = '';
/** The few things bridge.ts asks of the database. */
const io: Io = {
  has: async (p) => (await getDocFromServer(doc(db, p))).exists(),
  set: (p, f) => setDoc(doc(db, p), stamped(f)),
  update: (p, f) => updateDoc(doc(db, p), stamped(f)),
  remove: (p) => deleteDoc(doc(db, p)),
  list: async (p) => (await getDocsFromServer(collection(db, p))).docs.map((d) => d.id),
  take: (p) => claim(doc(db, p)),
};
const stamped = (f: Record<string, unknown>) => ({
  ...f,
  ...(typeof f.exp === 'number' ? { exp: Timestamp.fromMillis(f.exp) } : {}),
  at: serverTimestamp(),
});
export async function loadBridge() {
  bridge.value = linkOf(store.buckets.value.setup?.[KEY]);
  return bridge.value;
}
const mark = (f: Record<string, number | string | null>) => {
  store.change([{ b: 'setup', id: KEY, f: { k: 'bridge', ...f } }]);
  return loadBridge();
};
/** A new connection has only the sealed copy. */
export async function connectAI(snap: string, canWrite: boolean) {
  await disconnectAI();
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, ''),
    exp = Date.now() + 365 * 864e5;
  await create(io, { key, exp, write: canWrite, v2: true, old: false, seen: false, was: false }, current, snap);
  lastSnap = snap;
  return mark({ key, exp, write: canWrite ? 1 : 0, v: 2, old: null, seen: null, was: null });
}
export async function disconnectAI() {
  const b = await loadBridge();
  unwatch();
  if (!b) return;
  await drop(io, b);
  store.change([{ b: 'setup', id: KEY, f: { key: null, del: 1 } }]);
  bridge.value = null;
  lastSnap = '';
}
export async function refreshSnapshot(snap: string) {
  const b = bridge.value;
  if (!b || !current) return;
  const now = `${b.v2} ${b.old} ${snap}`;
  if (now === lastSnap) return;
  lastSnap = now;
  try {
    // an old key gets its sealed copy the first time, and from then on both are written
    if (await refresh(io, b, current, snap)) await mark({ v: 2, old: 1, was: 1 });
  } catch {
    lastSnap = ''; // next time
  }
}
let inboxApply: (ops: string) => void = () => {};
/** The student's own choice, once every script is updated. The item syncs, so no device writes the old copy again. */
export async function removeOld() {
  const b = bridge.value;
  if (!b?.v2 || !b.old || !(await retire(io, b, inboxApply))) return false;
  await mark({ old: null, seen: null, was: 1 });
  return true;
}
/** Takes one message out of the inbox. With two devices open, only one of them gets it. */
const claim = (r: DocumentReference) =>
  runTransaction(db, async (tx) => {
    const s = await tx.get(r);
    if (!s.exists()) return null;
    tx.delete(r);
    return s.data() as Record<string, unknown>;
  });
function unwatch() {
  stopInbox?.();
  stopInbox = null;
  watching = '';
}
/** Watches the sealed inbox, and the old one too for as long as the old copy exists. */
export function watchInbox(apply: (ops: string) => void) {
  inboxApply = apply;
  const b = bridge.value;
  if (!b) return unwatch();
  const sig = `${b.key} ${b.v2} ${b.old}`;
  if (sig === watching) return;
  unwatch();
  watching = sig;
  const stops: Unsubscribe[] = [];
  let off = false;
  stopInbox = () => {
    off = true;
    for (const f of stops) f();
  };
  const watch = (id: string, sealed: boolean) =>
    stops.push(
      onSnapshot(
        collection(db, 'bridge', id, 'inbox'),
        (s) => {
          for (const c of s.docChanges())
            if (c.type === 'added')
              void claim(c.doc.ref)
                .then(async (m) => {
                  const got = await opened(b, sealed, m);
                  // the place named "sealed" is open to a read-only key too, so nothing in it is ever applied
                  if (got.ops && c.doc.id !== 'sealed') apply(got.ops);
                  if (got.signal && bridge.value?.old && !bridge.value.seen) await mark({ seen: 1 });
                })
                .catch(() => {});
        },
        () => {
          watching = ''; // tried again at the next change
        },
      ),
    );
  if (b.old) watch(b.key, false);
  if (b.v2)
    void derive(b.key).then((d) => {
      if (!off) watch(d.id, true);
    });
}

// ── share a subject ──────────────────────────────────────────────────────
export interface Shared {
  n: string;
  topics: string;
  exam: string;
  date: string;
  from: string;
  to: string;
  cov: number;
  gs: number;
}
export async function share(x: Shared, id = ''): Promise<string> {
  const put = async (sid: string, fresh: boolean) => {
    const batch = writeBatch(db);
    if (fresh) batch.set(doc(db, 'shareOwners', sid), { uid: current });
    batch.set(doc(db, 'shares', sid), { v: 1, at: serverTimestamp(), ...x });
    await batch.commit();
    return sid;
  };
  if (id)
    try {
      return await put(id, false);
    } catch (e) {
      if ((e as { code?: string }).code !== 'permission-denied') throw e;
    } // that link was stopped: make a new one
  return put(
    Array.from(crypto.getRandomValues(new Uint8Array(22)), (n) => '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36]).join(
      '',
    ),
    true,
  );
}
/** The link stops working for good. An empty owner row stays, so that nobody else can bring the same link back. */
export async function stopSharing(id: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'shares', id));
  batch.set(doc(db, 'shareOwners', id), { uid: '' });
  await batch.commit();
}

// ── one anonymous number a day ───────────────────────────────────────────
export async function pulse(x: {
  id: string;
  made: string;
  from: string;
  days: Record<string, number>;
  back: boolean;
}) {
  const { id, ...f } = x;
  try {
    await setDoc(doc(db, 'pulse', id), f);
  } catch {
    /* it doesn't matter */
  }
}

// ── locking the plan (Privacy, B1) ──────────────────────────────────────
type Plan = Record<string, Record<string, Record<string, unknown>>>;
/** Every bucket of this account as the server holds it now, opened with this device's key. */
async function serverCopy(k: CryptoKey | null): Promise<{ plan: Plan; v: Record<string, number> }> {
  const docs = (await getDocsFromServer(collection(db, 'users', current, 'b'))).docs,
    plan: Plan = {},
    v: Record<string, number> = {};
  for (const d of docs) {
    plan[d.id] = await openAll(k, (d.data().items || {}) as Record<string, unknown>);
    v[d.id] = Number(d.data().v || 1);
  }
  return { plan, v };
}
/** Writes each bucket whole: the setup bucket last, since its lock item says how the others are to be read. */
async function writeAll(items: Record<string, Record<string, unknown>>, v: Record<string, number>) {
  for (const b of Object.keys(items).sort((x, y) => Number(x === 'setup') - Number(y === 'setup')))
    await setDoc(ref(b), { v: Math.max(2, v[b] || 1), at: serverTimestamp(), items: items[b] });
}
export const isLocked = () => !!lockSeen;
/**
 * Locks the plan. First everything is brought to the server and a full copy is kept on this device; then each bucket is
 * sealed, read back from the server and opened again with a key made fresh from the code. Only if every item comes back
 * exactly is the lock kept. Otherwise the copy is written back, and that too is read back and compared.
 */
export async function lockPlan(): Promise<string> {
  if (!current || lockSeen || lockedOut) throw new Error('This plan is locked already.');
  await drain(8000);
  if (store.waiting().length) throw new Error('Some changes have not reached your account yet. Try again with a connection.');
  const who = current,
    { plan: backup, v } = await serverCopy(null);
  if (!Object.keys(backup).length) throw new Error('There is no plan in your account yet.');
  await write(`${who}:lock-backup`, { at: Date.now(), plan: backup });
  const code = newCode(),
    salt = newSalt(),
    k = await keyFrom(code, salt),
    lock = await lockItem(k, salt);
  holding = true;
  key = k; // the buckets that come back sealed while this runs can be opened
  try {
    const sealed: Record<string, Record<string, unknown>> = {};
    for (const [b, items] of Object.entries(backup)) sealed[b] = await sealAll(k, b, items);
    sealed.setup = { ...(sealed.setup || {}), [LOCK_ID]: lock as never };
    await writeAll(sealed, v);
    const { plan: back } = await serverCopy(await keyFrom(code, salt)),
      bad = same(backup, back);
    // tests against the local emulator can make the check fail on purpose, to prove that the copy is put back
    if (emulator && (globalThis as { __cadFailLock?: boolean }).__cadFailLock) bad.push('test');
    if (bad.length) throw Object.assign(new Error('changed'), { bad });
    lockSeen = lock;
    lockOn.value = true;
    await write(KEYNAME(), await keepKey(k));
    return code;
  } catch (e) {
    key = null;
    await writeAll(backup, { ...v, ...Object.fromEntries(Object.keys(backup).map((b) => [b, 2])) });
    const { plan: back } = await serverCopy(null);
    const bad = same(backup, back);
    throw new Error(
      bad.length
        ? `Locking failed, and putting your plan back left ${bad.length} items unlike before. Your full copy is kept on this device.`
        : 'Locking failed, so your plan was put back as it was. Nothing is lost.',
      { cause: e },
    );
  } finally {
    holding = false;
    push(true);
  }
}
/** On a device that doesn't have the key yet: the code opens the plan, and the key is kept here. */
export async function unlockPlan(code: string): Promise<boolean> {
  if (!lockSeen) return false;
  const k = await keyFrom(code, lockSeen.salt);
  if (!(await opens(k, lockSeen))) return false;
  key = k;
  await write(KEYNAME(), await keepKey(k));
  lockedOut = false;
  for (const b of [...asked]) {
    const s = await getDocFromServer(ref(b)).catch(() => null);
    if (s) await got(b, s);
  }
  settle();
  push(true);
  return true;
}
/** Takes the lock off: every item is opened, written plain, read back and compared, and the key leaves this device. */
export async function removeLock(): Promise<void> {
  if (!current || !lockSeen || !key) throw new Error('This plan is not locked here.');
  await drain(8000);
  if (store.waiting().length) throw new Error('Some changes have not reached your account yet. Try again with a connection.');
  const who = current,
    { plan, v } = await serverCopy(key);
  await write(`${who}:lock-backup`, { at: Date.now(), plan });
  holding = true;
  try {
    const plain = Object.fromEntries(Object.entries(plan).map(([b, items]) => [b, b === 'setup' ? Object.fromEntries(Object.entries(items).filter(([id]) => id !== LOCK_ID)) : items]));
    await writeAll(plain, v);
    const { plan: back } = await serverCopy(null);
    const bad = same(plan, back);
    if (bad.length) throw new Error(`Taking the lock off left ${bad.length} items unlike before. Your full copy is kept on this device.`);
    lockSeen = null;
    lockOn.value = false;
    key = null;
    await remove(KEYNAME());
  } finally {
    holding = false;
    push(true);
  }
}

// ── the morning nudge, for a closed app ──────────────────────────────────
/** Where this device's nudge is kept. The scheduled job reads it and sends nothing from the plan. */
const pushRef = () => doc(db, 'push', current!);
/** Asks the browser for an address to reach this device, and keeps it with the half hour (in UTC) to send at. */
export async function nudgeOn(slot: number, reg: ServiceWorkerRegistration, vapidKey: string) {
  if (!current) throw new Error('signed out');
  const { getMessaging, getToken } = await import('firebase/messaging'),
    t = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
  await setDoc(pushRef(), { t, s: slot, at: serverTimestamp() });
}
export async function nudgeOff() {
  if (!current) return;
  await deleteDoc(pushRef());
  try {
    const { getMessaging, deleteToken } = await import('firebase/messaging');
    await deleteToken(getMessaging(app));
  } catch {
    /* the address was never made on this device */
  }
}
export const nudgeSlot = async () => {
  if (!current) return null;
  const x = await getDoc(pushRef()).catch(() => null);
  return x?.exists() ? (x.data().s as number) : null;
};
