// Reminders, through the calendar everyone already has.
import { setMe } from '../../data/actions';
import { today, world } from '../../data/store';
import { addDays, clock, mins } from '../../model/dates';
import { Btn, download, openSheet, say } from '../kit';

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
      <p>Cadence can't ring your phone by itself yet. Your calendar can.</p>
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
