import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cadence',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8180 },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());
const as = (u?: string) => (u ? env.authenticatedContext(u) : env.unauthenticatedContext()).firestore();
const plan = (items: Record<string, unknown> = { me: { k: 'me' } }, v = 1) => ({ v, at: serverTimestamp(), items });
const KEY = 'A'.repeat(43),
  SHARE = 'a'.repeat(22);

describe('the morning nudge address', () => {
  it('is written and removed only by its owner, holds only an address and a half hour, and nobody else reads it', async () => {
    const r = (u?: string) => doc(as(u), 'push/asha'),
      good = { t: 'x'.repeat(150), s: 5, at: serverTimestamp() };
    await assertSucceeds(setDoc(r('asha'), good));
    await assertSucceeds(getDoc(r('asha')));
    for (const u of ['ravi', undefined]) {
      await assertFails(getDoc(r(u)));
      await assertFails(setDoc(r(u), good));
      await assertFails(deleteDoc(r(u)));
    }
    await assertFails(getDocs(collection(as('asha'), 'push')));
    await assertFails(setDoc(r('asha'), { ...good, plan: 'Lab record' }));
    await assertFails(setDoc(r('asha'), { ...good, s: 48 }));
    await assertFails(setDoc(r('asha'), { ...good, sent: 1 }));
    await assertSucceeds(deleteDoc(r('asha')));
  });
});
describe('a plan belongs to one person', () => {
  it('takes a locked plan whole, sealed, and an older app can no longer write plain text into it', async () => {
    const r = doc(as('asha'), 'users/asha/b/tasks');
    await assertSucceeds(setDoc(r, plan({ k1: { k: 'task', n: 'Lab record' } }, 1)));
    // locking: the bucket is written whole, each item sealed, at version 2
    await assertSucceeds(setDoc(r, plan({ k1: { e: 'c2VhbGVk', u: 1 } }, 2)));
    expect(JSON.stringify((await getDoc(r)).data())).not.toMatch(/Lab record/);
    // an app from before locks (version 1) is refused
    await assertFails(setDoc(r, { v: 1, at: serverTimestamp(), items: { k1: { n: 'plain again' } } }, { merge: true }));
    // and nobody else reads the sealed text either
    await assertFails(getDoc(doc(as('ravi'), 'users/asha/b/tasks')));
  });
  it('lets the owner write and read, and nobody else', async () => {
    const r = (u?: string) => doc(as(u), 'users/asha/b/setup');
    await assertSucceeds(setDoc(r('asha'), plan()));
    await assertSucceeds(getDoc(r('asha')));
    for (const u of ['ravi', undefined]) {
      await assertFails(getDoc(r(u)));
      await assertFails(setDoc(r(u), plan()));
      await assertFails(deleteDoc(r(u)));
      await assertFails(getDocs(collection(as(u), 'users/asha/b')));
    }
  });
  it('merges fields and deletes, but refuses an older app, odd buckets, extra fields and mass loss', async () => {
    const r = doc(as('asha'), 'users/asha/b/study'),
      many = Object.fromEntries(Array.from({ length: 100 }, (_, i) => ['t' + i, { k: 'top', n: 'x' }]));
    await assertSucceeds(setDoc(r, plan(many, 2)));
    await assertSucceeds(
      setDoc(r, { v: 2, at: serverTimestamp(), items: { t1: { x: 1 }, t2: deleteField() } }, { merge: true }),
    );
    const got = (await getDoc(r)).data()!.items;
    expect([got.t1, got.t2, Object.keys(got).length]).toEqual([{ k: 'top', n: 'x', x: 1 }, undefined, 99]);
    await assertFails(setDoc(r, { v: 1, at: serverTimestamp(), items: { t1: { x: 2 } } }, { merge: true }));
    await assertFails(setDoc(r, plan({ t1: {} }, 2)));
    await assertFails(setDoc(doc(as('asha'), 'users/asha/b/evil'), plan()));
    await assertFails(setDoc(doc(as('asha'), 'users/asha/other/x'), plan()));
    await assertFails(setDoc(doc(as('asha'), 'users/asha/b/tasks'), { ...plan(), extra: 1 }));
    await assertFails(setDoc(doc(as('asha'), 'users/asha/b/tasks'), { ...plan(), at: Timestamp.fromMillis(5) }));
    await assertSucceeds(setDoc(doc(as('asha'), 'users/asha/b/log-2027-01'), plan()));
    await assertFails(setDoc(doc(as('asha'), 'users/asha/b/log-2027-13'), plan()));
  });
});

