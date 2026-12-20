/**
 * Hakediş motoru: taşeron hakedişi (ödeyeceğimiz) ve işveren hakedişi (alacağımız).
 * KURAL: hesap.ts gibi kuruş cinsinden tam sayı, saf JavaScript. AI bu sayıları üretmez.
 *
 * İcmal sırası (özel sektör uygulaması):
 *   Bu dönem imalat (miktar × birim fiyat) + onaylı ek işler = bu dönem tutarı (KDV hariç)
 *   + KDV  − KDV tevkifatı (4/10)  − stopaj (%5, yıllara yaygın inşaat)  − teminat  − avans mahsubu  − diğer kesintiler
 *   = ödenecek / tahsil edilecek tutar
 *
 * Vergi kuralları (2026, muhasebeciyle teyit edilmeli):
 * - Yapım işlerinde KDV tevkifatı 4/10. KDV mükellefi alıcıda KDV dahil sözleşme bedeli 5 milyon TL ve üzeriyse,
 *   belirlenmiş alıcılarda (kamu idareleri vb.) tutar şartı olmadan uygulanır. Kamu işini kısmen devreden yüklenici
 *   de taşeronuna tevkifat uygular.
 * - Yıllara yaygın inşaat ve onarım işlerinde hakediş ödemelerinden %5 stopaj (GVK 94/3).
 * - Damga vergisi binde 9,48: kamu hakedişlerinde her hakedişten kesilir; özel sektörde genelde sözleşmede bir kez ödenir.
 * - Fiyat farkı: bu dönem imalat × katsayı × (güncel endeks / temel endeks − 1). Endeks genelde TÜİK Yİ-ÜFE'dir.
 *   KDV, stopaj, teminat ve damga, imalat + fiyat farkı toplamı (matrah) üzerinden hesaplanır.
 */
import { depoOlustur } from "./depo";
import { KDV_ORANI } from "./hesap";

export const TEVKIFAT_PAY = 4;
export const TEVKIFAT_PAYDA = 10;
export const TEVKIFAT_ESIGI_TL = 5_000_000;
export const STOPAJ_ORANI = 5;
export const VARSAYILAN_KDV = KDV_ORANI;
/** Damga vergisi binde 9,48 (kamu hakedişlerinde her hakedişten kesilir) */
export const DAMGA_ON_BINDE = 94.8;

export type Taraf = "taseron" | "isveren";

/** birimFiyat TL, KDV hariç */
export type SozlesmeKalemi = { id: string; ad: string; birim: string; miktar: number; birimFiyat: number };

export type Sozlesme = {
  id: string;
  santiyeId: string;
  /** taseron: biz ödüyoruz · isveren: biz alıyoruz */
  taraf: Taraf;
  firma: string;
  isTanimi: string;
  /** birim-fiyat: kalem × miktar · goturu: tek kalem, "%" ilerleme üzerinden */
  tur: "birim-fiyat" | "goturu";
  kalemler: SozlesmeKalemi[];
  avansTL: number;
  /** Her hakedişten avans mahsup oranı (%) */
  avansMahsupOrani: number;
  teminatOrani: number;
  kdvOrani: number;
  /** Yıllara yaygın inşaat: %5 stopaj */
  stopaj: boolean;
  /** Alıcı kamu idaresi (belirlenmiş alıcı) ya da ana iş kamu işi: tevkifat tutar şartı olmadan uygulanır */
  belirlenmisAlici: boolean;
  /** Elle karar: undefined = kurala göre otomatik */
  tevkifatZorla?: boolean;
  baslangic: string;
  /** Fiyat farkı verilecekse: sözleşme ayının endeksi (Yİ-ÜFE vb.) ve etkilenen pay (0–1, kamuda genelde 0,90) */
  fiyatFarki?: { temelEndeks: number; katsayi: number };
  /** Her hakedişten damga vergisi (binde 9,48) kesilsin mi */
  damgaVergisi?: boolean;
  /** Teminat iade edildiyse tarihi */
  teminatIadeTarihi?: string;
  /** Uygulamaya geçmeden önce kesilmiş hakedişlerin toplamı (yarım kalmış işle başlayanlar için) */
  devir?: { hakedisSayisi: number; miktarlar: Record<string, number>; avansMahsupTL: number; teminatTL: number };
};

