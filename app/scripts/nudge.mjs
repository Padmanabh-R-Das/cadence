// Sends the morning nudges. Run every half hour by .github/workflows/nudge.yml. It reads only the push collection, never a
// plan, and every nudge says the same words, so it holds nothing from anyone's plan.
// Needs either ACCESS_TOKEN (from the repository's Google sign-in) or FCM_SERVICE_ACCOUNT (a service account's JSON key).
import { createSign } from 'node:crypto';
import { dueNudges, NUDGE, slotsFor } from '../src/model/remind.ts';

const PROJECT = process.env.PROJECT || 'cadence-today';
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const SCOPES = 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging';

const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
/** A short-lived access token from a service account's key, without any library. */
export async function tokenFrom(sa, fetcher = fetch, now = Date.now()) {
  const iat = Math.floor(now / 1000),
    head = b64({ alg: 'RS256', typ: 'JWT' }),
    body = b64({ iss: sa.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }),
    sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key, 'base64url');
  const r = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${head}.${body}.${sig}`,
  });
  if (!r.ok) throw new Error(`token: ${r.status}`);
  return (await r.json()).access_token;
}
/** The message for one device: data only, so Cadence's own service worker shows it. */
export const message = (token) => ({
  message: { token, webpush: { headers: { Urgency: 'normal', TTL: '14400' }, data: { ...NUDGE } } },
});
/** One run. Returns what it did, for the log and for tests. */
export async function run(token, fetcher = fetch, now = Date.now()) {
  const auth = { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    q = await fetcher(`${DOCS}:runQuery`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'push' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 's' },
              op: 'IN',
              value: { arrayValue: { values: slotsFor(now).map((s) => ({ integerValue: String(s) })) } },
            },
          },
        },
      }),
    });
  if (!q.ok) throw new Error(`read: ${q.status}`);
  const all = (await q.json())
      .filter((x) => x.document)
      .map(({ document: d }) => ({
        name: d.name,
        id: d.name.split('/').pop(),
        t: d.fields.t?.stringValue,
        s: Number(d.fields.s?.integerValue),
        sent: d.fields.sent ? Number(d.fields.sent.integerValue) : undefined,
      })),
    out = { sent: 0, gone: 0, failed: 0 };
  for (const x of dueNudges(all, now)) {
    const r = await fetcher(`https://fcm.googleapis.com/v1/projects/${PROJECT}/messages:send`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify(message(x.t)),
    });
    const where = `https://firestore.googleapis.com/v1/${x.name}`;
    if (r.ok) {
      out.sent++;
      await fetcher(`${where}?updateMask.fieldPaths=sent`, {
        method: 'PATCH',
        headers: auth,
        body: JSON.stringify({ fields: { sent: { integerValue: String(now) } } }),
      });
    } else if (r.status === 404 || r.status === 410) {
      // the device's address no longer works: the app was removed or the browser's data cleared
      out.gone++;
      await fetcher(where, { method: 'DELETE', headers: auth });
    } else out.failed++;
  }
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const token =
    process.env.ACCESS_TOKEN ||
    (process.env.FCM_SERVICE_ACCOUNT && (await tokenFrom(JSON.parse(process.env.FCM_SERVICE_ACCOUNT))));
  if (!token) {
    console.log('Morning nudges are not switched on yet: no ACCESS_TOKEN or FCM_SERVICE_ACCOUNT. Nothing sent.');
    process.exit(0);
  }
  const r = await run(token);
  console.log(`Sent ${r.sent}, removed ${r.gone} old addresses, ${r.failed} failed.`);
  if (r.failed) process.exitCode = 1;
}