describe('connect your AI', () => {
  const b = (f = {}) => ({
    owner: 'asha',
    at: serverTimestamp(),
    exp: Timestamp.fromMillis(Date.now() + 864e5),
    write: true,
    snap: '{}',
    ...f,
  });
  it('gives the key holder one snapshot and an inbox, nothing more', async () => {
    await assertSucceeds(setDoc(doc(as('asha'), 'bridge/' + KEY), b()));
    await assertSucceeds(getDoc(doc(as(), 'bridge/' + KEY)));
    await assertFails(getDocs(collection(as(), 'bridge')));
    await assertSucceeds(setDoc(doc(as(), `bridge/${KEY}/inbox/07`), { at: serverTimestamp(), ops: '[]' }));
    await assertFails(setDoc(doc(as(), `bridge/${KEY}/inbox/07`), { at: serverTimestamp(), ops: '[1]' })); // a taken slot
    await assertFails(setDoc(doc(as(), `bridge/${KEY}/inbox/99`), { at: serverTimestamp(), ops: '[]' }));
    await assertFails(getDocs(collection(as(), `bridge/${KEY}/inbox`)));
    await assertSucceeds(getDocs(collection(as('asha'), `bridge/${KEY}/inbox`)));
    await assertFails(updateDoc(doc(as(), 'bridge/' + KEY), { snap: 'x' }));
    await assertFails(deleteDoc(doc(as('ravi'), 'bridge/' + KEY)));
    await assertFails(getDoc(doc(as(), 'users/asha/b/setup')));
  });
  it('closes when it expires, is read-only, or is revoked', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'bridge/' + KEY), {
        ...b(),
        at: Timestamp.now(),
        exp: Timestamp.fromMillis(Date.now() - 1000),
      });
    });
    await assertFails(getDoc(doc(as(), 'bridge/' + KEY)));
    await assertFails(setDoc(doc(as(), `bridge/${KEY}/inbox/01`), { at: serverTimestamp(), ops: '[]' }));
    await assertSucceeds(updateDoc(doc(as('asha'), 'bridge/' + KEY), b({ write: false })));
    await assertFails(setDoc(doc(as(), `bridge/${KEY}/inbox/01`), { at: serverTimestamp(), ops: '[]' }));
    await assertSucceeds(deleteDoc(doc(as('asha'), 'bridge/' + KEY)));
    await assertFails(updateDoc(doc(as('asha'), 'bridge/' + KEY), { snap: 'late', at: serverTimestamp() }));
    await assertFails(setDoc(doc(as(), `bridge/${KEY}/inbox/02`), { at: serverTimestamp(), ops: '[]' }));
  });
  it("nobody can open a bridge in someone else's name", async () => {
    await assertFails(setDoc(doc(as('ravi'), 'bridge/' + KEY), b()));
    await assertFails(setDoc(doc(as(), 'bridge/' + KEY), b()));
  });

  // version 2: the id is a hash of the key, and the plan and the messages are sealed
  const ID = 'i'.repeat(43),
    NONCE = 'AAAAAAAAAAAAAAAA';
  const s2 = (f = {}) => {
    const { snap: _, ...rest } = b();
    return { ...rest, v: 2, c: 'Y2lwaGVy', n: NONCE, ...f };
  };
  const box = (f = {}) => ({ at: serverTimestamp(), c: 'Y2lwaGVy', n: NONCE, ...f });
  it('takes a sealed copy and sealed messages, and no plain ones', async () => {
    const mine = doc(as('asha'), 'bridge/' + ID);
    await assertSucceeds(setDoc(mine, s2()));
    await assertSucceeds(getDoc(doc(as(), 'bridge/' + ID)));
    await assertSucceeds(updateDoc(mine, { c: 'bmV3', n: NONCE, at: serverTimestamp() }));
    await assertFails(updateDoc(mine, { snap: 'plain', at: serverTimestamp() }));
    await assertFails(setDoc(mine, b())); // never back to plain
    await assertFails(setDoc(mine, s2({ c: 'x'.repeat(480001) })));
    await assertFails(setDoc(mine, s2({ n: 'short' })));
    await assertFails(setDoc(mine, s2({ v: 3 })));
    await assertFails(setDoc(doc(as(), 'bridge/' + ID), s2()));
    await assertSucceeds(setDoc(doc(as(), `bridge/${ID}/inbox/07`), box()));
    await assertFails(setDoc(doc(as(), `bridge/${ID}/inbox/07`), box())); // a taken slot
    await assertFails(setDoc(doc(as(), `bridge/${ID}/inbox/08`), { at: serverTimestamp(), ops: '[]' }));
    await assertFails(setDoc(doc(as(), `bridge/${ID}/inbox/08`), box({ c: 'x'.repeat(220001) })));
    await assertSucceeds(getDocs(collection(as('asha'), `bridge/${ID}/inbox`)));
    await assertFails(getDocs(collection(as(), `bridge/${ID}/inbox`)));
  });
  it('lets a read-only key say only that it reads the sealed copy', async () => {
    await assertSucceeds(setDoc(doc(as('asha'), 'bridge/' + ID), s2({ write: false })));
    await assertFails(setDoc(doc(as(), `bridge/${ID}/inbox/01`), box()));
    await assertFails(setDoc(doc(as(), `bridge/${ID}/inbox/sealed`), box({ c: 'x'.repeat(81) })));
    await assertSucceeds(setDoc(doc(as(), `bridge/${ID}/inbox/sealed`), box()));
    await assertSucceeds(deleteDoc(doc(as('asha'), `bridge/${ID}/inbox/sealed`)));
  });
  it('has no place named "sealed" on an old copy', async () => {
    await assertSucceeds(setDoc(doc(as('asha'), 'bridge/' + KEY), b()));
    await assertFails(setDoc(doc(as(), `bridge/${KEY}/inbox/sealed`), box()));
    await assertFails(setDoc(doc(as(), `bridge/${KEY}/inbox/03`), box()));
  });
});

