/**
 * İş programı (Excel / Primavera P6 / MS Project) ve gün gün ilerleme hesabı.
 * KURAL: İlerleme ve harcama saf JavaScript ile, tarih aralıklarından gün gün hesaplanır.
 * Aşama 1'de yüklenen dosya okunmaz; örnek faaliyetler gösterilir.
 */
import type { Santiye } from "./ornek-veri";

export type ProgramTuru = "excel" | "primavera" | "msproject";
export const PROGRAM_TURU_ADLARI: Record<ProgramTuru, string> = {
  excel: "Excel şablonu",
  primavera: "Primavera P6",
  msproject: "MS Project",
};

export type Faaliyet = {
  id: string;
  ad: string;
  baslangic: string; // YYYY-MM-DD
  bitis: string; // YYYY-MM-DD (dahil)
  miktar?: number;
  birim?: string;
  maliyet?: number; // TL, dosyada varsa ya da fiyat kartından hesaplandıysa
  /** Eşleştirilen fiyat kartı kalemi (nakit tahmininde ödeme vadesini belirler) */
  kalemId?: string;
  /** Kaynak atamalarından gelen toplam işçi-gün (varsa); işçilik tutarı yevmiye ile hesaplanır */
  isciGun?: number;
  /** maliyet dosyadan mı geldi, fiyat kartından mı hesaplandı (fiyat kartından ise fiyat değişince yeniden hesaplanır) */
  maliyetKaynak?: "dosya" | "fiyat-karti";
};

/** Bir şantiye için yüklenmiş bir aylık iş programı dosyası */
export type AylikProgram = {
  id: string;
  santiyeId: string;
  ay: string; // YYYY-MM
  dosyaAdi: string;
  tur: ProgramTuru;
  yuklenme: string; // YYYY-MM-DD
  faaliyetler: Faaliyet[];
};

/** Programdan önceki dönemde gerçekleşmiş tutar (hakediş/muhasebe kapanışı), TL */
export const ONCEKI_DONEM: Record<string, { tutar: number; aciklama: string }> = {
  s1: { tutar: 72_600_000, aciklama: "Kasım sonuna kadar gerçekleşen" },
  s3: { tutar: 18_900_000, aciklama: "Kasım sonuna kadar gerçekleşen" },
};

