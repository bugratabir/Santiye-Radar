/**
 * Kalıcı yerel kayıt (Aşama 2'de Supabase'e taşınana kadar).
 *
 * Girilen her kayıt (rapor, puantaj, hakediş, stok, çek …) telefonun / bilgisayarın tarayıcısına, IndexedDB'ye yazılır;
 * sayfa yenilense, uygulama kapanıp açılsa da kaybolmaz. Fotoğraf ve belgeler ekranda `blob:` adresiyle durur; bu adresler
 * sayfa kapanınca ölür. Bu yüzden kaydederken `blob:` adresinin dosyası (Blob) saklanır, açılışta yeniden adres verilir.
 *
 * Uygulama açılırken `kaliciYukle()` bütün kayıtları belleğe alır (KaliciKapi bunu bekler); böylece depolar ilk
 * okumada kayıtlı veriyi eşzamanlı bulur. Hiç kayıt yoksa örnek veriyle başlanır.
 */

const DB = "santiyeradar-veri";
const KUTU = "kv";
const SURUM = 1;

let onbellek = new Map<string, unknown>();
let hazir = false;
let yukleniyor: Promise<void> | null = null;

/** Kayıt yazılamadığında (depolama dolu, gizli sekme) ekranda uyarı göstermek için dinlenir */
const hataDinleyicileri = new Set<(mesaj: string) => void>();
export function kayitHatasiniDinle(f: (mesaj: string) => void) {
  hataDinleyicileri.add(f);
  return () => { hataDinleyicileri.delete(f); };
}

function dbAc(): Promise<IDBDatabase> {
  return new Promise((ok, hata) => {
    const r = indexedDB.open(DB, SURUM);
    r.onupgradeneeded = () => r.result.createObjectStore(KUTU);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => hata(r.error);
  });
}

type BlobIsareti = { __blob: Blob };
const blobMu = (v: unknown): v is BlobIsareti => !!v && typeof v === "object" && (v as BlobIsareti).__blob instanceof Blob;

/** blob: adresi → dosya. Aynı adres tekrar okunmasın; açılışta verilen adresler de buraya girer. */
const blobOnbellegi = new Map<string, Blob>();

async function blobAl(url: string): Promise<Blob | null> {
  const var_ = blobOnbellegi.get(url);
  if (var_) return var_;
  try {
    const b = await (await fetch(url)).blob();
    blobOnbellegi.set(url, b);
    return b;
  } catch {
    return null;
  }
}

/** Kaydetmeden önce: blob: adreslerini dosyanın kendisiyle değiştirir */
async function paketle(v: unknown): Promise<unknown> {
  if (typeof v === "string") {
    if (!v.startsWith("blob:")) return v;
    const b = await blobAl(v);
    return b ? ({ __blob: b } satisfies BlobIsareti) : "";
  }
  if (Array.isArray(v)) return Promise.all(v.map(paketle));
  if (v && typeof v === "object" && !(v instanceof Blob)) {
    const c: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) c[k] = await paketle(x);
    return c;
  }
  return v;
}

/** Okuduktan sonra: saklanan dosyalara yeniden blob: adresi verir */
function ac(v: unknown): unknown {
  if (blobMu(v)) {
    const url = URL.createObjectURL(v.__blob);
    blobOnbellegi.set(url, v.__blob);
    return url;
  }
  if (Array.isArray(v)) return v.map(ac);
  if (v && typeof v === "object" && !(v instanceof Blob)) {
    const c: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) c[k] = ac(x);
    return c;
  }
  return v;
}

export function kaliciHazir() {
  return hazir;
}

