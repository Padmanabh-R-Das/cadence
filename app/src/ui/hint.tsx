// A line that explains something, said for the first days. After that a "?" stands in its place and shows it again.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { today } from '../data/store';
import { phone } from './phone';
import { firstSeen, retired, see } from '../model/hints';

const shelf = () => localStorage;
export function useRetired(id: string, days: number) {
  useEffect(() => see(shelf, id, today.value), [id]);
  return retired(firstSeen(shelf, id), today.value, days);
}
export const AskWhy = ({ about, open, flip }: { about: string; open: boolean; flip: () => void }) => (
  <button type="button" class="ask-why" aria-expanded={open} aria-label={about} title={about} onClick={flip}>
    <i aria-hidden="true">?</i>
  </button>
);
/** about: what the "?" explains, for a screen reader. known: the student has done it, so it need not be said again. */
export function Hint({ id, days, about, cls, known, children }: { id: string; days: number; about: string; cls?: string; known?: boolean; children: ComponentChildren }) {
  const old = useRetired(id, days) || !!known,
    [open, setOpen] = useState(false);
  if (!old) return <p class={cls}>{children}</p>;
  return (
    <div class="hint-again">
      <AskWhy about={about} open={open} flip={() => setOpen(!open)} />
      {open && <p class={cls}>{children}</p>}
    </div>
  );
} // prettier-ignore
/** A page's line about itself. A phone has little room, so there it is said for a few days and then waits behind "?". */
export const Lead = ({ id, about, children }: { id: string; about: string; children: ComponentChildren }) =>
  phone.value ? (
    <Hint id={'lead-' + id} days={3} about={about}>
      {children}
    </Hint>
  ) : (
    <p>{children}</p>
  );
