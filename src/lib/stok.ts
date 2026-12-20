/**
 * Otomatik stok takip: saha raporundaki imalat + metraj → yaklaşık malzeme sarfiyatı.
 * KURAL: Miktarlar saf JavaScript ile, aşağıdaki açık katsayılarla hesaplanır.
 * Aşama 4'te AI yalnızca rapor metninden "hangi iş, hangi kat" bilgisini çıkaracak.
 */

import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

/** `santiyeId` boşsa örnek depo (Kartal B Blok). Her şantiyenin deposu ayrı tutulur. */
export type StokKalemi = { id: string; ad: string; birim: string; miktar: number; min: number; santiyeId?: string };

export const STOK_BASLANGIC: StokKalemi[] = [
  { id: "demir12", ad: "Ø12 nervürlü demir", birim: "ton", miktar: 8.4, min: 10 },
  { id: "demir16", ad: "Ø16 nervürlü demir", birim: "ton", miktar: 14.2, min: 8 },
  { id: "cimento", ad: "Çimento (50 kg torba)", birim: "torba", miktar: 340, min: 200 },
  { id: "kum", ad: "Kum (yıkanmış)", birim: "ton", miktar: 18, min: 10 },
  { id: "tugla", ad: "Yatay delikli tuğla", birim: "adet", miktar: 6200, min: 10000 },
  { id: "plywood", ad: "Kalıp plywood 18 mm", birim: "plaka", miktar: 210, min: 120 },
  { id: "bagteli", ad: "Bağ teli", birim: "kg", miktar: 95, min: 50 },
];

export type Sarfiyat = { stokId: string; miktar: number };
export type StokOnerisi = {
  id: string;
  raporId: string;
  raporTarihi: string;
  is: string;
  metraj: number;
  birim: string;
  kaynak: string;
  formul: string[];
  sarfiyat: Sarfiyat[];
};

const yukari = (n: number, adim = 1) => Math.ceil(n / adim) * adim;

/** Şap: alan × kalınlık = harç hacmi; 1 m³ harç ≈ 350 kg çimento + 1,05 m³ kum (1,6 t/m³), %5 fire */
export function sapSarfiyati(m2: number, kalinlikCm = 5) {
  const hacim = m2 * (kalinlikCm / 100);
  const fire = 1.05;
  const cimentoTorba = yukari((hacim * 350 * fire) / 50);
  const kumTon = yukari(hacim * 1.05 * 1.6 * fire, 0.1);
  return {
    sarfiyat: [{ stokId: "cimento", miktar: cimentoTorba }, { stokId: "kum", miktar: Number(kumTon.toFixed(1)) }],
    formul: [
      `${m2} m² × ${kalinlikCm} cm = ${hacim.toLocaleString("tr-TR")} m³ şap harcı`,
      `Çimento: ${hacim.toLocaleString("tr-TR")} m³ × 350 kg × %5 fire ÷ 50 kg ≈ ${cimentoTorba} torba`,
      `Kum: ${hacim.toLocaleString("tr-TR")} m³ × 1,05 m³ × 1,6 t × %5 fire ≈ ${kumTon.toLocaleString("tr-TR", { maximumFractionDigits: 1 })} ton`,
    ],
  };
}

/** 13,5'luk yatay delikli tuğla duvar: m² başına ≈ 33 tuğla, 0,18 torba çimento, 0,04 t kum (harç), %5 fire */
export function duvarSarfiyati(m2: number) {
  const tugla = yukari(m2 * 33 * 1.05, 10);
  const cimento = yukari(m2 * 0.18 * 1.05);
  const kum = Number(yukari(m2 * 0.04 * 1.05, 0.1).toFixed(1));
  return {
    sarfiyat: [{ stokId: "tugla", miktar: tugla }, { stokId: "cimento", miktar: cimento }, { stokId: "kum", miktar: kum }],
    formul: [
      `Tuğla: ${m2} m² × 33 adet × %5 fire ≈ ${tugla.toLocaleString("tr-TR")} adet`,
      `Harç çimentosu: ${m2} m² × 0,18 torba ≈ ${cimento} torba`,
      `Harç kumu: ${m2} m² × 0,04 t ≈ ${kum.toLocaleString("tr-TR")} ton`,
    ],
  };
}

const sap = sapSarfiyati(40, 5);
const duvar = duvarSarfiyati(60);

