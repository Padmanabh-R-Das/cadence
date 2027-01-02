// Signing in, and what an account means.
import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { canSignIn, cloud, loadCloud, user } from '../data/account';
import { closeSheet, openSheet, say } from './kit';

const G = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);
const Hub = () => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

const err = signal(''),
  busy = signal('');
const OFFLINE = 'Sign-in needs a connection.';
/** Loads accounts before the buttons are pressed: a browser only allows the sign-in window straight from a tap. */
const wake = () => {
  if (canSignIn && !cloud.value)
    loadCloud().catch(() => {
      err.value = OFFLINE;
    });
};
export function openSignIn() {
  err.value = '';
  busy.value = '';
  wake();
  openSheet('Your account', () => <SignIn />);
}

function SignIn() {
  const c = cloud.value;
  useEffect(wake, []);
  if (!canSignIn)
    return (
      <p>
        Accounts open very soon. Until then your plan stays on this device, and you can save a backup file from the
        menu.
      </p>
    );
  const go = async (way: 'google' | 'github') => {
    if (busy.value || !c) return;
    busy.value = way;
    err.value = '';
    try {
      const r = await c.signIn(way);
      closeSheet(true);
      say(
        r.added
          ? `Signed in. You can now also use ${r.added}.`
          : 'Signed in. Your plan is on every device you sign in on.',
      );
    } catch (e) {
      const x = e as { message: string; quiet?: boolean };
      err.value = x.quiet ? '' : x.message;
    }
    busy.value = '';
  };
  return (
    <div class="stack">
      <p>Sign in, and your plan is the same on your phone, your laptop and anywhere else you open Cadence.</p>
      <button type="button" class="gbtn" disabled={!c || !!busy.value} onClick={() => go('google')}>
        <G />
        {busy.value === 'google' ? 'Finish in the Google window…' : 'Continue with Google'}
      </button>
      <button type="button" class="gbtn hub" disabled={!c || !!busy.value} onClick={() => go('github')}>
        <Hub />
        {busy.value === 'github' ? 'Finish in the GitHub window…' : 'Continue with GitHub'}
      </button>
      {err.value && (
        <p class="say bad" role="alert">
          {err.value}
        </p>
      )}
      <p class="soft small">
        What you made on this device comes along. Cadence is for everyone: under 18, you can use every part of it on
        this device, and an account that keeps it in step on all your devices will need a parent's consent.{' '}
        <a href="privacy.html" target="_blank" rel="noopener">
          What is stored, and who can see it
        </a>
      </p>
    </div>
  );
}
export const face = () => {
  const u = user.value;
  return u ? (
    u.photo ? (
      <img src={u.photo} alt="" referrerpolicy="no-referrer" />
    ) : (
      (u.name || u.email || '?')[0].toUpperCase()
    )
  ) : null;
};
