/**
 * Personel kartları: şirketin tüm çalışanları tek listede (usta, işçi, kadrolu, taşeron çalışanı).
 * Rakiplerde de böyle (Procore Crews, Raken Company Directory, Puanto): kişi bir kez kaydedilir,
 * puantaj ise bu listeden "bugün geldi mi" diye işaretlenir. Puantajdaki "İşçi ekle" aynı depoya yazar.
 * Aşama 2'de Supabase'te `personel` tablosu olur (company_id + RLS).
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

/** saha: yevmiyeli usta/işçi · kadro: maaşlı (şef, mühendis, ofis, bekçi, şoför) · taseron: taşeron firmanın çalışanı */
export type PersonelGrubu = "saha" | "kadro" | "taseron";
export type UcretTipi = "gunluk" | "aylik";
export type BelgeTuru = "myk" | "isg" | "saglik" | "operator" | "ehliyet";

export type Belge = { tur: BelgeTuru; bitis?: string };

export type Personel = {
  id: string;
  ad: string;
  gorev: string;
  grup: PersonelGrubu;
  /** Boşsa merkez ofiste çalışır */
  santiyeId?: string;
  telefon?: string;
  ucretTipi: UcretTipi;
  /** TL: günlük yevmiye ya da aylık net maaş */
  ucret: number;
  taseronFirma?: string;
  iseGiris: string;
  sgkGirisi: boolean;
  belgeler: Belge[];
  aktif: boolean;
  cikis?: string;
};

export const GRUP_ADI: Record<PersonelGrubu, string> = { saha: "Usta ve işçi", kadro: "Kadrolu", taseron: "Taşeron" };
export const BELGE_ADI: Record<BelgeTuru, string> = {
  myk: "MYK mesleki yeterlilik",
  isg: "İSG eğitimi",
  saglik: "Sağlık raporu",
  operator: "Operatör belgesi",
  ehliyet: "Sürücü belgesi",
};

export const GOREVLER: Record<PersonelGrubu, string[]> = {
  saha: ["Düz işçi", "Kalıpçı", "Kalıpçı ustası", "Demirci", "Demirci ustası", "Duvarcı", "Duvarcı ustası", "Sıvacı", "Şapçı", "Boyacı", "Operatör", "Elektrikçi", "Tesisatçı", "Formen"],
  kadro: ["Şantiye şefi", "İnşaat mühendisi", "Tekniker", "Teknik ofis", "Muhasebe", "Satın alma", "İSG uzmanı", "Bekçi", "Şoför", "Aşçı"],
  taseron: ["Elektrik ekibi", "Mekanik tesisat ekibi", "Alçı ekibi", "Seramik ekibi", "Doğrama ekibi", "İskele ekibi"],
};

/** Aylık gider tahmininde yevmiyeli çalışanın ayda çalıştığı gün (plan modülündeki 22 gün ile aynı) */
export const AYLIK_IS_GUNU = 22;

const p = (x: Omit<Personel, "aktif" | "belgeler" | "sgkGirisi"> & Partial<Pick<Personel, "aktif" | "belgeler" | "sgkGirisi">>): Personel => ({
  aktif: true,
  sgkGirisi: true,
  belgeler: [],
  ...x,
});

