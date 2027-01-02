// The menu: everything that isn't used daily, each in exactly one place.
import { lookName, quietSky } from '../../model/look';
import { canSignIn, state, user } from '../../data/account';
import { setMe } from '../../data/actions';
import { history, undo, world } from '../../data/store';
import { clock, iso, shortDate } from '../../model/dates';
import { face, openSignIn } from '../account';
import { Btn, Chips, closeSheet, Icon, openSheet, Switch } from '../kit';
import { replayTours } from '../tour';
import { flipSound, soundOn } from '../sound';
import { phone } from '../phone';
import { Times } from './times';
import { openAI } from './ai';
import { openPlanText } from '../plan-text';
import { openRemind } from './remind';
import { Install, installed } from './install';
import { Data } from './data';
import { linkSays, openCompanion } from '../companion';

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
export const openMenu = () => openSheet('Settings and your data', () => <Menu />);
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
        <Item
          t="Change the plan with AI"
          s="Works with ChatGPT, Gemini, Claude or any other"
          onClick={() => openAI()}
        />
        <Item t="Laptop companion" s={linkSays()} onClick={openCompanion} />
        <Item t="My plan as text" s="To copy, to send, or for your AI to read" onClick={() => openPlanText()} />
        <Item t="Phone reminders" s="A ring on this device, or in your calendar" onClick={openRemind} />
        <Item t="History" s="See what changed, and take it back" onClick={() => openSheet('History', () => <Hist />)} />
        <Item
          t="Look and sound"
          s={`${{ light: 'Light', paper: 'Light', dark: 'Dark' }[w.me.theme] || 'Follows your device'}, ${lookName(w.me) === 'plain' ? 'plain look' : 'living sky'}, sound ${soundOn.value ? 'on' : 'off'}`}
          onClick={() => openSheet('Look and sound', () => <Look />)}
        />
        {!installed() && (
          <Item
            t="Install the app"
            s="On this phone or laptop"
            onClick={() => openSheet('Install the app', () => <Install />)}
          />
        )}
        <Item t="Your data" s="Backup, account, delete" onClick={() => openSheet('Your data', () => <Data />)} />
        <Item
          t="About Cadence, and plans"
          s="What it does, and what it costs"
          onClick={() => {
            closeSheet(true);
            location.hash = '#about';
          }}
        />
        <Item
          t="Show me around"
          s="The short first look, once more"
          onClick={() => {
            closeSheet(true);
            location.hash = '#today';
            setTimeout(replayTours, 350);
          }}
        />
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
    <div class="field">
      <span>Light or dark</span>
      <Chips
        label="Light or dark"
        options={[
          ['system', 'Same as my device'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ]}
        value={world.value.me.theme === 'paper' ? 'light' : world.value.me.theme}
        onPick={(theme) => setMe({ theme })}
      />
    </div>
    <div class="field">
      <span>Look</span>
      <Chips
        label="Look"
        options={[
          ['living', 'Living sky'],
          ['plain', 'Plain'],
        ]}
        value={lookName(world.value.me)}
        onPick={(look) => setMe({ look })}
      />
    </div>
    <div class="field">
      <span>During a session</span>
      <Chips
        label="During a session"
        options={[
          ['full', 'Full sky'],
          ['quiet', 'Quiet sky'],
        ]}
        value={quietSky(world.value.me) ? 'quiet' : 'full'}
        onPick={(v) => setMe({ quiet: v === 'quiet' ? 1 : 0 })}
      />
    </div>
    <p class="soft">Living sky: the sky of the hour behind your pages. Quiet sky: while a session runs, its colour stays, without stars, sun or moon.</p>
    {!phone.value && <p class="soft">The switch with the moon, beside the pages, changes between light and dark too.</p>}
    <div class="row apart keep">
      <span class="grow">
        <b>Sound of the wheel</b>
        <br />
        <small class="soft">A soft tick while the wheel turns, two notes when the time is over.</small>
      </span>
      <Switch label="Sound of the wheel" on={soundOn.value} onFlip={flipSound} />
    </div>
  </div>
);
const RULES: [string, string][] = [
  ['What you fixed stays', 'An hour, a day or a weekday that you chose yourself goes before every rule.'],
  [
    'It never plans more than you chose',
    'Your hours are the limit. A day with too little free time gets less, and says so.',
  ],
  [
    'The exam that needs it most goes first',
    'Cadence compares the topics left with the days left, and mixes the subjects so that no day is all one thing.',
  ],
  [
    'Topics come back',
    'Two days after you learn one, you say it back with your notes closed. Then after 5, 14 and 30 days, or sooner when it was hard.',
  ],
  [
    'Only what you showed closes a task',
    'Three answers, an explanation, code, marks. A tick is your word: it counts too, and Cadence asks again a little sooner.',
  ],
  [
    'The last days belong to one exam',
    'New topics stop and everything else waits, until the exam is over or you say Ready.',
  ],
  ['A missed day costs nothing', 'The work is placed again. If something no longer fits, Cadence tells you early.'],
  ['One small thing keeps the day', 'That is the floor. Exam days and days off are never held against you.'],
];
const How = () => (
  <div class="stack">
    <p>
      Cadence fills your free time by a few fixed rules. No AI is involved, so the same facts always give the same plan.
      Why today looks as it does stands in the book, under How Today decides.
    </p>
    <ul class="stack tight">
      {RULES.map(([t, d]) => (
        <li class="say" key={t}>
          <b>{t}.</b> {d}
        </li>
      ))}
    </ul>
  </div>
);
