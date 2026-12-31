// Free time in a planned break: three small things that refresh and teach at once, from the student's own lists.
// It shows only during a break and holds at most three, so it can't turn into a feed.

interface RowLike {
  type: string;
  a: number;
  b: number;
  done?: boolean;
}
export interface Break {
  /** minutes from midnight */
  from: number;
  to: number;
  m: number;
}
/**
 * The break the student is in now: after the last session ended, for as long as the break the student chose (`gap`, in
 * minutes), and only while more is planned today. A next session that isn't started slides later, so the break ends at its
 * own time, not at that session's start.
 */
export function breakNow(
  rows: RowLike[],
  minute: number,
  running: boolean,
  lastEnd: number | null = null,
  gap = 10,
): Break | null {
  if (running || gap < 5) return null;
  const s = rows.filter((r) => r.type === 'session').sort((x, y) => x.a - y.a);
  const next = s.find((r) => r.a >= minute && !r.done),
    // the end of the last session: a planned one that is over, or a sitting the clock kept
    end = Math.max(s.filter((r) => r.b <= minute).pop()?.b ?? -1, lastEnd != null && lastEnd <= minute ? lastEnd : -1),
    // the plan starts on a five-minute mark, so a break that ends just before the next session lasts until it
    to = next && next.a >= end + gap && next.a - (end + gap) < 5 ? next.a : end + gap;
  return next && end >= 0 && minute < to ? { from: end, to, m: to - minute } : null;
}

export interface Pick {
  kind: 'move' | 'read' | 'doubt' | 'slip' | 'thought';
  n: string;
  /** what it asks, in one line */
  say: string;
  /** the part of Today that opens it */
  part?: string;
  id?: string;
}
// Small things for the body and the eyes. Away from the screen on purpose.
const MOVES = [
  'Stand up, drink a glass of water, and look at something far away for 20 seconds.',
  'Walk for a few minutes, away from the screen.',
  'Stretch your neck, shoulders and back, slowly, for two minutes.',
  'Open a window or step outside, and breathe slowly ten times.',
  'Refill your water, and roll your shoulders back ten times.',
];
interface FindLike {
  id: string;
  n: string;
  st?: string | null;
  rb?: string | null;
  t?: string | null;
}
interface DoubtLike {
  id: string;
  n: string;
  a?: string | null;
  h?: string | null;
}
interface ThoughtLike {
  id: string;
  n: string;
}
interface SlipLike {
  id: string;
  n: string;
  ok?: string | null;
}
/**
 * Up to three picks: first one for the body, then one that teaches from the student's own lists (an answer from their AI to
 * read, a finding they kept, a doubt to think over, a slip to look at again), then a thought to sort if there is time.
 * `seed` (the day and the break's start) varies the pick from break to break without any randomness.
 */
export function breakPicks(
  b: Break,
  o: { finds: FindLike[]; doubts: DoubtLike[]; thoughts: ThoughtLike[]; slips: SlipLike[]; seed: number },
): Pick[] {
  const out: Pick[] = [{ kind: 'move', n: 'Move a little', say: MOVES[o.seed % MOVES.length] }];
  const at = <T>(l: T[]) => (l.length ? l[o.seed % l.length] : undefined);
  const answered = at(o.doubts.filter((x) => !x.a && x.h)),
    find = at(o.finds.filter((x) => x.st !== 'no' && x.st !== 'done' && !x.rb)),
    open = at(o.doubts.filter((x) => !x.a && !x.h)),
    slip = at(o.slips.filter((x) => !x.ok));
  if (answered) out.push({ kind: 'doubt', n: answered.n, say: 'Your AI answered this doubt. Read it, and say whether it is settled.', part: 'doubts', id: answered.id });
  else if (find) out.push({ kind: 'read', n: find.n, say: 'A finding you kept. Read it once more and decide what to do with it.', part: 'research', id: find.id });
  else if (open) out.push({ kind: 'doubt', n: open.n, say: 'Think it over for a minute, away from the book. Write down what you get.', part: 'doubts', id: open.id });
  else if (slip) out.push({ kind: 'slip', n: slip.n, say: 'A slip from your practice. Say in your head how to avoid it next time.', id: slip.id });
  const t = at(o.thoughts);
  if (t && b.m >= 8) out.push({ kind: 'thought', n: t.n, say: 'One thought from your inbox: make it a task, or let it go.', part: 'inbox', id: t.id });
  return out.slice(0, 3);
}
