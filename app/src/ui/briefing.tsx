// Briefing: the state of things on one page. It is worked out from the plan itself; when the student's AI wrote one, that stands first.
import { signal } from '@preact/signals';
import { phone } from './phone';
import { more } from '../data/more';
import { parts } from '../data/parts';
import { plan } from '../data/plan';
import { today, world } from '../data/store';
import { checks } from '../data/road';
import { addDays, dayName, guessMark, long, monthName, near, shortDate } from '../model/dates';
import { todaysCall } from '../model/parts/call';
import { results } from '../model/parts/results';
import { openPart } from './book';
import { openExam, openTask } from './forms';
import { begin, running } from './live';
import { DESK, view } from './size';
import { backToNow } from './wheel';
import { Btn } from './kit';
import { gaps } from './log-bits';
import './more.css';
import { datesAhead } from './parts';
import { FindLine } from './research';
import { ScreenDay } from './screen';
import { Sources } from './sources';
import { Fold, Text } from './text';

const allDates = signal(false);
export function Briefing() {
  const w = world.value,
    p = plan.value,
    t = today.value,
    { briefs, finds, screens } = more.value,
    mine = briefs[0] && briefs[0].d >= addDays(t, -1) ? briefs[0] : null,
    older = briefs.filter((x) => x !== mine),
    call = todaysCall(w, p),
    road = checks.value[0],
    day = p.days[0],
    open = day.rows.filter((r) => r.type === 'session' && !r.done),
    tight = p.fits.filter((f) => !f.fits),
    dates = datesAhead().slice(0, 8),
    moved = results(w, parts.value, t).slice(0, 6),
    asks: [string, string, () => void][] = [
      ...parts.value.yours.filter((x) => !x.dd).map((x) => [x.n, x.by ? `Only you can do it, by ${shortDate(x.by)}` : 'Only you can do it', go('you')] as [string, string, () => void]),
      ...tight.map((f) => [`${f.left.length} topics for ${f.ev.n} may not fit`, 'Make room, or leave some out', () => openExam(f.ev)] as [string, string, () => void]),
      ...(gaps().length ? [[`${gaps().length} things of the last two days have no answer`, 'Done, or not? One tap each', go('fill')] as [string, string, () => void]] : []),
      ...(parts.value.doubts.filter((x) => !x.ad).length ? [[`${parts.value.doubts.filter((x) => !x.ad).length} doubts wait`, 'The oldest first', go('doubts')] as [string, string, () => void]] : []),
    ],
    fresh = finds.filter((x) => !x.st).slice(0, 4),
    seen = screens.find((x) => x.d < t) || screens[0];
  return (
    <div class="mo-page">
      <header class="mo-head">
        <div>
          <h1>Briefing</h1>
          <p>
            {dayName(t)}, {Number(t.slice(8))} {monthName(t)}
          </p>
        </div>
      </header>
      <div class="br-two">
        <div>
          <section class="page mo-sec">
            <h2 class="eb">Where things stand</h2>
            {mine && <Text t={mine.t} />}
            {mine && <small class="soft">Written {near(mine.d, t)} by {mine.by || 'your AI'}</small>}
            {!mine && (
              <p class="br-say">
                {call.say} {open.length > 1 && `${long(open.reduce((a, r) => a + r.b - r.a, 0))} of study in ${open.length} sessions are planned.`}{' '}
                {dates[0] && `The nearest date is ${dates[0].name}, ${near(dates[0].d, t)}.`}
              </p>
            )}
            {road && (
              <p class="br-road">
                On your road: {road.say}
                <a class="br-open" href="#roadmap">Open the Roadmap</a>
              </p>
            )}
            {view.value.w >= DESK && open[0] && !running.value && (
              <div class="row">
                <Btn kind="main" onClick={() => { backToNow(); begin(open[0]); location.hash = '#today'; }}>
                  Start {open[0].n}
                </Btn>
              </div>
            )}
          </section>
          {asks.length > 0 && (
            <section class="page mo-sec wait">
              <h2 class="eb">Waiting for you</h2>
              <ul class="br-l">
                {asks.slice(0, 7).map(([n, s, f]) => (
                  <li key={n}>
                    <span>
                      <b>{n}</b>
                      <small>{s}</small>
                    </span>
                    <Btn tight onClick={f}>
                      Open
                    </Btn>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section class="page mo-sec k-dates">
            <h2 class="eb">Next deadlines</h2>
            <ul class="br-d">
              {(phone.value && !allDates.value ? dates.slice(0, 5) : dates).map((x) => (
                <li key={(x.e || x.t)!.id}>
                  <button type="button" onClick={() => (x.e ? openExam(x.e) : openTask(x.t!))}>
                    <b class={x.n <= 3 ? 'soon' : ''}>{x.n ? `T–${x.n}` : 'Today'}</b>
                    <span>{x.name}</span>
                    <small>{shortDate(x.d)}{guessMark(x.e?.gs)}</small>
                  </button>
                </li>
              ))}
            </ul>
            {phone.value && dates.length > 5 && (
              <button type="button" class="mini-btn" onClick={() => (allDates.value = !allDates.value)}>
                {allDates.value ? 'Show fewer' : `${dates.length - 5} more`}
              </button>
            )}
            {!dates.length && <p class="none">No date is written down yet.</p>}
          </section>
        </div>
        <div>
          <section class="page mo-sec k-moved">
            <h2 class="eb">What really moved</h2>
            <ul class="br-l">
              {moved.map((x) => (
                <li key={x.id}>
                  <span>
                    <b>{x.n}</b>
                    <small>
                      {x.say}. {x.src}
                    </small>
                  </span>
                  <small>{near(x.d, t)}</small>
                </li>
              ))}
            </ul>
            {!moved.length && <p class="none">Problems solved alone, marks, a rating, a milestone: they stand here once they come.</p>}
          </section>
          {seen && (
            <section class="page mo-sec k-screen">
              <h2 class="eb">At the screen, {near(seen.d, t)}</h2>
              <ScreenDay x={seen} />
              <a href="#log">All days in the Log</a>
            </section>
          )}
          {fresh.length > 0 && (
            <section class="page mo-sec k-found">
              <h2 class="eb">New in Research</h2>
              <ul class="mo-finds">
                {fresh.map((x) => (
                  <FindLine key={x.id} x={x} />
                ))}
              </ul>
              <a href="#research">All findings</a>
            </section>
          )}
          <Sources />
          {older.slice(0, 14).map((x, i) => (
            <Fold key={x.id} n={i ? shortDate(x.d) : `The briefing of ${shortDate(x.d)}`} side={x.by || undefined}>
              <Text t={x.t} />
            </Fold>
          ))}
        </div>
      </div>
    </div>
  );
} // prettier-ignore
function go(part: string) {
  return () => {
    location.hash = '#today';
    openPart(part);
  };
}
