// Joins the parts beside the plan (practice, code check, goals, week, log, changes) to the stored data.
// The two larger files are fetched only when a screen asks for them: loadTracks() on Practice, loadNumbers() on the code check.

import { computed, signal } from '@preact/signals';
import { allTracks } from '../content/tracks';
import type { TrackDef } from '../model/parts/practice';
import type { Act } from '../model/parts/shared';
import { partsOf } from '../model/parts/types';
import { buckets, change } from './store';

export const parts = computed(() => partsOf(buckets.value));

/** A2Z alone until loadTracks has brought the other four. */
export const tracks = signal<TrackDef[]>(allTracks());
let coming: Promise<TrackDef[]> | null = null;
export const loadTracks = () =>
  (coming ||= import('../content/tracks.json').then(
    (x) => (tracks.value = allTracks(x.default)),
    (e) => {
      coming = null; // no connection: the next visit tries again
      throw e;
    },
  ));
/** The LeetCode number of every problem on the tracks, for files named "1.py". */
export const loadNumbers = (): Promise<Record<string, string>> =>
  import('../content/lcnumbers.json').then((x) => x.default as Record<string, string>);

/** One tap, one call: everything an action changes goes in one step that can be undone. */
export const run = (a: Act) => (a.changes.length ? change(a.changes, a.say) : '');
