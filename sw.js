// The first version of Cadence kept its files here. It has moved to cadence-today.web.app, so this removes them and then itself.
// Only its own files: another app on the same address keeps its own.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('cad-app-')) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) if (!c.url.includes('/data/')) c.navigate(c.url).catch(() => {});
})()));