/** Bütün kayıtları belleğe alır. Birden çok kez çağrılabilir. */
export function kaliciYukle(): Promise<void> {
  if (hazir) return Promise.resolve();
  if (yukleniyor) return yukleniyor;
  yukleniyor = (async () => {
    try {
      const db = await dbAc();
      await new Promise<void>((ok, hata) => {
        const t = db.transaction(KUTU, "readonly");
        const s = t.objectStore(KUTU);
        const anahtarlar = s.getAllKeys();
        const degerler = s.getAll();
        t.oncomplete = () => {
          const m = new Map<string, unknown>();
          (anahtarlar.result as string[]).forEach((k, i) => m.set(k, ac(degerler.result[i])));
          onbellek = m;
          ok();
        };
        t.onerror = () => hata(t.error);
      });
      db.close();
    } catch {
      /* IndexedDB yok (eski tarayıcı, bazı gizli sekmeler): bu oturumda yalnızca bellekte çalışır */
    }
    gunluguUygula();
    hazir = true;
  })();
  return yukleniyor;
}

export function kaliciOku<T>(anahtar: string): T | undefined {
  return onbellek.get(anahtar) as T | undefined;
}

const bekleyen = new Map<string, unknown>();
let zamanlayici: ReturnType<typeof setTimeout> | undefined;
let yazim: Promise<void> = Promise.resolve();

/** Yazar (kısa bir gecikmeyle, art arda gelen değişiklikleri tek seferde) */
export function kaliciYaz(anahtar: string, deger: unknown) {
  onbellek.set(anahtar, deger);
  if (typeof indexedDB === "undefined") return;
  bekleyen.set(anahtar, deger);
  clearTimeout(zamanlayici);
  zamanlayici = setTimeout(bosalt, 250);
}

function bosalt() {
  const is = [...bekleyen];
  bekleyen.clear();
  yazim = yazim.then(async () => {
    try {
      const paketli = await Promise.all(is.map(async ([k, v]) => [k, await paketle(v)] as const));
      const db = await dbAc();
      await new Promise<void>((ok, hata) => {
        const t = db.transaction(KUTU, "readwrite");
        const s = t.objectStore(KUTU);
        paketli.forEach(([k, v]) => s.put(v, k));
        t.oncomplete = () => ok();
        t.onerror = () => hata(t.error);
        t.onabort = () => hata(t.error);
      });
      db.close();
    } catch (e) {
      const dolu = e instanceof DOMException && e.name === "QuotaExceededError";
      const mesaj = dolu
        ? "Telefonun depolama alanı doldu, son değişiklik kaydedilemedi. Eski fotoğrafları veya belgeleri silin."
        : "Son değişiklik bu cihaza kaydedilemedi. Gizli sekmede olabilirsiniz.";
      hataDinleyicileri.forEach((f) => f(mesaj));
    }
  });
}

/**
 * IndexedDB'ye yazım eşzamansızdır; sayfa hemen yenilenir/kapanırsa yarıda kalabilir.
 * Bu yüzden kapanırken bekleyen kayıtlar eşzamanlı olarak localStorage'a da (günlük) yazılır,
 * açılışta IndexedDB'den sonra uygulanır ve IndexedDB'ye aktarılır. Dosya (blob:) içerenler günlüğe girmez.
 */
const GUNLUK = "sr-kalici-gunluk";

function gunlugeYaz() {
  try {
    const eski = JSON.parse(localStorage.getItem(GUNLUK) || "{}") as Record<string, unknown>;
    for (const [k, v] of bekleyen) {
      const metin = JSON.stringify(v);
      if (!metin.includes('"blob:')) eski[k] = v;
    }
    localStorage.setItem(GUNLUK, JSON.stringify(eski));
  } catch {
    /* localStorage dolu veya kapalı: IndexedDB yazımına güvenilir */
  }
}

function gunluguUygula() {
  try {
    const metin = localStorage.getItem(GUNLUK);
    if (!metin) return;
    const g = JSON.parse(metin) as Record<string, unknown>;
    for (const [k, v] of Object.entries(g)) {
      onbellek.set(k, v);
      if (typeof indexedDB !== "undefined") bekleyen.set(k, v);
    }
    if (bekleyen.size) bosalt();
    // Günlük, IndexedDB yazımı bitince silinir
    yazim = yazim.then(() => { localStorage.removeItem(GUNLUK); });
  } catch {
    /* bozuk günlük: yok say */
  }
}

