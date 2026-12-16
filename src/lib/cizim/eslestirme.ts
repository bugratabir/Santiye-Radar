/**
 * Çizim katmanlarını metraj kalemleriyle eşleştirme ve MİKTAR HESABI (saf JS).
 *
 * Akış: sunucu çizimi okur → CizimOzeti (çizim biriminde ölçüler) → kullanıcı birimi
 * onaylar → her katman bir kaleme eşlenir (kural, AI önerisi veya elle) → miktar
 * burada çarpılarak hesaplanır: taban ölçü × (çift çizgi ise ½) × yükseklik/kalınlık × kat tekrarı.
 * AI yalnızca eşleştirmeyi ÖNERİR; sayıları her zaman bu dosya hesaplar.
 */
import { METRAJ_KALEMLERI, SERBEST_KALEM, kalemBul, type MetrajGirisi, type OlcuSatiri } from "@/lib/metraj";
import type { BetonarmeMetraji } from "./betonarme-metraj";
import type { CizimOzeti, KatmanOzeti } from "./tipler";

// ---------------- Birim ----------------
export type BirimKodu = "mm" | "cm" | "m" | "inc" | "ft";
export const BIRIMLER: { kod: BirimKodu; ad: string; metre: number }[] = [
  { kod: "mm", ad: "Milimetre (mm)", metre: 0.001 },
  { kod: "cm", ad: "Santimetre (cm)", metre: 0.01 },
  { kod: "m", ad: "Metre (m)", metre: 1 },
  { kod: "inc", ad: "İnç", metre: 0.0254 },
  { kod: "ft", ad: "Fit (ft)", metre: 0.3048 },
];
export const birimMetre = (k: BirimKodu) => BIRIMLER.find((b) => b.kod === k)?.metre ?? 1;

const INSUNITS: Record<number, BirimKodu> = { 1: "inc", 2: "ft", 4: "mm", 5: "cm", 6: "m" };

/**
 * Birim tahmini. Dosyadaki birim (INSUNITS) çizimin boyutuyla uyuşuyorsa onu,
 * uyuşmuyorsa boyuta bakarak en olası birimi seçer. Kullanıcı her zaman değiştirebilir.
 */
export function birimTahmini(o: CizimOzeti): { kod: BirimKodu; dosyadaki: BirimKodu | null; neden: string } {
  const dosyadaki = INSUNITS[o.insunits] ?? null;
  const boy = o.kapsam ? Math.max(o.kapsam.genislik, o.kapsam.yukseklik) : 0;
  const makul = (k: BirimKodu) => boy === 0 || (boy * birimMetre(k) >= 2 && boy * birimMetre(k) <= 3000);
  if (dosyadaki && makul(dosyadaki)) return { kod: dosyadaki, dosyadaki, neden: "Çizim dosyasındaki birim ayarından alındı." };
  // Birim yazmıyorsa: Türkiye'de mimari ve statik projeler çoğunlukla santimetre çizilir.
  // Çok paftalı çizimlerde toplam genişlik yanıltıcı olduğundan yalnızca uç durumlarda başka birim seçilir.
  const kod: BirimKodu = boy > 0 && boy < 300 ? "m" : boy > 400_000 ? "mm" : "cm";
  return {
    kod,
    dosyadaki,
    neden: dosyadaki
      ? `Dosyada birim "${dosyadaki}" yazıyor ama çizimin boyutuyla uyuşmuyor; boyuta bakarak "${kod}" seçildi. Lütfen kontrol edin.`
      : `Dosyada birim yazmıyor; çizimin boyutuna bakarak "${kod}" tahmin edildi. Lütfen kontrol edin.`,
  };
}

// ---------------- Eşleştirme ----------------
export type OlcuTuru = "alan" | "uzunluk" | "cevre" | "tarama" | "adet";
export const OLCU_TURLERI: { kod: OlcuTuru; ad: string; birim: string }[] = [
  { kod: "alan", ad: "Kapalı şekil alanı", birim: "m²" },
  { kod: "uzunluk", ad: "Çizgi uzunluğu", birim: "m" },
  { kod: "cevre", ad: "Kapalı şekil çevresi", birim: "m" },
  { kod: "tarama", ad: "Tarama alanı", birim: "m²" },
  { kod: "adet", ad: "Adet (blok / şekil)", birim: "adet" },
];

