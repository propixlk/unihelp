/* UniHelp service worker — caches the app shell so it opens fully offline.
 * Google Apps Script API calls always go to the network (never cached). */
const VERSION = "unihelp-v9.0.0";
const SHELL = ["./", "index.html", "app.js", "v6.js", "v6.css", "pip.js", "focus.js", "ai.js", "plus.js", "plus.css", "attach.js", "chat.js", "ui.js", "ui.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => { })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // API → network only
  // Stale-while-revalidate: instant from cache, refresh in background.
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => cached || (e.request.mode === "navigate" ? cache.match("index.html") : Response.error()));
    return cached || net;
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const route = (e.notification.data && e.notification.data.route) || "focus";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) { if ("focus" in c) { c.postMessage({ route }); return c.focus(); } }
    return self.clients.openWindow("./#" + route);
  }));
});
