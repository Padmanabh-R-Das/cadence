import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { create, derive, drop, linkOf, opened, refresh, retire, seal, unseal, type Io, type Link } from '../src/data/bridge';
import { readOps } from '../src/model/ops';

// made with Node's WebCrypto; companion/tests/test_cadence_ai.py reads the same file
const V = JSON.parse(readFileSync(new URL('../../companion/tests/seal_vectors.json', import.meta.url), 'utf8')) as {
  key: string;
  id: string;
  boxes: { text: string; n: string; c: string }[];
};
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

describe('the seal', () => {
  it('names the document and seals exactly as the script does', async () => {
    const d = await derive(V.key);
    expect(d.id).toBe(V.id);
    expect(d.id).toMatch(/^[A-Za-z0-9_-]{43}$/);
    for (const b of V.boxes) {
      expect(await seal(d, b.text, bytes(b.n))).toEqual({ c: b.c, n: b.n });
      expect(await unseal(d, b)).toBe(b.text);
    }
  });
  it('makes a new nonce each time, and refuses another name or key', async () => {
    const d = await derive(V.key),
      long = 'plan '.repeat(30000),
      [a, b] = [await seal(d, long), await seal(d, long)];
    expect(a.n).not.toBe(b.n);
    expect(await unseal(d, a)).toBe(long);
    await expect(unseal({ ...d, id: 'x'.repeat(43) }, a)).rejects.toThrow();
    await expect(unseal(await derive('y'.repeat(43)), a)).rejects.toThrow();
  });
});

/** A pretend database that behaves like the rules where it matters here. */
function database() {
  const docs = new Map<string, Record<string, unknown>>();
  let online = true;
  const net = () => {
    if (!online) throw new Error('offline');
  };
  const io: Io = {
    has: async (p) => (net(), docs.has(p)),
    set: async (p, f) => (net(), void docs.set(p, f)),
    update: async (p, f) => {
      net();
      if (!docs.has(p)) throw new Error('not there');
      docs.set(p, { ...docs.get(p), ...f });
    },
    remove: async (p) => (net(), void docs.delete(p)),
    list: async (p) => {
      net();
      if (!docs.has(p.replace(/\/inbox$/, ''))) throw new Error('refused');
      return [...docs.keys()].filter((k) => k.startsWith(p + '/')).map((k) => k.slice(p.length + 1));
    },
    take: async (p) => {
      net();
      const d = docs.get(p) || null;
      docs.delete(p);
      return d;
    },
  };
  return { docs, io, offline: (x = true) => (online = !x) };
}

const KEY = V.key,
  OLD = 'bridge/' + KEY,
  NEW = 'bridge/' + V.id,
  SNAP = '{"app":"Cadence"}';
const item = (f: Record<string, unknown> = {}) => ({ k: 'bridge', key: KEY, exp: Date.now() + 864e5, write: 1, ...f });
const plain = async (d: Record<string, unknown>) => JSON.parse(await unseal(await derive(KEY), d as never));

