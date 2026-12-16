// ŞantiyeRadar service worker: uygulamayı telefona önbelleğe alır, sinyal yokken de açılır.
// Kayıtlar çevrimdışıyken IndexedDB'deki giden kutusunda bekler (src/lib/cevrimdisi.ts); bu dosya yalnızca sayfaları ve dosyaları saklar.
const SURUM = "sr-v3";
// Şantiyede en çok açılan ekranlar kurulumda önbelleğe alınır
const ON_YUKLE = ["/", "/rapor", "/raporlar", "/gorevler", "/isg", "/stok", "/puantaj", "/satinalma", "/dokumanlar", "/makineler", "/menu", "/panel", "/santiyeler", "/manifest.webmanifest", "/icon-192.png", "/icon.svg"];

// Sayfadaki derlenmiş dosyalar: /_next/static/chunks/app/(uygulama)/rapor/page-x.js gibi; parantezler adın parçası
const DOSYA = /\/_next\/static\/[^"'\s\\<>]+?\.(?:js|css|woff2?)/g;

// Takılan istek kurulumu kilitlemesin diye her isteğin süresi sınırlı
function al(yol) {
  const iptal = new AbortController();
  setTimeout(() => iptal.abort(), 10000);
  return fetch(yol, { credentials: "same-origin", signal: iptal.signal });
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(SURUM);
      const dosyalar = new Set();
      await Promise.allSettled(
        ON_YUKLE.map(async (yol) => {
          const y = await al(yol);
          if (!y.ok) return;
          if (!(y.headers.get("content-type") || "").includes("text/html")) return c.put(yol, y);
          // Gövde önce okunur, sonra saklanır; sayfanın JS ve CSS dosyaları da alınır, yoksa sayfa açılır ama çalışmaz
          const html = await y.text();
          await c.put(yol, new Response(html, { headers: y.headers }));
          for (const d of html.match(DOSYA) || []) dosyalar.add(d);
        })
      );
      const l = [...dosyalar];
      for (let i = 0; i < l.length; i += 6) {
        await Promise.allSettled(
          l.slice(i, i + 6).map(async (d) => {
            if (await c.match(d)) return;
            const y = await al(d);
            if (y.ok) await c.put(d, y);
          })
        );
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const ad of await caches.keys()) if (ad !== SURUM) await caches.delete(ad);
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (e) => {
  const istek = e.request;
  if (istek.method !== "GET") return;
  const url = new URL(istek.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  // Sayfa içi geçişlerin veri istekleri (RSC) ağdan gelir; bağlantı yoksa Next tam sayfa açmayı dener ve aşağıdaki önbellek devreye girer
  if (istek.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  // Derlenmiş dosyalar değişmez: önce önbellek
  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(istek).then(
        (kayitli) =>
          kayitli ||
          fetch(istek).then((y) => {
            if (y.ok) caches.open(SURUM).then((c) => c.put(istek, y.clone()));
            return y;
          })
      )
    );
    return;
  }

  // Sayfalar: önce ağ (güncel veri), çekmiyorsa önbellekteki son hali
  if (istek.mode === "navigate") {
    e.respondWith(
      fetch(istek)
        .then((y) => {
          if (y.ok) {
            const kopya = y.clone();
            caches.open(SURUM).then((c) => c.put(url.pathname, kopya));
          }
          return y;
        })
        .catch(async () => {
          const c = await caches.open(SURUM);
          return (
            (await c.match(url.pathname)) ||
            (await c.match("/rapor")) ||
            new Response(
              '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Çevrimdışı</title><body style="font-family:system-ui;padding:24px"><h1>Bağlantı yok</h1><p>Bu sayfa henüz telefona kaydedilmedi. <a href="/rapor">Rapor ekranı</a> çevrimdışı açılır.</p></body>',
              { headers: { "content-type": "text/html; charset=utf-8" } }
            )
          );
        })
    );
  }
});

self.addEventListener("push", (e) => {
  const veri = e.data ? e.data.json() : { baslik: "ŞantiyeRadar", metin: "Yeni bildirim" };
  e.waitUntil(self.registration.showNotification(veri.baslik, { body: veri.metin, icon: "/icon-192.png" }));
});
