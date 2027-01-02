// The thumb dock: on a phone, one bar over the tabs that always holds the live action. Nothing running: "Start" with the next
// task. A clock running: the time (a tap leads to the clock), Done, Stop and Park. It does everything the small clock in the
// corner does on a wider screen (mini.tsx), and steps aside for sheets, introductions and the keyboard.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { plan } from '../data/plan';
import { opened } from './book';
import { asking, Face, mmss, park } from './hour';
import { Btn, buzz, Icon, sheets, smooth } from './kit';
import { begin, clock, large, pause, planned, running, spent, stepsOf } from './live';
import { canFloat, floating, openMini } from './mini';
import { backToNow } from './wheel';

const parking = signal(false);
/** To the large clock, at its beginning. */
const toClock = () => {
  large.value = true;
  opened.value = '';
  location.hash = '#today';
  scrollTo({ top: 0, behavior: smooth() });
};

/** How far the keyboard lies over the page (a browser that shrinks the page itself says 0), and whether a field is typed in. */
function useKeys() {
  const [k, set] = useState({ over: 0, typing: false });
  useEffect(() => {
    const vv = window.visualViewport,
      look = () => {
        const a = document.activeElement as HTMLElement | null,
          typing = !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(button|checkbox|radio|range)$/.test((a as HTMLInputElement).type) && !a.closest('.thumb'),
          over = vv ? Math.round(innerHeight - vv.height - vv.offsetTop) : 0;
        set((o) => (o.over === (over > 100 ? over : 0) && o.typing === typing ? o : { over: over > 100 ? over : 0, typing }));
      },
      later = () => setTimeout(look, 0);
    vv?.addEventListener('resize', look);
    vv?.addEventListener('scroll', look);
    addEventListener('focusin', look);
    addEventListener('focusout', later);
    return () => {
      vv?.removeEventListener('resize', look);
      vv?.removeEventListener('scroll', look);
      removeEventListener('focusin', look);
      removeEventListener('focusout', later);
    };
  }, []);
  return k;
} // prettier-ignore

/** Is the Start button of Today's middle on the screen? Then the dock would only say it twice. */
function useStartInSight(on: boolean) {
  const [seen, set] = useState(on);
  useEffect(() => {
    if (!on) return set(false);
    const look = () => {
      const b = document.querySelector('.centre .row.go .btn.main')?.getBoundingClientRect(),
        tabs = document.querySelector('.app.ph .tabs')?.getBoundingClientRect();
      set(!!b && b.width > 0 && b.top > 40 && b.bottom < (tabs?.top ?? innerHeight));
    };
    look();
    const t = setTimeout(look, 500);
    addEventListener('scroll', look, { passive: true });
    addEventListener('resize', look);
    return () => {
      clearTimeout(t);
      removeEventListener('scroll', look);
      removeEventListener('resize', look);
    };
  });
  return seen;
}

/** here: Today itself is on the screen, not one of its parts. */
export function Thumb({ here }: { here: boolean }) {
  const r = running.value,
    next = plan.value.days[0].rows.find((x) => x.type === 'session' && !x.done),
    onClock = here && !!r && large.value,
    inSight = useStartInSight(here && !r),
    { over, typing } = useKeys(),
    field = useRef<HTMLInputElement>(null),
    form = useRef<HTMLFormElement>(null),
    box = useRef<HTMLDivElement>(null),
    offers = !!r || !!next,
    park_ = parking.value && !!r,
    away = !offers || !!sheets.value.length || (onClock && (asking.value || clock.value?.state === 'forgotten')) || (typing && !park_) || (over > 0 && !park_) || (!r && inSight);
  // the page keeps room under its last line, and a message stands above the dock
  useEffect(() => {
    document.body.classList.toggle('has-dock', offers);
    return () => document.body.classList.remove('has-dock');
  }, [offers]);
  useEffect(() => {
    if (!away) document.body.style.setProperty('--thumb-h', `${box.current?.offsetHeight || 64}px`);
  });
  useEffect(() => {
    if (!r) parking.value = false;
  }, [!r]);
  if (!offers) return null;
  const left = r ? planned(r) - spent.value : 0,
    lost = clock.value?.state === 'forgotten',
    shut = () => {
      parking.value = false;
      (document.activeElement as HTMLElement | null)?.blur();
    };
  return (
    <div
      ref={box}
      class={`thumb ${r ? '' : 'idle'} ${away ? 'away' : ''} ${park_ ? 'parking' : ''}`}
      style={over && park_ ? { bottom: `${over + 6}px` } : undefined}
      role="group"
      aria-label={r ? `Running: ${r.n}` : 'Next'}
      inert={away}
    >
      {r && !onClock && !park_ && (
        <div class="thumb-top">
          <button type="button" class="thumb-name" onClick={toClock}>
            <span>{r.n}</span>
          </button>
          {canFloat && !floating.value && (
            <button type="button" class="icon" aria-label="Keep it above other windows" title="Keep it above other windows" onClick={openMini}>
              <Icon n="float" size={20} />
            </button>
          )}
        </div>
      )}
      {r && (
        <form
          ref={form}
          class="thumb-park"
          hidden={!park_}
          onSubmit={(e) => {
            e.preventDefault();
            const v = field.current!.value.trim();
            if (!v) return;
            park(r, v);
            field.current!.value = '';
            shut();
          }}
        >
          <input ref={field} class="in" aria-label="Park it here and go on" placeholder="Park it here and go on" maxLength={200} enterKeyHint="done" onKeyDown={(e) => e.key === 'Escape' && shut()} />
          <Btn kind="main" type="submit">
            Park
          </Btn>
          <button type="button" class="icon" aria-label="Close without parking" onClick={shut}>
            <Icon n="close" size={20} />
          </button>
        </form>
      )}
      {r && !park_ && (
        <div class="thumb-row">
          <button type="button" class="thumb-time" onClick={toClock} aria-label={`Open the clock. ${left <= 0 ? `${mmss(-left)} over the plan` : `${mmss(left)} left`}`}>
            <span class="dial">
              <Face size={36} secs={spent.value} whole={planned(r)} steps={stepsOf(r)} marks={false} />
            </span>
            <b class={left <= 0 ? 'over' : ''}>
              {left <= 0 ? `+${mmss(-left)}` : mmss(left)}
            </b>
          </button>
          {lost ? (
            <button type="button" class="btn main thumb-done" onClick={toClock}>
              How long was it?
            </button>
          ) : (
            <>
              <button
                type="button"
                class="btn main thumb-done"
                onClick={() => {
                  asking.value = true;
                  toClock();
                }}
              >
                Done
              </button>
              <Btn
                label="Stop for now"
                onClick={() => {
                  large.value = false;
                  pause();
                }}
              >
                Stop
              </Btn>
              <Btn
                label="Park a doubt or a thought"
                onClick={() => {
                  // the field is shown and focused inside the tap itself, so that a phone opens its keyboard
                  form.current!.hidden = false;
                  field.current!.focus({ preventScroll: true });
                  parking.value = true;
                }}
              >
                Park
              </Btn>
            </>
          )}
        </div>
      )}
      {!r && next && (
        <>
          <span class="thumb-next">{next.n}</span>
          <button
            type="button"
            class="btn main thumb-start"
            aria-label={`${next.sp ? 'Go on' : 'Start'}: ${next.n}`}
            onClick={() => {
              buzz();
              backToNow();
              begin(next);
              toClock();
            }}
          >
            {next.sp ? 'Go on' : 'Start'}
          </button>
        </>
      )}
    </div>
  );
} // prettier-ignore
