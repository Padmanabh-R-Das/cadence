// Reminders, through the calendar everyone already has.
import { signal } from '@preact/signals';
import { VAPID } from '../../config';
import { cloud, loadCloud, user } from '../../data/account';
import { setMe } from '../../data/actions';
import { canPing, pingOn, ring, setPing } from '../../data/ping';
import { slotOf } from '../../model/remind';
import { today, world } from '../../data/store';
import { addDays, clock, mins } from '../../model/dates';
import { Btn, download, openSheet, say, Switch } from '../kit';

export const openRemind = () => {
  if (!world.value.me.rem) setMe({ rem: 1 });
  openSheet('Phone reminders', () => <Remind />);
};
function Remind() {
  const w = world.value,
    ex = w.dated.filter((e) => e.d >= today.value && e.k !== 'break' && e.st !== 'skip'),
    due = w.tasks.filter((t) => t.due && t.due >= today.value && !t.d && !t.rep);
  const make = () => {
    const E = (s: string) => s.replace(/[\\;,]/g, (x) => '\\' + x).replace(/\n/g, ' '),
      day = (d: string) => d.replace(/-/g, ''),
      at = (d: string, t: string) => `${day(d)}T${t.replace(':', '')}00`,
      out: string[] = [];
    const ev = (
      id: string,
      n: string,
      d: string,
      a: string | null | undefined,
      b: string | null | undefined,
      alarms: number[],
      rule = '',
    ) =>
      out.push(
        'BEGIN:VEVENT',
        `UID:${id}@cadence`,
        `DTSTAMP:${at(today.value, '00:00')}Z`,
        a ? `DTSTART:${at(d, a)}` : `DTSTART;VALUE=DATE:${day(d)}`,
        a
          ? `DTEND:${at(d, b && b > a ? b : a.slice(0, 2) < '23' ? String(+a.slice(0, 2) + 1).padStart(2, '0') + a.slice(2) : '23:59')}`
          : `DTEND;VALUE=DATE:${day(addDays(d, 1))}`,
        `SUMMARY:${E(n)}`,
        ...(rule ? [rule] : []),
        ...alarms.flatMap((m) => [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${E(n)}`,
          `TRIGGER:-PT${m}M`,
          'END:VALARM',
        ]),
        'END:VEVENT',
      );
    for (const e of ex) ev(e.id, e.n, e.d, e.a, e.b, [1440, 120]);
    for (const t of due) ev(t.id, `Due: ${t.n}`, t.due!, t.dt as string, null, [1440, 180]);
    const C = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'],
      on = [0, 1, 2, 3, 4, 5, 6].filter((d) => !w.me.offDays.includes(d));
    let d = today.value;
    while (!on.includes(new Date(d + 'T12:00').getDay())) d = addDays(d, 1);
    const [a, b] = w.me.win[w.me.win.length - 1].split('-');
    ev(
      'study',
      "Open Cadence: today's first session",
      d,
      a,
      b > a ? a.slice(0, 3) + '59' : null,
      [0],
      `RRULE:FREQ=WEEKLY;BYDAY=${on.map((x) => C[x]).join(',')}`,
    );
    download(
      'Cadence reminders.ics',
      ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cadence//EN', 'X-WR-CALNAME:Cadence', ...out, 'END:VCALENDAR'].join(
        '\r\n',
      ),
      'text/calendar',
    );
    say('Open the file, and your calendar adds the reminders.');
  };
  // Google Calendar opens this link with everything filled in, on a phone too. The student only presses Save.
  const [a, b] = w.me.win[w.me.win.length - 1].split('-'),
    first = `${today.value.replace(/-/g, '')}T`,
    end = b > a ? b : '23:59';
  const daily = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('Study: open Cadence')}&details=${encodeURIComponent(location.origin + location.pathname)}&dates=${first}${a.replace(':', '')}00/${first}${end.replace(':', '')}00&recur=${encodeURIComponent('RRULE:FREQ=DAILY')}`;
  return (
    <div class="stack">
      <Ring />
      <Nudge first={a} />
      <h3>In your calendar</h3>
      <p>Your calendar can remind you too, even with Cadence closed.</p>
      <a class="btn main wide" href={daily} target="_blank" rel="noopener">
        Every day at {clock(mins(a))}, in Google Calendar
      </a>
      <Btn wide onClick={make}>
        Exams and deadlines, as a calendar file
      </Btn>
      <p class="soft">
        Open the file on an iPhone, or import it in Google Calendar on a laptop. It also holds the daily reminder. If a
        date changes, get the file again.
      </p>
    </div>
  );
}

const why = signal('');
/** Rings on this device while Cadence is open or installed: when a session starts, and when the clock runs out. */
function Ring() {
  if (!canPing) return <p class="soft">This browser can't show reminders.</p>;
  const blocked = Notification.permission === 'denied';
  return (
    <div class="stack">
      <div class="row apart keep">
        <span class="grow">
          <b>Ring on this device</b>
          <br />
          <small class="soft">When a session starts and when the clock runs out, while Cadence is open or installed.</small>
        </span>
        <Switch
          label="Ring on this device"
          on={pingOn.value}
          onFlip={async () => {
            const r = await setPing(!pingOn.value);
            why.value = r === 'denied' ? 'blocked' : '';
            if (r === 'granted') void ring({ title: 'Cadence', body: 'Reminders are on. This is how they look.', tag: 'cad-test' });
          }}
        />
      </div>
      {(blocked || why.value === 'blocked') && (
        <p class="field-err">Notifications are blocked for Cadence in this browser's settings. Allow them there, then try again.</p>
      )}
    </div>
  );
}
const nudge = signal<{ s: number | null; busy: boolean; err: string; at: string }>({ s: null, busy: false, err: '', at: '' }),
  local = (s: number) => {
    const m = (((s * 30 - new Date().getTimezoneOffset()) % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
let looked = false;
/** A short nudge every morning, sent by Cadence's scheduled job, so it reaches a closed app. It holds nothing from the plan. */
function Nudge({ first }: { first: string }) {
  const n = nudge.value,
    ios = /iPhone|iPad/.test(navigator.userAgent),
    home = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  if (!VAPID) return null;
  if (!user.value) return <p class="soft">Sign in to get a nudge every morning, even when Cadence is closed.</p>;
  if (ios && !home) return <p class="soft">On an iPhone, add Cadence to the Home Screen first. Then it can nudge you every morning, even when it is closed.</p>;
  if (!looked) {
    looked = true;
    void loadCloud().then((c) => c.nudgeSlot()).then((s) => (nudge.value = { ...nudge.value, s }));
  }
  const at = n.at || (n.s != null ? local(n.s) : first.slice(0, 2) < '10' ? first : '08:00');
  const on = async () => {
    nudge.value = { ...n, busy: true, err: '' };
    try {
      if ((await setPing(true)) !== 'granted') throw new Error('blocked');
      const c = await loadCloud(),
        s = slotOf(at, -new Date().getTimezoneOffset());
      // a phone with a weak connection, or a browser without a push service, may never answer: stop after 20 s
      await Promise.race([
        (async () => c.nudgeOn(s, await navigator.serviceWorker.ready, VAPID))(),
        new Promise((_, no) => setTimeout(() => no(new Error('slow')), 20000)),
      ]);
      nudge.value = { s, busy: false, err: '', at };
      say(`You'll get a nudge every morning at ${at}.`);
    } catch (e) {
      nudge.value = {
        ...n,
        busy: false,
        err: (e as Error).message === 'blocked' ? "Notifications are blocked for Cadence in this browser's settings." : "That didn't work on this device. Nothing was changed.",
      };
    }
  };
  return (
    <div class="stack">
      <b>A nudge every morning</b>
      <small class="soft">Even when Cadence is closed. It says only that today's plan is ready, nothing from your plan.</small>
      <label class="field">
        <span>At</span>
        <input type="time" step={1800} value={at} onInput={(e) => (nudge.value = { ...n, at: e.currentTarget.value })} />
      </label>
      {n.err && <p class="field-err">{n.err}</p>}
      <div class="row">
        <Btn kind="main" disabled={n.busy} onClick={on}>
          {n.s == null ? 'Nudge me every morning' : 'Change the time'}
        </Btn>
        {n.s != null && (
          <Btn
            disabled={n.busy}
            onClick={async () => {
              await cloud.value?.nudgeOff();
              nudge.value = { s: null, busy: false, err: '', at: '' };
              say('No more morning nudges on this device.');
            }}
          >
            Stop the nudges
          </Btn>
        )}
      </div>
    </div>
  );
}

