// Service worker "kill switch": las versiones antiguas registraban un SW con caché. Este archivo lo reemplaza,
// borra todas las cachés y se da de baja. La app ya no registra ningún service worker.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll()) c.navigate(c.url);
  })());
});
