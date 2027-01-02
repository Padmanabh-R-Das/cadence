// The running clock, small. In a corner of Cadence, or in a window of its own that stays above every other program.
import { signal } from '@preact/signals';
import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { opened } from './book';
import { Btn, Icon } from './kit';
import { asking, Face, mmss } from './hour';
import { large, pause, planned, running, sec, setLevel, spent, stepsOf } from './live';

type PiP = { requestWindow(o: { width: number; height: number }): Promise<Window>; window: Window | null };
const api = (globalThis as unknown as { documentPictureInPicture?: PiP }).documentPictureInPicture;
export const canFloat = !!api;
export const floating = signal(false);

function Small({ out }: { out?: boolean }) {
  const r = running.value;
  if (!r) return out ? <p class="mini-none">Nothing is running now. Start the next task in Cadence.</p> : null;
  const left = planned(r) - spent.value,
    next = stepsOf(r).find((x) => !x.st),
    open = () => {
      large.value = true;
      opened.value = '';
      location.hash = '#today';
      if (out) (globalThis as unknown as Window).focus();
    };
  return (
    <div class={`mini ${out ? 'out' : ''}`} role="group" aria-label={`Running: ${r.n}`}>
      <button type="button" class="mini-face" onClick={open} aria-label="Open the clock">
        <Face size={out ? 118 : 92} secs={spent.value} whole={planned(r)} steps={stepsOf(r)} marks={false} />
        <b class={left <= 0 ? 'over' : ''}>
          {left <= 0 ? '+' : ''}
          {left <= 0 ? mmss(-left) : left > 600 && !out ? `${Math.ceil(left / 60)}m` : mmss(left)}
        </b>
      </button>
      <div class="mini-side">
        <p>{r.n}</p>
        {out && next && (
          <button
            type="button"
            class="mini-step"
            aria-label={`Tick: ${next.n}`}
            onClick={() => setLevel(r, next.id, 1)}
          >
            <i />
            <span>{next.n}</span>
          </button>
        )}
        <div class="row keep">
          <Btn
            tight
            kind="main"
            onClick={() => {
              asking.value = true;
              open();
            }}
          >
            Done
          </Btn>
          {out && (
            <Btn tight onClick={() => pause()}>
              Stop
            </Btn>
          )}
          {!out && canFloat && !floating.value && (
            <button
              type="button"
              class="icon"
              aria-label="Keep it above other windows"
              title="Keep it above other windows"
              onClick={openMini}
            >
              <Icon n="float" />
            </button>
          )}
          {!out && (
            <button type="button" class="icon" aria-label="Make it large" title="Make it large" onClick={open}>
              <Icon n="grow" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
/** In the corner while the student looks at anything else in Cadence. A phone has the thumb dock instead (thumb.tsx). */
export function Mini({ here }: { here: boolean }) {
  const on = !!running.value && !(here && large.value) && !floating.value;
  useEffect(() => void document.body.classList.toggle('has-mini', on), [on]);
  return on ? <Small /> : null;
}

export async function openMini() {
  if (!api) return;
  try {
    const w = await api.requestWindow({ width: 372, height: 190 });
    document.querySelectorAll('link[rel=stylesheet],style').forEach((x) => w.document.head.append(x.cloneNode(true)));
    w.document.documentElement.dataset.theme = document.documentElement.dataset.theme;
    w.document.title = 'Cadence';
    w.document.body.className = 'float';
    const root = w.document.body.appendChild(w.document.createElement('div'));
    render(<Small out />, root);
    const t = setInterval(() => (sec.value = Date.now()), 1000); // a hidden page is slowed down, this window is not
    floating.value = true;
    large.value = false;
    w.addEventListener('pagehide', () => {
      clearInterval(t);
      render(null, root);
      floating.value = false;
    });
  } catch {
    /* refused: the small clock in the corner stays */
  }
}