describe('share a subject', () => {
  const s = (f = {}) => ({
    v: 1,
    at: serverTimestamp(),
    n: 'Databases',
    topics: 'SQL\nJoins',
    exam: 'Mid-sem',
    date: '2027-02-26',
    from: '',
    to: '',
    cov: 8,
    gs: 0,
    ...f,
  });
  const make = async (u: string, f = {}) => {
    const d = as(u),
      w = writeBatch(d);
    w.set(doc(d, 'shareOwners/' + SHARE), { uid: u });
    w.set(doc(d, 'shares/' + SHARE), s(f));
    return w.commit();
  };
  it('anyone with the link can read it, only its owner can change or stop it, and it never says who that is', async () => {
    await assertSucceeds(make('asha'));
    const got = await getDoc(doc(as(), 'shares/' + SHARE));
    expect(JSON.stringify(got.data())).not.toContain('asha');
    await assertFails(getDoc(doc(as('ravi'), 'shareOwners/' + SHARE)));
    await assertFails(getDocs(collection(as('ravi'), 'shares')));
    await assertFails(setDoc(doc(as('ravi'), 'shares/' + SHARE), s({ n: 'Hacked' })));
    await assertFails(make('ravi'));
    await assertFails(deleteDoc(doc(as('ravi'), 'shares/' + SHARE)));
    await assertSucceeds(setDoc(doc(as('asha'), 'shares/' + SHARE), s({ date: '2027-02-27' })));
    const stop = async (u: string) => {
      const db = as(u),
        b = writeBatch(db);
      b.delete(doc(db, 'shares/' + SHARE));
      b.set(doc(db, 'shareOwners/' + SHARE), { uid: '' });
      return b.commit();
    };
    await assertFails(stop('ravi'));
    await assertSucceeds(stop('asha'));
    await assertFails(make('ravi'));
    await assertFails(make('asha')); // a stopped link never comes back, for anyone
  });
  it('refuses extra or oversized content', async () => {
    await assertFails(make('asha', { email: 'a@b.c' }));
    await assertFails(make('asha', { topics: 'x'.repeat(7000) }));
    await assertFails(make('asha', { date: 'soon' }));
  });
});

