// Small pieces used on every screen.
import { signal } from '@preact/signals';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { today, toast, undo, world } from '../data/store';
import { dateWords } from '../model/dates';

const P = {
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.9,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
} as const;
const shapes: Record<string, JSX.Element> = {
  today: (
    <>
      <circle cx="5.5" cy="4.6" r="2.3" fill="currentColor" stroke="none" />
      <rect x="2.5" y="9" width="19" height="6" rx="3" fill="currentColor" stroke="none" />
      <circle cx="5.5" cy="19.4" r="2.3" fill="currentColor" stroke="none" />
    </>
  ),
  week: <path {...P} d="M4 5v14M9.3 5v9M14.7 5v14M20 5v6" />,
  subjects: (
    <path
      {...P}
      d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.500M12 6.500C14 5 17 4.5 20.5 5v13c-3.5-.5-6.5 0-8.5 1.500M12 6.500v13"
    />
  ),
  practice: <path {...P} d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14" />,
  briefing: <path {...P} d="M6 4h12v16H6zM9 9h6M9 12.500h6M9 16h3" />,
  research: (
    <>
      <circle {...P} cx="10.5" cy="10.500" r="6" />
      <path {...P} d="M15 15l5 5" />
    </>
  ),
  anchor: (
    <path
      {...P}
      d="M12 8v12M8.500 11h7M4.500 13.500c.6 4 3.500 6.500 7.500 6.500s6.900-2.500 7.500-6.500M12 8a2.200 2.200 0 1 0 0-4.400A2.200 2.200 0 0 0 12 8z"
    />
  ),
  more: <path {...P} stroke-width="2.600" d="M5.500 12h.01M12 12h.01M18.500 12h.01" />,
  menu: <path {...P} d="M5 8h14M5 12h14M5 16h14" />,
  gear: (
    <g {...P} stroke-width="1.8">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M10.6 3h2.8l.5 2.4 1.5.6 2.100-1.300 2 2-1.300 2.100.6 1.500 2.400.5v2.800l-2.400.5-.6 1.500 1.300 2.100-2 2-2.100-1.300-1.500.6-.5 2.400h-2.800l-.5-2.400-1.500-.6-2.100 1.300-2-2 1.300-2.100-.6-1.500-2.400-.5v-2.800l2.400-.5.6-1.500-1.300-2.100 2-2 2.100 1.300 1.500-.6z" />
    </g>
  ),
  close: <path {...P} d="M6 6l12 12M18 6L6 18" />,
  back: <path {...P} d="M14.5 5.500L8 12l6.5 6.5" />,
  on: <path {...P} d="M9.5 5.500L16 12l-6.5 6.5" />,
  plus: <path {...P} d="M12 5v14M5 12h14" />,
  share: <path {...P} d="M12 15V4m0 0L8 8m4-4l4 4M5 13v6h14v-6" />,
  tick: <path {...P} d="M5 12.500l4.5 4.500L19 7.5" />,
  up: <path {...P} d="M6 14.500L12 8.500l6 6" />,
  down: <path {...P} d="M6 9.500L12 15.500l6-6" />,
  float: (
    <>
      <path {...P} d="M20 11V6H4v12h6" />
      <rect {...P} x="13" y="13" width="8" height="6" rx="1.500" />
    </>
  ),
  grow: <path {...P} d="M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6" />,
  sun: (
    <>
      <circle {...P} cx="12" cy="12" r="4" />
      <path
        {...P}
        d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"
      />
    </>
  ),
  sky: <path {...P} d="M3 18h18M6.500 18a5.500 5.500 0 0 1 11 0M12 7V4.500M5.600 10.600L3.900 8.900M18.400 10.600l1.700-1.700" />,
  plain: <path {...P} d="M3 18h18M5 12h14" />,
  moon: <path {...P} d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z" />,
  sound: <path {...P} d="M4 10v4h3.500L12 18V6L7.500 10zM15.500 9.500a3.500 3.500 0 0 1 0 5M18 7a7 7 0 0 1 0 10" />,
  mute: <path {...P} d="M4 10v4h3.500L12 18V6L7.500 10zM16 10l5 5M21 10l-5 5" />,
  roadmap: <path {...P} d="M4 19c4 0 3-7 8-7s4-7 8-7M4 19h.01M20 5h.01" />,
  log: <path {...P} d="M5 20v-9M12 20V5M19 20v-7" />,
  out: <path {...P} d="M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9" />,
};
export const Icon = ({ n, size = 24 }: { n: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    {shapes[n]}
  </svg>
);
/** An open form with one thing in its opening: the C of Cadence, and the one task that matters now. The same shape as icons/logo.svg. */
export const Logo = () => (
  <svg viewBox="0 0 100 100" class="mark" aria-hidden="true">
    <rect width="100" height="100" class="m-tile" />
    <path
      d="M65.41 30.25A27 27 0 1 0 65.41 69.75"
      fill="none"
      class="m-form"
      stroke-width="13"
      stroke-linecap="round"
    />
    <circle cx="71.500" cy="50" r="9.400" class="m-one" />
  </svg>
);

type BtnProps = {
  onClick?: () => void;
  kind?: 'main' | 'bare' | 'warn';
  wide?: boolean;
  tight?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  label?: string;
  children: ComponentChildren;
};
export const Btn = ({ onClick, kind, wide, tight, disabled, type = 'button', label, children }: BtnProps) => (
  <button
    type={type}
    class={`btn ${kind || ''} ${wide ? 'wide' : ''} ${tight ? 'tight' : ''}`}
    disabled={disabled}
    onClick={onClick}
    aria-label={label}
  >
    {children}
  </button>
);

export function Chips<T extends string | number>({
  options,
  value,
  onPick,
  label,
  off,
}: {
  options: [T, string][];
  value: T[] | T | null;
  onPick: (v: T) => void;
  label: string;
  /** shown, but can't be picked now */
  off?: T[];
}) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div class="chips" role="group" aria-label={label}>
      {options.map(([v, n]) => (
        <button
          type="button"
          key={String(v)}
          class={`chip ${on(v) ? 'on' : ''}`}
          aria-pressed={on(v)}
          disabled={off?.includes(v)}
          onClick={() => onPick(v)}
        >
          {Array.isArray(value) && on(v) && <span class="chip-x" aria-hidden="true">✓</span>}
          {n}
        </button>
      ))}
    </div>
  );
}
/** The value of a date field among a Field's children, so that the Field can say that day in words. */
function dateIn(children: ComponentChildren): string {
  for (const c of ([] as unknown[]).concat(children)) {
    const p = (c as { props?: { type?: string; value?: unknown } } | null)?.props;
    if (p?.type === 'date' && typeof p.value === 'string' && /^\d{4}-\d\d-\d\d$/.test(p.value)) return p.value;
  }
  return '';
}
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ComponentChildren }) => {
  const d = dateIn(children),
    words = d ? dateWords(today.value, d) : '';
  return (
    <label class="field">
      <span>{label}</span>
      {children}
      {(words || hint) && <small class="soft">{[words, hint].filter(Boolean).join('. ')}</small>}
    </label>
  );
};
export const Switch = ({ on, onFlip, label }: { on: boolean; onFlip: () => void; label: string }) => (
  <button type="button" role="switch" class="switch" aria-checked={on} aria-label={label} onClick={onFlip} />
);

