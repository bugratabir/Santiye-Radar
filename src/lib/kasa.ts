/**
 * Kasa ve cari hesaplar: merkez kasa / banka ve şantiye kasaları, tedarikçi / taşeron / işveren carileri.
 *
 * Her para hareketi bir kayıttır:
 *  - giris: kasaya para girdi (tahsilat). Cari seçildiyse o carinin bize borcu azalır.
 *  - cikis: kasadan para çıktı (ödeme, harcama). Cari seçildiyse bizim ona borcumuz azalır.
 *  - transfer: kasalar arası (merkezden şantiye kasasına avans gibi).
 *  - borc: kasaya dokunmaz, cariye borçlanırız (gelen fatura, irsaliye).
 *  - alacak: kasaya dokunmaz, cariden alacaklanırız (kesilen fatura, hakediş).
 * Bakiye = açılış + hareketler. Tutarlar kuruş cinsinden tam sayı (saf JavaScript).
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type KasaYon = "giris" | "cikis" | "transfer" | "borc" | "alacak";
export type OdemeAraci = "nakit" | "havale" | "kart" | "cek";
export const ODEME_ARACI: Record<OdemeAraci, string> = { nakit: "Nakit", havale: "Havale / EFT", kart: "Kredi kartı", cek: "Çek / senet" };
export const YON_ADI: Record<KasaYon, string> = { giris: "Tahsilat", cikis: "Ödeme / gider", transfer: "Kasalar arası", borc: "Fatura (borç)", alacak: "Fatura (alacak)" };

export const KATEGORILER: Record<"giris" | "cikis", string[]> = {
  cikis: ["Malzeme", "Taşeron", "Yevmiye / işçilik", "Yakıt", "Makine kirası", "Nakliye", "Yemek", "Şantiye gideri", "Vergi / SGK", "Genel gider", "Diğer"],
  giris: ["Hakediş tahsilatı", "Daire satışı", "Avans", "Diğer"],
};

/** "merkez" ya da şantiye id'si */
export type KasaHesabi = string;
export const MERKEZ = "merkez";

export type KasaHareketi = {
  id: string;
  tarih: string;
  yon: KasaYon;
  /** Paranın çıktığı / girdiği kasa (borç / alacakta boş) */
  hesap?: KasaHesabi;
  /** Transferde paranın gittiği kasa */
  hedef?: KasaHesabi;
  kategori?: string;
  aciklama: string;
  tutarKurus: number;
  arac?: OdemeAraci;
  cariId?: string;
  /** Yaklaşan ödemelerden "ödendi" denince o kaydın kimliği */
  kaynakId?: string;
  /** Hareketin ait olduğu şantiye (merkez kasadan şantiye için ödeme yapılabilir) */
  santiyeId?: string;
};

export type CariTur = "tedarikci" | "taseron" | "isveren" | "diger";
export const CARI_TUR_ADI: Record<CariTur, string> = { tedarikci: "Tedarikçi", taseron: "Taşeron", isveren: "İşveren / müşteri", diger: "Diğer" };
/** Açılış: eksi = bizim borcumuz, artı = alacağımız */
export type Cari = { id: string; ad: string; tur: CariTur; telefon?: string; acilisKurus: number };

const ORNEK_CARILER: Cari[] = [
  { id: "c1", ad: "Marmara Hazır Beton", tur: "tedarikci", acilisKurus: -342_000_000 },
  { id: "c2", ad: "Kardemir Bayi", tur: "tedarikci", acilisKurus: -225_000_000 },
  { id: "c3", ad: "İzmir Yapı Market", tur: "tedarikci", acilisKurus: -48_600_000 },
];

/** Açılış bakiyeleri (kuruş): merkez ve şantiye kasaları */
const ORNEK_ACILIS: Record<string, number> = { merkez: 1_250_000_000, s1: 124_000_000, s2: 86_000_000, s3: 210_000_000, s4: 19_000_000 };

