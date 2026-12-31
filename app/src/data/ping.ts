// Rings on this device when a planned session starts and when the clock runs out. It works while Cadence is open, or
// installed and in the background; a closed app is reached only by the morning nudge.
import { effect, signal } from '@preact/signals';
import { contestPing, nextPing, type Ping } from '../model/remind';
import { world } from './store';
import { plan } from './plan';
import { clock } from './session';

const KEY = 'cadence-ping';
export const canPing = typeof Notification !== 'undefined' && 'serviceWorker' in navigator;
const allowed = () => canPing && Notification.permission === 'granted';
export const pingOn = signal(allowed() && localStorage.getItem(KEY) === '1');
/** Turns the rings on or off. On asks the browser first; the answer says what it said. */
export async function setPing(on: boolean): Promise<NotificationPermission | 'off'> {
  if (on) {
    const p = allowed() ? 'granted' : await Notification.requestPermission();
    if (p !== 'granted') return p;
  }
  localStorage.setItem(KEY, on ? '1' : '0');
  pingOn.value = on;
  return on ? 'granted' : 'off';
}
export async function ring(p: Pick<Ping, 'title' | 'body' | 'tag'>) {
  // the service worker shows it on phones too; without one (it is still starting, or a private window) the page does
  const r = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  if (r) await r.showNotification(p.title, { body: p.body, tag: p.tag, icon: 'icons/icon-192.png' });
  else new Notification(p.title, { body: p.body, tag: p.tag });
}
let timer: ReturnType<typeof setTimeout> | undefined;
const rung = new Set<string>();
const again = signal(0);
export function startPings() {
  effect(() => {
    clearTimeout(timer);
    again.value;
    if (!pingOn.value) return;
    const now = Date.now(),
      d = new Date(now);
    d.setHours(0, 0, 0, 0);
    const c = clock.value;
    // a session that was started may come back later as a new sitting, which rings again at its own time
    if (c) rung.delete(`next:${c.key}`);
    const today = plan.value.today,
      p = [
        nextPing(plan.value.days[0]?.rows || [], d.getTime(), now, c, rung),
        contestPing(
          world.value.dated.filter((e) => e.k === 'contest' && e.d === today && e.st !== 'skip'),
          d.getTime(),
          now,
          rung,
        ),
      ]
        .filter((x): x is Ping => !!x)
        .sort((x, y) => x.at - y.at)[0];
    if (!p || p.at - now > 864e5) return;
    timer = setTimeout(
      () => {
        rung.add(p.id);
        void ring(p).finally(() => again.value++);
      },
      Math.max(0, p.at - now),
    );
  });
}