export const IS_PROGRAMLARI: AylikProgram[] = [
  {
    id: "ip1", santiyeId: "s1", ay: "2026-12", dosyaAdi: "kartal-b-blok-aralik.xml", tur: "primavera", yuklenme: "2026-11-28",
    faaliyetler: [
      { id: "f1", ad: "5. kat döşeme kalıbı", baslangic: "2026-12-01", bitis: "2026-12-08", miktar: 1800, birim: "m²", maliyet: 1_008_000 },
      { id: "f2", ad: "2. ve 3. kat duvar örümü", baslangic: "2026-12-02", bitis: "2026-12-26", miktar: 450, birim: "m²", maliyet: 356_000 },
      { id: "f3", ad: "5. kat döşeme demiri", baslangic: "2026-12-07", bitis: "2026-12-12", miktar: 24, birim: "ton", maliyet: 936_000 },
      { id: "f4", ad: "1. kat şap (ıslak hacimler)", baslangic: "2026-12-08", bitis: "2026-12-09", miktar: 40, birim: "m²", maliyet: 18_400 },
      { id: "f5", ad: "5. kat beton dökümü (C30)", baslangic: "2026-12-14", bitis: "2026-12-14", miktar: 200, birim: "m³", maliyet: 850_000 },
      { id: "f6", ad: "6. kat kolon ve perde", baslangic: "2026-12-15", bitis: "2026-12-24", miktar: 95, birim: "m³", maliyet: 1_420_000 },
      { id: "f7", ad: "6. kat döşeme kalıbı", baslangic: "2026-12-26", bitis: "2026-12-31", miktar: 1800, birim: "m²", maliyet: 1_008_000 },
    ],
  },
  {
    id: "ip2", santiyeId: "s1", ay: "2027-01", dosyaAdi: "ocak-2027-is-programi.xlsx", tur: "excel", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "4. ve 5. kat duvar örümü", baslangic: "2027-01-04", bitis: "2027-01-29", miktar: 450, birim: "m²" },
      { id: "f2", ad: "6. kat döşeme demiri ve beton", baslangic: "2027-01-04", bitis: "2027-01-09", miktar: 200, birim: "m³" },
      { id: "f3", ad: "7. kat kolon, perde ve döşeme kalıbı", baslangic: "2027-01-11", bitis: "2027-01-19", miktar: 1800, birim: "m²" },
      { id: "f4", ad: "7. kat demir bağlama", baslangic: "2027-01-15", bitis: "2027-01-22", miktar: 48, birim: "ton" },
      { id: "f5", ad: "7. kat beton dökümü", baslangic: "2027-01-25", bitis: "2027-01-26", miktar: 200, birim: "m³" },
    ],
  },
  {
    id: "ip3", santiyeId: "s3", ay: "2026-12", dosyaAdi: "cayyolu-villalar-aralik.xml", tur: "msproject", yuklenme: "2026-11-30",
    faaliyetler: [
      { id: "f1", ad: "Villa 3 temel kazısı", baslangic: "2026-12-01", bitis: "2026-12-06", miktar: 680, birim: "m³", maliyet: 204_000 },
      { id: "f2", ad: "Villa 2 temel demiri", baslangic: "2026-12-03", bitis: "2026-12-10", miktar: 9, birim: "ton", maliyet: 351_000 },
      { id: "f3", ad: "Villa 2 temel betonu (C25)", baslangic: "2026-12-11", bitis: "2026-12-11", miktar: 85, birim: "m³", maliyet: 338_300 },
      { id: "f4", ad: "Villa 3 grobeton", baslangic: "2026-12-12", bitis: "2026-12-13", miktar: 18, birim: "m³", maliyet: 64_000 },
      { id: "f5", ad: "Villa 3 temel kalıp ve demir", baslangic: "2026-12-14", bitis: "2026-12-23", miktar: 420, birim: "m²", maliyet: 586_000 },
      { id: "f6", ad: "Villa 3 temel betonu (C25)", baslangic: "2026-12-28", bitis: "2026-12-29", miktar: 90, birim: "m³", maliyet: 358_200 },
    ],
  },
  // Şubat ve Mart: yalnızca iş (miktar + fiyat kartı kalemi + işçi-gün) var; tutarı tahmin motoru güncel fiyat kartından hesaplar.
  {
    id: "ip4", santiyeId: "s1", ay: "2027-02", dosyaAdi: "subat-2027-is-programi.xml", tur: "msproject", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "8. kat beton dökümü (C30)", baslangic: "2027-02-08", bitis: "2027-02-10", miktar: 620, birim: "m³", kalemId: "beton-c30" },
      { id: "f2", ad: "8. ve 9. kat demir", baslangic: "2027-02-01", bitis: "2027-02-20", miktar: 70, birim: "ton", kalemId: "demir" },
      { id: "f3", ad: "8. ve 9. kat kalıp", baslangic: "2027-02-01", bitis: "2027-02-24", miktar: 1900, birim: "m²", kalemId: "kalip-isc" },
      { id: "f4", ad: "6. ve 7. kat duvar örümü", baslangic: "2027-02-03", bitis: "2027-02-26", miktar: 500, birim: "m²", kalemId: "duvar-isc" },
      { id: "f5", ad: "Saha genel işçiliği (100 işçi)", baslangic: "2027-02-01", bitis: "2027-02-27", isciGun: 2200 },
    ],
  },
  {
    id: "ip5", santiyeId: "s1", ay: "2027-03", dosyaAdi: "mart-2027-is-programi.xml", tur: "msproject", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "9. kat beton dökümü (C30)", baslangic: "2027-03-02", bitis: "2027-03-04", miktar: 640, birim: "m³", kalemId: "beton-c30" },
      { id: "f2", ad: "Çatı kat demir", baslangic: "2027-03-01", bitis: "2027-03-20", miktar: 75, birim: "ton", kalemId: "demir" },
      { id: "f3", ad: "Çatı kat kalıbı", baslangic: "2027-03-01", bitis: "2027-03-24", miktar: 2000, birim: "m²", kalemId: "kalip-isc" },
      { id: "f4", ad: "8. ve 9. kat duvar örümü", baslangic: "2027-03-03", bitis: "2027-03-27", miktar: 520, birim: "m²", kalemId: "duvar-isc" },
      { id: "f5", ad: "Saha genel işçiliği (105 işçi)", baslangic: "2027-03-01", bitis: "2027-03-27", isciGun: 2300 },
    ],
  },
  {
    id: "ip6", santiyeId: "s2", ay: "2027-02", dosyaAdi: "subat-2027-is-programi.xlsx", tur: "excel", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "Blok C iç sıva", baslangic: "2027-02-01", bitis: "2027-02-26", miktar: 2000, birim: "m²", kalemId: "siva-isc" },
      { id: "f2", ad: "Blok D duvar örümü", baslangic: "2027-02-01", bitis: "2027-02-19", miktar: 1000, birim: "m²", kalemId: "duvar-isc" },
      { id: "f3", ad: "Çimento (sıva ve harç)", baslangic: "2027-02-01", bitis: "2027-02-26", miktar: 500, birim: "torba", kalemId: "cimento" },
      { id: "f4", ad: "Saha genel işçiliği (38 işçi)", baslangic: "2027-02-01", bitis: "2027-02-27", isciGun: 840 },
    ],
  },
  {
    id: "ip7", santiyeId: "s2", ay: "2027-03", dosyaAdi: "mart-2027-is-programi.xlsx", tur: "excel", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "Blok C ve D iç boya", baslangic: "2027-03-01", bitis: "2027-03-26", miktar: 1500, birim: "m²", kalemId: "boya-isc" },
      { id: "f2", ad: "Blok D iç sıva", baslangic: "2027-03-01", bitis: "2027-03-19", miktar: 1000, birim: "m²", kalemId: "siva-isc" },
      { id: "f3", ad: "Saha genel işçiliği (24 işçi)", baslangic: "2027-03-01", bitis: "2027-03-27", isciGun: 560 },
    ],
  },
  {
    id: "ip8", santiyeId: "s3", ay: "2027-02", dosyaAdi: "subat-2027-villalar.xml", tur: "msproject", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "Villa 4 ve 5 temel betonu (C25)", baslangic: "2027-02-08", bitis: "2027-02-12", miktar: 410, birim: "m³", kalemId: "beton-c25" },
      { id: "f2", ad: "Villa 4 ve 5 temel demiri", baslangic: "2027-02-01", bitis: "2027-02-12", miktar: 50, birim: "ton", kalemId: "demir" },
      { id: "f3", ad: "Villa 4 ve 5 temel kalıbı", baslangic: "2027-02-01", bitis: "2027-02-20", miktar: 1400, birim: "m²", kalemId: "kalip-isc" },
      { id: "f4", ad: "Saha genel işçiliği (36 işçi)", baslangic: "2027-02-01", bitis: "2027-02-27", isciGun: 800 },
    ],
  },
  {
    id: "ip9", santiyeId: "s3", ay: "2027-03", dosyaAdi: "mart-2027-villalar.xml", tur: "msproject", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "Villa 1–3 bodrum perdeleri (C25)", baslangic: "2027-03-02", bitis: "2027-03-12", miktar: 480, birim: "m³", kalemId: "beton-c25" },
      { id: "f2", ad: "Bodrum perde demiri", baslangic: "2027-03-01", bitis: "2027-03-12", miktar: 55, birim: "ton", kalemId: "demir" },
      { id: "f3", ad: "Bodrum perde kalıbı", baslangic: "2027-03-01", bitis: "2027-03-20", miktar: 1500, birim: "m²", kalemId: "kalip-isc" },
      { id: "f4", ad: "Saha genel işçiliği (40 işçi)", baslangic: "2027-03-01", bitis: "2027-03-27", isciGun: 880 },
    ],
  },
  {
    id: "ip10", santiyeId: "s4", ay: "2027-02", dosyaAdi: "subat-2027-is-programi.xlsx", tur: "excel", yuklenme: "2026-12-05",
    faaliyetler: [
      { id: "f1", ad: "Son kat iç sıva", baslangic: "2027-02-01", bitis: "2027-02-12", miktar: 320, birim: "m²", kalemId: "siva-isc" },
      { id: "f2", ad: "Saha genel işçiliği (10 işçi)", baslangic: "2027-02-01", bitis: "2027-02-12", isciGun: 100 },
    ],
  },
];

