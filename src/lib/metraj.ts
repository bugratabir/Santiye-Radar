/**
 * Metraj motoru.
 * KURAL: Miktarlar (adet × en × boy × yükseklik) ve tutarlar (miktar × birim fiyat)
 * burada saf JavaScript ile hesaplanır. Tutar kısmı hesap.ts'teki planHesapla'yı
 * kullanır (kuruş cinsinden tam sayı, fire dahil). AI yalnızca miktar ÖNERİR;
 * kullanıcı düzeltip onaylamadan listeye girmez.
 */
import { planHesapla, type BirimFiyat, type MetrajSatiri, type PlanOzeti } from "./hesap";

export type OlcuAlani = "adet" | "en" | "boy" | "yukseklik";

/** Bir metraj kaleminin birim fiyat kartındaki karşılığı. carpan: 1 birim kalem için kaç birim fiyat kalemi. */
export type FiyatBaglantisi = { fiyatId: string; carpan: number; not?: string };

export type MetrajKalemTanimi = {
  id: string;
  ad: string;
  grup: string;
  birim: string;
  fiyatlar: FiyatBaglantisi[];
  /** Ölçüden hesaplamaya uygun değilse (ör. demir: donatı listesinden ton girilir) */
  olcuYok?: boolean;
  ipucu?: string;
};

export const SERBEST_KALEM = "serbest";

