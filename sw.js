// GeoKuledge offline cache. Change VERSION whenever any file changes: phones then fetch the
// new set in the background and switch to it on the next launch.
const VERSION = "geokuledge-10";
const FILES = ["./", "index.html", "app.js", "countries.js", "bank.js", "bank2.js", "bank3.js", "winter.js", "manifest.webmanifest",
  "chess.html", "chess.css", "chess-engine.js", "chess.js",
  "fonts/plus-jakarta-sans-700.woff2",
  "vendor/d3-array.min.js", "vendor/d3-geo.min.js", "vendor/topojson-client.min.js",
  "data/world.json", "data/states.json",
  "icons/mark.svg", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Everything comes from the cache of one version, so a page never mixes old and new files.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = req.mode === "navigate"
      ? (await cache.match(req, { ignoreSearch: true })) || (await cache.match("./")) || (await cache.match("index.html"))
      : await cache.match(req, { ignoreSearch: true });
    return hit || fetch(req);
  })());
});
