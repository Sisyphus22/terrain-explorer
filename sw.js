// Caches the app itself so it opens fast; map data always comes live from the internet.
const CACHE = "terrain-explorer-v27";
const SHELL = ["./", "index.html", "swot.js?v=15", "sections.js?v=17", "analysis.js?v=1", "layers.js?v=10", "styles.js?v=18", "export.js?v=16", "terrax.js?v=19", "houses.js?v=19", "wheel.js?v=2", "wheel/index.json?v=2", "terrax/", "terrax/app.js", "terrax/data.js", "terrax/land.js", "terrax/cad.js", "terrax/place.js", "heightmap/", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.css",
  "https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.js",
  "https://unpkg.com/maplibre-contour@0.2.0/dist/index.min.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  const isShell = url.origin === location.origin || url.hostname === "unpkg.com";
  if (e.request.method !== "GET" || !isShell) return;          // tiles, search etc. go straight to the network
  // network first, asking the server to confirm freshness (so updates show up at once), cached copy if offline
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => {
    const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request)));
});
