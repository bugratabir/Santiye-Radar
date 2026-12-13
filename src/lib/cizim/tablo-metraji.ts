/**
 * ÇİZİMDEKİ METRAJ TABLOLARI (saf TypeScript, yapay zeka yok).
 *
 * Geoteknik (ve bazen statik) paftalarda proje müellifi kendi metraj özetini yazar:
 *   METRAJ ÖZETİ
 *   AÇIKLAMA        MİKTAR   BİRİM
 *   Demir Miktarı   6335,94  kg
 *   Beton Miktarı   113,26   m3
 *   Kalıp Miktarı   337,28   m2
 * Bu tablo, kuyu temel / fore kazık / iksa gibi elemanlar için en güvenilir kaynaktır (müellifin kendi
 * hesabı). Kod tabloyu satır satır okur, sayıları olduğu gibi alır; AI bu kalemleri yeniden yazmaz.
 *
 * Kuyu perde çoğu projede en alt bodrumun çevre perdesi yerine geçer ("kuyu temel perde boyu 2. bodrum
 * kat yüksekliğinde"). Kuyu perdenin üst kotu statikteki en alt katın döşeme altına eşitse, statikten
 * ölçülen o katın çevre perdeleri ikinci kez sayılmasın diye ayrı bir minha satırıyla düşülür.
 */
import type { Geometri, Yazi } from "./geometri";
import type { AiKalemSatiri, AiProjeKalemi } from "./eslestirme";
import type { BetonarmeMetraji } from "./betonarme-metraj";
import type { MahalMetraji } from "./mahal";

export type TabloSatiri = { aciklama: string; miktar: number; birim: string };
export type MetrajTablosu = { baslik: string; satirlar: TabloSatiri[] };

export type TabloMetraji = {
  /** Çizimin türü yazılardan: geoteknik paftalarda kuyu/iksa kalemleri üretilir */
  geoteknik: boolean;
  tablolar: MetrajTablosu[];
  /** Tablolardan üretilen, kodla okunmuş kalemler */
  kalemler: AiProjeKalemi[];
  /** Kuyu perdenin üst kotu ("PERDE ÜST KOTU -1.92"), bulunduysa */
  perdeUstKotu: number | null;
  uyarilar: string[];
};

const BASLIK = /METRAJ\s*(ÖZET|OZET|L[İI]STE|CETVEL|TABLO|ÇİZELGE|CIZELGE)/i;
const BIRIM = /^(m3|m³|m2|m²|kg|ton|t|m|mt|adet|ad\.?)$/i;

/** "6335,94", "6.335,94", "1,016.5", "113.26" → sayı */
export function sayiOku(t: string): number | null {
  const s = t.trim();
  if (!/^[-+]?\d[\d.,]*$/.test(s)) return null;
  let n: string;
  const v = s.lastIndexOf(","), p = s.lastIndexOf(".");
  if (v >= 0 && p >= 0) n = v > p ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (v >= 0) n = /,\d{3}$/.test(s) && (s.match(/,/g)?.length ?? 0) > 1 ? s.replace(/,/g, "") : s.replace(",", ".");
  else n = (s.match(/\./g)?.length ?? 0) > 1 ? s.replace(/\./g, "") : s;
  const x = Number(n);
  return Number.isFinite(x) ? x : null;
}

const birimNormal = (b: string) => {
  const s = b.toLowerCase().replace("³", "3").replace("²", "2");
  return s === "mt" ? "m" : s.startsWith("ad") ? "adet" : s === "t" ? "ton" : s;
};

