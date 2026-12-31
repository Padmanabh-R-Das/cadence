/**
 * A sideways swipe on a touchpad turns the wheel; up and down stay with the page. Returns the minutes to turn, or 0 when the
 * gesture is not clearly sideways. A line of scrolling (deltaMode 1) counts as 16 pixels.
 */
export function sideways(dx: number, dy: number, mode = 0): number {
  const x = mode === 1 ? dx * 16 : dx,
    y = mode === 1 ? dy * 16 : dy;
  if (Math.abs(x) < 2 || Math.abs(x) <= Math.abs(y) * 1.5) return 0;
  return x * 0.5;
}
