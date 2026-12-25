import { setMe } from '../data/actions';
import { world } from '../data/store';
import { glide, Icon } from './kit';

/** Light or dark, always in sight. The knob stands on the one that is on. */
export function LookSwitch() {
  const t = world.value.me.theme,
    dark = t === 'dark' || (t !== 'light' && t !== 'paper' && matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark look"
      title={dark ? 'Change to light' : 'Change to dark'}
      class="look"
      onClick={() => glide(() => setMe({ theme: dark ? 'light' : 'dark' }))}
    >
      <Icon n="sun" size={18} />
      <Icon n="moon" size={18} />
    </button>
  );
}