export const ORNEK_PERSONEL: Personel[] = [
  // Kartal (s1)
  p({ id: "s1-i1", ad: "Mehmet Öztürk", gorev: "Kalıpçı ustası", grup: "saha", santiyeId: "s1", telefon: "0532 118 40 22", ucretTipi: "gunluk", ucret: 3600, iseGiris: "2026-03-09", belgeler: [{ tur: "myk", bitis: "2028-05-14" }, { tur: "isg", bitis: "2027-03-09" }] }),
  p({ id: "s1-i2", ad: "Ali Çelik", gorev: "Kalıpçı", grup: "saha", santiyeId: "s1", ucretTipi: "gunluk", ucret: 2800, iseGiris: "2026-03-16", belgeler: [{ tur: "myk", bitis: "2026-12-28" }, { tur: "isg", bitis: "2027-03-16" }] }),
  p({ id: "s1-i3", ad: "Hüseyin Koç", gorev: "Demirci ustası", grup: "saha", santiyeId: "s1", telefon: "0541 902 17 66", ucretTipi: "gunluk", ucret: 3600, iseGiris: "2026-04-06", belgeler: [{ tur: "myk", bitis: "2029-01-20" }, { tur: "isg", bitis: "2027-04-06" }] }),
  p({ id: "s1-i4", ad: "İbrahim Kurt", gorev: "Demirci", grup: "saha", santiyeId: "s1", ucretTipi: "gunluk", ucret: 2800, iseGiris: "2026-04-06", belgeler: [{ tur: "isg", bitis: "2027-04-06" }] }),
  p({ id: "s1-i5", ad: "Mustafa Şimşek", gorev: "Duvarcı", grup: "saha", santiyeId: "s1", ucretTipi: "gunluk", ucret: 3000, iseGiris: "2026-10-12", belgeler: [{ tur: "myk", bitis: "2027-08-30" }] }),
  p({ id: "s1-i6", ad: "Ramazan Polat", gorev: "Düz işçi", grup: "saha", santiyeId: "s1", ucretTipi: "gunluk", ucret: 2400, iseGiris: "2026-06-01" }),
  p({ id: "s1-i7", ad: "Yusuf Erdoğan", gorev: "Düz işçi", grup: "saha", santiyeId: "s1", ucretTipi: "gunluk", ucret: 2400, iseGiris: "2026-12-08", sgkGirisi: false }),
  p({ id: "s1-i8", ad: "Osman Aksoy", gorev: "Operatör", grup: "saha", santiyeId: "s1", telefon: "0535 440 81 09", ucretTipi: "gunluk", ucret: 3400, iseGiris: "2026-03-02", belgeler: [{ tur: "operator", bitis: "2026-12-20" }, { tur: "isg", bitis: "2027-03-02" }] }),
  // Bornova (s2)
  p({ id: "s2-i1", ad: "Cem Arslan", gorev: "Duvarcı ustası", grup: "saha", santiyeId: "s2", ucretTipi: "gunluk", ucret: 3500, iseGiris: "2025-11-03", belgeler: [{ tur: "myk", bitis: "2028-02-11" }] }),
  p({ id: "s2-i2", ad: "Kadir Yıldırım", gorev: "Duvarcı", grup: "saha", santiyeId: "s2", ucretTipi: "gunluk", ucret: 2900, iseGiris: "2025-11-03" }),
  p({ id: "s2-i3", ad: "Selim Tekin", gorev: "Sıvacı", grup: "saha", santiyeId: "s2", ucretTipi: "gunluk", ucret: 3000, iseGiris: "2026-11-24", belgeler: [{ tur: "myk", bitis: "2027-06-02" }] }),
  p({ id: "s2-i4", ad: "Burak Güneş", gorev: "Düz işçi", grup: "saha", santiyeId: "s2", ucretTipi: "gunluk", ucret: 2400, iseGiris: "2026-02-16" }),
  // Çayyolu (s3)
  p({ id: "s3-i1", ad: "Erkan Doğan", gorev: "Kalıpçı ustası", grup: "saha", santiyeId: "s3", ucretTipi: "gunluk", ucret: 3600, iseGiris: "2026-08-10", belgeler: [{ tur: "myk", bitis: "2027-10-05" }] }),
  p({ id: "s3-i2", ad: "Volkan Şen", gorev: "Demirci", grup: "saha", santiyeId: "s3", ucretTipi: "gunluk", ucret: 2800, iseGiris: "2026-08-17" }),
  p({ id: "s3-i3", ad: "Tuncay Kılıç", gorev: "Operatör", grup: "saha", santiyeId: "s3", ucretTipi: "gunluk", ucret: 3400, iseGiris: "2026-08-03", belgeler: [{ tur: "operator", bitis: "2027-09-18" }] }),
  // Nilüfer (s4)
  p({ id: "s4-i1", ad: "Fatih Keskin", gorev: "Boyacı", grup: "saha", santiyeId: "s4", ucretTipi: "gunluk", ucret: 3000, iseGiris: "2026-11-30" }),
  p({ id: "s4-i2", ad: "Halil Uçar", gorev: "Şapçı", grup: "saha", santiyeId: "s4", ucretTipi: "gunluk", ucret: 3000, iseGiris: "2026-10-19", belgeler: [{ tur: "saglik", bitis: "2026-12-01" }] }),
  // Taşeron çalışanları: puantajı taşeron firma tutar, biz şantiyede kim var diye görürüz
  p({ id: "t1", ad: "Levent Aksu", gorev: "Elektrik ekibi", grup: "taseron", taseronFirma: "Aksu Elektrik Ltd.", santiyeId: "s2", telefon: "0532 660 14 37", ucretTipi: "gunluk", ucret: 0, iseGiris: "2026-09-01", belgeler: [{ tur: "isg", bitis: "2027-01-05" }] }),
  p({ id: "t2", ad: "Serdar Yurt", gorev: "Mekanik tesisat ekibi", grup: "taseron", taseronFirma: "Yurt Mekanik", santiyeId: "s1", ucretTipi: "gunluk", ucret: 0, iseGiris: "2026-10-20", belgeler: [{ tur: "isg", bitis: "2026-12-30" }] }),
  // Kadrolu (maaşlı) çalışanlar
  p({ id: "k1", ad: "Murat Kaya", gorev: "Şantiye şefi", grup: "kadro", santiyeId: "s1", telefon: "0542 318 77 05", ucretTipi: "aylik", ucret: 95_000, iseGiris: "2024-02-05" }),
  p({ id: "k2", ad: "Emre Demir", gorev: "Şantiye şefi", grup: "kadro", santiyeId: "s2", telefon: "0535 902 41 63", ucretTipi: "aylik", ucret: 92_000, iseGiris: "2025-09-15" }),
  p({ id: "k3", ad: "Hasan Yılmaz", gorev: "Şantiye şefi", grup: "kadro", santiyeId: "s3", telefon: "0544 615 30 27", ucretTipi: "aylik", ucret: 90_000, iseGiris: "2026-07-01" }),
  p({ id: "k4", ad: "Serkan Aydın", gorev: "Şantiye şefi", grup: "kadro", santiyeId: "s4", telefon: "0530 774 12 89", ucretTipi: "aylik", ucret: 88_000, iseGiris: "2025-05-12" }),
  p({ id: "k5", ad: "Zeynep Acar", gorev: "Teknik ofis", grup: "kadro", ucretTipi: "aylik", ucret: 72_000, iseGiris: "2025-01-06" }),
  p({ id: "k6", ad: "Elif Şahin", gorev: "Muhasebe", grup: "kadro", telefon: "0533 287 64 90", ucretTipi: "aylik", ucret: 68_000, iseGiris: "2023-09-04" }),
  p({ id: "k7", ad: "Gökhan Tan", gorev: "İSG uzmanı", grup: "kadro", ucretTipi: "aylik", ucret: 64_000, iseGiris: "2025-03-17", belgeler: [{ tur: "isg", bitis: "2029-03-01" }] }),
  p({ id: "k8", ad: "Nuri Ateş", gorev: "Bekçi", grup: "kadro", santiyeId: "s1", ucretTipi: "aylik", ucret: 34_000, iseGiris: "2026-03-02" }),
  p({ id: "k9", ad: "Cengiz Er", gorev: "Şoför", grup: "kadro", ucretTipi: "aylik", ucret: 42_000, iseGiris: "2024-11-11", belgeler: [{ tur: "ehliyet", bitis: "2031-06-20" }, { tur: "saglik", bitis: "2027-02-10" }] }),
  p({ id: "e1", ad: "Kenan Uslu", gorev: "Kalıpçı", grup: "saha", santiyeId: "s1", ucretTipi: "gunluk", ucret: 2800, iseGiris: "2026-03-16", aktif: false, cikis: "2026-11-28" }),
];

