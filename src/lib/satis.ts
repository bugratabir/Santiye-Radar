/**
 * Daire satışı ve alıcılar: kat karşılığı ya da kendi arsasında yapan müteahhidin gelir tarafı.
 * - Satış: alıcı, bedel, ödeme planı (peşinat + taksitler; nakit, havale, çek, kredi)
 * - Seçimler: alıcının seçeceği malzemeler (seramik, kapı, mutfak…) ve son seçim tarihleri
 * - Değişiklik talepleri: alıcının istediği ek iş, fiyatı ve onayı (yurt dışında "change order")
 * Bekleyen taksitler nakit akışına "beklenen giriş", onaylanan değişiklik bedelleri ek alacak olarak düşer.
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";
import { DAIRE_PLANI } from "./portal";

/** Kat karşılığı sözleşmede arsa sahibine düşen daireler (örnek; arsa sahibi portalıyla aynı) */
export const ARSA_SAHIBI_DAIRELERI: Record<string, number[]> = { s1: Array.from({ length: 10 }, (_, i) => [i * 4 + 1, i * 4 + 2]).flat() };

export type OdemeAraci = "nakit" | "havale" | "cek" | "senet" | "kredi";
export const ODEME_ARACI_ADI: Record<OdemeAraci, string> = { nakit: "Nakit", havale: "Havale / EFT", cek: "Çek", senet: "Senet", kredi: "Konut kredisi" };

export type Taksit = { id: string; tarih: string; tutarKurus: number; arac: OdemeAraci; odendi?: string; odenenKurus?: number; not?: string };

export type Satis = {
  id: string;
  santiyeId: string;
  daireNo: number;
  alici: string;
  telefon?: string;
  tarih: string;
  bedelKurus: number;
  taksitler: Taksit[];
  durum: "opsiyon" | "satildi" | "iptal";
  not?: string;
};

export type SecimDurumu = "bekliyor" | "secildi" | "siparis";
export type Secim = {
  id: string;
  satisId: string;
  kalem: string; // ör. "Mutfak dolabı"
  secenekler: string[];
  secilen?: string;
  /** Standart dışı seçim için alıcıdan alınacak fark (TL) */
  farkKurus?: number;
  sonTarih: string;
  durum: SecimDurumu;
};

export type TalepDurumu = "fiyat-bekliyor" | "onay-bekliyor" | "onaylandi" | "reddedildi";
export type DegisiklikTalebi = {
  id: string;
  satisId: string;
  tarih: string;
  aciklama: string;
  /** Alıcıya fiyat (TL) */
  bedelKurus?: number;
  /** Bize maliyeti (TL), kârlılık için */
  maliyetKurus?: number;
  /** İş programına etkisi (gün) */
  sureEtkisiGun?: number;
  durum: TalepDurumu;
};
export const TALEP_DURUM_ADI: Record<TalepDurumu, string> = {
  "fiyat-bekliyor": "Fiyat verilecek",
  "onay-bekliyor": "Alıcı onayı bekleniyor",
  onaylandi: "Onaylandı",
  reddedildi: "Reddedildi",
};

export const daireAdi = (santiyeId: string, no: number) => {
  const p = DAIRE_PLANI[santiyeId];
  if (!p) return `Daire ${no}`;
  const kat = Math.floor((no - 1) / p.katBasi) + 1;
  const t = p.tipler[(no - 1) % p.katBasi];
  return `Daire ${no} · ${kat}. kat · ${t.tip} ${t.m2} m²`;
};

/** Satılabilir daireler: plandaki tüm daireler eksi arsa sahibine düşenler */
export function muteahhitDaireleri(santiyeId: string) {
  const p = DAIRE_PLANI[santiyeId];
  if (!p) return [];
  const arsa = new Set(ARSA_SAHIBI_DAIRELERI[santiyeId] ?? []);
  return Array.from({ length: p.kat * p.katBasi }, (_, i) => i + 1).filter((n) => !arsa.has(n));
}

