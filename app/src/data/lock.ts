// Locking a plan (Privacy, B1): each item of a signed-in student's plan is sealed on their own device with AES-GCM before it
// leaves, so the database (and whoever runs it) holds only sealed text. The key comes from a code only the student keeps.
// A forgotten code means a new device can't open the plan; the devices that already hold it keep it, and can unlock it.
//
// Everything here runs in the browser's own WebCrypto. Nothing is sent anywhere by this file.

const C = globalThis.crypto;
const enc = new TextEncoder(),
  dec = new TextDecoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** A sealed item, as the database holds it: the sealed text, and when it last changed (for the clean-up of old deletions). */
export interface Sealed {
  e: string;
  u?: number;
  del?: 1;
}
/** The plain item that says a plan is locked, and lets a device check a typed code. It is never sealed itself. */
export interface LockItem {
  k: 'lock';
  salt: string;
  check: string;
}
export const LOCK_ID = 'lock';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L: easy to copy by hand

/** A new code: 24 letters and digits in six groups (about 119 bits), like "K7QM-9VX4-…". */
export function newCode(): string {
  const r = C.getRandomValues(new Uint8Array(24));
  const s = [...r].map((x) => ABC[x % ABC.length]).join('');
  return s.match(/.{4}/g)!.join('-');
}
/** A code as typed: spaces, small letters and missing dashes are forgiven. */
export const tidy = (code: string) =>
  code
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .match(/.{1,4}/g)
    ?.join('-') || '';
export const newSalt = () => b64(C.getRandomValues(new Uint8Array(16)));

/** The key, from the code and the plan's salt. Slow on purpose, so that guessing codes is slow too. */
export async function keyFrom(code: string, salt: string): Promise<CryptoKey> {
  const base = await C.subtle.importKey('raw', enc.encode(tidy(code)), 'PBKDF2', false, ['deriveKey']);
  return C.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(salt), iterations: 210000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );
}
export const keepKey = async (k: CryptoKey) => JSON.stringify(await C.subtle.exportKey('jwk', k));
export const takeKey = (s: string) =>
  C.subtle.importKey('jwk', JSON.parse(s), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);

async function sealText(k: CryptoKey, t: string): Promise<string> {
  const iv = C.getRandomValues(new Uint8Array(12)),
    ct = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(t)));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return b64(out);
}
async function openText(k: CryptoKey, s: string): Promise<string> {
  const all = unb64(s);
  return dec.decode(await C.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, k, all.slice(12)));
}
/** An item, sealed. Its id stays outside (the database needs it to merge), its last change too, and whether it is deleted. */
export async function seal(k: CryptoKey, item: Record<string, unknown>): Promise<Sealed> {
  const { id: _id, ...rest } = item;
  return { e: await sealText(k, JSON.stringify(rest)), ...(item.u ? { u: Number(item.u) } : {}), ...(item.del ? { del: 1 } : {}) };
}
export async function unseal(k: CryptoKey, x: Sealed): Promise<Record<string, unknown>> {
  return JSON.parse(await openText(k, x.e));
}
export const isSealed = (x: unknown): x is Sealed => !!x && typeof (x as Sealed).e === 'string';

export async function lockItem(k: CryptoKey, salt: string): Promise<LockItem> {
  return { k: 'lock', salt, check: await sealText(k, 'cadence-ok') };
}
/** Whether a typed code opens this plan. */
export async function opens(k: CryptoKey, lock: LockItem): Promise<boolean> {
  try {
    return (await openText(k, lock.check)) === 'cadence-ok';
  } catch {
    return false;
  }
}

type Items = Record<string, Record<string, unknown>>;
/** Every item of a bucket, sealed (the lock item in setup stays plain). */
export async function sealAll(k: CryptoKey, b: string, items: Items): Promise<Record<string, Sealed | Record<string, unknown>>> {
  const out: Record<string, Sealed | Record<string, unknown>> = {};
  for (const [id, x] of Object.entries(items)) out[id] = b === 'setup' && id === LOCK_ID ? x : await seal(k, x);
  return out;
}
/** Every item of a bucket, opened. Plain items (from before the lock, or the lock item) pass as they are. */
export async function openAll(k: CryptoKey | null, items: Record<string, unknown>): Promise<Items> {
  const out: Items = {};
  for (const [id, x] of Object.entries(items || {})) {
    if (!x || typeof x !== 'object') continue;
    if (isSealed(x)) {
      if (!k) throw Object.assign(new Error('locked'), { code: 'locked' });
      out[id] = { ...(await unseal(k, x)), ...(x.u ? { u: x.u } : {}) };
    } else out[id] = x as Record<string, unknown>;
  }
  return out;
}
/** Two copies of a plan hold the same items, field for field: what proves that a lock (or its undoing) lost nothing. */
export function same(a: Record<string, Items>, b: Record<string, Items>): string[] {
  const bad: string[] = [],
    norm = (x: unknown) => JSON.stringify(x);
  for (const bk of new Set([...Object.keys(a), ...Object.keys(b)]))
    for (const id of new Set([...Object.keys(a[bk] || {}), ...Object.keys(b[bk] || {})])) {
      if (bk === 'setup' && id === LOCK_ID) continue;
      const x = a[bk]?.[id],
        y = b[bk]?.[id];
      if (!x || !y) bad.push(`${bk}/${id}`);
      else {
        const { u: _u1, id: _i1, ...xx } = x,
          { u: _u2, id: _i2, ...yy } = y;
        if (norm(sortDeep(xx)) !== norm(sortDeep(yy))) bad.push(`${bk}/${id}`);
      }
    }
  return bad;
}
function sortDeep(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(sortDeep);
  if (x && typeof x === 'object') return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortDeep((x as Record<string, unknown>)[k])]));
  return x;
}