export const METRAJ_KALEMLERI: MetrajKalemTanimi[] = [
  // Toprak ve iksa
  { id: "kazi", ad: "Temel kazısı", grup: "Toprak ve iksa", birim: "m³", fiyatlar: [{ fiyatId: "kazi", carpan: 1 }], ipucu: "Taban alanı × kazı derinliği" },
  { id: "dolgu", ad: "Geri dolgu", grup: "Toprak ve iksa", birim: "m³", fiyatlar: [{ fiyatId: "dolgu", carpan: 1 }], ipucu: "Perde arkası boşluk: çevre × genişlik × yükseklik" },
  { id: "kuyu-temel", ad: "Kuyu temel / keson kazık", grup: "Toprak ve iksa", birim: "m³", fiyatlar: [{ fiyatId: "kuyu-temel", carpan: 1 }], ipucu: "Adet × kesit alanı × derinlik" },
  { id: "ankraj", ad: "Öngermeli ankraj", grup: "Toprak ve iksa", birim: "m", fiyatlar: [{ fiyatId: "ankraj", carpan: 1 }], ipucu: "Adet × ankraj boyu" },
  { id: "puskurtme", ad: "Püskürtme beton (iksa)", grup: "Toprak ve iksa", birim: "m²", fiyatlar: [{ fiyatId: "puskurtme", carpan: 1 }], ipucu: "İksa duvarı uzunluğu × derinlik" },
  // Betonarme
  { id: "grobeton", ad: "Grobeton (C16)", grup: "Betonarme", birim: "m³", fiyatlar: [{ fiyatId: "beton-c16", carpan: 1 }], ipucu: "Temel alanı × 10 cm" },
  { id: "beton-c30", ad: "Betonarme betonu (C30)", grup: "Betonarme", birim: "m³", fiyatlar: [{ fiyatId: "beton-c30", carpan: 1 }], ipucu: "Kolon, perde: en × boy × net yükseklik · Döşeme: alan × kalınlık" },
  { id: "beton-c25", ad: "Betonarme betonu (C25)", grup: "Betonarme", birim: "m³", fiyatlar: [{ fiyatId: "beton-c25", carpan: 1 }], ipucu: "En × boy × yükseklik" },
  { id: "kalip", ad: "Kalıp", grup: "Betonarme", birim: "m²", fiyatlar: [{ fiyatId: "kalip-isc", carpan: 1 }], ipucu: "Betonla temas eden yüzey alanı" },
  { id: "demir", ad: "Donatı (inşaat demiri)", grup: "Betonarme", birim: "ton", fiyatlar: [{ fiyatId: "demir", carpan: 1 }, { fiyatId: "demir-isc", carpan: 1, not: "bağlama işçiliği" }], olcuYok: true, ipucu: "Donatı açılımındaki toplam tonajı yazın" },
  // Yalıtım ve çatı
  { id: "su-yalitim", ad: "Temel su yalıtımı", grup: "Yalıtım ve çatı", birim: "m²", fiyatlar: [{ fiyatId: "su-yalitim", carpan: 1 }], ipucu: "Radye alt yüzü + perde dış yüzü" },
  { id: "mantolama", ad: "Dış cephe ısı yalıtımı (mantolama)", grup: "Yalıtım ve çatı", birim: "m²", fiyatlar: [{ fiyatId: "mantolama", carpan: 1 }], ipucu: "Cephe uzunluğu × bina yüksekliği − pencereler" },
  { id: "cati", ad: "Çatı (konstrüksiyon + örtü)", grup: "Yalıtım ve çatı", birim: "m²", fiyatlar: [{ fiyatId: "cati", carpan: 1 }], ipucu: "Çatı plan alanı × eğim katsayısı (~1,1)" },
  // Duvar
  { id: "duvar", ad: "Tuğla duvar (13,5'luk)", grup: "Duvar", birim: "m²", fiyatlar: [{ fiyatId: "duvar-isc", carpan: 1 }, { fiyatId: "tugla", carpan: 33, not: "33 adet/m²" }], ipucu: "Boy × yükseklik, kapı ve pencere boşlukları düşülür" },
  { id: "gazbeton", ad: "Gazbeton duvar (20 cm)", grup: "Duvar", birim: "m²", fiyatlar: [{ fiyatId: "gazbeton", carpan: 1 }], ipucu: "Boy × yükseklik, boşluklar düşülür" },
  // İnce işler
  { id: "siva", ad: "İç sıva", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "siva-isc", carpan: 1 }, { fiyatId: "cimento", carpan: 0.15, not: "0,15 torba/m²" }], ipucu: "Duvarın iki yüzü, boşluklar düşülür" },
  { id: "dis-siva", ad: "Dış sıva", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "dis-siva", carpan: 1 }], ipucu: "Cephe alanı − pencereler" },
  { id: "sap", ad: "Şap", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "sap", carpan: 1 }], ipucu: "Net zemin alanı" },
  { id: "seramik", ad: "Seramik kaplama", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "seramik", carpan: 1 }], ipucu: "Islak hacim zemin ve duvarları" },
  { id: "parke", ad: "Laminat parke", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "parke", carpan: 1 }], ipucu: "Oda ve salon net alanları" },
  { id: "boya", ad: "İç boya", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "boya-isc", carpan: 1 }], ipucu: "Sıvalı duvar + tavan alanı" },
  { id: "dis-boya", ad: "Dış cephe boyası", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "dis-boya", carpan: 1 }], ipucu: "Cephe alanı − pencereler" },
  { id: "asma-tavan", ad: "Alçıpan asma tavan", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "asma-tavan", carpan: 1 }], ipucu: "Asma tavan yapılacak oda alanları" },
  { id: "mermer", ad: "Mermer kaplama (merdiven, denizlik)", grup: "İnce işler", birim: "m²", fiyatlar: [{ fiyatId: "mermer", carpan: 1 }], ipucu: "Basamak sayısı × genişlik × (rıht + basamak)" },
  // Doğrama
  { id: "ic-kapi", ad: "İç kapı", grup: "Doğrama ve tesisat", birim: "adet", fiyatlar: [{ fiyatId: "ic-kapi", carpan: 1 }], ipucu: "Plandaki iç kapı sayısı" },
  { id: "celik-kapi", ad: "Çelik daire kapısı", grup: "Doğrama ve tesisat", birim: "adet", fiyatlar: [{ fiyatId: "celik-kapi", carpan: 1 }], ipucu: "Daire sayısı" },
  { id: "pencere", ad: "PVC pencere", grup: "Doğrama ve tesisat", birim: "m²", fiyatlar: [{ fiyatId: "pencere", carpan: 1 }], ipucu: "Adet × en × boy" },
  { id: "korkuluk", ad: "Korkuluk", grup: "Doğrama ve tesisat", birim: "m", fiyatlar: [{ fiyatId: "korkuluk", carpan: 1 }], ipucu: "Balkon ve merdiven korkuluk boyu" },
  { id: "vitrifiye", ad: "Vitrifiye takımı", grup: "Doğrama ve tesisat", birim: "adet", fiyatlar: [{ fiyatId: "vitrifiye", carpan: 1 }], ipucu: "Banyo + WC sayısı" },
  { id: SERBEST_KALEM, ad: "Listede olmayan kalem", grup: "Diğer", birim: "", fiyatlar: [] },
];

export const kalemBul = (id: string) => METRAJ_KALEMLERI.find((k) => k.id === id);

export type OlcuSatiri = { id: string; aciklama: string; adet: string; en: string; boy: string; yukseklik: string };

