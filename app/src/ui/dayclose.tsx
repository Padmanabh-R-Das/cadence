// The middle of the wheel when the day is over (model/close.ts): its two rings, what tomorrow opens with, and one button.
import { minute, plan } from '../data/plan';
import { clock, long, near } from '../model/dates';
import type { DayClose } from '../model/close';
import type { Step } from '../model/steps';
import { openAdd } from './forms';
import { Face } from './hour';
import { Btn } from './kit';
import { DAY, turnTo } from './wheel';

export function Close({ c, size }: { c: DayClose; size: number }) {
  const p = plan.value,
    k = p.days.findIndex((d, i) => i > 0 && d.rows.some((r) => r.type === 'session')),
    first = k > 0 ? p.days[k].rows.find((r) => r.type === 'session')! : null,
    // past midnight the next day is already here: its time says it, not "tomorrow"
    named = k > 0 ? near(p.days[k].d, p.today) : '',
    day = named !== 'tomorrow' ? named : minute.value >= 1440 ? '' : 'tomorrow',
    shown = c.pieces.filter((x) => x.st === 2).length,
    word = c.pieces.filter((x) => x.st === 1).length,
    said = c.pieces.length
      ? `${long(c.worked)} worked. ${shown} of ${c.pieces.length} steps shown${word ? `, ${word} on your word` : ''}.`
      : 'Nothing left for today.';
  return (
    <div class="close-day">
      <div class="cd-face" role="img" aria-label={said} style={{ width: `${size}px`, height: `${size}px` }}>
        <Face size={size} secs={c.worked * 60} whole={c.planned * 60} steps={c.pieces.length ? c.pieces : [{ id: 'none', n: '', st: 0 } as Step]} />
        <p aria-hidden="true">
          {c.pieces.length ? (
            <>
              <b>{long(c.worked)}</b>
              <small>worked</small>
            </>
          ) : (
            <small>Today</small>
          )}
        </p>
      </div>
      <p class="cd-said">
        {c.pieces.length ? `${shown} shown${word ? `, ${word} on your word` : ''}, of ${c.pieces.length} ${c.pieces.length === 1 ? 'step' : 'steps'}` : said}
      </p>
      {first && (
        <p class="cd-next">
          {day ? `${day[0].toUpperCase()}${day.slice(1)}` : 'The next block'} opens with <b>{first.n}</b>
          {first.a >= 0 ? `, ${clock(first.a)}` : ''}.
        </p>
      )}
      <div class="row go">
        {first ? (
          <Btn kind="main" onClick={() => turnTo(k * DAY + Math.max(0, first.a))}>
            {day === 'tomorrow' ? 'See tomorrow' : 'See what is next'}
          </Btn>
        ) : (
          <Btn kind="main" onClick={() => openAdd({ kind: 'task' })}>
            Add something
          </Btn>
        )}
      </div>
    </div>
  );
} // prettier-ignore
