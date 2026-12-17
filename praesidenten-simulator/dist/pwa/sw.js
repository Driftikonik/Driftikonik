// Service Worker: Offline-Betrieb und Caching eigener Assets.
// Spieleentwickler: Niyadim
const VERSION = "praesim-1797513962554";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./assets/manifest.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && !k.startsWith("praesim-assets")).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Große eigene Assets (Musik, Grafiken): einmal laden, dauerhaft im Cache
  // (JSON-Listen wie manifest.json und people.json nicht: die ändern sich mit neuen Versionen)
  if (url.origin === location.origin && url.pathname.includes("/assets/") && !url.pathname.endsWith(".json")) {
    e.respondWith(caches.open("praesim-assets-v1").then(async (c) => (await c.match(req)) || fetch(req).then((r) => (r.ok && c.put(req, r.clone()), r))));
    return;
  }
  // App-Shell und Schriften: aus dem Cache, im Hintergrund aktualisieren
  if (url.origin === location.origin || url.host.endsWith("fonts.googleapis.com") || url.host.endsWith("fonts.gstatic.com")) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const hit = await c.match(req);
        const net = fetch(req).then((r) => (r.ok && c.put(req, r.clone()), r)).catch(() => hit);
        return hit || net;
      })
    );
  }
});
