/**
 * Çek ve senet takibi. Küçük-orta müteahhit ödemelerinin büyük kısmını vadeli çekle yapar,
 * işverenden ve daire alıcısından da çek alır; alınan çek çoğu zaman tedarikçiye ciro edilir.
 * Vadesi gelen verilen çekler nakit akışına "kesin çıkış", portföydeki çekler "beklenen giriş" olarak düşer.
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type EvrakTuru = "cek" | "senet";
export type Yon = "verilen" | "alinan";
export type CekDurumu =
  | "bekliyor" // verilen: vadesi gelmedi
  | "odendi" // verilen: hesaptan çıktı
  | "portfoyde" // alınan: elimizde
  | "tahsilde" // alınan: bankaya tahsile verildi
  | "ciro" // alınan: tedarikçiye ciro edildi
  | "tahsil" // alınan: hesaba geçti
  | "karsiliksiz" // alınan: ödenmedi / protesto
  | "iade"; // iptal edildi, geri alındı

export const DURUM_ADI: Record<CekDurumu, string> = {
  bekliyor: "Vadesi bekleniyor",
  odendi: "Ödendi",
  portfoyde: "Portföyde",
  tahsilde: "Bankada tahsilde",
  ciro: "Ciro edildi",
  tahsil: "Tahsil edildi",
  karsiliksiz: "Karşılıksız",
  iade: "İade / iptal",
};
export const YON_DURUMLARI: Record<Yon, CekDurumu[]> = {
  verilen: ["bekliyor", "odendi", "iade"],
  alinan: ["portfoyde", "tahsilde", "ciro", "tahsil", "karsiliksiz", "iade"],
};

export type Cek = {
  id: string;
  tur: EvrakTuru;
  yon: Yon;
  no: string;
  banka?: string;
  /** Verilen: lehtar (tedarikçi, taşeron) · Alınan: keşideci (işveren, alıcı) */
  karsiTaraf: string;
  tutarKurus: number;
  duzenleme: string;
  vade: string;
  santiyeId?: string;
  durum: CekDurumu;
  /** Alınan çek ciro edildiyse kime */
  ciroEdilen?: string;
  ciroTarihi?: string;
  not?: string;
};

/** Nakit etkisi olan (henüz sonuçlanmamış) evrak mı? */
export const acikMi = (c: Cek) => c.durum === "bekliyor" || c.durum === "portfoyde" || c.durum === "tahsilde";

const tl = (n: number) => Math.round(n * 100);
const ORNEK: Cek[] = [
  { id: "c1", tur: "cek", yon: "verilen", no: "0041872", banka: "Ziraat Bankası", karsiTaraf: "Marmara Hazır Beton", tutarKurus: tl(1_840_000), duzenleme: "2026-11-10", vade: "2026-12-10", santiyeId: "s1", durum: "bekliyor" },
  { id: "c2", tur: "cek", yon: "verilen", no: "0041873", banka: "Ziraat Bankası", karsiTaraf: "Kardemir Bayi", tutarKurus: tl(2_250_000), duzenleme: "2026-11-20", vade: "2026-12-20", santiyeId: "s1", durum: "bekliyor" },
  { id: "c3", tur: "cek", yon: "verilen", no: "0041880", banka: "Ziraat Bankası", karsiTaraf: "Ege Kalıp Taşeron", tutarKurus: tl(920_000), duzenleme: "2026-12-01", vade: "2027-01-05", santiyeId: "s2", durum: "bekliyor" },
  { id: "c4", tur: "senet", yon: "verilen", no: "S-118", karsiTaraf: "İzmir Yapı Market", tutarKurus: tl(486_000), duzenleme: "2026-11-15", vade: "2027-01-15", santiyeId: "s2", durum: "bekliyor" },
  { id: "c5", tur: "cek", yon: "verilen", no: "0041884", banka: "Ziraat Bankası", karsiTaraf: "Anadolu Demir", tutarKurus: tl(3_100_000), duzenleme: "2026-12-05", vade: "2027-02-05", santiyeId: "s3", durum: "bekliyor" },
  { id: "c6", tur: "cek", yon: "verilen", no: "0041861", banka: "Ziraat Bankası", karsiTaraf: "Bursa Elektrik Taşeron", tutarKurus: tl(640_000), duzenleme: "2026-10-30", vade: "2026-11-30", santiyeId: "s4", durum: "odendi" },
  { id: "c7", tur: "cek", yon: "alinan", no: "7720451", banka: "İş Bankası", karsiTaraf: "Kartal Konut Kooperatifi (işveren)", tutarKurus: tl(4_500_000), duzenleme: "2026-11-25", vade: "2026-12-25", santiyeId: "s1", durum: "portfoyde" },
  { id: "c8", tur: "cek", yon: "alinan", no: "1180733", banka: "Garanti BBVA", karsiTaraf: "Daire alıcısı: Kemal Arslan (B-12)", tutarKurus: tl(750_000), duzenleme: "2026-12-01", vade: "2027-01-10", santiyeId: "s1", durum: "portfoyde" },
  { id: "c9", tur: "cek", yon: "alinan", no: "5520019", banka: "Akbank", karsiTaraf: "Bornova Ticaret A.Ş. (işveren)", tutarKurus: tl(2_800_000), duzenleme: "2026-11-15", vade: "2027-01-20", santiyeId: "s2", durum: "tahsilde" },
  { id: "c10", tur: "cek", yon: "alinan", no: "3310872", banka: "Yapı Kredi", karsiTaraf: "Daire alıcısı: Zeynep Koç (B-7)", tutarKurus: tl(600_000), duzenleme: "2026-11-05", vade: "2027-02-15", santiyeId: "s1", durum: "ciro", ciroEdilen: "Marmara Hazır Beton", ciroTarihi: "2026-12-03" },
];

export const cekDeposu = depoOlustur<Cek[]>(ORNEK, (ilk) => {
  const kayma = gunFarki(DEMO_BUGUN, bugunISO());
  if (!kayma) return ilk;
  return ilk.map((c) => ({ ...c, duzenleme: gunEkle(c.duzenleme, kayma), vade: gunEkle(c.vade, kayma), ciroTarihi: c.ciroTarihi ? gunEkle(c.ciroTarihi, kayma) : undefined }));
}, "sr-cek");

export const cekEkle = (c: Cek) => cekDeposu.ayarla((l) => [c, ...l]);
export const cekGuncelle = (id: string, d: Partial<Cek>) => cekDeposu.ayarla((l) => l.map((c) => (c.id === id ? { ...c, ...d } : c)));
export const cekSil = (id: string) => cekDeposu.ayarla((l) => l.filter((c) => c.id !== id));

/** Vadeye kalan güne göre grup */
export function vadeGrubu(vade: string, bugun: string): "gecmis" | "bu-hafta" | "bu-ay" | "sonra" {
  const f = gunFarki(bugun, vade);
  if (f < 0) return "gecmis";
  if (f <= 7) return "bu-hafta";
  if (f <= 31) return "bu-ay";
  return "sonra";
}
