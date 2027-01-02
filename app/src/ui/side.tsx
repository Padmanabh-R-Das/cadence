// The fixed ground of Cadence on a laptop: its parts, the nearest dates, and the account. It never moves while the pages change.
import { setMe } from '../data/actions';
import { state, user } from '../data/account';
import { minute } from '../data/plan';
import { today, world } from '../data/store';
import { clock, dayShort, monthShort, shortDate } from '../model/dates';
import { lookName } from '../model/look';
import { face } from './account';
import { openExam, openTask } from './forms';
import { glide, Icon, Logo } from './kit';
import { openMenu } from './menu';
import { datesAhead } from './parts';
import { fold, folded } from './size';
import { flipSound, soundOn } from './sound';

export const SAVED = {
  off: 'Saved on this device',
  starting: 'Getting your plan…',
  synced: 'Saved to your account',
  saving: 'Saving…',
  offline: 'Offline, saved here',
  refused: 'Not saved online',
  locked: 'Locked: type your code',
};
const left = (n: number) => (n === 0 ? 'Today' : `${n} d`);
export function Side({ tabs, at, small, add }: { tabs: readonly (readonly [string, string])[]; at: string; small: boolean; add: () => void }) {
  const now = today.value,
    u = user.value,
    t = world.value.me.theme,
    dark = t === 'dark' || (t !== 'light' && t !== 'paper' && matchMedia('(prefers-color-scheme: dark)').matches),
    dates = small ? [] : datesAhead().slice(0, 4);
  return (
    <aside class={`dock ${small ? 'small' : ''}`}>
      <a class="side-home" href="#today" aria-label="Cadence, Today">
        <Logo />
        {!small && <b>Cadence</b>}
      </a>
      <button type="button" class="btn side-add" onClick={add} title={small ? 'Add anything' : undefined} aria-label={small ? 'Add anything' : undefined}>
        <Icon n="plus" size={18} />
        {!small && 'Add'}
      </button>
      <nav aria-label="Parts of Cadence">
        {tabs.map(([k, n]) => (
          <a key={k} class="side-tab" href={`#${k}`} aria-current={k === at ? 'page' : undefined} title={small ? n : undefined} aria-label={small ? n : undefined}>
            <Icon n={k} size={20} />
            {!small && n}
          </a>
        ))}
      </nav>
      {dates.length > 0 && (
        <section class="side-dates" aria-label="Coming up">
          <h2>Coming up</h2>
          <ul>
            {dates.map((x) => (
              <li key={(x.e || x.t)!.id}>
                <button type="button" title={`${x.name}, ${shortDate(x.d)}`} onClick={() => (x.e ? openExam(x.e) : openTask(x.t!))}>
                  <b class={x.n <= 3 ? 'soon' : ''}>{left(x.n)}</b>
                  <span>{x.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div class="side-end">
        <div class="side-tools">
          <button type="button" class="icon" role="switch" aria-checked={dark} aria-label="Dark look" title={dark ? 'Change to light' : 'Change to dark'} onClick={() => glide(() => setMe({ theme: dark ? 'light' : 'dark' }))}>
            <Icon n={dark ? 'moon' : 'sun'} size={19} />
          </button>
          <button type="button" class="icon" role="switch" aria-checked={lookName(world.value.me) === 'living'} aria-label="Living sky" title={lookName(world.value.me) === 'plain' ? 'Look: plain. Change to the living sky' : 'Look: living sky. Change to plain'} onClick={() => glide(() => setMe({ look: lookName(world.value.me) === 'plain' ? 'living' : 'plain' }))}>
            <Icon n={lookName(world.value.me) === 'plain' ? 'plain' : 'sky'} size={19} />
          </button>
          <button type="button" class="icon sound" aria-pressed={soundOn.value} aria-label="Sound of the wheel" title={soundOn.value ? 'Sound is on' : 'Sound is off'} onClick={flipSound}>
            <Icon n={soundOn.value ? 'sound' : 'mute'} size={19} />
          </button>
          <button type="button" class="icon" aria-expanded={!folded.value} aria-label={folded.value ? 'Show the names' : 'Fold this column'} title={folded.value ? 'Show the names' : 'Fold this column'} onClick={() => fold(!folded.value)}>
            <Icon n={folded.value ? 'on' : 'back'} size={19} />
          </button>
        </div>
        <button type="button" class="side-me" onClick={openMenu} aria-label={u ? `Settings, ${u.name || u.email}. ${SAVED[state.value]}` : 'Settings'} title="Settings">
          <span class="face">{face() || <Icon n="gear" size={20} />}</span>
          {!small && (
            <span>
              <b>{u ? u.name || u.email : 'Settings'}</b>
              <small>
                {dayShort(now)} {Number(now.slice(8))} {monthShort(now)}, {clock(minute.value)}
              </small>
            </span>
          )}
        </button>
      </div>
    </aside>
  );
} // prettier-ignore