/** Başlığın altındaki satırları okur: her satırda bir açıklama, bir sayı ve bir birim. */
export function metrajTablolariniBul(g: Geometri): MetrajTablosu[] {
  const sonuc: MetrajTablosu[] = [];
  for (const b of g.yazilar.filter((y) => BASLIK.test(y.t) && y.t.length < 60)) {
    const h = b.boy || 1;
    const aday = g.yazilar.filter((y) => y !== b && y.mx >= b.x - 10 * h && y.mx <= b.x + b.en + 40 * h && y.my < b.my - 0.4 * h && y.my > b.my - 60 * h);
    // Satırlara ayır (yukarıdan aşağı)
    const satirlar: { y: number; yazilar: Yazi[] }[] = [];
    for (const y of aday.sort((p, q) => q.my - p.my)) {
      const s = satirlar.find((r) => Math.abs(r.y - y.my) < 0.6 * h);
      if (s) s.yazilar.push(y); else satirlar.push({ y: y.my, yazilar: [y] });
    }
    const okunan: TabloSatiri[] = [];
    let bos = 0, onceki = b.my;
    for (const r of satirlar) {
      if (onceki - r.y > 6 * h) break; // tablo bitti
      onceki = r.y;
      const sirali = r.yazilar.sort((p, q) => p.mx - q.mx);
      const etiket = sirali.find((y) => /[A-Za-zÇĞİÖŞÜçğıöşü]{3,}/.test(y.t) && !BIRIM.test(y.t.trim()));
      const sayi = sirali.filter((y) => etiket && y.mx > etiket.mx).map((y) => sayiOku(y.t)).find((x) => x !== null);
      const birim = sirali.find((y) => etiket && y.mx > etiket.mx && BIRIM.test(y.t.trim()));
      if (etiket && sayi != null && birim) { okunan.push({ aciklama: etiket.t.trim(), miktar: sayi, birim: birimNormal(birim.t.trim()) }); bos = 0; }
      else if (++bos > 4 && okunan.length) break;
    }
    if (okunan.length) sonuc.push({ baslik: b.t.trim(), satirlar: okunan });
  }
  return sonuc;
}

