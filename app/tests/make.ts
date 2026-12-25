// Small worlds for tests.
import { DEFAULT_ME } from '../src/data/store';
import type { World } from '../src/model/types';

export const mk = (o: Partial<World> = {}, me: Partial<World['me']> = {}): World => ({
  me: { ...DEFAULT_ME, made: '2027-01-01', ...me },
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
});