// ---------- Tarih yardımcıları ----------
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

const tarih = (iso: string) => { const [y, m, g] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, g)); };
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** a'dan b'ye gün farkı (b - a) */
export const gunFarki = (a: string, b: string) => Math.round((tarih(b).getTime() - tarih(a).getTime()) / 86_400_000);

export const ayAnahtari = (isoTarih: string) => isoTarih.slice(0, 7);
export const ayAdi = (ay: string) => { const [y, m] = ay.split("-").map(Number); return `${AYLAR[m - 1]} ${y}`; };
export const ayKisaAdi = (ay: string) => AYLAR[Number(ay.slice(5, 7)) - 1];
export function sonrakiAy(ay: string, adim = 1) {
  const [y, m] = ay.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + adim, 1));
  return iso(d).slice(0, 7);
}
export function ayinGunleri(ay: string) {
  const [y, m] = ay.split("-").map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => {
    const t = `${ay}-${String(i + 1).padStart(2, "0")}`;
    return { iso: t, gun: i + 1, haftaGunu: GUNLER[tarih(t).getUTCDay()], pazar: tarih(t).getUTCDay() === 0 };
  });
}
export const kisaTarih = (t: string) => `${Number(t.slice(8, 10))} ${AYLAR[Number(t.slice(5, 7)) - 1].slice(0, 3)}`;