export const tahsilEdilen = (s: Satis) => s.taksitler.reduce((a, t) => a + (t.odendi ? t.odenenKurus ?? t.tutarKurus : 0), 0);
export const kalanAlacak = (s: Satis) => s.bedelKurus - tahsilEdilen(s);

const tl = (n: number) => Math.round(n * 100);
/** Eşit taksit planı üretir: peşinat + n ay taksit */
export function taksitPlaniUret(bedelKurus: number, pesinatKurus: number, ay: number, ilkTarih: string, arac: OdemeAraci): Taksit[] {
  const l: Taksit[] = [];
  if (pesinatKurus > 0) l.push({ id: "t0-" + Date.now(), tarih: ilkTarih, tutarKurus: pesinatKurus, arac: arac === "kredi" ? "havale" : arac, not: "Peşinat" });
  const kalan = bedelKurus - pesinatKurus;
  if (ay > 0 && kalan > 0) {
    const taksit = Math.floor(kalan / ay);
    for (let i = 1; i <= ay; i++) {
      const [y, m, g] = ilkTarih.split("-").map(Number);
      const d = new Date(y, m - 1 + i, Math.min(g, 28));
      const tarih = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      l.push({ id: `t${i}-${Date.now()}`, tarih, tutarKurus: i === ay ? kalan - taksit * (ay - 1) : taksit, arac });
    }
  }
  return l;
}

const ORNEK_SATISLAR: Satis[] = [
  {
    id: "st1", santiyeId: "s1", daireNo: 48, alici: "Kemal Arslan", telefon: "0532 555 12 48", tarih: "2026-06-12", bedelKurus: tl(7_400_000), durum: "satildi",
    taksitler: [
      { id: "a", tarih: "2026-06-12", tutarKurus: tl(2_200_000), arac: "havale", odendi: "2026-06-12", not: "Peşinat" },
      { id: "b", tarih: "2026-09-10", tutarKurus: tl(750_000), arac: "cek", odendi: "2026-09-10" },
      { id: "c", tarih: "2026-12-10", tutarKurus: tl(750_000), arac: "cek" },
      { id: "d", tarih: "2027-03-10", tutarKurus: tl(750_000), arac: "cek" },
      { id: "e", tarih: "2027-06-10", tutarKurus: tl(2_950_000), arac: "kredi", not: "Anahtar tesliminde konut kredisi" },
    ],
  },
  {
    id: "st2", santiyeId: "s1", daireNo: 7, alici: "Zeynep Koç", telefon: "0544 210 07 07", tarih: "2026-08-03", bedelKurus: tl(5_150_000), durum: "satildi",
    taksitler: [
      { id: "a", tarih: "2026-08-03", tutarKurus: tl(1_550_000), arac: "havale", odendi: "2026-08-03", not: "Peşinat" },
      { id: "b", tarih: "2026-11-15", tutarKurus: tl(600_000), arac: "cek", odendi: "2026-11-15" },
      { id: "c", tarih: "2027-02-15", tutarKurus: tl(600_000), arac: "cek" },
      { id: "d", tarih: "2027-05-15", tutarKurus: tl(2_400_000), arac: "havale" },
    ],
  },
  {
    id: "st3", santiyeId: "s1", daireNo: 12, alici: "Mehmet ve Ayşe Demirtaş", telefon: "0535 800 12 12", tarih: "2026-10-20", bedelKurus: tl(7_250_000), durum: "satildi",
    taksitler: [
      { id: "a", tarih: "2026-10-20", tutarKurus: tl(3_000_000), arac: "havale", odendi: "2026-10-20", not: "Peşinat" },
      { id: "b", tarih: "2026-12-20", tutarKurus: tl(1_000_000), arac: "senet" },
      { id: "c", tarih: "2027-02-20", tutarKurus: tl(1_000_000), arac: "senet" },
      { id: "d", tarih: "2027-04-20", tutarKurus: tl(2_250_000), arac: "senet" },
    ],
  },
  {
    id: "st4", santiyeId: "s1", daireNo: 24, alici: "Burak Şen", telefon: "0530 444 24 24", tarih: "2026-12-04", bedelKurus: tl(7_300_000), durum: "opsiyon",
    taksitler: [{ id: "a", tarih: "2026-12-18", tutarKurus: tl(500_000), arac: "havale", not: "Kapora (opsiyon bitişi)" }],
    not: "Opsiyon 18 Aralık'ta bitiyor; kapora gelmezse daire tekrar satışa açılır.",
  },
];