/** "PERDE ÜST KOTU" yazısının yanındaki kot ("-1.92 (+8.18)" → -1.92) */
function perdeUstKotuBul(g: Geometri): number | null {
  const bulunan: number[] = [];
  for (const l of g.yazilar.filter((y) => /PERDE\s+ÜST\s+KOTU|PERDE\s+UST\s+KOTU/i.test(y.t))) {
    const h = l.boy || 1;
    const yakin = g.yazilar
      .filter((y) => y !== l && Math.hypot(y.mx - l.mx, y.my - l.my) < 10 * h)
      .map((y) => ({ y, m: /^\s*([+\-±]?\s?\d{1,2}[.,]\d{2})\b/.exec(y.t) }))
      .filter((x) => x.m)
      .sort((p, q) => Math.hypot(p.y.mx - l.mx, p.y.my - l.my) - Math.hypot(q.y.mx - l.mx, q.y.my - l.my));
    if (yakin.length) bulunan.push(Number(yakin[0].m![1].replace(/\s|±/g, "").replace(",", ".")));
  }
  if (!bulunan.length) return null;
  // En sık görülen değer (görünüşlerin çoğunda aynı)
  const say = new Map<number, number>();
  for (const v of bulunan) say.set(v, (say.get(v) ?? 0) + 1);
  return [...say.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

// Geoteknik pafta işaretleri; statik notlarındaki tek bir "geoteknik rapor" atfı yetmesin diye en az iki farklı işaret aranır
const GEOTEKNIK_ISARETLERI = [/GEOTEKN[İI]K\s+PROJE/i, /[İI]KSA\s+(PLANI|KES[İI]T|G[ÖO]R[ÜU]N)/i, /KUYU\s+(TEMEL|PERDE)/i, /FORE\s+KAZIK/i, /ANKRAJ\s+(PLANI|DETAY|KES[İI]T)/i, /KAZI\s+SINIRI/i];
const geoteknikMi = (g: Geometri) => GEOTEKNIK_ISARETLERI.filter((re) => g.yazilar.some((y) => re.test(y.t))).length >= 2;

export function tabloMetrajiCikar(g: Geometri): TabloMetraji | null {
  const tablolar = metrajTablolariniBul(g);
  const geoteknik = geoteknikMi(g);
  if (!tablolar.length && !geoteknik) return null;
  const uyarilar: string[] = [];
  const kalemler: AiProjeKalemi[] = [];
  const metin = g.yazilar.map((y) => y.t).join(" ").toLocaleUpperCase("tr");
  const eleman = /KUYU\s+(TEMEL|PERDE)/.test(metin) ? "Kuyu temel / kuyu perde" : /FORE\s+KAZIK/.test(metin) ? "Fore kazık" : "İksa";
  if (geoteknik) {
    for (const t of tablolar) {
      const kaynak = `Geoteknik çizim: ${t.baslik} (müellifin metraj tablosu)`;
      const ekle = (kalemId: string, s: TabloSatiri, satir: AiKalemSatiri, gerekce: string) =>
        // Yer adı elemanı söyler ("Kuyu temel / kuyu perde"); sıralamada temel seviyesindedir
        kalemler.push({ kalemId, yer: eleman, katSira: -1000, olculdu: true, kaynak, satirlar: [satir], gerekce, guven: "yuksek" });
      for (const s of t.satirlar) {
        const a = s.aciklama.toLocaleUpperCase("tr");
        if (/ORAN/.test(a)) continue; // "Demir/Beton Oranı kg/m3"
        if (/BETON/.test(a) && s.birim === "m3") {
          ekle("kuyu-temel", s, { aciklama: `${eleman} betonu — ${s.aciklama}`, adet: 1, en: s.miktar, boy: 0, yukseklik: 0 }, `Geoteknik projedeki "${t.baslik}" tablosundan olduğu gibi alındı (${s.aciklama}: ${s.miktar} m³).`);
        } else if (/(DEM[İI]R|DONATI|ÇEL[İI]K)/.test(a) && (s.birim === "kg" || s.birim === "ton")) {
          const ton = s.birim === "kg" ? s.miktar / 1000 : s.miktar;
          ekle("demir", s, { aciklama: `${eleman} donatısı — ${s.aciklama} (${s.miktar} ${s.birim})`, adet: 1, en: Math.round(ton * 1e4) / 1e4, boy: 0, yukseklik: 0 }, `Geoteknik projedeki "${t.baslik}" tablosundan alındı; kg → ton.`);
        } else if (/KALIP/.test(a) && s.birim === "m2") {
          ekle("kalip", s, { aciklama: `${eleman} kalıbı — ${s.aciklama}`, adet: 1, en: s.miktar, boy: 0, yukseklik: 0 }, `Geoteknik projedeki "${t.baslik}" tablosundan alındı.`);
        }
      }
    }
    if (!kalemler.length) uyarilar.push("Geoteknik çizimde müellifin metraj özeti tablosu bulunamadı; kuyu temel ve iksa kalemleri çizimden AI ile çıkarılacak.");
  }
  return { geoteknik, tablolar, kalemler, perdeUstKotu: geoteknik ? perdeUstKotuBul(g) : null, uyarilar };
}

/**
 * Geoteknikteki kuyu perde, statikte en alt katın çevre perdeleri olarak da çiziliyorsa (kuyu perde
 * üst kotu = en alt katın döşeme altı) o perdeler statik kalemlerinden minha satırıyla düşülür.
 * Döner: statik kalemlerine eklenecek minha satırları ve açıklama.
 */
export function kuyuPerdeCakismasi(b: BetonarmeMetraji, geo: TabloMetraji): { kalemler: AiProjeKalemi[]; uyari: string } | null {
  if (!geo.kalemler.some((k) => k.kalemId === "kuyu-temel")) return null;
  const enAlt = b.katlar.filter((k) => k.ustKot !== null).sort((x, y) => (x.ustKot ?? 0) - (y.ustKot ?? 0))[0];
  const ham = enAlt && b.ham.katlar.find((k) => k.ad === enAlt.ad);
  if (!enAlt || !ham || !ham.cevrePerdeleri?.adlar.length || !ham.dosemeKalinligi || ham.yukseklik === null) return null;
  const dosemeAlti = (enAlt.ustKot ?? 0) - ham.dosemeKalinligi / 100;
  const { adlar, alan, acikCevre } = ham.cevrePerdeleri;
  if (geo.perdeUstKotu === null || Math.abs(geo.perdeUstKotu - dosemeAlti) > 0.03) {
    return {
      kalemler: [],
      uyari: `Geoteknik projedeki kuyu perde, ${enAlt.ad} çevre perdeleriyle (${adlar.slice(0, 6).join(", ")}${adlar.length > 6 ? " …" : ""}) aynı eleman olabilir; kotlar eşleşmediği için düşülmedi. İkisi aynıysa statikten gelen bu perdeleri silin.`,
    };
  }
  const net = Math.round((ham.yukseklik - ham.dosemeKalinligi / 100) * 1000) / 1000;
  const liste = `${adlar.slice(0, 8).join(", ")}${adlar.length > 8 ? " …" : ""}`;
  const ortak = { yer: enAlt.ad, katSira: b.kalemler.find((k) => k.yer === enAlt.ad)?.katSira, olculdu: true, guven: "yuksek" as const, kaynak: "Geoteknik + statik çizim karşılaştırması" };
  const gerekce = `Kuyu perde üst kotu (${geo.perdeUstKotu.toFixed(2)}) ${enAlt.ad} döşeme altına eşit: bu katın çevre perdeleri geoteknikteki kuyu perdedir ve orada sayıldı.`;
  return {
    kalemler: [
      { ...ortak, kalemId: b.kalemler.find((k) => k.yer === enAlt.ad && k.kalemId.startsWith("beton"))?.kalemId ?? "beton-c30", satirlar: [{ aciklama: `Minha: kuyu perdeye dahil çevre perdeleri (${liste})`, adet: -1, en: Math.round(alan * 1e4) / 1e4, boy: 0, yukseklik: net }], gerekce },
      { ...ortak, kalemId: "kalip", satirlar: [{ aciklama: `Minha: kuyu perdeye dahil çevre perdelerinin kalıbı (${liste})`, adet: -1, en: Math.round(acikCevre * 1000) / 1000, boy: 0, yukseklik: net }], gerekce },
    ],
    uyari: `${enAlt.ad} çevre perdeleri (${adlar.length} adet) geoteknikteki kuyu perdeyle aynı eleman; statik ölçümünden minha satırıyla düşüldü.`,
  };
}

/** Kodla ölçülen/okunan her şeyi birleştirir: statikten betonarme + geoteknik metraj tabloları + çakışma minhaları. */
export function kodlaOlculenler(betonarme: BetonarmeMetraji | null, tablolar: TabloMetraji[], mahal: MahalMetraji | null = null) {
  const geo = tablolar.filter((t) => t.geoteknik);
  const kalemler: AiProjeKalemi[] = [...(betonarme?.kalemler ?? []), ...geo.flatMap((t) => t.kalemler), ...(mahal?.kalemler ?? [])];
  const uyarilar: string[] = [...(betonarme?.uyarilar ?? []), ...geo.flatMap((t) => t.uyarilar), ...(mahal?.uyarilar ?? [])];
  const ozet: string[] = betonarme ? [betonarme.ozet] : [];
  const geoKalem = geo.find((t) => t.kalemler.length);
  if (betonarme && geoKalem) {
    const c = kuyuPerdeCakismasi(betonarme, geoKalem);
    if (c) { kalemler.push(...c.kalemler); uyarilar.push(c.uyari); }
  }
  const tr = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 3 });
  const geoSatirlari = geo.flatMap((t) => t.kalemler.map((k) => `${k.satirlar[0].aciklama}: ${tr(k.satirlar[0].en)} ${k.kalemId === "demir" ? "ton" : k.kalemId === "kalip" ? "m²" : "m³"}`));
  const geoOzet = geoSatirlari.length ? `Geoteknik projedeki müellif metraj özeti kodla okundu: ${geoSatirlari.join("; ")}.` : "";
  if (geoOzet) ozet.push(geoOzet);
  const idler = new Set<string>();
  if (betonarme?.kalemler.length) ["beton-c30", "beton-c25", "kalip", "grobeton"].forEach((id) => idler.add(id));
  if (geo.some((t) => t.kalemler.some((k) => k.kalemId === "kuyu-temel"))) idler.add("kuyu-temel");
  // Oda damgaları: parke tamamen kodla; zemin seramiği ve tavan boyası kodla, duvar fayansı/boyası AI'da
  const mahalIdleri = new Set(mahal?.kalemler.map((k) => k.kalemId) ?? []);
  if (mahalIdleri.has("parke")) idler.add("parke");
  let mahalOzet = "";
  if (mahal?.kalemler.length) {
    const kod = [...mahalIdleri].map((id) => (id === "seramik" ? "zemin seramiği" : id === "boya" ? "tavan boyası" : id)).join(", ");
    mahalOzet = `MİMARİ ODA DAMGALARI kodla okundu ve şu kalemler kat kat yazıldı: ${kod}. Sen seramikte YALNIZCA duvar fayansını (ıslak hacim çevresi × kaplama yüksekliği), boyada YALNIZCA duvar boyasını yaz; zemin seramiği, parke ve tavan boyasını tekrar yazma. Oda listesi (alanlar damgalardan):\n${mahal.ozet}`;
  }
  return { kalemler, uyarilar: [...new Set(uyarilar)], ozet: ozet.join(" "), geoOzet, mahalOzet, olculenIdler: [...idler] };
}