export const personelDeposu = depoOlustur<Personel[]>(ORNEK_PERSONEL, (l) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  if (!k) return l;
  const kay = (t?: string) => (t ? gunEkle(t, k) : t);
  return l.map((x) => ({ ...x, iseGiris: kay(x.iseGiris)!, cikis: kay(x.cikis), belgeler: x.belgeler.map((b) => ({ ...b, bitis: kay(b.bitis) })) }));
}, "sr-personel");

export const personelEkle = (x: Personel) => personelDeposu.ayarla((l) => [...l, x]);
export const personelGuncelle = (id: string, degisen: Partial<Personel>) =>
  personelDeposu.ayarla((l) => l.map((x) => (x.id === id ? { ...x, ...degisen } : x)));

/** Puantajda listelenen kişiler: şantiyeye atanmış, aktif usta/işçi (taşeronun puantajını firması tutar) */
export const puantajListesi = (l: Personel[], santiyeId: string) => l.filter((x) => x.aktif && x.santiyeId === santiyeId && x.grup === "saha");

/** Aylık tahmini maliyet (TL). Yevmiyeli: ücret × 22 gün; maaşlı: aylık ücret. Taşeron hakedişle ödenir, buraya girmez. */
export const aylikMaliyet = (x: Personel) => (!x.aktif || x.grup === "taseron" ? 0 : x.ucretTipi === "gunluk" ? x.ucret * AYLIK_IS_GUNU : x.ucret);

export type BelgeDurumu = "gecerli" | "yaklasti" | "doldu";
export function belgeDurumu(b: Belge, bugun: string): BelgeDurumu {
  if (!b.bitis) return "gecerli";
  const kalan = gunFarki(bugun, b.bitis);
  return kalan < 0 ? "doldu" : kalan <= 30 ? "yaklasti" : "gecerli";
}

export type PersonelUyarisi = { personelId: string; seviye: "risk" | "dikkat"; metin: string };
export function personelUyarilari(l: Personel[], bugun: string): PersonelUyarisi[] {
  const u: PersonelUyarisi[] = [];
  l.filter((x) => x.aktif).forEach((x) => {
    if (!x.sgkGirisi && x.grup !== "taseron") u.push({ personelId: x.id, seviye: "risk", metin: `${x.ad}: SGK işe giriş bildirgesi yapılmadı` });
    x.belgeler.forEach((b) => {
      const d = belgeDurumu(b, bugun);
      if (d === "doldu") u.push({ personelId: x.id, seviye: "risk", metin: `${x.ad}: ${BELGE_ADI[b.tur]} süresi doldu` });
      else if (d === "yaklasti") u.push({ personelId: x.id, seviye: "dikkat", metin: `${x.ad}: ${BELGE_ADI[b.tur]} ${gunFarki(bugun, b.bitis!)} gün içinde bitiyor` });
    });
  });
  return u.sort((a, b) => (a.seviye === b.seviye ? 0 : a.seviye === "risk" ? -1 : 1));
}

export const basHarfler = (ad: string) => ad.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toLocaleUpperCase("tr-TR")).join("");
