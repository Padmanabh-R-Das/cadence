// A report in plain text for a parent, a mentor or the student's own AI. What stands on the page is what they will get.
import { signal } from '@preact/signals';
import { parts } from '../data/parts';
import { slips } from '../data/session';
import { today, world } from '../data/store';
import { addDays } from '../model/dates';
import { firstDay, PIECES, report, USUAL, type Piece, type Reader } from '../model/parts/report';
import { Btn, Chips, copy, say } from './kit';

type Span = 'week' | 'weeks' | 'all';
const who = signal<Reader>('parent'),
  span = signal<Span>('weeks'),
  own = signal<Partial<Record<Reader, Piece[]>>>({});
export function Share() {
  const w = world.value,
    t = today.value,
    has = own.value[who.value] || USUAL[who.value],
    first = firstDay(w, parts.value),
    from = span.value === 'week' ? addDays(t, -6) : span.value === 'weeks' ? addDays(t, -27) : first,
    text = report(w, parts.value, slips.value, t, { who: who.value, from: from < first && span.value !== 'all' ? first : from, to: t, has }),
    canShare = typeof navigator.share === 'function';
  return (
    <section aria-label="A report to share">
      <header class="lg-head">
        <h2>A report to share</h2>
        <span>Nothing is sent by itself</span>
      </header>
      <div class="share">
        <div class="field">
          <span>Who will read it?</span>
          <Chips label="Who will read it" options={[['parent', 'A parent'], ['mentor', 'A mentor'], ['ai', 'My own AI']]} value={who.value} onPick={(v) => (who.value = v)} />
        </div>
        <div class="field">
          <span>About which days?</span>
          <Chips label="About which days" options={[['week', 'Seven days'], ['weeks', 'Four weeks'], ['all', 'From the first day']]} value={span.value} onPick={(v) => (span.value = v)} />
        </div>
        <details class="pick">
          <summary>What is in it</summary>
          <Chips label="What is in it" options={PIECES} value={has} onPick={(p) => (own.value = { ...own.value, [who.value]: has.includes(p) ? has.filter((x) => x !== p) : [...has, p] })} />
          <p class="soft">Your own lines are left out until you add them.</p>
        </details>
        <p><b>This is exactly what they will read</b></p>
        <pre class="report" tabIndex={0} aria-label="The report">{text}</pre>
        <div class="row">
          <Btn tight onClick={async () => say((await copy(text)) ? 'Copied. Paste it where you like' : 'Copying didn’t work here')}>Copy it</Btn>
          {canShare && <Btn tight onClick={() => void navigator.share({ title: 'Study report', text }).catch(() => {})}>Share it</Btn>}
        </div>
      </div>
    </section>
  );
} // prettier-ignore
