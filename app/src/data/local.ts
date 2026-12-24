// What this device remembers, in IndexedDB. The app always reads and writes here first, so it opens instantly and works offline.
// The cloud copy is a second step (see cloud.ts) and never blocks the screen.

import { signal } from '@preact/signals';
import { createStore, del, entries, get, set } from 'idb-keyval';

let store: ReturnType<typeof createStore> | null = null;
const memory = new Map<string, unknown>();
const db = () => (store ||= createStore('cadence', 'kv'));

/** Private windows can refuse IndexedDB, and a full device refuses to write. The app then runs from memory and says so. */
export const durable = signal(true);

export async function read<T>(key: string): Promise<T | undefined> {
  try {
    return (await get(key, db())) as T | undefined;
  } catch {
    durable.value = false;
    return memory.get(key) as T | undefined;
  }
}
export async function write(key: string, value: unknown) {
  try {
    await set(key, value, db());
  } catch {
    durable.value = false;
    memory.set(key, value);
  }
}
export async function remove(key: string) {
  try {
    await del(key, db());
  } catch {
    memory.delete(key);
  }
}
export async function list(prefix: string): Promise<[string, unknown][]> {
  try {
    return ((await entries(db())) as [string, unknown][]).filter(([k]) => String(k).startsWith(prefix));
  } catch {
    return [...memory].filter(([k]) => k.startsWith(prefix));
  }
}
/** Asks the browser not to clear this app's data when space runs low. */
export const askToKeep = () => {
  try {
    navigator.storage?.persist?.();
  } catch {
    /* not offered */
  }
};