export type EkIsDurumu = "teklif" | "onaylandi" | "reddedildi";
export type EkIs = {
  id: string;
  sozlesmeId: string;
  aciklama: string;
  gerekce: string;
  birim: string;
  miktar: number;
  birimFiyat: number;
  durum: EkIsDurumu;
  tarih: string;
};

export type HakedisDurumu = "taslak" | "onay" | "odendi";
export type Hakedis = {
  id: string;
  sozlesmeId: string;
  no: number;
  donem: string; // YYYY-MM
  /** Bu dönem yapılan miktar (kalem id → miktar) */
  miktarlar: Record<string, number>;
  /** Bu dönem yapılan ek iş miktarı (ek iş id → miktar) */
  ekIsMiktarlari: Record<string, number>;
  digerKesintiler: { ad: string; tutarTL: number }[];
  /** Fiyat farkı için bu dönemin endeksi */
  guncelEndeks?: number;
  durum: HakedisDurumu;
};

/** Hakedişte sık kullanılan diğer kesintiler (hızlı ekleme) */
export const HAZIR_KESINTILER = ["SGK ilişiksizlik kesintisi", "Gecikme cezası", "Verilen malzeme bedeli", "İSG cezası", "Elektrik ve su gideri"];

export const HAKEDIS_DURUM_ADI: Record<Taraf, Record<HakedisDurumu, string>> = {
  taseron: { taslak: "Taslak", onay: "Ödeme onayı bekliyor", odendi: "Ödendi" },
  isveren: { taslak: "Taslak", onay: "İşverene gönderildi", odendi: "Tahsil edildi" },
};
export const EK_IS_DURUM_ADI: Record<EkIsDurumu, string> = { teklif: "Onay bekliyor", onaylandi: "Onaylandı", reddedildi: "Reddedildi" };

const k = (tl: number) => Math.round(tl * 100);
const yuzde = (kurus: number, oran: number) => Math.round((kurus * oran) / 100);
const kalemKurus = (miktar: number, birimFiyatTL: number) => Math.round(miktar * k(birimFiyatTL));

