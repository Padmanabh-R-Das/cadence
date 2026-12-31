// The public address of Cadence's database. These values are not secrets: every visitor's browser needs them.
// What protects the data is firestore.rules, which lets each account read and write only its own plan.
export const firebaseConfig = {
  apiKey: 'AIzaSyDNhSxVmhG285rLXZ5x-ddya065OBubpp0',
  authDomain: 'cadence-today.firebaseapp.com',
  projectId: 'cadence-today',
  appId: '1:459053019442:web:aaf96d3ebfc6a011e3272b',
  messagingSenderId: '459053019442',
};
/**
 * The public half of the key that lets Cadence's scheduled job send a morning nudge to a closed app. Set as the repository
 * variable VAPID_PUBLIC_KEY; until then the nudge is not offered and only reminders while Cadence is open work.
 */
export const VAPID = (import.meta.env.VITE_VAPID_KEY as string | undefined) || '';
/** Tests run against a local copy of the database. */
export const emulator = import.meta.env.VITE_EMULATOR === '1';
if (emulator)
  Object.assign(firebaseConfig, {
    apiKey: 'demo',
    authDomain: 'demo-cadence.firebaseapp.com',
    projectId: 'demo-cadence',
    appId: 'demo',
  });
export const accountsOn = !!firebaseConfig.projectId;
export const REST = `${emulator ? 'http://127.0.0.1:8180' : 'https://firestore.googleapis.com'}/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;
/**
 * Raised only when the stored shape changes. Older apps then refuse to write. 2: a bucket may hold sealed items (a locked
 * plan). A bucket is written as 1 until it is locked once; then it stays 2, so an older app can't write plain text into it.
 */
export const SCHEMA = 2;
/** Refreshed every six hours by a job in the repository, which publishes it there. */
export const CONTESTS = emulator
  ? 'data/contests.json'
  : 'https://padmanabh-r-das.github.io/cadence/data/contests.json';
