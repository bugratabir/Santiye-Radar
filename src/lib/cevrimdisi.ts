/**
 * Çevrimdışı çalışma: bağlantı durumu ve "giden kutusu".
 *
 * Şantiyede (bodrum kat, tünel, kırsal) çekmeyen yerde girilen her kayıt önce telefona, IndexedDB'deki giden kutusuna
 * yazılır; fotoğraflar da Blob olarak orada durur. Uygulama kapansa bile kaybolmaz. Bağlantı gelince kutu sırayla gönderilir.
 * Prototipte "gönderme" yalnızca kutudan silmektir; Aşama 2'de her kayıt Supabase'e (fotoğraflar Storage'a) yüklenecek.
 *
 * Uygulamanın kendisi service worker (public/sw.js) ile önbelleğe alınır; sinyal yokken de açılır.
 */
import { depoOlustur } from "./depo";

export type GidenTur = "rapor" | "gorev" | "isg" | "olay" | "talep" | "teslim" | "zimmet" | "dokuman" | "calisma" | "yakit";
export const GIDEN_TUR_ADI: Record<GidenTur, string> = {
  rapor: "Günlük rapor", gorev: "Görev / eksik", isg: "İSG kontrolü", olay: "Kaza / ramak kala", talep: "Satın alma talebi", teslim: "Malzeme teslimi", zimmet: "KKD zimmeti", dokuman: "Belge", calisma: "Makine çalışması", yakit: "Yakıt dolumu",
};
/** `cevrimdisi`: kayıt bağlantı yokken girildi (gönderilince "bekleyen kayıtlar gönderildi" denir) */
export type GidenKayit = { id: string; tur: GidenTur; ozet: string; zaman: string; veri: unknown; fotolar?: Blob[]; cevrimdisi?: boolean };
export type GidenOzet = Pick<GidenKayit, "id" | "tur" | "ozet" | "zaman" | "cevrimdisi"> & { fotoSayisi: number };

const DB = "santiyeradar";
const KUTU = "giden";
const TEST_ANAHTARI = "sr-cevrimdisi-test";

function dbAc(): Promise<IDBDatabase> {
  return new Promise((ok, hata) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(KUTU, { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => hata(r.error);
  });
}
async function islem<T>(mod: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await dbAc();
  return new Promise((ok, hata) => {
    const t = db.transaction(KUTU, mod);
    const r = f(t.objectStore(KUTU));
    t.oncomplete = () => { ok(r.result); db.close(); };
    t.onerror = () => { hata(t.error); db.close(); };
  });
}

const ozetle = (k: GidenKayit): GidenOzet => ({ id: k.id, tur: k.tur, ozet: k.ozet, zaman: k.zaman, cevrimdisi: k.cevrimdisi, fotoSayisi: k.fotolar?.length ?? 0 });

/** Arayüz için: kutudaki kayıtların özeti, bağlantı ve gönderim durumu */
export const gidenDeposu = depoOlustur<GidenOzet[]>([]);
/** `bekleyenler`: gönderilen kayıtlar telefonda beklemiş miydi (çevrimdışı girilmiş). Çevrimiçi kayıtta şerit gösterilmez. */
export const baglantiDeposu = depoOlustur<{ cevrimici: boolean; test: boolean; gonderiyor: boolean; bekleyenler: boolean; sonGonderim?: number }>(
  { cevrimici: true, test: false, gonderiyor: false, bekleyenler: false },
  (ilk) => {
    let test = false;
    try { test = localStorage.getItem(TEST_ANAHTARI) === "1"; } catch { /* depolama yok */ }
    return { ...ilk, test, cevrimici: navigator.onLine && !test };
  },
);

export const cevrimiciMi = () => baglantiDeposu.al().cevrimici;

/** Tüm kayıtlar (fotoğraflarıyla); uygulama yeniden açılınca bekleyenleri ekranlara geri koymak için */
export async function gidenleriOku(): Promise<GidenKayit[]> {
  try {
    const l = await islem<GidenKayit[]>("readonly", (s) => s.getAll() as IDBRequest<GidenKayit[]>);
    return l.sort((a, b) => a.zaman.localeCompare(b.zaman));
  } catch {
    return [];
  }
}

export async function gidenleriYukle() {
  const l = await gidenleriOku();
  gidenDeposu.ayarla(() => l.map(ozetle));
  return l;
}

/**
 * Kaydı giden kutusuna yazar; bağlantı varsa hemen gönderir.
 * Dönüş: "kuyrukta" (telefonda bekliyor) ya da "gonderiliyor".
 */
export async function kaydiGonder(k: Omit<GidenKayit, "id" | "zaman" | "cevrimdisi">): Promise<"kuyrukta" | "gonderiliyor"> {
  const kayit: GidenKayit = { ...k, id: "q" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), zaman: new Date().toISOString(), cevrimdisi: !cevrimiciMi() };
  try {
    await islem("readwrite", (s) => s.put(kayit));
  } catch {
    /* IndexedDB yoksa (gizli sekme vb.) yalnızca bellekte tutulur */
  }
  gidenDeposu.ayarla((l) => [...l, ozetle(kayit)]);
  if (!cevrimiciMi()) return "kuyrukta";
  void kutuyuGonder();
  return "gonderiliyor";
}

