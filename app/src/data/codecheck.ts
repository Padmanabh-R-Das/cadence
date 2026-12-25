// The code check for the screens: asks GitHub, reads what is new, and keeps what was found until the student answers.

import { computed, signal } from '@preact/signals';
import {
  checkCode,
  chooseRepo,
  indexOf,
  isCode,
  saveCheck,
  toRead,
  waitingFor,
  type Check,
} from '../model/parts/codecheck';
import { trackOn } from '../model/parts/practice';
import type { Repo } from '../model/parts/types';
import { listRepo, readFiles, readRepo, type Trouble } from './github';
import { loadNumbers, loadTracks, parts, tracks } from './parts';
import { change, today, world } from './store';

export const reading = signal(false);
export const trouble = signal<{ why: Trouble | 'none'; say: string } | null>(null);
/** What the last reading on this device showed. What waits for an answer is kept with the plan instead. */
export const result = signal<Check | null>(null);
/** The lists that are on, or all of them when practice is off: a file may still tell something about a topic. */
const lists = computed(() => {
  const on = tracks.value.filter((d) => trackOn(world.value, parts.value, d.id));
  return on.length ? on : tracks.value;
});
export const waits = computed(() => waitingFor(parts.value.repo, world.value, indexOf(tracks.value)));

/** Reads the repository now. A new name is only kept when GitHub knows it, so that a typo never replaces a good one. */
export async function readNow(typed?: string) {
  if (reading.value) return;
  const old = parts.value.repo,
    at = readRepo(typed ?? old?.n ?? ''),
    name = at ? `${at.user}/${at.repo}` : typed || '',
    fresh = !old || old.n.toLowerCase() !== name.toLowerCase(),
    base: Repo = fresh ? { id: 'repo', k: 'repo', n: name } : old!;
  reading.value = true;
  trouble.value = null;
  try {
    const get = (u: string, o?: { headers?: Record<string, string> }) => fetch(u, o),
      l = await listRepo(name, base.et || null, get, Date.now());
    if (!l.ok) {
      trouble.value = l;
      return;
    }
    // the lists may already be on the device. Without them only Striver's sheet is recognised.
    const numbers = await Promise.all([loadNumbers(), loadTracks()]).then(
      ([n]) => n,
      () => ({}),
    );
    const { read, later } = toRead(l.files, base),
      files = await readFiles(name, read, get),
      check = checkCode(files, world.value, indexOf(lists.value, numbers), later),
      lost = files.filter((f) => f.text === undefined).length,
      save = saveCheck(base, files, check, l.etag, today.value);
    if (!l.same && !l.files.some((f) => isCode(f.path)))
      trouble.value = {
        why: 'none',
        say: `${name} is public, but it holds no C, C++, Java or Python file yet. Push one and read again.`,
      };
    if (lost)
      check.say.push(
        `${lost === 1 ? 'One file' : `${lost} files`} could not be fetched. The next reading tries again.`,
      );
    const f = Object.assign(
      {},
      ...(fresh ? chooseRepo(name, today.value).changes : []).map((c) => c.f),
      ...save.map((c) => c.f),
    );
    if (Object.keys(f).length) change([{ b: 'setup', id: base.id, f }], fresh ? `The code check reads ${name}` : '');
    result.value = check;
  } catch {
    trouble.value = { why: 'offline', say: 'No connection to GitHub. Nothing was lost, try again later.' };
  } finally {
    reading.value = false;
  }
}
