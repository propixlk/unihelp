/* UniHelp service worker — instant offline shell + background refresh.
 * Google Apps Script / external API calls always bypass cache. */
const VERSION = "unihelp-v12.5.1";
const SHELL = [
  "./",
  "index.html",
  "unihelp.js",
  "unihelp.css",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.open(VERSION).then(async cache => {
      const cached = await cache.match(e.request, { ignoreSearch: true });
      const update = fetch(e.request).then(res => {
        if (res && res.ok && res.type === "basic") cache.put(e.request, res.clone());
        return res;
      }).catch(() => null);

      if (cached) {
        e.waitUntil(update);
        return cached;
      }
      const net = await update;
      if (net) return net;
      if (e.request.mode === "navigate") {
        return (await cache.match("index.html")) || Response.error();
      }
      return Response.error();
    })
  );
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const route = (e.notification.data && e.notification.data.route) || "focus";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if ("focus" in c) { c.postMessage({ route }); return c.focus(); }
      }
      return self.clients.openWindow("./#" + route);
    })
  );
});
