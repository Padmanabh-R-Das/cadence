/**
 * A two-finger sideways swipe on a touchpad turns the wheel; up and down stay with the page. Returns the minutes to turn, or 0
 * when the gesture is not clearly sideways. Mouse wheels (which scroll in lines, deltaMode 1 or 2) and pinch zoom (ctrl) never
 * turn it.
 */
export function sideways(dx: number, dy: number, mode = 0, ctrl = false): number {
  if (ctrl || mode !== 0 || !dx || Math.abs(dx) <= Math.abs(dy) * 1.5) return 0;
  return dx * 0.5;
}
