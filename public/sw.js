// Kleiner Service Worker: App-Dateien offline verfügbar, Daten immer frisch aus dem Netz.
const C = "pazulic-v3";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(["./", "./index.html"]).catch(() => {}))); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Schlechtes Netz (z. B. im Zug): nicht ewig warten, sondern nach 3,5 Sek. den gespeicherten Stand nehmen.
const TIMEOUT = 3500;
const match = (req) => caches.match(req, { ignoreSearch: true, ignoreVary: true });
function fromNet(req, ms) {
  return new Promise((resolve, reject) => {
    const t = ms ? setTimeout(() => reject(new Error("timeout")), ms) : 0;
    fetch(req).then((r) => {
      clearTimeout(t);
      if (r.ok) { const c = r.clone(); caches.open(C).then((ca) => ca.put(req, c)); }
      resolve(r);
    }, (err) => { clearTimeout(t); reject(err); });
  });
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // App-Dateien mit Versions-Namen ändern sich nie: zuerst aus dem Speicher (schnell + offline)
  if (u.pathname.includes("/assets/")) {
    e.respondWith(match(e.request).then((r) => r || fromNet(e.request)).catch(() => Response.error()));
    return;
  }
  e.respondWith(fromNet(e.request, TIMEOUT).catch(() => match(e.request)
    .then((r) => r || (e.request.mode === "navigate" ? caches.match("./") : undefined))
    .then((r) => r || fromNet(e.request)) // nichts gespeichert: doch auf das Netz warten
    .catch(() => Response.error())));
});

// ---------- Erinnerungen (Push) ----------
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Pazulic", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Pazulic", {
    body: d.body || "", tag: d.tag, renotify: true, icon: "./icons/icon-192.png", badge: "./icons/icon-192.png",
    vibrate: [200, 100, 200], data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
