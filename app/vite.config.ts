import preact from '@preact/preset-vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes the service worker with the list of files this build needs, so that the app opens without a connection. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const own = Object.keys(bundle).filter((f) => !f.endsWith('.map')),
        core = own.filter((f) => !/cloud|college-/.test(f)), // the list of one college is loaded only by its students
        accounts = own.filter((f) => /cloud/.test(f));
      const files = [
        './',
        ...core.filter((f) => f !== 'index.html'),
        'theme.js',
        'privacy.html',
        'manifest.webmanifest',
        'fonts/inter.woff2',
        'fonts/fraunces.woff2',
        'icons/logo.svg',
        'icons/icon-192.png',
        'icons/icon-512.png',
      ];
      // any changed byte, in the app or in the plain files beside it, makes a new version
      const h = createHash('sha256');
      for (const f of own) {
        const x = bundle[f];
        h.update(f).update(x.type === 'asset' ? x.source : x.code);
      }
      for (const f of files.filter((x) => x !== './' && !bundle[x])) h.update(readFileSync('public/' + f));
      const v = h.digest('hex').slice(0, 10);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: SW.replace('__V__', v)
          .replace('__FILES__', JSON.stringify(files))
          .replace('__ACC__', JSON.stringify(accounts)),
      });
    },
  };
}
/** Tells the browser which addresses this page may talk to. Anything else is refused, even if a bug tried. */
function policy(): Plugin {
  const csp = [
    "default-src 'none'",
    "script-src 'self' https://apis.google.com",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: https://*.googleusercontent.com https://avatars.githubusercontent.com",
    "connect-src 'self' https://*.googleapis.com https://padmanabh-r-das.github.io https://api.github.com https://raw.githubusercontent.com https://codeforces.com https://dev.to https://*.github.io http://127.0.0.1:47616",
    'frame-src https://*.firebaseapp.com',
    "manifest-src 'self'",
    "worker-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'policy',
    apply: 'build',
    transformIndexHtml: (h) =>
      process.env.VITE_EMULATOR === '1'
        ? h
        : h.replace(
            '<meta charset="utf-8">',
            `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`,
          ),
  };
}
const SW = `// Keeps Cadence on the device. Files with a hash in their name never change, so the stored copy is always right.
const V = "cad-app-__V__", FILES = __FILES__, ACC = __ACC__;
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))); });
// Only this app's own caches are cleared: other apps live on the same address. A page still showing an older version opens again.
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => k.startsWith("cad-app-") && k !== V), first = old.some((k) => k.startsWith("cad-app-20"));
  // whoever had the accounts part before the update has it after the update too, also without a connection
  let had = false; for (const k of old) for (const r of await (await caches.open(k)).keys()) if (/cloud/.test(r.url)) had = true;
  if (had) await (await caches.open(V)).addAll(ACC).catch(() => {});
  await Promise.all(old.map((k) => caches.delete(k))); await self.clients.claim();
  if (first) for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
})()));
// A morning nudge from Cadence's scheduled job. It holds nothing from the plan.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  const m = d.data || d.notification || d;
  e.waitUntil(self.registration.showNotification(m.title || "Cadence", { body: m.body || "", tag: m.tag || "cad-morning", icon: "icons/icon-192.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => (l.length ? l[0].focus() : clients.openWindow("./"))));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !u.href.startsWith(self.registration.scope) || u.pathname.startsWith("/__/")) return;
  const page = e.request.mode === "navigate" && !/\\.html$/.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(page ? "./" : e.request, { ignoreSearch: true });
    if (u.pathname.includes("/data/")) { try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch (x) { return hit || Response.error(); } }
    if (hit) return hit;
    const r = await fetch(e.request); if (r.ok && /\\/(assets|fonts|icons)\\//.test(u.pathname)) c.put(e.request, r.clone()); return r;
  })());
});
`;

export default defineConfig({
  base: './',
  plugins: [preact(), policy(), offline()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    cssCodeSplit: false, // one file, so that the order of the rules never depends on which section came first
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: { chunkFileNames: 'assets/[name]-[hash].js', assetFileNames: 'assets/[name]-[hash][extname]' },
    },
  },
  test: {
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/rules.test.ts'],
  },
} as never);
