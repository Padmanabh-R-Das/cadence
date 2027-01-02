// A line that explains something, said for the first days. After that a "?" stands in its place and shows it again.
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { today } from '../data/store';
import { retired } from '../model/hints';

const KEY = 'cadence-hint-';
const firstSeen = (id: string) => {
  try {
    return localStorage.getItem(KEY + id);
  } catch {
    return null; // where nothing can be remembered, the line simply stays
  }
};
/** about: what the "?" explains, for a screen reader. */
export function Hint({ id, days, about, cls, children }: { id: string; days: number; about: string; cls?: string; children: ComponentChildren }) {
  const old = retired(firstSeen(id), today.value, days),
    [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (!firstSeen(id)) localStorage.setItem(KEY + id, today.value);
    } catch {
      /* fine */
    }
  }, [id]);
  if (!old) return <p class={cls}>{children}</p>;
  return (
    <div class="hint-again">
      <button type="button" class="ask-why" aria-expanded={open} aria-label={about} title={about} onClick={() => setOpen(!open)}>
        <i aria-hidden="true">?</i>
      </button>
      {open && <p class={cls}>{children}</p>}
    </div>
  );
} // prettier-ignore
