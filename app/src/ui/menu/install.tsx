// Installing Cadence as an app on this device.
import { signal } from '@preact/signals';
import { Btn, closeSheet, say } from '../kit';

const installer = signal<{ prompt: () => Promise<void> } | null>(null);
export const installed = () =>
  matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installer.value = e as never;
});
addEventListener('appinstalled', () => {
  installer.value = null;
  say('Installed. Open it from your apps.');
});

export function Install() {
  const i = installer.value,
    ios = /iphone|ipad/i.test(navigator.userAgent),
    android = /android/i.test(navigator.userAgent);
  return (
    <div class="stack">
      <p>Cadence becomes an app with its own icon and window. It opens without a connection and updates by itself.</p>
      {i ? (
        <Btn
          kind="main"
          wide
          onClick={async () => {
            await i.prompt();
            installer.value = null;
            closeSheet(true);
          }}
        >
          Install on this {android ? 'phone' : 'device'}
        </Btn>
      ) : ios ? (
        <ol class="stack tight">
          <li class="say">Open this page in Safari.</li>
          <li class="say">Tap the Share button.</li>
          <li class="say">Choose Add to Home Screen.</li>
        </ol>
      ) : android ? (
        <ol class="stack tight">
          <li class="say">Open this page in Chrome.</li>
          <li class="say">Tap the three dots.</li>
          <li class="say">Choose Add to Home screen, then Install.</li>
        </ol>
      ) : (
        <ol class="stack tight">
          <li class="say">Open this page in Chrome or Edge.</li>
          <li class="say">Click the install icon at the right end of the address bar.</li>
          <li class="say">On a Mac with Safari, choose File, then Add to Dock.</li>
        </ol>
      )}
      <p class="soft">Then open Cadence on your other devices and sign in with the same account.</p>
    </div>
  );
}