export type AyiklananSatir = { kalemId: string; yer: string; aciklama: string; neden: string };

/**
 * AI kalemlerinden kodla yazılmış kısımlarla çakışan satırları ayıklar: kod zemin seramiğini yazdıysa
 * AI'nın zemin/taban seramiği satırları, kod tavan boyasını yazdıysa AI'nın tavan boyası satırları,
 * kod geoteknik demirini okuduysa AI'nın kuyu temel / iksa donatısı satırları düşer.
 * Ayıklanan satırlar nedeniyle birlikte döner (analiz kaydı için).
 */
export function aiCakismalari(ai: AiProjeKalemi[], kod: AiProjeKalemi[]): { kalan: AiProjeKalemi[]; ayiklanan: AyiklananSatir[] } {
  const kodda = (id: string) => kod.some((k) => k.kalemId === id && k.kaynak.startsWith("Mimari çizim: oda damgaları"));
  const geoDemir = kod.some((k) => k.kalemId === "demir" && k.kaynak.startsWith("Geoteknik çizim:"));
  const neden = (id: string, metin: string): string | null => {
    if (id === "seramik" && kodda("seramik") && /zemin|taban|döşeme|doseme/i.test(metin) && !/duvar|fayans/i.test(metin)) return "Zemin seramiği oda damgalarından kodla yazıldı.";
    if (id === "boya" && kodda("boya") && /tavan/i.test(metin) && !/duvar/i.test(metin)) return "Tavan boyası oda damgalarından kodla yazıldı.";
    if (id === "parke" && kodda("parke")) return "Parke oda damgalarından kodla yazıldı.";
    if (id === "demir" && geoDemir && /kuyu|iksa|istinat|geotekn/i.test(metin)) return "Kuyu temel / iksa donatısı geoteknikteki müellif metraj özetinden kodla okundu.";
    return null;
  };
  const ayiklanan: AyiklananSatir[] = [];
  const kalan = ai
    .map((k) => ({
      ...k,
      satirlar: k.satirlar.filter((s) => {
        const n = neden(k.kalemId, `${k.ozelAd ?? ""} ${k.yer} ${s.aciklama}`);
        if (n) ayiklanan.push({ kalemId: k.kalemId, yer: k.yer, aciklama: s.aciklama, neden: n });
        return !n;
      }),
    }))
    .filter((k) => k.satirlar.length);
  return { kalan, ayiklanan };
}

export const aiCakismalariniAyikla = (ai: AiProjeKalemi[], kod: AiProjeKalemi[]) => aiCakismalari(ai, kod).kalan;