let gonderimSuruyor = false;
/** Kutudaki kayıtları sırayla gönderir. Aşama 2: her kayıt için Supabase insert + Storage yükleme. */
const BEKLEME_MS = 5000;
export async function kutuyuGonder() {
  if (gonderimSuruyor || !cevrimiciMi() || !gidenDeposu.al().length) return;
  gonderimSuruyor = true;
  // Bağlantı yokken girilmiş ya da uygulama kapanıp açıldığında kutuda kalmış kayıtlar
  const bekleyenler = gidenDeposu.al().some((o) => o.cevrimdisi || Date.now() - Date.parse(o.zaman) > BEKLEME_MS);
  let gonderilen = 0;
  baglantiDeposu.ayarla((b) => ({ ...b, gonderiyor: true, bekleyenler }));
  try {
    for (const o of [...gidenDeposu.al()]) {
      if (!cevrimiciMi()) break;
      await new Promise((r) => setTimeout(r, 700)); // prototip: yükleme süresi
      try {
        await islem("readwrite", (s) => s.delete(o.id));
      } catch {
        /* bellekte tutulan kayıt */
      }
      gidenDeposu.ayarla((l) => l.filter((x) => x.id !== o.id));
      gonderilen++;
    }
  } finally {
    gonderimSuruyor = false;
    baglantiDeposu.ayarla((b) => ({ ...b, gonderiyor: false, bekleyenler: false, ...(bekleyenler && gonderilen ? { sonGonderim: Date.now() } : {}) }));
    // Gönderim sürerken yeni kayıt geldiyse onu da gönder
    if (gidenDeposu.al().length && cevrimiciMi()) void kutuyuGonder();
  }
}

export function baglantiyiGuncelle() {
  const test = baglantiDeposu.al().test;
  const cevrimici = navigator.onLine && !test;
  baglantiDeposu.ayarla((b) => ({ ...b, cevrimici }));
  if (cevrimici) void kutuyuGonder();
}

/** Prototip: telefonu uçak moduna almadan çevrimdışı çalışmayı denemek için */
export function testModu(acik: boolean) {
  try {
    if (acik) localStorage.setItem(TEST_ANAHTARI, "1");
    else localStorage.removeItem(TEST_ANAHTARI);
  } catch {
    /* depolama yok */
  }
  baglantiDeposu.ayarla((b) => ({ ...b, test: acik }));
  baglantiyiGuncelle();
}

/** Ekranda gösterilen (blob:) fotoğraf adreslerinden dosyaları geri alır; giden kutusuna fotoğraflarıyla yazmak için */
export async function urldenBlob(urller: string[] = []) {
  const l = await Promise.all(urller.map((u) => fetch(u).then((r) => r.blob()).catch(() => null)));
  return l.filter((b): b is Blob => b !== null);
}