/** What was typed or chosen in a field. */
export const val = (e: Event) => (e.target as HTMLInputElement).value;

/** The colour of a subject, as a style. */
export const tint = (s?: string | null): Record<string, string> => {
  const x = world.value.subs.find((y) => y.id === s);
  return (x ? { '--c': `var(--s${(x.c || 0) % 8})` } : {}) as Record<string, string>;
};
export const subName = (s?: string | null) => world.value.subs.find((x) => x.id === s)?.n || '';

// ── sheets: one at a time, closed by Escape, the back button, or a tap outside ──
type Sheet = { title: string; body: () => ComponentChildren; key: number };
export const sheets = signal<Sheet[]>([]);
const onSheet = () => !!(history.state as { sheet?: number } | null)?.sheet;
export function openSheet(title: string, body: () => ComponentChildren) {
  if (!sheets.value.length && !onSheet())
    try {
      history.pushState({ sheet: 1 }, '');
    } catch {
      /* fine */
    }
  sheets.value = [...sheets.value, { title, body, key: Date.now() + Math.random() }];
}
/**
 * An open sheet is one step in the browser's history, so that the back button closes it. Closing it takes that step back, but only
 * after the tap has done everything else: history.back() comes late, and would undo a page that was opened by the same tap.
 */
export function closeSheet(all = false) {
  const left = all ? [] : sheets.value.slice(0, -1);
  sheets.value = left;
  if (!left.length)
    queueMicrotask(() => {
      if (!sheets.value.length && onSheet()) history.back();
    });
}
addEventListener('popstate', () => {
  if (sheets.value.length) sheets.value = [];
  // the step of a sheet that led to another page: nothing is there any more, so the back button goes past it
  else if (onSheet()) history.back();
});

