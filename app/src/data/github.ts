// Fetches what a student pushed to a public repository, without a key and without signing in.
// One request brings the whole list of files. The text of new files comes from GitHub's file server, which has no hourly limit
// of its own. GitHub allows 60 requests an hour without a key, so the list is asked for with its version (ETag).

import type { PushedFile } from '../model/parts/codecheck';

export type Fetch = (url: string, o?: { headers?: Record<string, string> }) => Promise<Response>;
export type Trouble = 'name' | 'user' | 'repo' | 'empty' | 'limit' | 'offline' | 'other';
export type Listing =
  | { ok: true; same: boolean; etag: string | null; files: PushedFile[]; partial: boolean }
  | { ok: false; why: Trouble; say: string };

const API = 'https://api.github.com',
  RAW = 'https://raw.githubusercontent.com';
const USER = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i,
  REPO = /^[\w.-]{1,100}$/;

/** Reads "user/repo", a link, or a clone address. Null when it is none of them. */
export function readRepo(text: string): { user: string; repo: string } | null {
  const m = text
    .trim()
    .replace(/^git@github\.com:/i, '')
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/[?#].*$/, '')
    .split('/');
  const user = m[0] || '',
    repo = (m[1] || '').replace(/\.git$/i, '');
  return USER.test(user) && REPO.test(repo) && !/^\.+$/.test(repo) ? { user, repo } : null;
}

const fail = (why: Trouble, say: string): Listing => ({ ok: false, why, say });
/** Says when GitHub answers again, in minutes from now. */
function limited(r: Response, now: number): Listing | null {
  const left = r.headers.get('x-ratelimit-remaining'),
    wait = Number(r.headers.get('retry-after')) || 0;
  if (r.status !== 429 && !(r.status === 403 && (left === '0' || wait))) return null;
  const until = wait ? wait * 1000 : Number(r.headers.get('x-ratelimit-reset') || 0) * 1000 - now,
    min = Math.ceil(until / 6e4);
  return fail(
    'limit',
    `GitHub answers only so many questions an hour. Try again in ${min > 0 && min <= 90 ? `${min}\u00a0minute${min === 1 ? '' : 's'}` : 'an hour'}.`,
  );
}

/** The list of files of a public repository. With the last version, GitHub may answer that nothing changed. */
export async function listRepo(name: string, etag: string | null, get: Fetch, now: number): Promise<Listing> {
  const at = readRepo(name);
  if (!at) return fail('name', 'Write it like this: your GitHub name, a slash, and the repository.');
  const { user, repo } = at,
    headers = { Accept: 'application/vnd.github+json' };
  try {
    const r = await get(`${API}/repos/${user}/${encodeURIComponent(repo)}/git/trees/HEAD?recursive=1`, {
      headers: { ...headers, ...(etag ? { 'If-None-Match': etag } : {}) },
    });
    if (r.status === 304) return { ok: true, same: true, etag, files: [], partial: false };
    const stop = limited(r, now);
    if (stop) return stop;
    if (r.status === 409) return fail('empty', 'This repository is empty. Push a file first.');
    if (r.status === 404) {
      // GitHub gives the same answer for "private" and for "not there", so ask once whether the name is right
      const u = await get(`${API}/users/${user}`, { headers });
      if (u.status === 404) return fail('user', `There is no one called ${user} on GitHub. Check the spelling.`);
      return (
        limited(u, now) ||
        fail(
          'repo',
          `${user} has no public repository called ${repo}. It may be private, or spelled differently. Cadence can only read public ones.`,
        )
      );
    }
    if (!r.ok) return fail('other', 'GitHub could not answer just now. Try again later.');
    const j = (await r.json()) as { tree?: unknown; truncated?: boolean };
    const files = (Array.isArray(j.tree) ? j.tree : []).flatMap((x: Record<string, unknown>) =>
      x && x.type === 'blob' && typeof x.path === 'string' && typeof x.sha === 'string'
        ? [{ path: x.path, sha: x.sha, size: Number(x.size) || 0 }]
        : [],
    );
    return { ok: true, same: false, etag: r.headers.get('etag'), files, partial: !!j.truncated };
  } catch {
    return fail('offline', 'No connection to GitHub. Nothing was lost, try again later.');
  }
}

/** Brings the text of these files, a few at a time. A file that can't be read simply has no text. */
export async function readFiles(name: string, files: PushedFile[], get: Fetch): Promise<PushedFile[]> {
  const at = readRepo(name);
  if (!at) return files;
  const out = [...files];
  let next = 0;
  const work = async () => {
    while (next < out.length) {
      const i = next++,
        f = out[i];
      if (!f.size) {
        out[i] = { ...f, text: '' };
        continue;
      }
      if (f.size > 60000) {
        out[i] = { ...f, text: undefined };
        continue;
      }
      try {
        const r = await get(`${RAW}/${at.user}/${at.repo}/HEAD/${f.path.split('/').map(encodeURIComponent).join('/')}`);
        if (r.ok) out[i] = { ...f, text: await r.text() };
      } catch {
        /* the next check tries again */
      }
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return out;
}
