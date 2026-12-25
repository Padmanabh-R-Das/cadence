import { signal } from '@preact/signals';

/** The size of the window. */
export const view = signal({ w: innerWidth, h: innerHeight });
addEventListener('resize', () => (view.value = { w: document.documentElement.clientWidth, h: innerHeight }));
