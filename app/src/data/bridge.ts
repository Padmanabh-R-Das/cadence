// The copy of the plan that a student's own script reads: how it is sealed, and how an old unsealed one is replaced.
// Nothing here knows Firestore: cloud.ts gives it the few things it can do (Io), and the tests give it a pretend database.
//
// Version 1: bridge/<key> held the plan as plain text, and the key was the document's name.
// Version 2: the name and the sealing key are both made from the key with SHA-256, so the database never sees the key, and
// the plan and every message are sealed with AES-256-GCM. companion/cadence_ai.py does the same and must stay in step.

const enc = new TextEncoder();
const b64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)));

export interface Box {
  c: string;
  n: string;
}
export interface Sealer {
  id: string;
  aes: CryptoKey;
}
export async function derive(key: string): Promise<Sealer> {
  const id = b64(await sha('cadence-bridge-id|' + key))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
    .slice(0, 43);
  const aes = await crypto.subtle.importKey('raw', await sha('cadence-bridge-seal|' + key), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
  return { id, aes };
}
/** The document's name is sealed in as well, so a box can't be moved under another name. */
const gcm = (d: Sealer, iv: Uint8Array<ArrayBuffer>) => ({ name: 'AES-GCM', iv, additionalData: enc.encode(d.id) });
export async function seal(d: Sealer, text: string, nonce?: Uint8Array<ArrayBuffer>): Promise<Box> {
  const n = nonce || crypto.getRandomValues(new Uint8Array(12));
  return { c: b64(new Uint8Array(await crypto.subtle.encrypt(gcm(d, n), d.aes, enc.encode(text)))), n: b64(n) };
}
export async function unseal(d: Sealer, x: Box): Promise<string> {
  return new TextDecoder().decode(await crypto.subtle.decrypt(gcm(d, unb64(x.n)), d.aes, unb64(x.c)));
}

// ── which copies exist ───────────────────────────────────────────────────
export interface Link {
  key: string;
  exp: number;
  write: boolean;
  /** the sealed copy has been made */
  v2: boolean;
  /** the old unsealed copy is still there */
  old: boolean;
  /** a script has said that it reads the sealed copy, while the old one is still there */
  seen: boolean;
  /** the key is from before sealing, so the database has seen it */
  was: boolean;
}
/** From the plan's own "bridge" item. One made before sealing has no v. */
export function linkOf(x: Record<string, unknown> | undefined): Link | null {
  if (!x || x.del || !x.key) return null;
  const v2 = x.v === 2;
  const old = !v2 || x.old === 1;
  return { key: String(x.key), exp: Number(x.exp), write: x.write === 1, v2, old, seen: old && x.seen === 1, was: old || x.was === 1 };
}

export interface Io {
  /** asked of the server, never of what the device remembers */
  has(path: string): Promise<boolean>;
  /** writes the whole document; the server's time is added as "at" */
  set(path: string, f: Record<string, unknown>): Promise<void>;
  /** changes a document that is there, and fails if it isn't */
  update(path: string, f: Record<string, unknown>): Promise<void>;
  remove(path: string): Promise<void>;
  /** the names of the documents in a collection, asked of the server */
  list(path: string): Promise<string[]>;
  /** reads a document and removes it in one step, so that only one device gets it */
  take(path: string): Promise<Record<string, unknown> | null>;
}
const oldPath = (l: Link) => 'bridge/' + l.key;

/** The sealed snapshot says when an old copy is around and no script has answered yet: that makes a new script say "sealed". */
const withNote = (snap: string, old: boolean) => (old ? JSON.stringify({ ...JSON.parse(snap), old_copy: true }) : snap);

export async function create(io: Io, l: Link, owner: string, snap: string) {
  const d = await derive(l.key);
  await io.set('bridge/' + d.id, {
    owner,
    exp: l.exp,
    write: l.write,
    v: 2,
    ...(await seal(d, withNote(snap, l.old && !l.seen))),
  });
}

/**
 * Brings the copies up to date. Returns true when this call made the sealed copy for an old key.
 * Only update() touches a copy that should be there: a phone that was offline must not bring a revoked key back to life.
 * For the same reason a sealed copy is made only while the server still holds the old one.
 */
export async function refresh(io: Io, l: Link, owner: string, snap: string): Promise<boolean> {
  let made = false,
    failed: unknown = null;
  // the old copy first, and on its own: whatever goes wrong with the new one, the student's running script keeps working
  if (l.old) await io.update(oldPath(l), { snap }).catch((e) => (failed = e));
  if (l.v2) {
    const d = await derive(l.key);
    await io.update('bridge/' + d.id, await seal(d, withNote(snap, l.old && !l.seen)) as unknown as Record<string, unknown>);
  } else if (l.exp > Date.now() && (await io.has(oldPath(l)))) {
    await create(io, l, owner, snap);
    made = true;
  }
  if (failed) throw failed;
  return made;
}

/** One message of the sealed inbox, or of the old one. Anything that can't be opened is dropped. */
export async function opened(
  l: Link,
  sealed: boolean,
  m: Record<string, unknown> | null,
): Promise<{ ops: string; signal: boolean }> {
  const none = { ops: '', signal: false };
  if (!m) return none;
  if (!sealed) return { ops: String(m.ops || ''), signal: false };
  try {
    const ops = await unseal(await derive(l.key), { c: String(m.c), n: String(m.n) });
    const list = JSON.parse(ops) as unknown;
    if (!Array.isArray(list)) return none;
    const rest = list.filter((x) => (x as { do?: unknown })?.do !== 'sealed');
    return { ops: rest.length ? JSON.stringify(rest) : '', signal: rest.length < list.length };
  } catch {
    return none;
  }
}

async function drainOld(io: Io, l: Link, apply: (ops: string) => void) {
  for (const id of await io.list(oldPath(l) + '/inbox')) {
    const got = await opened(l, false, await io.take(`${oldPath(l)}/inbox/${id}`));
    if (got.ops) apply(got.ops);
  }
}
/**
 * Only when the student asks for it: other copies of the script may still read the old one. Changes still waiting in the
 * old inbox are applied first. Returns false when it couldn't (no connection).
 */
export async function retire(io: Io, l: Link, apply: (ops: string) => void): Promise<boolean> {
  try {
    if (await io.has(oldPath(l))) {
      await drainOld(io, l, apply);
      await io.remove(oldPath(l));
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes both copies with their inboxes. One that isn't there is passed over, and nothing is removed without an answer
 * from the server first: a removal made offline would keep the Disconnect button waiting.
 */
export async function drop(io: Io, l: Link) {
  for (const path of [oldPath(l), 'bridge/' + (await derive(l.key)).id]) {
    try {
      for (const id of await io.list(path + '/inbox')) await io.remove(`${path}/inbox/${id}`);
      await io.remove(path);
    } catch {
      /* already gone, or no connection */
    }
  }
}
