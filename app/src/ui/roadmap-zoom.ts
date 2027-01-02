// Zoom and drag for the map and the timeline. The box scrolls natively (one finger, trackpad, scrollbar); two fingers,
// Ctrl or Cmd with the wheel, a trackpad pinch and the buttons zoom around the point under them. While fingers move only a
// transform changes; the page is laid out anew once, when they let go.
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

interface Opt {
  z: number;
  set: (z: number) => void;
  min: number;
  max: number;
  /** "y": only heights grow (the timeline), "xy": the whole drawing (the map) */
  axis: 'xy' | 'y';
  pad?: number;
}
export function useZoom(o: Opt) {
  const box = useRef<HTMLDivElement>(null),
    inner = useRef<HTMLDivElement>(null),
    now = useRef(o),
    anchor = useRef<{ cx: number; cy: number; px: number; py: number; z: number } | null>(null);
  now.current = o;
  const clamp = (z: number) => Math.min(now.current.max, Math.max(now.current.min, z));
  /** px, py: the point of the box that stays where it is; the middle when not said */
  const zoomTo = (z: number, px?: number, py?: number) => {
    const b = box.current;
    if (!b) return;
    const x = px ?? b.clientWidth / 2,
      y = py ?? b.clientHeight / 2;
    if (clamp(z) === now.current.z) return;
    anchor.current = { cx: b.scrollLeft + x, cy: b.scrollTop + y, px: x, py: y, z: now.current.z };
    now.current.set(clamp(z));
  };
  useLayoutEffect(() => {
    const a = anchor.current,
      b = box.current;
    if (!a || !b) return;
    anchor.current = null;
    const k = o.z / a.z,
      pad = o.pad || 0;
    if (o.axis === 'xy') b.scrollLeft = a.cx * k - a.px;
    b.scrollTop = (a.cy - pad) * k + pad - a.py;
  }, [o.z]);
  useEffect(() => {
    const b = box.current!;
    let live: { k: number; x: number; y: number; d: number } | null = null,
      wait = 0,
      drag: { x: number; y: number; l: number; t: number; moved: boolean } | null = null;
    const at = (x: number, y: number) => {
      const r = b.getBoundingClientRect();
      return [x - r.left, y - r.top] as const;
    };
    const show = () => {
      const el = inner.current;
      if (!el || !live) return;
      el.style.transformOrigin = `${b.scrollLeft + live.x}px ${b.scrollTop + live.y}px`;
      el.style.transform = now.current.axis === 'y' ? `scaleY(${live.k})` : `scale(${live.k})`;
    };
    const end = () => {
      if (!live) return;
      const l = live;
      live = null;
      if (inner.current) inner.current.style.transform = inner.current.style.willChange = '';
      zoomTo(now.current.z * l.k, l.x, l.y);
    };
    const grow = (k: number) => clamp(now.current.z * k) / now.current.z;
    const two = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); // prettier-ignore
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const [x, y] = at((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2); // prettier-ignore
      live = { k: 1, x, y, d: two(e) };
      // a layer of its own for as long as the fingers are down, so that only the compositor works
      if (inner.current) inner.current.style.willChange = 'transform';
    };
    const move = (e: TouchEvent) => {
      if (!live || e.touches.length !== 2) return;
      e.preventDefault();
      live.k = grow(two(e) / live.d);
      show();
    };
    const wheel = (e: WheelEvent) => {
      // a plain wheel belongs to the page and to the box's own scrolling
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const [x, y] = at(e.clientX, e.clientY);
      live ||= { k: 1, x, y, d: 1 };
      live.k = grow(live.k * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006));
      show();
      clearTimeout(wait);
      wait = window.setTimeout(end, 140);
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button) return;
      drag = { x: e.clientX, y: e.clientY, l: b.scrollLeft, t: b.scrollTop, moved: false };
    };
    const pull = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      b.classList.add('dragging');
      b.scrollLeft = drag.l - dx;
      b.scrollTop = drag.t - dy;
    };
    const up = () => {
      // a drag is not a tap on what lies under the pointer
      if (drag?.moved) {
        const no = (e: Event) => (e.stopPropagation(), e.preventDefault());
        b.addEventListener('click', no, { capture: true, once: true });
        setTimeout(() => b.removeEventListener('click', no, { capture: true }), 60);
      }
      drag = null;
      b.classList.remove('dragging');
    };
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') zoomTo(now.current.z * 1.35);
      else if (e.key === '-') zoomTo(now.current.z / 1.35);
      else return;
      e.preventDefault();
    };
    b.addEventListener('touchstart', start, { passive: false });
    b.addEventListener('touchmove', move, { passive: false });
    b.addEventListener('touchend', end);
    b.addEventListener('touchcancel', end);
    b.addEventListener('wheel', wheel, { passive: false });
    b.addEventListener('pointerdown', down);
    b.addEventListener('keydown', key);
    addEventListener('pointermove', pull);
    addEventListener('pointerup', up);
    return () => {
      clearTimeout(wait);
      b.removeEventListener('touchstart', start);
      b.removeEventListener('touchmove', move);
      b.removeEventListener('touchend', end);
      b.removeEventListener('touchcancel', end);
      b.removeEventListener('wheel', wheel);
      b.removeEventListener('pointerdown', down);
      b.removeEventListener('keydown', key);
      removeEventListener('pointermove', pull);
      removeEventListener('pointerup', up);
    };
  }, []);
  return { box, inner, zoomTo };
}