/** Sayfa kapanmadan bekleyen yazımı hemen başlatır */
export function kaliciBosalt() {
  if (!bekleyen.size) return yazim;
  gunlugeYaz();
  clearTimeout(zamanlayici);
  bosalt();
  return yazim;
}

/** Bütün kayıtları siler: uygulama örnek verilerle yeniden başlar */
export async function kaliciTemizle() {
  clearTimeout(zamanlayici);
  bekleyen.clear();
  onbellek = new Map();
  await yazim;
  try {
    const db = await dbAc();
    await new Promise<void>((ok, hata) => {
      const t = db.transaction(KUTU, "readwrite");
      t.objectStore(KUTU).clear();
      t.oncomplete = () => ok();
      t.onerror = () => hata(t.error);
    });
    db.close();
  } catch {
    /* yok say */
  }
}

// ---------------- Yedek: bütün kayıtları tek dosyaya al, başka cihaza / tarayıcıya geri yükle ----------------

const blobDataUrl = (b: Blob) => new Promise<string>((ok, hata) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => hata(r.error);
  r.readAsDataURL(b);
});

async function yedekDegeri(v: unknown): Promise<unknown> {
  if (typeof v === "string" && v.startsWith("blob:")) {
    const b = await blobAl(v);
    return b ? blobDataUrl(b) : "";
  }
  if (v instanceof Blob) return blobDataUrl(v);
  if (Array.isArray(v)) return Promise.all(v.map(yedekDegeri));
  if (v && typeof v === "object") {
    const c: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) c[k] = await yedekDegeri(x);
    return c;
  }
  return v;
}

const YEREL_ONEK = "sr-";

/** Bütün kayıtlar (fotoğraflar dahil) JSON metni olarak */
export async function kaliciYedekAl(): Promise<string> {
  await kaliciBosalt();
  const veri: Record<string, unknown> = {};
  for (const [k, v] of onbellek) veri[k] = await yedekDegeri(v);
  const yerel: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(YEREL_ONEK) && k !== GUNLUK) yerel[k] = localStorage.getItem(k) ?? "";
    }
  } catch { /* depolama yok */ }
  return JSON.stringify({ uygulama: "ŞantiyeRadar", surum: 1, tarih: new Date().toISOString(), veri, yerel });
}

/** Yedek dosyasını yükler; mevcut kayıtların yerine geçer. Sonrasında sayfa yenilenmeli. */
export async function kaliciYedekYukle(metin: string) {
  let y: { uygulama?: string; veri?: Record<string, unknown>; yerel?: Record<string, string> };
  try { y = JSON.parse(metin); } catch { throw new Error("Dosya okunamadı. ŞantiyeRadar yedek dosyası (.json) seçin."); }
  if (y.uygulama !== "ŞantiyeRadar" || !y.veri) throw new Error("Bu dosya bir ŞantiyeRadar yedeği değil.");
  await kaliciTemizle();
  const db = await dbAc();
  await new Promise<void>((ok, hata) => {
    const t = db.transaction(KUTU, "readwrite");
    const s = t.objectStore(KUTU);
    Object.entries(y.veri!).forEach(([k, v]) => s.put(v, k));
    t.oncomplete = () => ok();
    t.onerror = () => hata(t.error);
  });
  db.close();
  try {
    Object.entries(y.yerel ?? {}).forEach(([k, v]) => { if (k.startsWith(YEREL_ONEK)) localStorage.setItem(k, v); });
  } catch { /* depolama yok */ }
}

/** Her şeyi siler (görünüm tercihi kalır). Sonrasında sayfa yenilenmeli. */
export async function tumVeriyiSil() {
  await kaliciTemizle();
  try {
    const sil: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(YEREL_ONEK) && k !== "sr-renk-temasi" && k !== "sr-rol") sil.push(k);
    }
    sil.forEach((k) => localStorage.removeItem(k));
  } catch { /* depolama yok */ }
}
