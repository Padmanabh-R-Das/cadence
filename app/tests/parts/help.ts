// Builds a student from stored rows the way the app does, so that the tests read exactly what the screens would read.
import tracksRaw from '../../src/content/tracks.json';
import { allTracks } from '../../src/content/tracks';
import { apply } from '../../src/data/merge';
import { buckets, DEFAULT_ME, world } from '../../src/data/store';
import type { Act } from '../../src/model/parts/shared';
import { partsOf } from '../../src/model/parts/types';
import type { Buckets, Change, Flat } from '../../src/model/types';

export const T = '2027-01-18'; // a Monday
export const TRACKS = allTracks(tracksRaw);
export const track = (id: string) => TRACKS.find((t) => t.id === id)!;

export class Student {
  b: Buckets = {};
  at = 1;
  constructor(me: Record<string, Flat> = {}) {
    const { id: _, ...f } = DEFAULT_ME;
    void _;
    this.put('setup', 'me', { ...f, made: T, ...me });
  }
  put(b: string, id: string, f: Record<string, Flat>) {
    return this.do([{ b, id, f }]);
  }
  do(x: Act | Change[]) {
    const l = Array.isArray(x) ? x : x.changes;
    for (const c of l)
      for (const v of Object.values(c.f))
        if (v && typeof v === 'object' && !(Array.isArray(v) && v.every((y) => typeof y !== 'object')))
          throw new Error('not a flat field: ' + JSON.stringify(c));
    this.b = apply(this.b, l, ++this.at);
    return this;
  }
  get w() {
    buckets.value = this.b;
    return world.value;
  }
  private last: [Buckets, ReturnType<typeof partsOf>] | null = null;
  get p() {
    if (this.last?.[0] !== this.b) this.last = [this.b, partsOf(this.b)];
    return this.last[1];
  }
  subject(id: string, topics: number, m = 1, f: Record<string, Flat> = {}) {
    this.put('study', id, { k: 'sub', n: id.toUpperCase(), sh: id, c: 0, cr: 3, hard: 2, o: 0, ...f });
    for (let i = 0; i < topics; i++)
      this.put('study', `${id}${i}`, { k: 'top', s: id, n: `${id} topic ${i}`, m, o: i });
    return this;
  }
  exam(id: string, s: string, d: string, f: Record<string, Flat> = {}) {
    return this.put('events', id, { k: 'exam', n: `${s.toUpperCase()} exam`, s, d, rv: 3, ...f });
  }
}
/** Text a student reads: plain, whole, and without the signs the owner doesn't want. */
export function plain(x: string) {
  if (/[—–→←·]|undefined|null|NaN|\[object|  /.test(x)) throw new Error('not plain: ' + x);
  return x;
}
