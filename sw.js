// Works offline: every file is kept on the phone, and refreshed quietly when there is internet.
const V = "cad-app-2026-12-22-2", FILES = ["./", "index.html", "web.css", "web.js", "sync-config.js", "sync.js", "cfg.js", "boot.js", "app.js", "practice.js", "manifest.webmanifest", "vendor/react.production.min.js", "vendor/react-dom.production.min.js", "fonts/inter.woff2", "fonts/jetbrains-mono.woff2", "fonts/fraunces.woff2", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("cadence-10-") && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("message", (e) => { if (e.data === "go") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/data/")) return;
  e.respondWith(caches.open(V).then((c) => c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))));
});
