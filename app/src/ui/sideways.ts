/**
 * What turns the wheel without dragging it. Returns the minutes to turn, or 0 to leave the scroll to the page.
 * - A clearly sideways two-finger swipe on a touchpad (dx much larger than dy), as before.
 * - Shift with a mouse wheel or a touchpad, in any direction: Shift + scroll is the usual way to scroll sideways, so plain
 *   scrolling still moves the page. A mouse notch (lines, pages, or a jump of 50 px or more) turns half an hour; a touchpad
 *   turns smoothly.
 * Pinch zoom (ctrl) never turns it.
 */
export function sideways(dx: number, dy: number, mode = 0, ctrl = false, shift = false): number {
  if (ctrl) return 0;
  if (shift) {
    // some browsers turn Shift + wheel into a sideways delta themselves, others keep it up and down
    const v = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
    if (!v) return 0;
    // lines or pages always come from a mouse; in pixels a mouse notch is a jump, a touchpad many small steps
    return mode !== 0 || Math.abs(v) >= 50 ? Math.sign(v) * 30 : v * 0.5;
  }
  if (mode !== 0 || !dx || Math.abs(dx) <= Math.abs(dy) * 1.5) return 0;
  return dx * 0.5;
}
