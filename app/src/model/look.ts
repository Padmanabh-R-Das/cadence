// The look a student chose. `look` is a name, so that more looks can be added; each is one block of variables under
// [data-look] in styles.css. Anything not known here (a look from a newer version) shows as the living sky.
import type { Me } from './types';

export type Look = 'living' | 'plain';
export const lookName = (me: Partial<Me>): Look =>
  me.look ? (me.look === 'plain' ? 'plain' : 'living') : me.sky === 'calm' ? 'plain' : 'living';
/** "Quiet sky" during a session: the sky keeps its colour, without stars, sun or moon. */
export const quietSky = (me: Partial<Me>) => me.quiet === 1;
