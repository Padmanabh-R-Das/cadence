// The menu: everything that isn't used daily, each in exactly one place.
import { canSignIn, state, user } from '../../data/account';
import { setMe } from '../../data/actions';
import { history, undo, world } from '../../data/store';
import { clock, iso, shortDate } from '../../model/dates';
import { face, openSignIn } from '../account';
import { Btn, Chips, Icon, openSheet } from '../kit';
import { Times } from './times';
import { openAI } from './ai';
import { openRemind } from './remind';
import { Install, installed } from './install';
import { Data } from './data';

const SYNC: Record<string, string> = {
  off: '',
  starting: 'Getting your plan…',
  synced: 'Everything is saved to your account.',
  saving: 'Saving…',
  offline: 'You are offline. Changes are kept here and sent when you are back.',
  refused:
    "Your last changes haven't reached your account. They are safe on this device. Reload the page to try again.",
};

const Item = ({ t, s, onClick }: { t: string; s?: string; onClick: () => void }) => (
  <li>
    <button type="button" onClick={onClick}>
      <span>
        {t}
        {s && <small>{s}</small>}
      </span>
      <Icon n="on" size={18} />
    </button>
  </li>
);
export const openMenu = () => openSheet('Menu', () => <Menu />);
function Menu() {
  const u = user.value,
    w = world.value;
  return (
    <div class="stack">
      {u ? (
        <div class="row keep">
          <span class="face">{face()}</span>
          <span class="grow">
            <b>{u.name || u.email}</b>
            <br />
            <small class={state.value === 'refused' ? 'late' : 'soft'}>{SYNC[state.value]}</small>
          </span>
        </div>
      ) : (
        canSignIn && (
          <div class="say stack tight">
            <b>Your plan is only on this device</b>
            <p class="soft">Sign in to have it on your phone and laptop.</p>
            <Btn kind="main" onClick={() => openSignIn()}>
              Sign in
            </Btn>
          </div>
        )
      )}
      <ul class="menu">
        <Item
          t="Study times"
          s="When you study, how much, and your classes"
          onClick={() => openSheet('Study times', () => <Times />)}
        />
        <Item t="Change the plan with AI" s="Works with ChatGPT, Gemini, Claude or any other" onClick={openAI} />
        <Item t="Phone reminders" s="Put exams and study times in your calendar" onClick={openRemind} />
        <Item t="History" s="See what changed, and take it back" onClick={() => openSheet('History', () => <Hist />)} />
        <Item
          t="Look"
          s={{ system: 'Follows your device', light: 'Light', paper: 'Paper', dark: 'Dark' }[w.me.theme] || ''}
          onClick={() => openSheet('Look', () => <Look />)}
        />
        {!installed() && (
          <Item
            t="Install the app"
            s="On this phone or laptop"
            onClick={() => openSheet('Install the app', () => <Install />)}
          />
        )}
        <Item t="Your data" s="Backup, account, delete" onClick={() => openSheet('Your data', () => <Data />)} />
        <Item t="How Cadence plans" onClick={() => openSheet('How Cadence plans', () => <How />)} />
      </ul>
    </div>
  );
}

function Hist() {
  const l = history.value.filter((x) => x.label && x.label !== 'Undone');
  return (
    <ul class="list">
      {l.slice(0, 40).map((x) => (
        <li key={x.id} class="row apart keep">
          <span class="grow">
            {x.label}
            <br />
            <small class="soft">{`${shortDate(iso(new Date(x.at)))}, ${clock(new Date(x.at).getHours() * 60 + new Date(x.at).getMinutes())}`}</small>
          </span>
          {x.undone ? (
            <span class="soft">Undone</span>
          ) : (
            <Btn tight onClick={() => undo(x.id)}>
              Undo
            </Btn>
          )}
        </li>
      ))}
      {!l.length && <li class="empty">Changes you make on this device appear here.</li>}
    </ul>
  );
}
const Look = () => (
  <div class="stack">
    <Chips
      label="Look"
      options={[
        ['system', 'Same as my device'],
        ['light', 'Light'],
        ['paper', 'Paper'],
        ['dark', 'Dark'],
      ]}
      value={world.value.me.theme}
      onPick={(theme) => setMe({ theme })}
    />
    <p class="soft">Paper is warm, for long hours and evenings.</p>
  </div>
);
const How = () => (
  <div class="stack">
    <p>
      Cadence fills your free time by a few fixed rules. No AI is involved, so the same facts always give the same plan.
    </p>
    <ul class="stack tight">
      <li class="say">
        <b>It plans less than you have.</b> About 60% of your free time, because work takes longer than we expect.
      </li>
      <li class="say">
        <b>The tightest exam goes first.</b> It compares the work left with the days left, and mixes subjects so that no
        day is all one thing.
      </li>
      <li class="say">
        <b>Topics come back.</b> Two days after you learn one, you recall it with your notes closed, then after longer
        and longer gaps.
      </li>
      <li class="say">
        <b>Before an exam, new topics stop.</b> The last days are for mixed questions and one timed paper.
      </li>
      <li class="say">
        <b>A missed day costs nothing.</b> The work is placed again. If something no longer fits, Cadence says so.
      </li>
      <li class="say">
        <b>One done session makes the day count.</b>
      </li>
    </ul>
  </div>
);
