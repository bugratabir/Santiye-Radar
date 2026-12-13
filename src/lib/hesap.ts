/**
 * ŞantiyeRadar maliyet motoru.
 * KURAL: Parasal çarpımlar burada, saf JavaScript ile ve kuruş cinsinden tam sayı
 * olarak hesaplanır. Yapay zeka bu sayıları ASLA üretmez; yalnızca yorumlar.
 */

export type Kategori = "malzeme" | "iscilik";

export type BirimFiyat = {
  id: string;
  ad: string;
  kategori: Kategori;
  birim: string; // m³, ton, m², adet, torba, gün
  fiyat: number; // TL (KDV hariç)
  fireOrani: number; // yüzde, ör. 3 = %3
  guncelleme: string; // YYYY-MM-DD
};

export type MetrajSatiri = { id: string; tip: "metraj"; kalemId: string; miktar: number; not?: string };
export type IscilikSatiri = { id: string; tip: "iscilik"; isci: number; gun: number; yevmiyeKalemId: string; not?: string };
export type PlanSatiri = MetrajSatiri | IscilikSatiri;

export type SatirSonucu = {
  id: string;
  aciklama: string;
  miktarMetni: string;
  birimFiyat: number;
  fireOrani: number;
  netKurus: number;
  fireKurus: number;
  toplamKurus: number;
  kategori: Kategori;
  eksikFiyat: boolean;
};

const tlToKurus = (tl: number) => Math.round(tl * 100);

export function satirHesapla(satir: PlanSatiri, fiyatlar: BirimFiyat[]): SatirSonucu {
  if (satir.tip === "iscilik") {
    const k = fiyatlar.find((f) => f.id === satir.yevmiyeKalemId);
    const yevmiyeKurus = tlToKurus(k?.fiyat ?? 0);
    // işçi × gün × yevmiye
    const netKurus = Math.round(satir.isci) * Math.round(satir.gun) * yevmiyeKurus;
    return {
      id: satir.id,
      aciklama: k ? `${k.ad} (yevmiyeli)` : "Yevmiye tanımsız",
      miktarMetni: `${fmtSayi(satir.isci)} işçi × ${fmtSayi(satir.gun)} gün`,
      birimFiyat: k?.fiyat ?? 0,
      fireOrani: 0,
      netKurus,
      fireKurus: 0,
      toplamKurus: netKurus,
      kategori: "iscilik",
      eksikFiyat: !k,
    };
  }
  const k = fiyatlar.find((f) => f.id === satir.kalemId);
  const fiyatKurus = tlToKurus(k?.fiyat ?? 0);
  // metraj × birim fiyat (+ fire payı)
  const netKurus = Math.round(satir.miktar * fiyatKurus);
  const fireOrani = k?.fireOrani ?? 0;
  const fireKurus = Math.round((netKurus * fireOrani) / 100);
  return {
    id: satir.id,
    aciklama: k?.ad ?? "Fiyat kartında yok",
    miktarMetni: `${fmtSayi(satir.miktar)} ${k?.birim ?? ""}`.trim(),
    birimFiyat: k?.fiyat ?? 0,
    fireOrani,
    netKurus,
    fireKurus,
    toplamKurus: netKurus + fireKurus,
    kategori: k?.kategori ?? "malzeme",
    eksikFiyat: !k,
  };
}

export type PlanOzeti = {
  satirlar: SatirSonucu[];
  malzemeKurus: number;
  iscilikKurus: number;
  fireKurus: number;
  araToplamKurus: number;
  kdvKurus: number;
  genelToplamKurus: number;
};

export const KDV_ORANI = 20;

export function planHesapla(satirlar: PlanSatiri[], fiyatlar: BirimFiyat[], kdvDahil = false): PlanOzeti {
  const sonuc = satirlar.map((s) => satirHesapla(s, fiyatlar));
  const malzemeKurus = sonuc.filter((s) => s.kategori === "malzeme").reduce((a, s) => a + s.toplamKurus, 0);
  const iscilikKurus = sonuc.filter((s) => s.kategori === "iscilik").reduce((a, s) => a + s.toplamKurus, 0);
  const fireKurus = sonuc.reduce((a, s) => a + s.fireKurus, 0);
  const araToplamKurus = malzemeKurus + iscilikKurus;
  const kdvKurus = kdvDahil ? Math.round((araToplamKurus * KDV_ORANI) / 100) : 0;
  return { satirlar: sonuc, malzemeKurus, iscilikKurus, fireKurus, araToplamKurus, kdvKurus, genelToplamKurus: araToplamKurus + kdvKurus };
}

/** Günlük rapordaki işçilik tutarı: işçi × yevmiye */
export function gunlukIscilikKurus(isci: number, yevmiye: number) {
  return Math.round(isci) * tlToKurus(yevmiye);
}

// ---------- Para birimi ----------
/** Şantiyenin sözleşme bedeli / keşif tutarı bu para biriminde girilir. Harcamalar her zaman TL. */
export type ParaBirimi = "TRY" | "EUR" | "USD";
export const PARA_BIRIMLERI: Record<ParaBirimi, { ad: string; simge: string }> = {
  TRY: { ad: "Türk Lirası", simge: "₺" },
  EUR: { ad: "Euro", simge: "€" },
  USD: { ad: "Dolar", simge: "$" },
};

// ---------- Biçimlendirme ----------
const tlFmt = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const tlFmt2 = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sayiFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 });

export const fmtTL = (tl: number) => (Number.isInteger(tl) ? tlFmt.format(tl) : tlFmt2.format(tl));
export const fmtKurus = (kurus: number) => tlFmt.format(kurus / 100);
export const fmtKurusTam = (kurus: number) => tlFmt2.format(kurus / 100);
export const fmtSayi = (n: number) => sayiFmt.format(n);

/** Tutarı seçilen para biriminde yazar: fmtPara(12400, "EUR") → "€12.400" */
export function fmtPara(tutar: number, para: ParaBirimi = "TRY") {
  if (para === "TRY") return fmtTL(tutar);
  const kesirli = !Number.isInteger(tutar);
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency: para, minimumFractionDigits: kesirli ? 2 : 0, maximumFractionDigits: kesirli ? 2 : 0 }).format(tutar);
}

/** 12.430.000 → "₺12,4 Mn" (para birimi verilirse "€12,4 Mn") */
export function fmtMilyon(tutar: number, para: ParaBirimi = "TRY") {
  const simge = PARA_BIRIMLERI[para].simge;
  if (Math.abs(tutar) >= 1_000_000) return `${simge}${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 }).format(tutar / 1_000_000)}\u00a0Mn`;
  if (Math.abs(tutar) >= 1_000) return `${simge}${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(tutar / 1_000)}\u00a0B`;
  return fmtPara(tutar, para);
}
