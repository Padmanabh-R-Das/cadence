// Small invented plans for the tests.
import { DEFAULT_ME } from '../src/data/store';
import type { Item, World } from '../src/model/types';

const T = '2027-01-18'; // a Monday
export function mk(o: Partial<World> = {}, me: Partial<World['me']> = {}): World {
  return {
    me: { ...DEFAULT_ME, made: T, ...me },
    busy: [],
    goals: [],
    subs: [],
    tops: [],
    tasks: [],
    dated: [],
    probs: new Map(),
    days: new Map(),
    did: [],
    cant: [],
    ...o,
  };
}
export const sub = (id: string, topics: number, m = 1, f: Partial<Item> = {}) => ({
  subs: [{ id, k: 'sub', n: id.toUpperCase(), sh: id, c: 0, cr: 3, hard: 2, o: 0, ...f }] as World['subs'],
  tops: Array.from({ length: topics }, (_, i) => ({
    id: `${id}${i}`,
    k: 'top',
    s: id,
    n: `${id} topic ${i}`,
    m,
    o: i,
  })) as World['tops'],
});