it('the day counter can be written but never read, and holds nothing personal', async () => {
  const p = { made: '2027-01-11', from: 'share', days: { w1: 3 }, back: false },
    r = (u?: string) => doc(as(u), 'pulse/' + 'b'.repeat(22));
  await assertFails(setDoc(r(), p));
  await assertSucceeds(setDoc(r('asha'), p));
  await assertFails(getDoc(r('asha')));
  await assertFails(setDoc(r('asha'), { ...p, email: 'x' }));
  await assertFails(setDoc(r('asha'), { ...p, made: '2027-01-12' }));
});

describe('Class 10: invited families only', () => {
  const CODE = 'tulsi-abcd1234',
    doc10 = (rev: number, code = CODE, more = {}) => ({
      v: 1,
      rev,
      code,
      data: '{"plan":{}}',
      at: serverTimestamp(),
      ...more,
    });
  beforeEach(() =>
    env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'class10Invites/' + CODE), { for: 'a family' })),
  );
  it('opens a plan with a real code only, for its owner only', async () => {
    const r = (u?: string) => doc(as(u), 'class10/radha');
    await assertFails(setDoc(r('radha'), doc10(1, 'wrong-code-12')));
    await assertFails(setDoc(r('ravi'), doc10(1)));
    await assertSucceeds(setDoc(r('radha'), doc10(1)));
    await assertSucceeds(getDoc(r('radha')));
    for (const u of ['ravi', undefined]) {
      await assertFails(getDoc(r(u)));
      await assertFails(setDoc(r(u), doc10(2)));
      await assertFails(deleteDoc(r(u)));
    }
  });
  it('lets each write build only on the version before it', async () => {
    const r = doc(as('radha'), 'class10/radha');
    await assertSucceeds(setDoc(r, doc10(1)));
    await assertSucceeds(setDoc(r, doc10(2)));
    for (const bad of [
      doc10(2),
      doc10(4),
      doc10(3, 'other-code-99'),
      doc10(3, CODE, { extra: 1 }),
      doc10(3, CODE, { data: 5 }),
    ])
      await assertFails(setDoc(r, bad));
    await assertSucceeds(
      setDoc(doc(as('radha'), 'class10/radha/back/3'), { rev: 1, data: '{}', at: serverTimestamp() }),
    );
    await assertFails(setDoc(doc(as('radha'), 'class10/radha/back/9'), { rev: 1, data: '{}', at: serverTimestamp() }));
    await assertFails(getDoc(doc(as('ravi'), 'class10/radha/back/3')));
  });
  it('keeps the codes out of reach', async () => {
    await assertFails(getDoc(doc(as('radha'), 'class10Invites/' + CODE)));
    await assertFails(getDocs(collection(as('radha'), 'class10Invites')));
    await assertFails(setDoc(doc(as('radha'), 'class10Invites/mine-12345'), { a: 1 }));
  });
});
