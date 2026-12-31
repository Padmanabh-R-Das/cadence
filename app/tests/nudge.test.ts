import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script, without types
import { message, run, tokenFrom } from '../scripts/nudge.mjs';

const day = Date.UTC(2027, 0, 4),
  now = day + 3 * 36e5 + 5 * 6e4; // 03:05 UTC, slot 6
const doc = (id: string, s: number, sent?: number) => ({
  document: {
    name: `projects/demo/databases/(default)/documents/push/${id}`,
    fields: { t: { stringValue: `token-of-${id}` }, s: { integerValue: String(s) }, ...(sent ? { sent: { integerValue: String(sent) } } : {}) },
  },
});
function fake(sendStatus: (body: string) => number) {
  const calls: { url: string; method: string; body?: string }[] = [];
  const f = async (url: string, o: { method: string; body?: string }) => {
    calls.push({ url, method: o.method, body: o.body });
    if (url.endsWith(':runQuery')) return { ok: true, json: async () => [doc('asha', 6), doc('ravi', 5, now - 36e5), doc('meera', 4), { readTime: 'x' }] };
    if (url.includes('messages:send')) {
      const s = sendStatus(o.body!);
      return { ok: s === 200, status: s, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  return { f, calls };
}
describe('the morning nudge job', () => {
  it('asks only for the half hours due, sends once to each device, and marks it sent', async () => {
    const { f, calls } = fake(() => 200);
    expect(await run('tok', f, now)).toEqual({ sent: 2, gone: 0, failed: 0 });
    expect(JSON.parse(calls[0].body!).structuredQuery.where.fieldFilter.value.arrayValue.values.map((v: { integerValue: string }) => v.integerValue)).toEqual(['6', '5', '4']);
    const sends = calls.filter((c) => c.url.includes('messages:send')).map((c) => JSON.parse(c.body!).message.token);
    expect(sends).toEqual(['token-of-asha', 'token-of-meera']); // ravi had it an hour ago
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.url)).toEqual([
      expect.stringContaining('push/asha?updateMask.fieldPaths=sent'),
      expect.stringContaining('push/meera?updateMask.fieldPaths=sent'),
    ]);
  });
  it('forgets a device whose address no longer works, and reports other failures', async () => {
    const { f, calls } = fake((b) => (b.includes('asha') ? 404 : 500));
    expect(await run('tok', f, now)).toEqual({ sent: 0, gone: 1, failed: 1 });
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual([expect.stringContaining('push/asha')]);
  });
  it('sends the same words to everyone, nothing from a plan', () => {
    const m = message('t').message;
    expect(m.webpush.data).toEqual({ title: 'Cadence', body: 'Your plan for today is ready. Open it when you start.', tag: 'cad-morning' });
    expect(Object.keys(m)).toEqual(['token', 'webpush']);
  });
  it('makes a signed request for a token from a service account key', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
    let sent = '';
    const t = await tokenFrom({ client_email: 'robot@demo.iam.gserviceaccount.com', private_key: privateKey }, async (_u: string, o: { body: string }) => {
      sent = o.body;
      return { ok: true, json: async () => ({ access_token: 'abc' }) };
    }, now);
    expect(t).toBe('abc');
    const jwt = decodeURIComponent(sent.split('assertion=')[1]).split('.');
    expect(JSON.parse(Buffer.from(jwt[1], 'base64url').toString())).toMatchObject({ iss: 'robot@demo.iam.gserviceaccount.com', exp: Math.floor(now / 1000) + 3600 });
  });
});
