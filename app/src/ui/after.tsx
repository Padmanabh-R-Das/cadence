// The card that comes right after a practice result, in reach: "What went wrong?" after help or a miss, and "How did it go?"
// after a session that was only stopped. A phone shows it where the thumb dock stands.

import { useEffect, useRef, useState } from 'preact/hooks';
import { after } from '../data/after';
import { parts } from '../data/parts';
import { change, newId, today, world } from '../data/store';
import { answerOn, backDay, wrongLine } from '../model/parts/answers';
import { writeWrong } from '../model/parts/notebook';
import { Btn, buzz, sheets, val } from './kit';
import { close, running } from './live';
import { phone } from './phone';
import { touring } from './tour';
import { HOWS } from './record';
import { useKeys } from './thumb';
import './after.css';

export function AfterCard() {
  const a = after.value,
    t = today.value,
    box = useRef<HTMLDivElement>(null),
    [text, set] = useState(''),
    { over } = useKeys(),
    key = !a ? '' : a.ask === 'how' ? a.row.ref![0] : a.x.key,
    said = a ? answerOn(world.value, key, t) : null,
    // answered elsewhere, taken back with Undo, or a clock runs again: the question is over
    stale = !!a && (a.ask === 'how' ? !!said || !!running.value : said !== a.how || !!wrongLine(parts.value, key, t)),
    on = !!a && !stale && !sheets.value.length && !touring();
  useEffect(() => {
    if (stale) after.value = null;
  }, [stale]);
  useEffect(() => set(''), [key]);
  useEffect(() => {
    const gone = () => (after.value = null),
      esc = (e: KeyboardEvent) => e.key === 'Escape' && gone();
    addEventListener('hashchange', gone);
    addEventListener('keydown', esc);
    return () => {
      removeEventListener('hashchange', gone);
      removeEventListener('keydown', esc);
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle('has-after', on);
    if (on) document.body.style.setProperty('--after-h', `${box.current?.offsetHeight || 120}px`);
  });
  if (!on || !a) return null;
  const nx = world.value.probs.get(key)?.nx;
  return (
    <div
      ref={box}
      class={`after-card ${phone.value ? 'ph' : ''}`}
      style={over ? { bottom: `${over + 6}px` } : undefined}
      role="region"
      aria-label={a.ask === 'how' ? `${a.row.n}: how did it go?` : `${a.x.n}: what went wrong?`}
    >
      {a.ask === 'how' ? (
        <>
          <p aria-live="polite">
            <b>{a.row.n}</b> stopped. How did it go?
          </p>
          <div class="after-hows">
            {HOWS.map(([h, n]) => (
              <Btn
                tight
                key={h}
                onClick={() => {
                  buzz();
                  after.value = null;
                  close(a.row, h === 'no' ? 'not' : h === 'alone' ? 'alone' : 'help');
                }}
              >
                {n}
              </Btn>
            ))}
          </div>
          <Btn tight kind="bare" onClick={() => (after.value = null)}>
            Not finished, no answer yet
          </Btn>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const w = writeWrong(newId('w'), text, t, a.x);
            if (!w.changes.length) return;
            after.value = null;
            change(w.changes, w.say);
          }}
        >
          <p aria-live="polite">
            <b>{a.x.n}</b>
            <small>{nx ? ` comes back ${backDay(nx, t)}` : ''}</small>
          </p>
          <input
            class="in"
            aria-label={`What went wrong in ${a.x.n}? One line, if you like`}
            placeholder="What went wrong? One line"
            maxLength={140}
            value={text}
            enterKeyHint="done"
            onInput={(e) => set(val(e))}
          />
          <div class="after-row">
            <Btn tight kind="main" type="submit" disabled={!text.trim()}>
              Keep
            </Btn>
            <Btn tight kind="bare" onClick={() => (after.value = null)}>
              No line
            </Btn>
          </div>
        </form>
      )}
    </div>
  );
}
