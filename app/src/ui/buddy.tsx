// The companion's panel (#companion): what is happening now, the few things to do about it, and a conversation with the
// program on the laptop. It is a small window there, and a look at the laptop from a phone. No AI is needed.
import { useEffect, useRef, useState } from 'preact/hooks';
import * as link_ from '../data/companion';
import { plan } from '../data/plan';
import { buckets, logOf, today, world } from '../data/store';
import { laptopPrefs, talks, type Bubble } from '../model/companion';
import { clock, long, minuteOf } from '../model/dates';
import type { Row } from '../model/planner';
import type { Screen } from '../model/more';
import { Face } from './hour';
import { Btn, Logo, val } from './kit';
import { pause, planned, running, setLevel, spent, stepsOf } from './live';
import { start } from '../data/session';
import { phone } from './phone';
import './buddy.css';

/** The messages of today, newest last. A message that was answered says with what; an old question offers nothing. */
export function Bubbles({ list, onChoice }: { list: Bubble[]; onChoice: (b: Bubble, choice: string) => void }) {
  return (
    <ol class="bd-chat" aria-label="Messages today">
      {list.map((b) => (
        <li key={b.id} class={b.who === 'me' ? 'me' : ''}>
          <span class="vh">{b.who === 'me' ? 'You: ' : 'Companion: '}</span>
          <p>{b.text}</p>
          {b.answered ? (
            <small class="bd-done">✓ {b.choices.find((c) => c.id === b.answered)?.label || b.answered}</small>
          ) : b.choices.length ? (
            <div class="bd-replies">
              {b.choices.map((c) => (
                <button type="button" class="chip" key={c.id} onClick={() => onChoice(b, c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** What the panel can offer with this link: the conversation needs a companion of 1.2.0 or later. */
export const gate = (paired: boolean, version: string): 'connect' | 'update' | 'talk' | 'wait' =>
  !paired ? 'connect' : !version ? 'wait' : talks(version) ? 'talk' : 'update';

const answer = async (b: Bubble, choice: string) => {
  const got = await link_.say({ reply: { id: b.id, choice } });
  if (got?.ok && got.url && (choice === 'back' || choice === 'start')) window.open(got.url, '_blank', 'noopener');
};

const todayRows = () =>
  plan.value.days[0]?.d === today.value ? plan.value.days[0].rows.filter((r) => r.type === 'session') : [];
const minuteNow = () => minuteOf(new Date(), world.value.me.flip);
/** The open rows of today that are not over, in the order of the day. */
const ahead = () => todayRows().filter((r) => !r.done && r.b > minuteNow() && r.key !== running.value?.key);

function Now() {
  const r = running.value,
    next = ahead()[0],
    due = next && next.a <= minuteNow();
  return (
    <section class="card bd-now" aria-label="Now">
      {r ? (
        <Face size={74} secs={spent.value} whole={planned(r)} steps={stepsOf(r)} marks={false} />
      ) : (
        <Face size={74} secs={0} whole={60} steps={[]} marks={false} />
      )}
      <p role="status">
        {r ? (
          <>
            <b>On: {r.n}</b>
            <span class="soft">{long(Math.floor(spent.value / 60))}</span>
          </>
        ) : due ? (
          <>
            <b>Planned now: {next.n}</b>
            <span class="soft">Not started yet</span>
          </>
        ) : (
          <>
            <b>Nothing planned now</b>
            <span class="soft">
              {next ? `Next: ${next.n} at ${clock(next.a)}` : 'Nothing more is planned today'}
            </span>
          </>
        )}
      </p>
    </section>
  );
}

type Open = '' | 'switch' | 'pause' | 'break' | 'step';
function Actions({ talk }: { talk: boolean }) {
  const [open, setOpen] = useState<Open>(''),
    r = running.value,
    next = ahead()[0],
    pausedTill = Math.max(laptopPrefs(buckets.value.setup).pauseUntil || 0, link_.laptopPause.value),
    paused = pausedTill > Date.now(),
    open_ = r ? stepsOf(r).filter((s) => !s.st) : [],
    others = todayRows().filter((x) => !x.done && x.key !== r?.key);
  /** Done here, by Cadence itself, and noted in the conversation. */
  const did = (words: string) => {
    setOpen('');
    if (talk) void link_.say({ did: words });
  };
  const go = (x: Row) => {
    if (running.value) pause();
    start(x);
    did(`Start ${x.n}`);
  };
  const toggle = (o: Open) => setOpen(open === o ? '' : o);
  const T = ({ o, label, off }: { o: Open; label: string; off?: boolean }) => (
    <button type="button" class="btn tight" aria-expanded={open === o} disabled={off} onClick={() => toggle(o)}>
      {label}
    </button>
  );
  return (
    <section class="bd-acts" aria-label="Actions">
      <div class="bd-grid">
        <Btn kind="main" tight disabled={!next} onClick={() => next && go(next)}>
          Start next
        </Btn>
        <Btn
          tight
          disabled={!r}
          onClick={() => {
            pause();
            did('Stop');
          }}
        >
          Stop
        </Btn>
        <T o="switch" label="Switch to…" off={!others.length} />
        {paused ? (
          <Btn
            tight
            onClick={() => {
              link_.setLaptop({ pu: 0 });
              link_.laptopPause.value = 0;
              if (talk) void link_.say({ say: 'resume' });
            }}
          >
            Resume
          </Btn>
        ) : (
          <T o="pause" label="Pause" />
        )}
        {talk && <T o="break" label="Break" />}
        <T o="step" label="Done with step" off={!open_.length} />
      </div>
      {open === 'switch' && (
        <div class="bd-pick" role="group" aria-label="Today's tasks">
          {others.map((x) => (
            <button type="button" class="chip" key={x.key} onClick={() => go(x)}>
              {x.n}
            </button>
          ))}
        </div>
      )}
      {open === 'pause' && (
        <div class="bd-pick" role="group" aria-label="Pause for">
          {[10, 30, 60].map((m) => (
            <button
              type="button"
              class="chip"
              key={m}
              onClick={() => {
                link_.setLaptop({ pu: Date.now() + m * 6e4 });
                did(`Pause ${m} min`);
              }}
            >
              {long(m)}
            </button>
          ))}
          <small class="soft">No messages and no automatic clock.</small>
        </div>
      )}
      {open === 'break' && (
        <div class="bd-pick" role="group" aria-label="Break for">
          {[5, 10, 15].map((m) => (
            <button
              type="button"
              class="chip"
              key={m}
              onClick={() => {
                if (running.value) pause();
                setOpen('');
                void link_.say({ say: `break ${m}` });
              }}
            >
              {long(m)}
            </button>
          ))}
        </div>
      )}
      {open === 'step' && r && (
        <div class="bd-pick" role="group" aria-label="Steps of this task">
          {open_.map((s) => (
            <button
              type="button"
              class="chip"
              key={s.id}
              onClick={() => {
                setLevel(r, s.id, 1);
                did(`Done with ${s.n}`);
              }}
            >
              {s.n}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function Tell() {
  const [text, set] = useState(''),
    send = () => {
      if (!text.trim()) return;
      void link_.say({ say: text.trim() });
      set('');
    };
  return (
    <form
      class="bd-tell"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <input
        class="in"
        aria-label="Tell me"
        placeholder="Tell me: break 10, what's next…"
        maxLength={200}
        value={text}
        onInput={(e) => set(val(e))}
      />
      <Btn kind="main" tight type="submit">
        Send
      </Btn>
      {link_.coachThere.value && (
        <Btn
          tight
          disabled={!text.trim()}
          onClick={() => {
            void link_.say({ ask: text.trim() });
            set('');
          }}
        >
          Ask the coach (AI)
        </Btn>
      )}
    </form>
  );
}

export function Buddy() {
  const paired = link_.paired() && link_.link.value !== 'off',
    // a phone is never the laptop: it shows what the laptop last sent, and changes nothing. The laptop's own small
    // window is narrow too, so it is the finger that tells them apart, not the width
    away = !paired && phone.value && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    how = gate(paired, link_.version.value),
    talk = how === 'talk',
    p = link_.pairing.value,
    list = link_.bubbles.value,
    measured = buckets.value[logOf(today.value)]?.[`scr-${today.value}`] as unknown as Screen | undefined,
    chat = useRef<HTMLDivElement>(null),
    last = list[list.length - 1]?.id;
  useEffect(() => {
    if (!paired) return;
    const go = () => !document.hidden && void link_.say();
    void link_.look();
    go();
    const t = setInterval(go, 2500);
    addEventListener('visibilitychange', go);
    return () => {
      clearInterval(t);
      removeEventListener('visibilitychange', go);
    };
  }, [paired]);
  useEffect(() => {
    chat.current?.scrollTo({ top: chat.current.scrollHeight });
  }, [last]);
  return (
    <main class="bd" tabIndex={-1}>
      <header class="bd-top">
        <Logo />
        <h1>Companion</h1>
        {!away && paired && (
          <span class="soft bd-link" role="status">
            <span class={`lp-dot ${link_.link.value === 'connected' ? 'on' : ''}`} />
            {link_.link.value === 'absent' ? 'Laptop not answering' : talk ? 'Listening' : ''}
          </span>
        )}
        <a href="#today">Open Cadence</a>
      </header>
      <Now />
      {!away && <Actions talk={talk} />}
      <div class={away || how === 'connect' ? 'bd-scroll bd-still' : 'bd-scroll'} ref={chat}>
        {away ? (
          <section class="card bd-note">
            <p>
              <b>Your laptop today</b>
            </p>
            <p>{measured ? `${long(measured.m)} at the screen.` : 'Nothing from the laptop yet today.'}</p>
            <p class="soft">To talk to the companion, open this on the laptop it runs on.</p>
          </section>
        ) : how === 'connect' ? (
          <section class="card bd-note">
            <p>
              <b>Connect the laptop app to talk to it</b>
            </p>
            {p && (
              <div class="say stack tight" role="status">
                {p.code && <b class="count-big">{p.code.slice(0, 3) + ' ' + p.code.slice(3)}</b>}
                <span>{p.say}</span>
              </div>
            )}
            <Btn kind="main" wide disabled={link_.link.value === 'looking'} onClick={() => void link_.pair()}>
              Connect this computer
            </Btn>
            <a href="#laptop">What is the laptop app?</a>
          </section>
        ) : how === 'update' ? (
          <p class="say">Update the laptop app for this.</p>
        ) : list.length ? (
          <Bubbles list={list} onChoice={(b, c) => void answer(b, c)} />
        ) : (
          <p class="bd-none soft">
            No messages yet today. Try “what's next”, “start” with a task's name, “break 10” or “how much today”.
          </p>
        )}
      </div>
      {!away && talk && <Tell />}
    </main>
  );
}