export function donemAdi(donem: string) {
  const [y, m] = donem.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
}
export function sonrakiDonem(donem: string) {
  const [y, m] = donem.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

export function sozlesmeBedeliKurus(s: Sozlesme, ekIsler: EkIs[]) {
  const ana = s.kalemler.reduce((a, x) => a + kalemKurus(x.miktar, x.birimFiyat), 0);
  const ek = ekIsler.filter((e) => e.sozlesmeId === s.id && e.durum === "onaylandi").reduce((a, e) => a + kalemKurus(e.miktar, e.birimFiyat), 0);
  return { ana, ek, toplam: ana + ek, kdvDahil: yuzde(ana + ek, 100 + s.kdvOrani) };
}

export function tevkifatUygulanir(s: Sozlesme, ekIsler: EkIs[]) {
  if (s.tevkifatZorla !== undefined) return s.tevkifatZorla;
  if (s.belirlenmisAlici) return true;
  return sozlesmeBedeliKurus(s, ekIsler).kdvDahil >= k(TEVKIFAT_ESIGI_TL);
}

/** Kullanıcıya gösterilecek kısa gerekçe */
export function tevkifatNedeni(s: Sozlesme, ekIsler: EkIs[]) {
  if (s.tevkifatZorla === true) return "Elle açıldı";
  if (s.tevkifatZorla === false) return "Elle kapatıldı";
  if (s.belirlenmisAlici) return s.taraf === "isveren" ? "İşveren kamu idaresi: tutar şartı yok" : "Ana iş kamu işi: devreden yüklenici olarak tutar şartı yok";
  const esikUstu = sozlesmeBedeliKurus(s, ekIsler).kdvDahil >= k(TEVKIFAT_ESIGI_TL);
  return esikUstu ? "KDV dahil sözleşme bedeli 5 milyon TL ve üzeri" : "KDV dahil sözleşme bedeli 5 milyon TL’nin altında";
}

export type IcmalSatiri = {
  id: string;
  ad: string;
  birim: string;
  ekIs: boolean;
  sozlesmeMiktari: number;
  onceki: number;
  buDonem: number;
  birimFiyat: number;
  buDonemKurus: number;
};

export type HakedisSonucu = {
  satirlar: IcmalSatiri[];
  brut: number;
  /** Fiyat farkı (eksi olabilir) */
  fiyatFarki: number;
  /** Fiyat farkı katsayısı Pn − 1 (gösterim için) */
  endeksArtisi: number;
  /** imalat + fiyat farkı: KDV ve kesintilerin matrahı */
  matrah: number;
  kdv: number;
  tevkifat: number;
  stopaj: number;
  teminat: number;
  avansMahsup: number;
  diger: number;
  damga: number;
  /** Önceki hakedişlerde (devir dahil) yapılan imalat tutarı */
  oncekiTutar: number;
  /** Ödenecek (taşeron) ya da tahsil edilecek (işveren) tutar */
  net: number;
  kesintiler: number;
  /** Kümülatif imalat (bu hakediş dahil) ve sözleşmeye oranı */
  kumulatif: number;
  bedel: number;
  gerceklesme: number; // %
  kalanAvans: number; // bu hakedişten sonra
};

const oncekiler = (h: Hakedis, tum: Hakedis[]) => tum.filter((x) => x.sozlesmeId === h.sozlesmeId && x.no < h.no);

export function hakedisHesapla(s: Sozlesme, h: Hakedis, tumHakedisler: Hakedis[], ekIsler: EkIs[]): HakedisSonucu {
  const once = oncekiler(h, tumHakedisler);
  const onayliEk = ekIsler.filter((e) => e.sozlesmeId === s.id && e.durum === "onaylandi");
  const satirlar: IcmalSatiri[] = [
    ...s.kalemler.map((x) => {
      const buDonem = h.miktarlar[x.id] ?? 0;
      return {
        id: x.id, ad: x.ad, birim: x.birim, ekIs: false, sozlesmeMiktari: x.miktar,
        onceki: (s.devir?.miktarlar[x.id] ?? 0) + once.reduce((a, p) => a + (p.miktarlar[x.id] ?? 0), 0),
        buDonem, birimFiyat: x.birimFiyat, buDonemKurus: kalemKurus(buDonem, x.birimFiyat),
      };
    }),
    ...onayliEk.map((e) => {
      const buDonem = h.ekIsMiktarlari[e.id] ?? 0;
      return {
        id: e.id, ad: e.aciklama, birim: e.birim, ekIs: true, sozlesmeMiktari: e.miktar,
        onceki: once.reduce((a, p) => a + (p.ekIsMiktarlari[e.id] ?? 0), 0),
        buDonem, birimFiyat: e.birimFiyat, buDonemKurus: kalemKurus(buDonem, e.birimFiyat),
      };
    }),
  ];
  const brut = satirlar.reduce((a, x) => a + x.buDonemKurus, 0);
  const ff = s.fiyatFarki;
  const endeksArtisi = ff && ff.temelEndeks > 0 && h.guncelEndeks ? h.guncelEndeks / ff.temelEndeks - 1 : 0;
  const fiyatFarki = ff ? Math.round(brut * ff.katsayi * endeksArtisi) : 0;
  const matrah = brut + fiyatFarki;
  const kdv = yuzde(matrah, s.kdvOrani);
  const tevkifat = tevkifatUygulanir(s, ekIsler) ? Math.round((kdv * TEVKIFAT_PAY) / TEVKIFAT_PAYDA) : 0;
  const stopaj = s.stopaj ? yuzde(matrah, STOPAJ_ORANI) : 0;
  const teminat = yuzde(matrah, s.teminatOrani);
  const damga = s.damgaVergisi ? Math.round((matrah * DAMGA_ON_BINDE) / 10000) : 0;
  // Avans mahsubu zincirlidir: her hakediş, öncekilerden kalan avansı aşmayacak kadar mahsup eder
  const oncekiMahsup = k(s.devir?.avansMahsupTL ?? 0) + once.reduce((a, p) => a + hakedisHesapla(s, p, tumHakedisler, ekIsler).avansMahsup, 0);
  const kalanOnce = Math.max(0, k(s.avansTL) - oncekiMahsup);
  const avansMahsup = Math.min(yuzde(brut, s.avansMahsupOrani), kalanOnce);
  const diger = h.digerKesintiler.reduce((a, x) => a + k(x.tutarTL), 0);
  const kesintiler = tevkifat + stopaj + teminat + damga + avansMahsup + diger;
  const bedel = sozlesmeBedeliKurus(s, ekIsler).toplam;
  const kumulatif = satirlar.reduce((a, x) => a + kalemKurus(x.onceki + x.buDonem, x.birimFiyat), 0);
  const oncekiTutar = satirlar.reduce((a, x) => a + kalemKurus(x.onceki, x.birimFiyat), 0);
  return {
    satirlar, brut, fiyatFarki, endeksArtisi, matrah, kdv, tevkifat, stopaj, teminat, damga, avansMahsup, diger, kesintiler, oncekiTutar,
    net: matrah + kdv - kesintiler,
    kumulatif, bedel, gerceklesme: bedel ? (kumulatif / bedel) * 100 : 0,
    kalanAvans: kalanOnce - avansMahsup,
  };
}

/** Henüz iade edilmemiş teminat (iade edildiyse 0) */
export function bekleyenTeminatKurus(s: Sozlesme, tum: Hakedis[], ekIsler: EkIs[]) {
  return s.teminatIadeTarihi ? 0 : toplamTeminatKurus(s, tum, ekIsler);
}

/** Sözleşme boyunca tutulan toplam teminat (devir dahil) */
export function toplamTeminatKurus(s: Sozlesme, tum: Hakedis[], ekIsler: EkIs[]) {
  return k(s.devir?.teminatTL ?? 0) + tum.filter((h) => h.sozlesmeId === s.id).reduce((a, h) => a + hakedisHesapla(s, h, tum, ekIsler).teminat, 0);
}

/** Hiç hakediş yokken gerçekleşme (yalnızca devir) */
export function devirGerceklesme(s: Sozlesme, ekIsler: EkIs[]) {
  const bedel = sozlesmeBedeliKurus(s, ekIsler).toplam;
  const kum = s.kalemler.reduce((a, x) => a + kalemKurus(s.devir?.miktarlar[x.id] ?? 0, x.birimFiyat), 0);
  return { kumulatif: kum, bedel, gerceklesme: bedel ? (kum / bedel) * 100 : 0 };
}

// ---------------- Örnek veri (Aralık 2026) ----------------
const ORTAK = { avansTL: 0, avansMahsupOrani: 0, teminatOrani: 5, kdvOrani: VARSAYILAN_KDV, stopaj: true, belirlenmisAlici: false };

export const ORNEK_SOZLESMELER: Sozlesme[] = [
  {
    ...ORTAK, id: "t1", santiyeId: "s1", taraf: "taseron", firma: "Kaya Kalıp İnşaat", isTanimi: "Kalıp işçiliği (perde, kolon, döşeme)",
    tur: "birim-fiyat", kalemler: [{ id: "t1k1", ad: "Kalıp işçiliği", birim: "m²", miktar: 9800, birimFiyat: 560 }],
    avansTL: 500_000, avansMahsupOrani: 10, baslangic: "2026-09-15",
  },
  {
    ...ORTAK, id: "t2", santiyeId: "s1", taraf: "taseron", firma: "Demirtaş Demir Bağlama", isTanimi: "Demir kesme, bükme ve bağlama işçiliği",
    tur: "birim-fiyat", kalemler: [{ id: "t2k1", ad: "Demir bağlama işçiliği", birim: "ton", miktar: 420, birimFiyat: 7200 }],
    stopaj: false, baslangic: "2026-10-20",
  },
  {
    ...ORTAK, id: "t3", santiyeId: "s2", taraf: "taseron", firma: "Ege Duvar Ekibi", isTanimi: "Tuğla duvar örme işçiliği",
    tur: "birim-fiyat", kalemler: [{ id: "t3k1", ad: "Duvar örme (13,5’luk)", birim: "m²", miktar: 6400, birimFiyat: 480 }],
    baslangic: "2026-09-01",
  },
  {
    ...ORTAK, id: "t4", santiyeId: "s2", taraf: "taseron", firma: "Usta Sıva Ltd.", isTanimi: "İç sıva (kara sıva ve saten alçı)",
    tur: "birim-fiyat",
    kalemler: [
      { id: "t4k1", ad: "Kara sıva", birim: "m²", miktar: 14000, birimFiyat: 240 },
      { id: "t4k2", ad: "Saten alçı", birim: "m²", miktar: 14000, birimFiyat: 150 },
    ],
    avansTL: 300_000, avansMahsupOrani: 10, baslangic: "2026-10-27",
  },
  {
    ...ORTAK, id: "t5", santiyeId: "s4", taraf: "taseron", firma: "Bursa Elektrik", isTanimi: "Elektrik tesisatı (götürü bedel)",
    tur: "goturu", kalemler: [{ id: "t5k1", ad: "Elektrik tesisatı", birim: "%", miktar: 100, birimFiyat: 24_000 }],
    teminatOrani: 10, belirlenmisAlici: true, baslangic: "2026-10-05",
  },
  {
    ...ORTAK, id: "i1", santiyeId: "s2", taraf: "isveren", firma: "Ege Ofis Yatırım A.Ş.", isTanimi: "Bornova Ofis ve Çarşı anahtar teslim yapım işi",
    tur: "goturu", kalemler: [{ id: "i1k1", ad: "Anahtar teslim yapım", birim: "%", miktar: 100, birimFiyat: 945_000 }],
    avansTL: 9_450_000, avansMahsupOrani: 10, baslangic: "2025-10-14",
    devir: { hakedisSayisi: 8, miktarlar: { i1k1: 66 }, avansMahsupTL: 6_237_000, teminatTL: 3_118_500 },
  },
  {
    ...ORTAK, id: "i2", santiyeId: "s4", taraf: "isveren", firma: "Kamu idaresi (okul ek binası ihalesi)", isTanimi: "Nilüfer Okul Ek Binası yapım işi",
    tur: "goturu", kalemler: [{ id: "i2k1", ad: "Okul ek binası yapımı", birim: "%", miktar: 100, birimFiyat: 382_000 }],
    teminatOrani: 0, belirlenmisAlici: true, baslangic: "2025-06-09",
    damgaVergisi: true, fiyatFarki: { temelEndeks: 4012.38, katsayi: 0.9 },
    devir: { hakedisSayisi: 11, miktarlar: { i2k1: 85 }, avansMahsupTL: 0, teminatTL: 0 },
  },
];

export const ORNEK_EK_ISLER: EkIs[] = [
  { id: "e1", sozlesmeId: "t1", aciklama: "Asansör kuyusu ek perde kalıbı", gerekce: "Statik proje revizyonu (R3); ilk projede yoktu", birim: "m²", miktar: 240, birimFiyat: 620, durum: "onaylandi", tarih: "2026-11-20" },
  { id: "e2", sozlesmeId: "t4", aciklama: "Islak hacimlerde su yalıtımlı sıva", gerekce: "İşveren talebi, 18 dairenin banyosu", birim: "m²", miktar: 860, birimFiyat: 95, durum: "teklif", tarih: "2026-12-04" },
  { id: "e3", sozlesmeId: "i1", aciklama: "Çarşı katına ek vitrin cephesi", gerekce: "İşverenin 14 Kasım tarihli değişiklik yazısı (keşif artışı)", birim: "m²", miktar: 180, birimFiyat: 6_800, durum: "teklif", tarih: "2026-12-02" },
  { id: "e4", sozlesmeId: "t2", aciklama: "Gece beton dökümü fazla mesaisi", gerekce: "Taşeron talebi; sözleşmede fazla mesai birim fiyata dahil", birim: "gün", miktar: 2, birimFiyat: 18_000, durum: "reddedildi", tarih: "2026-11-28" },
];

const hk = (id: string, sozlesmeId: string, no: number, donem: string, miktarlar: Record<string, number>, durum: HakedisDurumu, ek: Partial<Hakedis> = {}): Hakedis =>
  ({ id, sozlesmeId, no, donem, miktarlar, ekIsMiktarlari: {}, digerKesintiler: [], durum, ...ek });

export const ORNEK_HAKEDISLER: Hakedis[] = [
  hk("h1", "t1", 1, "2026-10", { t1k1: 3200 }, "odendi"),
  hk("h2", "t1", 2, "2026-11", { t1k1: 2900 }, "odendi"),
  hk("h3", "t1", 3, "2026-12", { t1k1: 1640 }, "onay", { ekIsMiktarlari: { e1: 120 }, digerKesintiler: [{ ad: "Şirket iskelesi kirası", tutarTL: 12_500 }] }),
  hk("h4", "t2", 1, "2026-11", { t2k1: 80 }, "odendi"),
  hk("h5", "t2", 2, "2026-12", { t2k1: 66 }, "taslak", { digerKesintiler: [{ ad: "İSG ihlali cezası (baretsiz çalışma)", tutarTL: 2_500 }] }),
  hk("h6", "t3", 1, "2026-10", { t3k1: 1700 }, "odendi"),
  hk("h7", "t3", 2, "2026-11", { t3k1: 1500 }, "odendi"),
  hk("h8", "t3", 3, "2026-12", { t3k1: 1180 }, "odendi"),
  hk("h9", "t4", 1, "2026-11", { t4k1: 2400, t4k2: 900 }, "odendi"),
  hk("h10", "t4", 2, "2026-12", { t4k1: 2050, t4k2: 1600 }, "onay"),
  hk("h11", "t5", 1, "2026-11", { t5k1: 35 }, "odendi"),
  hk("h12", "t5", 2, "2026-12", { t5k1: 25 }, "taslak"),
  hk("h13", "i1", 9, "2026-11", { i1k1: 3 }, "odendi"),
  hk("h14", "i1", 10, "2026-12", { i1k1: 3 }, "onay"),
  hk("h15", "i2", 12, "2026-11", { i2k1: 3 }, "odendi", { guncelEndeks: 4905.12 }),
  hk("h16", "i2", 13, "2026-12", { i2k1: 3 }, "taslak", { guncelEndeks: 4958.7 }),
];

export const sozlesmeDeposu = depoOlustur<Sozlesme[]>(ORNEK_SOZLESMELER, undefined, "sr-sozlesme");
export const hakedisDeposu = depoOlustur<Hakedis[]>(ORNEK_HAKEDISLER, undefined, "sr-hakedis");
export const ekIsDeposu = depoOlustur<EkIs[]>(ORNEK_EK_ISLER, undefined, "sr-ekIs");

/** Kasa ve panel için: kapanmamış hakedişlerin net tutarları */
export function acikHakedisler(sozlesmeler: Sozlesme[], hakedisler: Hakedis[], ekIsler: EkIs[]) {
  return hakedisler
    .filter((h) => h.durum !== "odendi")
    .map((h) => {
      const s = sozlesmeler.find((x) => x.id === h.sozlesmeId);
      return s ? { h, s, sonuc: hakedisHesapla(s, h, hakedisler, ekIsler) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}