const ORNEK_SECIMLER: Secim[] = [
  { id: "sc1", satisId: "st1", kalem: "Mutfak dolabı rengi", secenekler: ["Beyaz parlak", "Antrasit mat", "Ceviz desen"], secilen: "Antrasit mat", sonTarih: "2027-02-01", durum: "secildi" },
  { id: "sc2", satisId: "st1", kalem: "Salon zemin", secenekler: ["Laminat parke (standart)", "Lamine parke (fark: ₺58.000)"], sonTarih: "2027-01-15", durum: "bekliyor" },
  { id: "sc3", satisId: "st2", kalem: "Banyo seramiği", secenekler: ["Gri taş görünümlü", "Beyaz mermer görünümlü", "Bej"], sonTarih: "2026-12-20", durum: "bekliyor" },
  { id: "sc4", satisId: "st3", kalem: "İç kapı modeli", secenekler: ["Amerikan panel beyaz (standart)", "Lake kapı (fark: ₺42.000)"], secilen: "Lake kapı (fark: ₺42.000)", farkKurus: tl(42_000), sonTarih: "2027-01-10", durum: "siparis" },
];

const ORNEK_TALEPLER: DegisiklikTalebi[] = [
  { id: "dt1", satisId: "st1", tarih: "2026-11-28", aciklama: "Mutfak ile salon arasındaki duvarın kaldırılması (Amerikan mutfak)", bedelKurus: tl(65_000), maliyetKurus: tl(38_000), sureEtkisiGun: 0, durum: "onay-bekliyor" },
  { id: "dt2", satisId: "st3", tarih: "2026-12-02", aciklama: "Ebeveyn banyosuna ek priz ve havlupan tesisatı", bedelKurus: tl(18_500), maliyetKurus: tl(9_800), durum: "onaylandi" },
  { id: "dt3", satisId: "st2", tarih: "2026-12-07", aciklama: "Balkon korkuluğunun camlı modele çevrilmesi", durum: "fiyat-bekliyor" },
];

const kaydir = <T extends object>(l: T[], alanlar: (keyof T)[]) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  if (!k) return l;
  return l.map((x) => {
    const y = { ...x };
    alanlar.forEach((a) => { if (typeof y[a] === "string") (y[a] as unknown as string) = gunEkle(y[a] as unknown as string, k); });
    return y;
  });
};

export const satisDeposu = depoOlustur<Satis[]>(ORNEK_SATISLAR, (ilk) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  if (!k) return ilk;
  return ilk.map((s) => ({ ...s, tarih: gunEkle(s.tarih, k), taksitler: s.taksitler.map((t) => ({ ...t, tarih: gunEkle(t.tarih, k), odendi: t.odendi ? gunEkle(t.odendi, k) : undefined })) }));
}, "sr-satis");
export const secimDeposu = depoOlustur<Secim[]>(ORNEK_SECIMLER, (ilk) => kaydir(ilk, ["sonTarih"]), "sr-secim");
export const talepDeposu = depoOlustur<DegisiklikTalebi[]>(ORNEK_TALEPLER, (ilk) => kaydir(ilk, ["tarih"]), "sr-talep");
