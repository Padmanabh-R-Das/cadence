// The sky behind everything. On Today it turns with the wheel, elsewhere it shows the light of this hour.
import { effect } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { minute } from '../data/plan';
import { world } from '../data/store';
import { paint } from './sky';
import { sample, top, turn } from './wheel';

const hour = () => sample.value?.now ?? minute.value;

export function Sky() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      effect(() => {
        void world.value.me.theme;
        const m = turn.value ? top.value : hour();
        // the look is set by the app in the same moment, so it is read a step later
        queueMicrotask(() => el.current && paint(el.current, m, document.documentElement.dataset.theme === 'dark'));
      }),
    [],
  );
  useEffect(() => {
    const o = new MutationObserver(
      () =>
        el.current &&
        paint(el.current, turn.value ? top.value : hour(), document.documentElement.dataset.theme === 'dark'),
    );
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => o.disconnect();
  }, []);
  return <div class="sky" ref={el} aria-hidden="true" />;
}