/** Örnek: 8 Aralık Kartal raporundan çıkarılan öneriler */
export const STOK_ONERILERI: StokOnerisi[] = [
  { id: "o1", raporId: "r10", raporTarihi: "2026-12-08", is: "1. kat şap", metraj: 40, birim: "m²", kaynak: "Metraj: 1. kat ıslak hacim şapı (40 m², 5 cm)", formul: sap.formul, sarfiyat: sap.sarfiyat },
  { id: "o2", raporId: "r10", raporTarihi: "2026-12-08", is: "4. kat iç duvar örümü", metraj: 60, birim: "m²", kaynak: "Rapor: “4. katta 60 m² iç duvar örüldü”", formul: duvar.formul, sarfiyat: duvar.sarfiyat },
];

// ---------------- Depo (stok ve hareketler) ----------------
export type StokHareketi = {
  id: string;
  tarih: string;
  yon: "giris" | "cikis";
  kalem: string;
  miktar: string;
  aciklama: string;
  kaynak: "irsaliye" | "manuel" | "otomatik" | "satinalma";
  /** YYYY-MM-DD (süzgeç için; eski kayıtlarda yok) */
  gun?: string;
  santiyeId?: string;
};
export const STOK_KAYNAK_ADI: Record<StokHareketi["kaynak"], string> = { irsaliye: "İrsaliye", manuel: "Elle", otomatik: "Otomatik", satinalma: "Satın alma" };

const ORNEK_HAREKETLER: StokHareketi[] = [
  { id: "h1", gun: "2026-12-07", tarih: "7 Ara", yon: "giris", kalem: "C30 beton", miktar: "18 m³", aciklama: "Marmara Hazır Beton", kaynak: "irsaliye" },
  { id: "h2", gun: "2026-12-06", tarih: "6 Ara", yon: "giris", kalem: "C30 beton", miktar: "120 m³", aciklama: "Marmara Hazır Beton", kaynak: "irsaliye" },
  { id: "h3", gun: "2026-12-06", tarih: "6 Ara", yon: "cikis", kalem: "Bağ teli", miktar: "15 kg", aciklama: "5. kat döşeme demiri", kaynak: "manuel" },
  { id: "h4", gun: "2026-12-05", tarih: "5 Ara", yon: "giris", kalem: "Ø16 demir", miktar: "12,5 ton", aciklama: "Kardemir Bayi", kaynak: "irsaliye" },
];

/** Örnek depo: Kartal Konut Projesi B Blok (s1) */
export const STOK_SANTIYE_ID = "s1";
export const stokDeposu = depoOlustur<StokKalemi[]>(STOK_BASLANGIC, undefined, "sr-stok");
const kisaGun = (iso: string) => { const [y, m, g] = iso.split("-").map(Number); return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }); };
export const hareketDeposu = depoOlustur<StokHareketi[]>(ORNEK_HAREKETLER, (l) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  return k ? l.map((h) => (h.gun ? { ...h, gun: gunEkle(h.gun, k), tarih: kisaGun(gunEkle(h.gun, k)) } : h)) : l;
}, "sr-hareket");
export const kalemSantiyesi = (k: Pick<StokKalemi, "santiyeId">) => k.santiyeId ?? STOK_SANTIYE_ID;
export const hareketSantiyesi = (h: Pick<StokHareketi, "santiyeId">) => h.santiyeId ?? STOK_SANTIYE_ID;
/** Şantiyenin deposunda bu kalem var mı (satın almada teslim stoğa girsin diye) */
export const depodaVar = (stokId: string | undefined, santiyeId: string) => !!stokId && stokDeposu.al().some((k) => k.id === stokId && kalemSantiyesi(k) === santiyeId);

const bugunKisa = () => new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "short" });

export function stokHareketEkle(h: Omit<StokHareketi, "id" | "tarih" | "gun">) {
  hareketDeposu.ayarla((l) => [{ ...h, id: "h" + Date.now() + Math.random().toString(36).slice(2, 6), tarih: bugunKisa(), gun: bugunISO() }, ...l]);
}
export function stokMiktarDegistir(id: string, fark: number, santiyeId: string = STOK_SANTIYE_ID) {
  stokDeposu.ayarla((l) => l.map((s) => (s.id === id && kalemSantiyesi(s) === santiyeId ? { ...s, miktar: Math.max(0, Number((s.miktar + fark).toFixed(2))) } : s)));
}