describe('from the old copy to the sealed one', () => {
  it('reads which copies there are from the plan', () => {
    expect(linkOf(item())).toMatchObject({ v2: false, old: true, write: true });
    expect(linkOf(item({ v: 2, old: 1 }))).toMatchObject({ v2: true, old: true });
    expect(linkOf(item({ v: 2 }))).toMatchObject({ v2: true, old: false });
    expect(linkOf(item({ del: 1 }))).toBeNull();
    expect(linkOf(undefined)).toBeNull();
  });

  it('makes the sealed copy, writes both, and drops the old one only when asked', async () => {
    const { docs, io } = database();
    docs.set(OLD, { owner: 'asha', snap: '{}' });
    let link = linkOf(item()) as Link;
    expect(await refresh(io, link, 'asha', SNAP)).toBe(true);
    expect(docs.get(OLD)!.snap).toBe(SNAP);
    expect(docs.get(NEW)).toMatchObject({ owner: 'asha', write: true, v: 2, exp: link.exp });
    expect(Object.keys(docs.get(NEW)!).sort()).toEqual(['c', 'exp', 'n', 'owner', 'v', 'write']);
    expect(JSON.stringify([...docs.get(NEW)!.c as string])).not.toContain('Cadence');
    expect(await plain(docs.get(NEW)!)).toEqual({ app: 'Cadence', old_copy: true });

    link = linkOf(item({ v: 2, old: 1 })) as Link;
    expect(await refresh(io, link, 'asha', '{"app":"Cadence","n":2}')).toBe(false);
    expect(JSON.parse(docs.get(OLD)!.snap as string).n).toBe(2);
    expect((await plain(docs.get(NEW)!)).n).toBe(2);

    // a script has connected: both are still written, and the sealed copy stops asking for an answer
    link = linkOf(item({ v: 2, old: 1, seen: 1, was: 1 })) as Link;
    expect(link).toMatchObject({ old: true, seen: true });
    await refresh(io, link, 'asha', '{"app":"Cadence","n":3}');
    expect(JSON.parse(docs.get(OLD)!.snap as string).n).toBe(3);
    expect(await plain(docs.get(NEW)!)).toEqual({ app: 'Cadence', n: 3 });

    // the student removes it: changes an old script left are applied first
    docs.set(OLD + '/inbox/03', { ops: '[1]' });
    const said = await seal(await derive(KEY), '[{"do":"sealed"}]');
    expect(await opened(link, true, { ...said })).toEqual({ ops: '', signal: true });
    const applied: string[] = [];
    expect(await retire(io, link, (o) => applied.push(o))).toBe(true);
    expect(applied).toEqual(['[1]']);
    expect([...docs.keys()]).toEqual([NEW]);

    // what another device then reads from the plan: nothing writes the old copy again
    link = linkOf(item({ v: 2, was: 1 })) as Link;
    expect(link).toMatchObject({ old: false, seen: false, was: true });
    await refresh(io, link, 'asha', SNAP);
    expect(await plain(docs.get(NEW)!)).toEqual({ app: 'Cadence' });
    expect(docs.has(OLD)).toBe(false);
  });

  it('never brings a revoked or expired key back', async () => {
    const { docs, io } = database();
    await expect(refresh(io, linkOf(item()) as Link, 'asha', SNAP)).rejects.toThrow();
    await expect(refresh(io, linkOf(item({ v: 2 })) as Link, 'asha', SNAP)).rejects.toThrow();
    expect(docs.size).toBe(0);
    docs.set(OLD, { snap: '{}' });
    await refresh(io, linkOf(item({ exp: 1 })) as Link, 'asha', SNAP);
    expect(docs.has(NEW)).toBe(false);
  });

  it('keeps the old copy when there is no connection or the sealed one is refused', async () => {
    const { docs, io, offline } = database();
    docs.set(OLD, { snap: '{}' });
    const refused = { ...io, set: () => Promise.reject(new Error('permission-denied')) };
    await expect(refresh(refused, linkOf(item()) as Link, 'asha', SNAP)).rejects.toThrow();
    expect(docs.get(OLD)!.snap).toBe(SNAP);
    offline();
    expect(await retire(io, linkOf(item({ v: 2, old: 1 })) as Link, () => {})).toBe(false);
    expect(docs.has(OLD)).toBe(true);
  });

  it('starts a new key sealed only, and disconnect removes both copies with their inboxes', async () => {
    const { docs, io } = database();
    const link = linkOf(item({ v: 2 })) as Link;
    await create(io, link, 'asha', SNAP);
    expect([...docs.keys()]).toEqual([NEW]);
    docs.set(NEW + '/inbox/sealed', {});
    docs.set(OLD, {});
    docs.set(OLD + '/inbox/01', {});
    await drop(io, linkOf(item({ v: 2, old: 1 })) as Link);
    expect(docs.size).toBe(0);
  });

  it('drops a message that does not open, and the signal changes nothing in the plan', async () => {
    const link = linkOf(item({ v: 2 })) as Link;
    expect(await opened(link, true, { c: 'AAAA', n: 'AAAAAAAAAAAAAAAA' })).toEqual({ ops: '', signal: false });
    expect(await opened(link, true, { ops: '[{"do":"message"}]' })).toEqual({ ops: '', signal: false });
    expect(readOps([{ do: 'sealed' }])).toMatchObject({ ok: [], bad: [], lost: [] });
  });
});