export type MetrajGirisi = {
  id: string;
  kalemId: string;
  /** Nerede: "3. kat döşeme", "B blok bodrum" … */
  yer: string;
  mod: "miktar" | "olcu";
  miktar: string;
  olculer: OlcuSatiri[];
  kaynak: "manuel" | "ai" | "dosya";
  /** Yalnızca serbest kalemde */
  ozelAd?: string;
  ozelBirim?: string;
  ozelFiyat?: string;
};

/** "1.250,5" → 1250.5 · "2.48" → 2.48 · boş → null */
export function sayiOku(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) ? n : null;
}

const yuvarla = (n: number) => Math.round(n * 1000) / 1000;

/** Benzer adet × en × boy × yükseklik. Boş bırakılan alanlar çarpıma girmez. */
export function olcuMiktari(o: OlcuSatiri): number {
  const degerler = [o.adet, o.en, o.boy, o.yukseklik].map(sayiOku).filter((n): n is number => n !== null);
  if (!degerler.length) return 0;
  return yuvarla(degerler.reduce((a, n) => a * n, 1));
}

export function girisMiktari(g: MetrajGirisi): number {
  if (g.mod === "olcu") return yuvarla(g.olculer.reduce((a, o) => a + olcuMiktari(o), 0));
  return sayiOku(g.miktar) ?? 0;
}

export function girisAdi(g: MetrajGirisi) {
  return g.kalemId === SERBEST_KALEM ? g.ozelAd || "Adsız kalem" : kalemBul(g.kalemId)?.ad ?? g.kalemId;
}
export function girisBirimi(g: MetrajGirisi) {
  return g.kalemId === SERBEST_KALEM ? g.ozelBirim || "birim" : kalemBul(g.kalemId)?.birim ?? "";
}

/** Serbest kalemler için geçici fiyat kartı satırı üretir. */
function ozelFiyat(g: MetrajGirisi): BirimFiyat | null {
  if (g.kalemId !== SERBEST_KALEM) return null;
  return { id: "ozel-" + g.id, ad: girisAdi(g), kategori: "malzeme", birim: girisBirimi(g), fiyat: sayiOku(g.ozelFiyat ?? "") ?? 0, fireOrani: 0, guncelleme: "" };
}

export type GirisMaliyeti = { ozet: PlanOzeti; miktar: number; eksikFiyat: boolean };

/** Tek kalemin tutarı: miktar × çarpan × birim fiyat (+ fire), kuruş cinsinden. */
export function girisMaliyeti(g: MetrajGirisi, fiyatlar: BirimFiyat[]): GirisMaliyeti {
  const miktar = girisMiktari(g);
  const ozel = ozelFiyat(g);
  const kart = ozel ? [...fiyatlar, ozel] : fiyatlar;
  const baglantilar: FiyatBaglantisi[] = ozel ? [{ fiyatId: ozel.id, carpan: 1 }] : kalemBul(g.kalemId)?.fiyatlar ?? [];
  const satirlar: MetrajSatiri[] = baglantilar.map((b, i) => ({ id: `${g.id}-${i}`, tip: "metraj", kalemId: b.fiyatId, miktar: yuvarla(miktar * b.carpan) }));
  const ozet = planHesapla(satirlar, kart);
  const eksikFiyat = !baglantilar.length || ozet.satirlar.some((s) => s.eksikFiyat) || (!!ozel && ozel.fiyat === 0);
  return { ozet, miktar, eksikFiyat };
}

export type MetrajOzeti = {
  kalemler: { anahtar: string; ad: string; birim: string; miktar: number; kurus: number }[];
  malzemeKurus: number;
  iscilikKurus: number;
  fireKurus: number;
  toplamKurus: number;
  eksikFiyatSayisi: number;
};

/** Tüm listeyi kalem bazında toplar. */
export function metrajOzeti(girisler: MetrajGirisi[], fiyatlar: BirimFiyat[]): MetrajOzeti {
  const harita = new Map<string, MetrajOzeti["kalemler"][number]>();
  let malzemeKurus = 0, iscilikKurus = 0, fireKurus = 0, eksikFiyatSayisi = 0;
  for (const g of girisler) {
    const m = girisMaliyeti(g, fiyatlar);
    malzemeKurus += m.ozet.malzemeKurus;
    iscilikKurus += m.ozet.iscilikKurus;
    fireKurus += m.ozet.fireKurus;
    if (m.eksikFiyat) eksikFiyatSayisi++;
    const anahtar = g.kalemId === SERBEST_KALEM ? `${SERBEST_KALEM}:${girisAdi(g)}:${girisBirimi(g)}` : g.kalemId;
    const k = harita.get(anahtar) ?? { anahtar, ad: girisAdi(g), birim: girisBirimi(g), miktar: 0, kurus: 0 };
    k.miktar = yuvarla(k.miktar + m.miktar);
    k.kurus += m.ozet.genelToplamKurus;
    harita.set(anahtar, k);
  }
  const sira = (a: string) => { const i = METRAJ_KALEMLERI.findIndex((k) => k.id === a); return i < 0 ? 99 : i; };
  const kalemler = [...harita.values()].sort((a, b) => sira(a.anahtar) - sira(b.anahtar));
  return { kalemler, malzemeKurus, iscilikKurus, fireKurus, toplamKurus: malzemeKurus + iscilikKurus, eksikFiyatSayisi };
}