// ---------- İlerleme hesabı ----------
export const faaliyetSuresi = (f: Faaliyet) => gunFarki(f.baslangic, f.bitis) + 1;

/** Bugünden ÖNCEKİ günlerin oranı (bugün devam ediyor sayılır). 0–1 */
export function tamamlanmaOrani(f: Faaliyet, bugun: string) {
  const gecen = gunFarki(f.baslangic, bugun);
  return Math.min(1, Math.max(0, gecen / faaliyetSuresi(f)));
}

export type GunDurumu = "bitti" | "bugun" | "gelecek";
export const gunDurumu = (gun: string, bugun: string): GunDurumu => (gun < bugun ? "bitti" : gun === bugun ? "bugun" : "gelecek");
export const gundekiIsler = (faaliyetler: Faaliyet[], gun: string) => faaliyetler.filter((f) => f.baslangic <= gun && gun <= f.bitis);

export const programlariBul = (programlar: AylikProgram[], santiyeId: string) =>
  programlar.filter((p) => p.santiyeId === santiyeId).sort((a, b) => a.ay.localeCompare(b.ay));

/** Programdaki maliyetli işlerden bugüne kadar gerçekleşen tutar (TL, kuruş hassasiyetinde) */
export function programdanHarcanan(programlar: AylikProgram[], santiyeId: string, bugun: string) {
  let kurus = Math.round((ONCEKI_DONEM[santiyeId]?.tutar ?? 0) * 100);
  for (const p of programlariBul(programlar, santiyeId))
    for (const f of p.faaliyetler) if (f.maliyet) kurus += Math.round(f.maliyet * 100 * tamamlanmaOrani(f, bugun));
  return kurus / 100;
}

export type SantiyeIlerleme = { harcanan: number; ilerleme: number; kaynak: "elle" | "is-programi"; programVar: boolean };

/** Sözleşme bedelinin TL karşılığı (Euro / Dolar şantiyede girilen kurla) */
export const bedelTL = (s: Santiye) => (s.paraBirimi === "TRY" ? s.sozlesmeBedeli : s.sozlesmeBedeli * (s.kur ?? 0));

/** İlerleme = harcanan (TL) ÷ (sözleşme bedeli veya keşif tutarı, TL karşılığı) */
export function santiyeIlerlemesi(s: Santiye, programlar: AylikProgram[], bugun: string): SantiyeIlerleme {
  const programVar = programlariBul(programlar, s.id).length > 0;
  const harcanan = s.harcamaKaynagi === "is-programi" && programVar ? programdanHarcanan(programlar, s.id, bugun) : s.harcanan;
  const bedel = bedelTL(s);
  const ilerleme = bedel > 0 ? Math.min(100, Math.round((harcanan / bedel) * 100)) : 0;
  return { harcanan, ilerleme, kaynak: s.harcamaKaynagi, programVar };
}

/** Yükleme simülasyonu: seçilen ay için örnek faaliyetler üretir (Aşama 1). */
export function ornekProgramUret(santiyeId: string, ay: string, tur: ProgramTuru, dosyaAdi: string, yuklenme: string): AylikProgram {
  const g = (n: number) => `${ay}-${String(n).padStart(2, "0")}`;
  return {
    id: "ip" + Date.now(),
    santiyeId,
    ay,
    tur,
    dosyaAdi,
    yuklenme,
    faaliyetler: [
      { id: "f1", ad: "Kaba inşaat devamı (kalıp + demir)", baslangic: g(2), bitis: g(12), miktar: 1200, birim: "m²" },
      { id: "f2", ad: "Beton dökümü", baslangic: g(14), bitis: g(15), miktar: 180, birim: "m³" },
      { id: "f3", ad: "Duvar örümü", baslangic: g(5), bitis: g(26), miktar: 380, birim: "m²" },
      { id: "f4", ad: "İç sıva", baslangic: g(18), bitis: g(28), miktar: 600, birim: "m²" },
    ],
  };
}
