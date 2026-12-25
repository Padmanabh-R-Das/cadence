// Today opens first. The other sections arrive a moment later, before they are asked for, and stay on the device.
import { signal } from '@preact/signals';
import type { ComponentType } from 'preact';
import { Btn } from './kit';

const wanted: (() => Promise<unknown>)[] = [];
export function later<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K): ComponentType {
  const has = signal<ComponentType | null>(null),
    failed = signal(false);
  let on: Promise<void> | null = null;
  const bring = () =>
    (on ||= load().then(
      (m) => {
        has.value = m[name];
        failed.value = false;
      },
      () => {
        on = null;
        failed.value = true;
      },
    ));
  wanted.push(bring);
  return () => {
    const V = has.value;
    if (V) return <V />;
    if (!failed.value) void bring();
    return failed.value ? (
      <p class="notice" role="alert">
        <span>This part needs a connection once. After that it works without.</span>
        {/* a newer version may have replaced the file, so the page itself is opened again */}
        <Btn tight onClick={() => location.reload()}>
          Try again
        </Btn>
      </p>
    ) : null;
  };
}
/** One after the other, when the first page stands and the device has a free moment. */
export function bringAll() {
  const idle = (f: () => void) =>
    'requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 300);
  const next = (i: number) => i < wanted.length && idle(() => void wanted[i]().then(() => next(i + 1)));
  next(0);
}