// ---------------- CSV (Excel'de açılır) ----------------
const kucuk = (s: string) => s.toLocaleLowerCase("tr").trim();

export const SABLON_BASLIK = ["Kalem", "Yer / açıklama", "Miktar", "Birim"];

/** Excel'in Türkçe ayarında doğru açılması için ; ayraçlı ve BOM'lu CSV. */
export function csvOlustur(satirlar: (string | number)[][]) {
  const hucre = (v: string | number) => {
    const s = typeof v === "number" ? String(v).replace(".", ",") : v;
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + satirlar.map((r) => r.map(hucre).join(";")).join("\r\n");
}

export function sablonCsv() {
  return csvOlustur([
    SABLON_BASLIK,
    ["Betonarme betonu (C30)", "5. kat döşeme", 118.5, "m³"],
    ["Donatı (inşaat demiri)", "5. kat", 14.2, "ton"],
    ["Tuğla duvar (13,5'luk)", "3. kat iç duvarlar", 420, "m²"],
    ["İç sıva", "2. kat", 860, "m²"],
  ]);
}

/** Şablona uyan CSV'yi okur. Kalem adı listede yoksa serbest kalem olarak eklenir. */
export function csvOku(metin: string, yeniId: () => string): MetrajGirisi[] {
  const satirlar = metin.replace(/^﻿/, "").split(/\r?\n/).filter((s) => s.trim());
  const ayrac = (satirlar[0]?.match(/;/g)?.length ?? 0) >= (satirlar[0]?.match(/,/g)?.length ?? 0) ? ";" : ",";
  const sonuc: MetrajGirisi[] = [];
  for (const satir of satirlar) {
    const [ad = "", yer = "", miktar = "", birim = ""] = satir.split(ayrac).map((h) => h.replace(/^"|"$/g, "").trim());
    if (!ad || kucuk(ad) === "kalem" || sayiOku(miktar) === null) continue;
    const tanim = METRAJ_KALEMLERI.find((k) => k.id !== SERBEST_KALEM && (kucuk(k.ad) === kucuk(ad) || kucuk(k.id) === kucuk(ad)))
      ?? METRAJ_KALEMLERI.find((k) => k.id !== SERBEST_KALEM && kucuk(ad).includes(kucuk(k.ad.split(" (")[0])));
    sonuc.push({
      id: yeniId(), kalemId: tanim?.id ?? SERBEST_KALEM, yer, mod: "miktar", miktar, olculer: [], kaynak: "dosya",
      ...(tanim ? {} : { ozelAd: ad, ozelBirim: birim, ozelFiyat: "" }),
    });
  }
  return sonuc;
}

export function dosyaIndir(ad: string, icerik: string, tur = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([icerik], { type: tur }));
  const a = document.createElement("a");
  a.href = url;
  a.download = ad;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------- AI öneri (prototip) ----------------
export type YapiBilgisi = {
  yapiTipi: "konut" | "ticari" | "villa";
  tasiyici: "karkas" | "tunel";
  normalKat: number;
  bodrumKat: number;
  katAlani: number; // m², bir katın brüt alanı
  daireSayisi: number;
};

export type AiOnerisi = {
  id: string; kalemId: string; yer: string; oneri: number; gerekce: string; guven: "yuksek" | "orta" | "dusuk";
  /** Yalnızca serbest kalemde (katalogda olmayan iş) */
  ozelAd?: string; ozelBirim?: string;
};

/**
 * PROTOTİP: Gerçek AI bağlanana kadar, girilen yapı bilgilerinden kaba sektör
 * katsayılarıyla bir öneri listesi üretir. Bu sayılar yalnızca başlangıç önerisidir;
 * kullanıcı düzeltip onaylar. Tutar hesabı her zaman metrajOzeti ile yapılır.
 */
export function aiOneriUret(b: YapiBilgisi, dosyaVar: boolean): AiOnerisi[] {
  const tr = (n: number, k = 0) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: k }).format(n);
  const katlar = Math.max(0, b.normalKat) + Math.max(0, b.bodrumKat);
  const toplamAlan = b.katAlani * katlar;
  const ustAlan = b.katAlani * Math.max(0, b.normalKat);
  const tunel = b.tasiyici === "tunel";
  const g = (orta: AiOnerisi["guven"]): AiOnerisi["guven"] => (dosyaVar ? (orta === "dusuk" ? "orta" : "yuksek") : orta);

  const kaziDerinlik = b.bodrumKat * 3 + 1.5;
  const kazi = Math.round(b.katAlani * 1.15 * kaziDerinlik);
  const radye = Math.round(b.katAlani * 1.05 * 0.6);
  const ustBetonKatsayi = tunel ? 0.52 : b.yapiTipi === "villa" ? 0.42 : 0.36;
  const ustBeton = Math.round(toplamAlan * ustBetonKatsayi);
  const demirKatsayi = tunel ? 0.085 : 0.105;
  const demir = Math.round((radye + ustBeton) * demirKatsayi * 10) / 10;
  const kalip = Math.round(toplamAlan * (tunel ? 2.0 : 2.5) + b.katAlani * 0.4);
  const duvar = Math.round(ustAlan * (tunel ? 0.3 : b.yapiTipi === "ticari" ? 0.55 : 0.85));
  const siva = Math.round(duvar * 1.9 + (tunel ? ustAlan * 1.1 : 0));
  const boya = Math.round(siva + ustAlan * 0.85);
  const seramik = Math.round(b.yapiTipi === "ticari" ? ustAlan * 0.12 : Math.max(1, b.daireSayisi) * 32);

  return [
    { id: "ai-kazi", kalemId: "kazi", yer: "Temel", oneri: kazi, guven: g("orta"), gerekce: `Taban alanı ${tr(b.katAlani)} m² × 1,15 (şev payı) × ${tr(kaziDerinlik, 1)} m derinlik` },
    { id: "ai-radye", kalemId: "beton-c30", yer: "Radye temel", oneri: radye, guven: g("orta"), gerekce: `Taban alanı × 1,05 × 60 cm radye kalınlığı` },
    { id: "ai-ust", kalemId: "beton-c30", yer: "Kolon, perde, kiriş, döşeme", oneri: ustBeton, guven: g("orta"), gerekce: `${tr(toplamAlan)} m² toplam alan × ${tr(ustBetonKatsayi, 2)} m³/m² (${tunel ? "tünel kalıp" : "betonarme karkas"})` },
    { id: "ai-kalip", kalemId: "kalip", yer: "Tüm elemanlar", oneri: kalip, guven: g("dusuk"), gerekce: `Toplam alan × ${tunel ? "2,0" : "2,5"} m²/m² + temel yanakları` },
    { id: "ai-demir", kalemId: "demir", yer: "Temel + üst yapı", oneri: demir, guven: g("orta"), gerekce: `${tr(radye + ustBeton)} m³ beton × ${tr(demirKatsayi * 1000)} kg/m³` },
    { id: "ai-duvar", kalemId: "duvar", yer: "Normal katlar", oneri: duvar, guven: g("orta"), gerekce: `${tr(ustAlan)} m² kat alanı × ${tunel ? "0,30" : b.yapiTipi === "ticari" ? "0,55" : "0,85"} m²/m²` },
    { id: "ai-siva", kalemId: "siva", yer: "Normal katlar", oneri: siva, guven: g("orta"), gerekce: tunel ? "Duvar × 2 yüz (boşluklar düşülmüş) + perde yüzeyleri" : "Duvar × 2 yüz, boşluklar düşülmüş (× 1,9)" },
    { id: "ai-boya", kalemId: "boya", yer: "Normal katlar", oneri: boya, guven: g("orta"), gerekce: "Sıvalı yüzey + tavan alanı (kat alanı × 0,85)" },
    { id: "ai-seramik", kalemId: "seramik", yer: "Islak hacimler", oneri: seramik, guven: g("dusuk"), gerekce: b.yapiTipi === "ticari" ? "Kat alanının %12'si (WC, mutfak)" : `${tr(Math.max(1, b.daireSayisi))} daire × 32 m² (banyo, WC, mutfak tezgâh arası)` },
  ].filter((o) => o.oneri > 0) as AiOnerisi[];
}
