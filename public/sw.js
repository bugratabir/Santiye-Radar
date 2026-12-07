// ŞantiyeRadar service worker — Aşama 5'te push bildirimleri ve çevrimdışı rapor kuyruğu eklenecek.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  const veri = e.data ? e.data.json() : { baslik: "ŞantiyeRadar", metin: "Yeni bildirim" };
  e.waitUntil(self.registration.showNotification(veri.baslik, { body: veri.metin, icon: "/icon-192.png" }));
});
