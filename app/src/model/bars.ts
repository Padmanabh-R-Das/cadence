/** Is a phone's head to be away, given where the page stood and stands now? `was` is kept on small movements. */
export function headAway(was: boolean, from: number, to: number) {
  if (to < 72) return false; // near the top everything is there
  const d = to - from;
  // a jump is the app finding a place again, not a finger reading on
  if (Math.abs(d) > 480) return false;
  return d > 6 ? true : d < -6 ? false : was;
}
