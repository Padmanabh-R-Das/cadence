// Pure functions for combining changes. They hold no state, so the hard cases can be tested directly.

import type { Buckets, Change, Flat, Item } from '../model/types';

const same = (a: Flat, b: Flat) =>
  a === b ||
  (a == null && b == null) ||
  (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]));

/** A change waiting to reach the cloud. `was` holds the values it replaced. */
export interface Pending extends Change {
  seq: number;
  at: number;
  was: Record<string, Flat>;
}

/** Returns new buckets with the changes applied. Untouched buckets and items keep their identity. */
export function apply(all: Buckets, changes: Change[], at: number): Buckets {
  const out = { ...all };
  for (const c of changes) {
    const bucket = { ...(out[c.b] || {}) },
      old = bucket[c.id];
    const next = { ...(old || { id: c.id, k: '' }), ...c.f, id: c.id, u: Math.max(at, (c.f.u as number) || 0) } as Item;
    for (const k of Object.keys(next)) if (next[k] === null || next[k] === undefined) delete next[k];
    bucket[c.id] = next;
    out[c.b] = bucket;
  }
  return out;
}

/** The opposite of the changes, worked out before they are applied. */
export const inverse = (all: Buckets, changes: Change[]): Change[] =>
  changes
    .map((c) => {
      const old = all[c.b]?.[c.id];
      // a day's record holds many small things: take back only these, and leave what came later
      if (!old)
        return {
          b: c.b,
          id: c.id,
          f:
            c.f.k === 'day'
              ? Object.fromEntries(
                  Object.keys(c.f)
                    .filter((k) => k !== 'k' && k !== 'd')
                    .map((k) => [k, null]),
                )
              : { del: 1 },
        };
      return { b: c.b, id: c.id, f: Object.fromEntries(Object.keys(c.f).map((k) => [k, old[k] ?? null])) };
    })
    .reverse();

/**
 * Decides which waiting fields may still be sent.
 * If another device changed the same field after we did, theirs stays. Everything else goes up.
 */
export function keepable(p: Pending, remote: Item | undefined): Record<string, Flat> {
  if (!remote) return p.f;
  if (remote.del && !('del' in p.f)) return {}; // deleted elsewhere: an edit doesn't bring it back
  const out: Record<string, Flat> = {};
  for (const [k, v] of Object.entries(p.f)) {
    const theirs = remote[k] ?? null,
      before = p.was[k] ?? null;
    if (same(theirs, before) || same(theirs, v ?? null) || (remote.u || 0) <= p.at) out[k] = v;
  }
  return out;
}

/** What the screen shows: the cloud's version with our waiting changes on top. */
export function overlay(remote: Record<string, Item>, waiting: Pending[]): Record<string, Item> {
  const out = { ...remote };
  for (const p of waiting) {
    // compared with the cloud plus our own earlier edits, so that two edits in a row to one field both count
    const f = keepable(p, remote[p.id] && { ...out[p.id], u: remote[p.id].u });
    if (!Object.keys(f).length) continue;
    const next = {
      ...(out[p.id] || { id: p.id, k: '' }),
      ...f,
      id: p.id,
      u: Math.max(p.at, out[p.id]?.u || 0),
    } as Item;
    for (const k of Object.keys(next)) if (next[k] == null) delete next[k];
    out[p.id] = next;
  }
  return out;
}

const key = (s: Flat) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

/**
 * Someone used Cadence without an account and now signs in to an account that already has a plan.
 * Nothing is lost: the account's settings win, subjects with the same name become one, and everything else is added.
 */
export function fromBackup(file: Buckets, now: Buckets): Change[] {
  // what is in the plan today stays as it is, even where the file says something else; what was deleted since comes back
  const live = Object.fromEntries(
    Object.entries(now).map(([b, items]) => [b, Object.fromEntries(Object.entries(items).filter(([, x]) => !x.del))]),
  );
  return joinGuest(file, live).map((c) => {
    const { u: _u, ...f } = c.f;
    void _u;
    return { ...c, f: { ...f, del: null } };
  });
}
export function joinGuest(guest: Buckets, cloud: Buckets): Change[] {
  const out: Change[] = [],
    live = (b: Record<string, Item> | undefined) => Object.values(b || {}).filter((x) => !x.del);
  const whole = (b: string, x: Item) => {
    const { id, u, ...f } = x;
    out.push({ b, id, f: { ...f, u } });
  };
  const fresh = !cloud.setup?.me;
  const names = new Map(
    live(cloud.study)
      .filter((x) => x.k === 'sub')
      .map((x) => [key(x.n), x.id]),
  );
  const ids = new Map<string, string>();
  for (const x of live(guest.study))
    if (x.k === 'sub') {
      const hit = names.get(key(x.n));
      if (hit && hit !== x.id) ids.set(x.id, hit);
    }
  const topicAt = new Map(
    live(cloud.study)
      .filter((x) => x.k === 'top')
      .map((x) => [x.s + '|' + key(x.n), x]),
  );
  const hasBusy = live(cloud.setup).some((x) => x.k === 'busy');
  for (const [b, items] of Object.entries(guest))
    for (const x of live(items)) {
      if (cloud[b]?.[x.id]) continue; // already joined earlier
      if (fresh) {
        whole(b, x);
        continue;
      }
      const s = typeof x.s === 'string' && ids.get(x.s) ? { s: ids.get(x.s)! } : {};
      if (b === 'setup') {
        if (x.k === 'me' || (x.k === 'busy' && hasBusy)) continue;
        if (live(cloud.setup).some((y) => y.k === x.k && key(y.n) === key(x.n))) continue;
        whole(b, x);
      } else if (x.k === 'sub') {
        if (!ids.has(x.id) && !names.has(key(x.n))) whole(b, x);
      } else if (x.k === 'top') {
        const at = topicAt.get((ids.get(String(x.s)) || x.s) + '|' + key(x.n));
        if (!at) whole(b, { ...x, ...s });
        else if (((x.x as number) || 0) > ((at.x as number) || 0) || (x.d && !at.d))
          out.push({ b, id: at.id, f: { x: x.x ?? null, d: x.d ?? null, r: x.r ?? null, rn: x.rn ?? null } });
      } else if (x.k === 'day') {
        if (!live(cloud[b]).some((y) => y.k === 'day' && y.d === x.d)) whole(b, x);
      } else if (['task', 'exam', 'contest', 'event'].includes(x.k)) {
        if (
          !live(cloud[b]).some(
            (y) => y.k === x.k && key(y.n) === key(x.n) && (y.d ?? y.due ?? '') === (x.d ?? x.due ?? ''),
          )
        )
          whole(b, { ...x, ...s });
      } else whole(b, { ...x, ...s });
    }
  return out;
}