const ORNEK_HAREKETLER: KasaHareketi[] = [
  { id: "k1", tarih: "2026-12-08", yon: "cikis", hesap: "s1", kategori: "Yemek", aciklama: "Şantiye yemeği (haftalık)", tutarKurus: 4_200_000, arac: "nakit", santiyeId: "s1" },
  { id: "k2", tarih: "2026-12-07", yon: "cikis", hesap: "s2", kategori: "Nakliye", aciklama: "Tuğla nakliyesi", tutarKurus: 1_850_000, arac: "nakit", santiyeId: "s2" },
  { id: "k3", tarih: "2026-12-05", yon: "transfer", hesap: "merkez", hedef: "s3", kategori: "Avans", aciklama: "Şantiye kasasına avans", tutarKurus: 50_000_000, arac: "havale" },
  { id: "k4", tarih: "2026-12-04", yon: "cikis", hesap: "merkez", kategori: "Malzeme", aciklama: "Beton ödemesi (Kasım)", tutarKurus: 120_000_000, arac: "havale", cariId: "c1", santiyeId: "s1" },
];

const kaydir = <T extends { tarih: string }>(l: T[]) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  return k ? l.map((x) => ({ ...x, tarih: gunEkle(x.tarih, k) })) : l;
};

export const kasaDeposu = depoOlustur<{ acilis: Record<string, number>; hareketler: KasaHareketi[] }>(
  { acilis: ORNEK_ACILIS, hareketler: ORNEK_HAREKETLER },
  (v) => ({ ...v, hareketler: kaydir(v.hareketler) }),
  "sr-kasa",
);
export const cariDeposu = depoOlustur<Cari[]>(ORNEK_CARILER, undefined, "sr-cariler");

export const yeniKasaId = () => "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

export function hareketEkle(h: Omit<KasaHareketi, "id">) {
  kasaDeposu.ayarla((v) => ({ ...v, hareketler: [{ ...h, id: yeniKasaId() }, ...v.hareketler] }));
}
export function hareketSil(id: string) {
  kasaDeposu.ayarla((v) => ({ ...v, hareketler: v.hareketler.filter((h) => h.id !== id) }));
}
export function acilisAyarla(hesap: string, kurus: number) {
  kasaDeposu.ayarla((v) => ({ ...v, acilis: { ...v.acilis, [hesap]: kurus } }));
}

/** Kasa bakiyeleri (kuruş) */
export function kasaBakiyeleri(acilis: Record<string, number>, hareketler: KasaHareketi[], hesaplar: string[]) {
  const b: Record<string, number> = Object.fromEntries(hesaplar.map((h) => [h, acilis[h] ?? 0]));
  for (const h of hareketler) {
    if (h.yon === "giris" && h.hesap) b[h.hesap] = (b[h.hesap] ?? 0) + h.tutarKurus;
    if (h.yon === "cikis" && h.hesap) b[h.hesap] = (b[h.hesap] ?? 0) - h.tutarKurus;
    if (h.yon === "transfer" && h.hesap && h.hedef) {
      b[h.hesap] = (b[h.hesap] ?? 0) - h.tutarKurus;
      b[h.hedef] = (b[h.hedef] ?? 0) + h.tutarKurus;
    }
  }
  return b;
}

/** Cari bakiyesi (kuruş): eksi = borcumuz, artı = alacağımız */
export function cariBakiyesi(c: Cari, hareketler: KasaHareketi[]) {
  return hareketler.reduce((a, h) => {
    if (h.cariId !== c.id) return a;
    if (h.yon === "cikis" || h.yon === "alacak") return a + h.tutarKurus;
    if (h.yon === "giris" || h.yon === "borc") return a - h.tutarKurus;
    return a;
  }, c.acilisKurus);
}

/** Örnek yaklaşan ödemeler (çek, senet, SGK). Gerçek kayıtlar satın alma ve hakedişten gelir. */
export const ORNEK_YAKLASAN = [
  { id: "y1", tarih: "2026-12-10", ad: "Marmara Hazır Beton", tur: "Çek", tutarKurus: 184_000_000, santiyeId: "s1", cari: "c1" },
  { id: "y2", tarih: "2026-12-15", ad: "SGK primleri", tur: "Havale", tutarKurus: 61_000_000 },
  { id: "y3", tarih: "2026-12-20", ad: "Kardemir Bayi", tur: "Senet", tutarKurus: 225_000_000, santiyeId: "s1", cari: "c2" },
].map((o) => ({ ...o, tarih: gunEkle(o.tarih, gunFarki(DEMO_BUGUN, bugunISO())) }));