function SheetBox({ s, top }: { s: Sheet; top: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!,
      from = document.activeElement as HTMLElement | null;
    if (!d.open) d.showModal();
    d.firstElementChild!.scrollTop = 0;
    // back to where the student was, unless that would open the phone's keyboard
    return () => {
      if (d.open) d.close();
      requestAnimationFrame(() => {
        const typing = from?.tagName === 'INPUT' && matchMedia('(pointer: coarse)').matches;
        if (from?.isConnected && !typing && (document.activeElement === document.body || !document.activeElement))
          from.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <dialog
      class="sheet"
      ref={ref}
      aria-label={s.title}
      hidden={!top}
      onCancel={(e) => {
        e.preventDefault();
        closeSheet();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) closeSheet();
      }}
    >
      <div class="in-sheet">
        <header>
          <h2>{s.title}</h2>
          <button
            type="button"
            class="icon"
            aria-label={sheets.value.length > 1 ? 'Back' : 'Close'}
            onClick={() => closeSheet()}
          >
            <Icon n={sheets.value.length > 1 ? 'back' : 'close'} />
          </button>
        </header>
        {s.body()}
      </div>
      {top && <Toast />}
    </dialog>
  );
}
export const Sheets = () => (
  <>
    {sheets.value.map((s, i) => (
      <SheetBox key={s.key} s={s} top={i === sheets.value.length - 1} />
    ))}
  </>
);

export function Toast() {
  const t = toast.value;
  useEffect(() => {
    if (!t) return;
    const x = setTimeout(
      () => {
        if (toast.value === t) toast.value = null;
      },
      t.act ? 20000 : t.step ? 8000 : 3500,
    );
    return () => clearTimeout(x);
  }, [t]);
  return (
    <div role="status" aria-live="polite">
      {t && (
        <div class="toast">
          <span>{t.text}</span>
          {t.step && (
            <Btn
              onClick={() => {
                undo(t.step!);
                document.querySelector<HTMLElement>('dialog[open]:not([hidden]), main')?.focus({ preventScroll: true });
              }}
            >
              Undo
            </Btn>
          )}
          {t.act && <Btn onClick={t.act.run}>{t.act.label}</Btn>}
        </div>
      )}
    </div>
  );
}
export const say = (text: string) => {
  toast.value = { text, at: Date.now() };
};

/** How a script scrolls: at once when motion is turned off. */
export const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** Lets the Now bar glide to its next place instead of jumping. */
export function glide(f: () => void) {
  const d = document as Document & { startViewTransition?: (f: () => Promise<void>) => void };
  // with motion turned off the views still change over, as a short crossfade with nothing moving (styles.css)
  if (!d.startViewTransition || sheets.value.length) {
    f();
    return;
  }
  d.startViewTransition(async () => {
    f();
    await new Promise((r) => setTimeout(r, 0));
  });
}
export const buzz = () => {
  try {
    if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(12); // before the first tap Chrome refuses, with an error
  } catch {
    /* fine */
  }
};
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    t.style.position = 'fixed';
    t.style.opacity = '0';
    (document.querySelector('dialog[open]') || document.body).append(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* no */
    }
    t.remove();
    return ok;
  }
}
export function download(name: string, text: string, type = 'application/json') {
  const u = URL.createObjectURL(new Blob([text], { type })),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
}