export type Eslesme = {
  katman: string;
  /** "" = bu katman metraja girmez */
  kalemId: string;
  olcu: OlcuTuru;
  /** Yükseklik veya kalınlık (m). Boş = 1 */
  carpan: string;
  /** Duvar gibi iki çizgiyle çizilen elemanlarda uzunluk ikiye bölünür */
  ciftCizgi: boolean;
  yer: string;
  ozelAd?: string;
  ozelBirim?: string;
  kaynak: "kural" | "ai" | "kullanici";
  gerekce?: string;
  guven?: "yuksek" | "orta" | "dusuk";
};

export type CizimAyari = { birim: BirimKodu; katYuksekligi: string; katTekrari: string };

const sayi = (v: string, varsayilan: number) => {
  const t = v.trim();
  if (!t) return varsayilan;
  const n = Number(t.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : varsayilan;
};
export const katTekrariSayisi = (a: CizimAyari) => Math.max(1, Math.round(sayi(a.katTekrari, 1)));

/** Sayıyı ölçü satırına yazılacak Türkçe metne çevirir ("0,3", "412,555"). Binlik ayıracı yok. */
export const sayiMetni = (n: number, ondalik = 4) => String(Math.round(n * 10 ** ondalik) / 10 ** ondalik).replace(".", ",");

/** Katmanın seçilen ölçüsü, metre cinsinden (alan m², uzunluk m, adet). */
export function tabanDeger(k: KatmanOzeti, olcu: OlcuTuru, m: number): number {
  switch (olcu) {
    case "alan": return k.kapaliAlan * m * m;
    case "uzunluk": return k.uzunluk * m;
    case "cevre": return k.kapaliCevre * m;
    case "tarama": return k.taramaAlan * m * m;
    case "adet": {
      const blok = k.bloklar.reduce((t, b) => t + b.adet, 0);
      return blok > 0 ? blok : k.kapaliAdet;
    }
  }
}

export const olcuBirimi = (o: OlcuTuru) => OLCU_TURLERI.find((x) => x.kod === o)?.birim ?? "";

/** Kalem birimine göre çarpan alanının etiketi. */
export function carpanEtiketi(e: Eslesme): string | null {
  const birim = e.kalemId === SERBEST_KALEM ? e.ozelBirim ?? "" : kalemBul(e.kalemId)?.birim ?? "";
  const taban = olcuBirimi(e.olcu);
  if (birim === "m³" && (taban === "m²")) return "Yükseklik / kalınlık (m)";
  if (birim === "m³" && taban === "m") return "Kesit alanı (m²)";
  if (birim === "m²" && taban === "m") return "Yükseklik (m)";
  if (birim === taban) return null;
  return "Çarpan";
}

const normal = (s: string) =>
  s.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u");

type Kural = { desen: RegExp; kalemId: string; olcu: (k: KatmanOzeti) => OlcuTuru; carpan: (a: CizimAyari) => string; cift?: boolean; yer: string };

const alanVeyaTarama = (k: KatmanOzeti): OlcuTuru => (k.kapaliAlan > 0 ? "alan" : k.taramaAlan > 0 ? "tarama" : "alan");
const KURALLAR: Kural[] = [
  { desen: /yazi|text|olcu|dim|aks|axis|mobilya|furn|defpoint|cerceve|pafta|antet|title|kot|hatch|tarama|ankastre|vitrifiye|esya|agac|peyzaj|grid/, kalemId: "", olcu: () => "alan", carpan: () => "", yer: "" },
  { desen: /perde|shear/, kalemId: "beton-c30", olcu: alanVeyaTarama, carpan: (a) => a.katYuksekligi, yer: "Perdeler" },
  { desen: /kolon|column|colm|(^|[^a-z])col([^a-z]|$)/, kalemId: "beton-c30", olcu: alanVeyaTarama, carpan: (a) => a.katYuksekligi, yer: "Kolonlar" },
  { desen: /kiris|beam/, kalemId: "beton-c30", olcu: alanVeyaTarama, carpan: () => "0,50", yer: "Kirişler" },
  { desen: /radye|temel|found|footing/, kalemId: "beton-c30", olcu: alanVeyaTarama, carpan: () => "0,60", yer: "Temel" },
  { desen: /doseme|dosem|slab|plak/, kalemId: "beton-c30", olcu: alanVeyaTarama, carpan: () => "0,12", yer: "Döşeme" },
  { desen: /gazbeton|ytong/, kalemId: "gazbeton", olcu: (k) => (k.uzunluk > 0 ? "uzunluk" : "cevre"), carpan: (a) => a.katYuksekligi, cift: true, yer: "Gazbeton duvarlar" },
  { desen: /duvar|wall|tugla|bims|briket/, kalemId: "duvar", olcu: (k) => (k.uzunluk > 0 ? "uzunluk" : "cevre"), carpan: (a) => a.katYuksekligi, cift: true, yer: "Duvarlar" },
  { desen: /seramik|fayans|tile|islak/, kalemId: "seramik", olcu: alanVeyaTarama, carpan: () => "", yer: "Islak hacimler" },
  { desen: /siva|plaster/, kalemId: "siva", olcu: alanVeyaTarama, carpan: () => "", yer: "Sıva" },
];

/** Katman adından kural tabanlı ilk eşleştirme (AI olmadan da çalışır). */
export function kuralEslesmesi(k: KatmanOzeti, a: CizimAyari): Eslesme {
  const ad = normal(k.ad);
  const bos: Eslesme = { katman: k.ad, kalemId: "", olcu: k.kapaliAlan > 0 ? "alan" : k.uzunluk > 0 ? "uzunluk" : "adet", carpan: "", ciftCizgi: false, yer: "", kaynak: "kural" };
  if (k.gizli) return bos;
  const kural = KURALLAR.find((r) => r.desen.test(ad));
  if (!kural || !kural.kalemId) return bos;
  return {
    katman: k.ad, kalemId: kural.kalemId, olcu: kural.olcu(k), carpan: kural.carpan(a), ciftCizgi: !!kural.cift, yer: kural.yer,
    kaynak: "kural", guven: "orta", gerekce: "Katman adından tahmin edildi.",
  };
}

// ---------------- Metraj girişi üretme ----------------
let sayac = 0;
const yeniId = () => `c${Date.now().toString(36)}${(sayac++).toString(36)}`;

/**
 * Bir eşleşmeyi metraj listesine eklenecek, ÖLÇÜ SATIRLI bir girişe çevirir.
 * Kapalı şekillerin hepsi dik dörtgense (ör. kolonlar) her ölçü grubu ayrı satır olur:
 * "0,30 × 0,60 m — 18 adet × 2,90 m". Böylece kullanıcı ölçüleri tek tek görür ve düzeltebilir.
 */
export function eslesmeGirisi(e: Eslesme, k: KatmanOzeti, a: CizimAyari): MetrajGirisi | null {
  if (!e.kalemId) return null;
  const m = birimMetre(a.birim);
  const kat = katTekrariSayisi(a);
  const carpan = e.carpan.trim();
  const olculer: OlcuSatiri[] = [];
  const dikToplam = k.dikdortgenler.reduce((t, d) => t + d.adet, 0);

  if (e.olcu === "alan" && dikToplam > 0 && dikToplam === k.kapaliAdet && k.dikdortgenler.length <= 15) {
    for (const d of k.dikdortgenler) {
      olculer.push({
        id: yeniId(), aciklama: `${sayiMetni(d.a * m, 2)} × ${sayiMetni(d.b * m, 2)} m`,
        adet: String(d.adet * kat), en: sayiMetni(d.a * m), boy: sayiMetni(d.b * m), yukseklik: carpan,
      });
    }
  } else {
    const taban = tabanDeger(k, e.olcu, m) * (e.ciftCizgi ? 0.5 : 1);
    if (taban <= 0) return null;
    const olcuAdi = OLCU_TURLERI.find((o) => o.kod === e.olcu)?.ad.toLocaleLowerCase("tr") ?? "";
    olculer.push({
      id: yeniId(), aciklama: `${k.ad} katmanı: ${olcuAdi}${e.ciftCizgi ? " ÷ 2 (çift çizgi)" : ""}`,
      adet: String(kat), en: sayiMetni(taban), boy: "", yukseklik: carpan,
    });
  }
  const serbest = e.kalemId === SERBEST_KALEM;
  return {
    id: yeniId(),
    kalemId: e.kalemId,
    yer: [e.yer, `çizim: ${k.ad}`].filter(Boolean).join(" · "),
    mod: "olcu",
    miktar: "",
    olculer,
    kaynak: "dosya",
    ...(serbest ? { ozelAd: e.ozelAd || k.ad, ozelBirim: e.ozelBirim || olcuBirimi(e.olcu), ozelFiyat: "" } : {}),
  };
}

// ---------------- AI'ya gidecek özet ----------------
const y = (n: number, k = 2) => Math.round(n * 10 ** k) / 10 ** k;

/**
 * AI'ya gönderilecek SADE özet: metre cinsinden, en çok 120 katman, her katmanda
 * birkaç örnek. Çizim dosyası değil, bu birkaç KB'lık liste gider.
 */
export function aiOzeti(o: CizimOzeti, a: CizimAyari) {
  const m = birimMetre(a.birim);
  const katmanlar = [...o.katmanlar]
    .sort((x, z) => z.varlik - x.varlik)
    .slice(0, 120)
    .map((k) => ({
      ad: k.ad,
      ...(k.gizli ? { gizli: true } : {}),
      nesne: k.varlik,
      ...(k.uzunluk ? { cizgiUzunluguM: y(k.uzunluk * m) } : {}),
      ...(k.kapaliAdet ? { kapaliSekil: k.kapaliAdet, kapaliAlanM2: y(k.kapaliAlan * m * m), kapaliCevreM: y(k.kapaliCevre * m) } : {}),
      ...(k.dikdortgenler.length ? { dikdortgenler: k.dikdortgenler.slice(0, 8).map((d) => `${y(d.a * m * 100, 1)}x${y(d.b * m * 100, 1)} cm: ${d.adet}`) } : {}),
      ...(k.daireler.length ? { daireler: k.daireler.slice(0, 5).map((d) => `Ø${y(d.cap * m * 100, 1)} cm: ${d.adet}`) } : {}),
      ...(k.taramaAlan ? { taramaAlaniM2: y(k.taramaAlan * m * m) } : {}),
      ...(k.bloklar.length ? { bloklar: k.bloklar.slice(0, 8).map((b) => `${b.ad}: ${b.adet}`) } : {}),
      ...(k.yazilar.length ? { yazilar: k.yazilar.slice(0, 10) } : {}),
    }));
  return {
    dosya: o.dosyaAdi,
    birim: a.birim,
    cizimBoyutuM: o.kapsam ? `${y(o.kapsam.genislik * m, 1)} x ${y(o.kapsam.yukseklik * m, 1)}` : "bilinmiyor",
    katYuksekligiM: a.katYuksekligi,
    katTekrari: katTekrariSayisi(a),
    katmanSayisi: o.katmanlar.length,
    katmanlar,
  };
}

export const KATALOG_KALEMLERI = METRAJ_KALEMLERI;

// ---------------- Proje metrajı (çoklu çizim, AI) ----------------
export type CizimTuru = "mimari" | "statik" | "geoteknik" | "diger";
export function cizimTuruTahmini(ad: string): CizimTuru {
  const n = normal(ad);
  if (/statik|betonarme|kalip|struct/.test(n)) return "statik";
  if (/geotek|iksa|zemin etud|ankraj|kazik/.test(n)) return "geoteknik";
  if (/mimari|mimar|arch|vaziyet|kat plan/.test(n)) return "mimari";
  return "diger";
}

/**
 * Çizimin türü önce İÇERİKTEN bulunur (kodla ölçülen kalıp planları → statik, geoteknik paftası
 * işaretleri → geoteknik, oda damgaları → mimari); içerik bir şey söylemezse dosya adından.
 * Dosya adı "1513-9 KUYU.dwg" gibi olduğunda da doğru çizim doğru AI adımına gider.
 */
export function cizimTuruBul(ozet: CizimOzeti): CizimTuru {
  if (ozet.betonarme?.kalemler.length) return "statik";
  if (ozet.tabloMetraji?.geoteknik) return "geoteknik";
  if (ozet.mahal?.mahaller.length) return "mimari";
  return cizimTuruTahmini(ozet.dosyaAdi);
}

/**
 * Proje metrajı için AI'ya gidecek paket: her çizimin katman özeti ve seçilmiş yazıları,
 * metre cinsinden konumlarıyla ("x;y;katman;metin"). Çizim dosyası gönderilmez.
 */
export function projeAiPaketi(cizimler: { ozet: CizimOzeti; ayar: CizimAyari }[]) {
  return cizimler.map(({ ozet, ayar }) => {
    const m = birimMetre(ayar.birim);
    const temel = aiOzeti(ozet, ayar);
    // Annotasyon olmayan katmanlardaki dik dörtgenler (kolon/perde kesitleri) konumlarıyla
    const sekiller = (ozet.sekiller ?? [])
      .filter((x) => !/yazi|text|olcu|dim|aks|axis|pafta|antet|frame|cerceve|tablo|table|tefri|mobilya|tarama|hatch/.test(normal(x.k)))
      .filter((x) => x.a * m >= 0.08 && x.b * m <= 15)
      .slice(0, 1500)
      .map((x) => `${y(x.x * m, 1)};${y(x.y * m, 1)};${x.k};${y(x.a * m * 100, 1)}x${y(x.b * m * 100, 1)}`)
      .join("\n");
    const yazilar = [...ozet.metinler]
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .map((x) => `${y(x.x * m, 1)};${y(x.y * m, 1)};${x.k};${x.t.replace(/[\n;]/g, " ")}`)
      .join("\n");
    return {
      dosya: ozet.dosyaAdi,
      tur: cizimTuruBul(ozet),
      birim: ayar.birim,
      boyutM: temel.cizimBoyutuM,
      katmanlar: temel.katmanlar.slice(0, 70),
      yazilar,
      sekiller,
    };
  });
}

export type AiKalemSatiri = { aciklama: string; adet: number; en: number; boy: number; yukseklik: number };
export type AiProjeKalemi = {
  kalemId: string; ozelAd?: string; birim?: string; yer: string; kaynak: string;
  satirlar: AiKalemSatiri[]; gerekce: string; guven: "yuksek" | "orta" | "dusuk";
  /** Kat sırası (temelden yukarı); yoksa yer adından bulunur */
  katSira?: number;
  /** true: miktar çizimden KODLA ölçüldü (AI üretmedi) */
  olculdu?: boolean;
};

/** AI'nın ölçü satırlarını metraj girişine çevirir. Çarpım lib/metraj.ts'te yapılır (0 = boş). */
export function projeKalemiGirisi(k: AiProjeKalemi, id: string): MetrajGirisi {
  // 0 = boş çarpan; negatif adet "minha" satırıdır (kalıptan düşülen temas yüzeyleri)
  const deger = (n: number) => (n !== 0 && Number.isFinite(n) ? sayiMetni(n) : "");
  return {
    id,
    kalemId: k.kalemId,
    yer: k.yer,
    mod: "olcu",
    miktar: "",
    kaynak: k.olculdu ? "dosya" : "ai",
    olculer: k.satirlar.map((s, i) => ({
      id: `${id}-${i}`, aciklama: s.aciklama, adet: deger(s.adet), en: deger(s.en), boy: deger(s.boy), yukseklik: deger(s.yukseklik),
    })),
    ...(k.kalemId === SERBEST_KALEM ? { ozelAd: k.ozelAd || "Adsız kalem", ozelBirim: k.birim || "birim", ozelFiyat: "" } : {}),
  };
}

/**
 * Kodla ölçülmüş betonarmenin AI'ya giden özeti ("Betonarme kontrolü" adımı). AI bu sayıları
 * değiştirmez; yalnızca çizimdeki yazılarla karşılaştırıp kontrol notu yazar.
 */
export function betonarmeOzetMetni(b: BetonarmeMetraji): string {
  const s = (n: number | null | undefined, k = 2) => (n === null || n === undefined ? "?" : String(Math.round(n * 10 ** k) / 10 ** k).replace(".", ","));
  const satir: string[] = [`Beton sınıfı: ${b.betonSinifi}. Birim: ${b.birimKaynagi}.`, "Katlar (temelden yukarı):"];
  for (const k of b.katlar) {
    const h = b.ham.katlar.find((x) => x.ad === k.ad);
    satir.push(`- ${k.ad}: ${s(k.altKot)} → ${s(k.ustKot)} (H ${s(k.yukseklik)} m), döşeme ${k.dosemeKalinligi ?? "?"} cm, plan "${k.plan}"` +
      (h ? `; kolon ${h.kolonSayisi}, perde ${h.perdeSayisi}, kiriş ${h.kirisSayisi}, döşeme brüt ${s(h.dosemeAlani)} m², boşluklar ${h.bosluklar.map((x) => s(x)).join(" / ") || "yok"}` : ""));
  }
  const r = b.ham.radye;
  if (r) satir.push(`Radye: ${s(r.alan)} m² × ${r.kalinlik ?? "?"} cm (${r.kaynak}).`);
  if (b.ham.grobeton.length) satir.push(`Radye altı katmanlar: ${b.ham.grobeton.map((k) => `${s(k.ust)}/${s(k.alt)}`).join(", ")}.`);
  satir.push(`Özet: ${b.ozet}`);
  if (b.uyarilar.length) satir.push("Kodun uyarıları:", ...b.uyarilar.map((u) => `- ${u}`));
  return satir.join("\n");
}
