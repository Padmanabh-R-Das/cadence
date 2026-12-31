// The small part of accounts that every screen may look at. The heavy part (cloud.ts) is loaded only when it is needed.
import { signal } from '@preact/signals';
import { accountsOn } from '../config';

/** locked: the plan is locked and this device doesn't have its code yet. */
export type SyncState = 'off' | 'starting' | 'synced' | 'saving' | 'offline' | 'refused' | 'locked';
export const state = signal<SyncState>('off');
/** Whether this account's plan is locked (sealed on its devices). */
export const lockOn = signal(false);
export interface Person {
  uid: string;
  name: string;
  email: string;
  photo: string;
  ways: string[];
}
export const user = signal<Person | null>(null);
export const checked = signal(false);
export const bridge = signal<{ key: string; exp: number; write: boolean } | null>(null);

type Cloud = typeof import('./cloud');
export const cloud = signal<Cloud | null>(null);
let loading: Promise<Cloud> | null = null;
/** Loads accounts. Call it before showing the sign-in buttons, so that the tap itself can open the window. */
export const loadCloud = () =>
  (loading ||= import('./cloud')
    .then((m) => {
      cloud.value = m;
      return m;
    })
    .catch((e) => {
      loading = null;
      throw e;
    }));
export const canSignIn = accountsOn;
const FLAG = 'cadence-signed-in';
export const wasSignedIn = () => {
  try {
    return localStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
};
export const rememberSignedIn = (on: boolean) => {
  try {
    if (on) localStorage.setItem(FLAG, '1');
    else localStorage.removeItem(FLAG);
  } catch {
    /* fine */
  }
};
