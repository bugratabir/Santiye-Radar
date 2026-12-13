/**
 * BETONARME METRAJI: statik çizimden temelden çatıya kat kat beton, kalıp ve grobeton (saf TypeScript).
 *
 *  1. Görünüşler (kalıp planları, radye planı) ve birim bulunur.
 *  2. Her kalıp planı ölçülür (betonarme.ts): kolon/perde kesitleri, kiriş net boyları, döşeme brüt alanı.
 *  3. ÖLÇÜM PLANI: hangi plan hangi kat, kat yükseklikleri, döşeme kalınlığı, radye ve grobeton katmanları,
 *     beton sınıfı — başlıklardan, kot tablolarından ve çizimdeki yazılardan. Bulunamayan her şey uyarıya
 *     yazılır; uydurulmaz.
 *  4. Ölçü satırları (adet × en × boy × yükseklik) üretilir; çarpım ve toplam lib/metraj.ts'tedir.
 *
 * Kurallar (Excel/Bayındırlık alışkanlığı, çift sayım yok):
 *  - Kolon, perde: kesit alanı × (kat yüksekliği − döşeme kalınlığı)
 *  - Kiriş: genişlik × mesnetler arası net boy × (kiriş yüksekliği − döşeme kalınlığı)
 *  - Döşeme: brüt alan (kiriş, kolon, perde üstleri dahil; boşluklar düşülmüş) × kalınlık
 *  - Kalıp (Ergen & Bettemir 2023 yöntemi): elemanın brüt kalıbından komşu elemanlarla temas yüzeyleri
 *    (minha) düşülür. Kolon/perde: açık çevre × net yükseklik − saplanan kiriş uçları; kiriş: taban +
 *    yanlar (döşemeli yanda h − d, kenarda h) − saplanan kiriş uçları; döşeme: brüt alan − kolon, perde
 *    ve kiriş izleri + kirişsiz kenarlar × d. Radye: çevre × kalınlık.
 */
import type { AiKalemSatiri, AiProjeKalemi } from "./eslestirme";
import { kotOku } from "./etiket";
import { katSirasi } from "./kat-sirasi";
import type { Geometri, Yazi } from "./geometri";
import { gorunusleriBul, type Gorunus } from "./gorunus";
import { birimBul, kalipPlaniniOlc, temelPlaniniOlc, type DuseyEleman, type GorunusOlcumu, type TemelOlcumu } from "./betonarme";

export type BetonarmeKat = {
  ad: string;
  sira: number;
  altKot: number | null;
  ustKot: number | null;
  /** Kat yüksekliği (m): üst kot − alt kot */
  yukseklik: number | null;
  /** Döşeme kalınlığı (cm) */
  dosemeKalinligi: number | null;
  /** Ölçüldüğü plan */
  plan: string;
};

export type BetonarmeMetraji = {
  katlar: BetonarmeKat[];
  kalemler: AiProjeKalemi[];
  uyarilar: string[];
  ozet: string;
  betonSinifi: string;
  birimKaynagi: string;
  /** Kontrol ve karşılaştırma için ham ölçüler (m, m²) */
  ham: {
    katlar: {
      ad: string; yukseklik: number | null; dosemeKalinligi: number | null;
      kolonAlani: number; perdeAlani: number; dosemeAlani: number; bosluklar: number[];
      /** Beton hacimleri (m³); kat yüksekliği veya döşeme kalınlığı yoksa null */
      hacim: { kolon: number; perde: number; kiris: number; doseme: number } | null;
      kalip: number | null;
      kolonSayisi: number; perdeSayisi: number; kirisSayisi: number;
      /** Bina dışına bakan (çevre/bodrum) perdeler: kesit alanı (m²) ve kalıp açık çevresi (m) — kuyu perde çakışması için */
      cevrePerdeleri?: { adlar: string[]; alan: number; acikCevre: number };
    }[];
    radye: { alan: number; kalinlik: number | null; cevre: number; kaynak: string } | null;
    grobeton: { ust: number; alt: number }[];
  };
  sureMs: number;
};

const yuv = (n: number, k = 4) => Math.round(n * 10 ** k) / 10 ** k;
const tr = (n: number, k = 2) => yuv(n, k).toLocaleString("tr-TR", { maximumFractionDigits: k });
const kotYaz = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(2).replace(".", ",")}`;

/** "BETON SINIFI … C30 (fck:30 MPa)" ya da "C30/37" yazılarından beton sınıfı. */
export function betonSinifiBul(yazilar: Yazi[]): { sinif: string | null; kaynak: string } {
  const sinifOku = (t: string) => /(?:^|[^A-Z0-9])C\s?(\d{2})(?:\s?\/\s?\d{2})?(?![0-9])/.exec(t.toUpperCase());
  const sayac = new Map<string, number>();
  for (const b of yazilar.filter((y) => /BETON\s*SINIF|BETON\s*KAL[İI]TES|CONCRETE\s*CLASS/i.test(y.t))) {
    const ayni = sinifOku(b.t);
    if (ayni) { sayac.set(ayni[1], (sayac.get(ayni[1]) ?? 0) + 1); continue; }
    // Aynı satırda sağdaki yazı
    const aday = yazilar
      .filter((y) => y !== b && Math.abs(y.my - b.my) < 1.5 * b.boy && y.mx > b.mx && y.mx - b.mx < 40 * b.boy && sinifOku(y.t))
      .sort((p, q) => p.mx - q.mx)[0];
    if (aday) { const s = sinifOku(aday.t)![1]; sayac.set(s, (sayac.get(s) ?? 0) + 1); }
  }
  if (!sayac.size) {
    for (const y of yazilar) { const m = /^\s*C\s?(\d{2})\s?\/\s?\d{2}\s*$/.exec(y.t.toUpperCase()); if (m) sayac.set(m[1], (sayac.get(m[1]) ?? 0) + 1); }
    if (!sayac.size) return { sinif: null, kaynak: "" };
    const s = [...sayac.entries()].sort((a, b) => b[1] - a[1])[0][0];
    return { sinif: `C${s}`, kaynak: `"C${s}/.." yazısı` };
  }
  const s = [...sayac.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return { sinif: `C${s}`, kaynak: `"BETON SINIFI" yazısı (${sayac.get(s)} paftada)` };
}

/** Radye altındaki katmanlar (grobeton, koruma betonu): temel kesitinde radye alt kotunun hemen altındaki kotlar. */
export function temelAltiKatmanlar(yazilar: Yazi[], radyeAlt: number): { ust: number; alt: number }[] {
  const kotlar = yazilar.map((y) => ({ y, v: /^\s*[+\-±]?\s?\d{1,3}[.,]\d{2}\s*$/.test(y.t) ? kotOku(y.t) : null })).filter((x): x is { y: Yazi; v: number } => x.v !== null);
  const degerler = new Set<number>();
  for (const a of kotlar.filter((k) => Math.abs(k.v - radyeAlt) < 0.005)) {
    for (const k of kotlar) {
      if (k.v >= radyeAlt - 0.005 || k.v < radyeAlt - 0.5) continue;
      if (Math.hypot(k.y.mx - a.y.mx, k.y.my - a.y.my) > 20 * Math.max(a.y.boy, k.y.boy)) continue;
      degerler.add(Math.round(k.v * 100) / 100);
    }
  }
  const sirali = [radyeAlt, ...[...degerler].sort((a, b) => b - a)];
  const katmanlar: { ust: number; alt: number }[] = [];
  for (let i = 0; i + 1 < sirali.length; i++) katmanlar.push({ ust: sirali[i], alt: sirali[i + 1] });
  return katmanlar;
}

type KatGirdisi = { ad: string; ust: number | null; alt: number | null; v: Gorunus; o: GorunusOlcumu };

/** Kalıp planlarından katları çıkarır: başlıktaki kat adları + başlık altındaki kot tablosu. */
function katlariKur(planlar: { v: Gorunus; o: GorunusOlcumu }[], radye: TemelOlcumu | null, uyarilar: string[]): KatGirdisi[] {
  const katlar: KatGirdisi[] = [];
  for (const { v, o } of planlar) {
    const adlar = v.katAdlari.length ? v.katAdlari : [v.baslik.replace(/\s*TAVANI.*$/i, "").trim() || v.baslik];
    const kotlar = [...v.kotlar].sort((a, b) => a.ust - b.ust);
    if (kotlar.length === adlar.length) {
      adlar.forEach((ad, i) => katlar.push({ ad, ust: kotlar[i].ust, alt: kotlar[i].alt, v, o }));
    } else if (adlar.length === 1) {
      // Kot tablosu yoksa döşeme etiketinin yanındaki üst kot
      const ust = kotlar[0]?.ust ?? o.dosemeKotlari[0]?.ust ?? null;
      katlar.push({ ad: adlar[0], ust, alt: kotlar[0]?.alt ?? null, v, o });
      if (!kotlar.length) uyarilar.push(`"${v.baslik}": kot tablosu bulunamadı; kat yüksekliği alttaki kattan hesaplandı.`);
    } else {
      uyarilar.push(`"${v.baslik}": başlıkta ${adlar.length} kat var ama ${kotlar.length} kot sütunu bulundu; kat yükseklikleri kontrol edilmeli.`);
      adlar.forEach((ad, i) => katlar.push({ ad, ust: kotlar[i]?.ust ?? null, alt: kotlar[i]?.alt ?? null, v, o }));
    }
  }
  katlar.sort((a, b) => (a.ust ?? Infinity) - (b.ust ?? Infinity));
  // Eksik alt kotları alttaki katın üst kotundan (en alttakini radye üst kotundan) tamamla
  katlar.forEach((k, i) => {
    if (k.alt !== null) return;
    const alttaki = i > 0 ? katlar[i - 1].ust : radye?.ustKot ?? null;
    if (alttaki !== null) k.alt = alttaki;
  });
  // Aynı adı taşıyan iki plan (ör. hem tavan hem döşeme planı) varsa ilkini al
  const gorulen = new Set<string>();
  return katlar.filter((k) => { const a = k.ad.toLocaleLowerCase("tr"); if (gorulen.has(a)) { uyarilar.push(`"${k.ad}" iki ayrı planda bulundu; ilki kullanıldı.`); return false; } gorulen.add(a); return true; });
}

/** Aynı ölçülü elemanları tek satırda toplar. */
function gruplu<T>(liste: T[], anahtar: (x: T) => string): T[][] {
  const m = new Map<string, T[]>();
  for (const x of liste) { const a = anahtar(x); const l = m.get(a); if (l) l.push(x); else m.set(a, [x]); }
  return [...m.values()];
}
const adlar = (l: { ad: string }[]) => (l.length <= 6 ? l.map((x) => x.ad).join(", ") : `${l.slice(0, 5).map((x) => x.ad).join(", ")} … (${l.length})`);

/** Kesit alanı etiket ölçüsüyle aynıysa en × boy, değilse (eğik, yamuk) çizilen alan yazılır. */
function kesitSatiri(els: DuseyEleman[], tur: string, yukseklik: number): AiKalemSatiri {
  const e = els[0];
  const [a, b] = e.etiketOlcu ?? [0, 0];
  const dikdortgen = a > 0 && b > 0 && Math.abs(e.alan - (a * b) / 1e4) <= 0.005 * e.alan;
  const etiket = a && b ? ` (${a}/${b})` : "";
  if (dikdortgen) return { aciklama: `${tur} ${adlar(els)}${etiket}`, adet: els.length, en: a / 100, boy: b / 100, yukseklik };
  return { aciklama: `${tur} ${adlar(els)}${etiket} · çizilen kesit ${tr(e.alan * 1e4, 0)} cm²`, adet: els.length, en: yuv(e.alan), boy: 0, yukseklik };
}

export function betonarmeMetrajiCikar(g: Geometri): BetonarmeMetraji | null {
  const t0 = Date.now();
  const gorunusler = gorunusleriBul(g);
  const kalipPlanlari = gorunusler.filter((v) => v.tur === "kalip");
  if (!kalipPlanlari.length) return null;
  const uyarilar: string[] = [];
  const { cmBirim, kaynak: birimKaynagi } = birimBul(g, gorunusler);
  const m = 0.01 / cmBirim;

  const planlar = kalipPlanlari.map((v) => ({ v, o: kalipPlaniniOlc(g, v, cmBirim, m) }));
  for (const { o } of planlar) for (const u of o.uyarilar) uyarilar.push(`${o.baslik}: ${u}`);

  // Radye: başlığında RADYE geçen (yoksa en büyük) temel planı
  const temelPlanlari = gorunusler.filter((v) => v.tur === "temel");
  const radyePlani = temelPlanlari.find((v) => /RADYE|JENERAL/i.test(v.baslik)) ?? temelPlanlari[0];
  const radye = radyePlani ? temelPlaniniOlc(g, radyePlani, cmBirim, m) : null;
  if (radye) for (const u of radye.uyarilar) uyarilar.push(`${radye.baslik}: ${u}`);
  const sinif = betonSinifiBul(g.yazilar);
  const betonSinifi = sinif.sinif ?? "C30";
  if (!sinif.sinif) uyarilar.push("Beton sınıfı çizimde bulunamadı; C30 varsayıldı.");
  const betonKalemi = betonSinifi === "C25" ? "beton-c25" : betonSinifi === "C30" ? "beton-c30" : "serbest";
  const betonEk = betonKalemi === "serbest" ? { ozelAd: `Betonarme betonu (${betonSinifi})`, birim: "m³" } : {};

  const katlar = katlariKur(planlar, radye, uyarilar);
  const kalemler: AiProjeKalemi[] = [];
  const hamKatlar: BetonarmeMetraji["ham"]["katlar"] = [];
  const sonucKatlari: BetonarmeKat[] = [];

  // ------------------------------------------------------------------ Temel
  let radyeHam: BetonarmeMetraji["ham"]["radye"] = null;
  let grobeton: { ust: number; alt: number }[] = [];
  if (radye) {
    // Radye en alttaki kat döşemesinin dış sınırından küçük olamaz (bina radyeye oturur). Radye kenarı
    // çizimde tam kapanmıyorsa (ör. dış perde yüzü aks çizgisiyle çakışıp çizilmemişse) bu sınır alınır.
    const enAlt = katlar[0]?.o;
    const tabanIzi = enAlt ? enAlt.brutAlan + enAlt.bosluklar.reduce((t, b) => t + b.alan, 0) : 0;
    let alan = radye.alan, cevre = radye.cevre, kaynak = `${radye.baslik} — radye sınırı`;
    if (enAlt && radye.alan < 0.99 * tabanIzi) {
      uyarilar.push(`Radye sınırı çizimde tam kapanmıyor (${tr(radye.alan)} m² bulundu). Radye alanı en alt kat döşemesinin dış sınırından alındı: ${tr(tabanIzi)} m².`);
      alan = tabanIzi; cevre = enAlt.disCevre; kaynak = `${enAlt.baslik} — bina dış sınırı`;
    }
    const d = radye.kalinlik;
    radyeHam = { alan, kalinlik: d, cevre, kaynak };
    if (d) {
      const kotlar = radye.ustKot !== null && radye.altKot !== null ? ` (${kotYaz(radye.ustKot)} / ${kotYaz(radye.altKot)})` : "";
      kalemler.push({
        kalemId: betonKalemi, ...betonEk, yer: "Temel", katSira: -1000, olculdu: true,
        kaynak: `Statik çizim: ${radye.baslik}`,
        satirlar: [{ aciklama: `Radye temel d=${d} cm${kotlar}`, adet: 1, en: yuv(alan), boy: 0, yukseklik: d / 100 }],
        gerekce: `Radye alanı ${tr(alan)} m² (${kaynak}) × kalınlık ${d} cm. Alan çizimdeki sınırdan kodla ölçüldü.`,
        guven: alan === radye.alan ? "yuksek" : "orta",
      });
      kalemler.push({
        kalemId: "kalip", yer: "Temel", katSira: -1000, olculdu: true, kaynak: `Statik çizim: ${radye.baslik}`,
        satirlar: [{ aciklama: `Radye kenar kalıbı (çevre ${tr(cevre)} m)`, adet: 1, en: yuv(cevre), boy: 0, yukseklik: d / 100 }],
        gerekce: "Radye çevresi × radye kalınlığı. Radye altı grobetona oturduğu için taban kalıbı yoktur. Radye kenarı iksaya, perdeye veya kazı şevine karşı dökülüyorsa kalıp kurulmaz; o durumda bu kalemi çıkarın.",
        guven: "dusuk",
      });
      if (radye.altKot !== null) {
        grobeton = temelAltiKatmanlar(g.yazilar, radye.altKot);
        if (grobeton.length) {
          kalemler.push({
            kalemId: "grobeton", yer: "Temel", katSira: -1000, olculdu: true, kaynak: "Statik çizim: temel kesiti kotları",
            satirlar: grobeton.map((k, i) => ({
              aciklama: `${i === grobeton.length - 1 ? "Grobeton" : "Radye altı beton (koruma/tesviye)"} ${kotYaz(k.ust)} / ${kotYaz(k.alt)}`,
              adet: 1, en: yuv(alan), boy: 0, yukseklik: yuv(k.ust - k.alt, 3),
            })),
            gerekce: `Temel kesitinde radye altında ${grobeton.map((k) => `${kotYaz(k.ust)}/${kotYaz(k.alt)}`).join(", ")} katmanları var; her biri radye alanı ile çarpıldı. Üstteki katman su yalıtımı koruma betonu olabilir, sınıfını kontrol edin.`,
            guven: "orta",
          });
        } else uyarilar.push("Radye altında grobeton kotu bulunamadı; grobeton ölçülmedi.");
      }
    } else uyarilar.push("Radye kalınlığı bulunamadı; radye betonu ölçülmedi.");
  } else uyarilar.push("Temel (radye) planı bulunamadı; temel ölçülmedi.");

  // ------------------------------------------------------------------ Katlar
  const merdivenli: string[] = [];
  katlar.forEach((k, sira) => {
    const { o } = k;
    const H = k.ust !== null && k.alt !== null ? yuv(k.ust - k.alt, 3) : null;
    const dCm = o.dosemeKalinligi;
    // Sıralama anahtarı: kat adından (Zemin 0, 2. Bodrum -2 …); ad tanınmazsa kot sırası
    const ks = katSirasi(k.ad) !== 500 ? katSirasi(k.ad) : 100 + sira;
    sonucKatlari.push({ ad: k.ad, sira, altKot: k.alt, ustKot: k.ust, yukseklik: H, dosemeKalinligi: dCm, plan: o.baslik });
    const kolonAlani = o.kolonlar.reduce((t, e) => t + e.alan, 0), perdeAlani = o.perdeler.reduce((t, e) => t + e.alan, 0);
    const ham: BetonarmeMetraji["ham"]["katlar"][number] = {
      ad: k.ad, yukseklik: H, dosemeKalinligi: dCm,
      kolonAlani, perdeAlani, dosemeAlani: o.brutAlan, bosluklar: o.bosluklar.map((b) => b.alan),
      hacim: H !== null && dCm ? {
        kolon: kolonAlani * (H - dCm / 100), perde: perdeAlani * (H - dCm / 100),
        kiris: o.kirisler.reduce((t, e) => t + (e.b / 100) * e.boy * ((e.h - dCm) / 100), 0), doseme: o.brutAlan * (dCm / 100),
      } : null,
      kalip: null,
      kolonSayisi: o.kolonlar.length, perdeSayisi: o.perdeler.length, kirisSayisi: o.kirisler.length,
      cevrePerdeleri: {
        adlar: o.perdeler.filter((e) => e.cevrede).map((e) => e.ad),
        alan: o.perdeler.filter((e) => e.cevrede).reduce((t, e) => t + e.alan, 0),
        acikCevre: o.perdeler.filter((e) => e.cevrede).reduce((t, e) => t + e.acikCevre, 0),
      },
    };
    hamKatlar.push(ham);
    if (H === null || !dCm) {
      uyarilar.push(`${k.ad}: ${H === null ? "kat yüksekliği" : "döşeme kalınlığı"} bulunamadı; bu katın betonu ölçülmedi.`);
      return;
    }
    const d = dCm / 100;
    const net = yuv(H - d, 3);
    const kaynak = `Statik çizim: ${o.baslik}`;
    const dusey = [...o.kolonlar, ...o.perdeler];
    const anahtar = (e: DuseyEleman) => `${e.etiketOlcu?.join("/")}|${Math.round(e.alan * 1e4)}`;

    // Beton
    const beton: AiKalemSatiri[] = [
      ...gruplu(o.kolonlar, anahtar).map((l) => kesitSatiri(l, "Kolon", net)),
      ...gruplu(o.perdeler, anahtar).map((l) => kesitSatiri(l, "Perde", net)),
      ...gruplu(o.kirisler, (e) => `${e.b}/${e.h}|${Math.round(e.boy * 1000)}`).map((l) => ({
        aciklama: `Kiriş ${adlar(l)} (${l[0].b}/${l[0].h})`, adet: l.length, en: l[0].b / 100, boy: yuv(l[0].boy, 3), yukseklik: yuv((l[0].h - dCm) / 100, 3),
      })),
      { aciklama: `Döşeme d=${dCm} cm (brüt alan, boşluklar düşülmüş)`, adet: 1, en: yuv(o.brutAlan), boy: 0, yukseklik: d },
    ];
    const bosluk = o.bosluklar.reduce((t, b) => t + b.alan, 0);
    kalemler.push({
      kalemId: betonKalemi, ...betonEk, yer: k.ad, katSira: ks, olculdu: true, kaynak,
      satirlar: beton,
      gerekce: `Kat yüksekliği ${tr(H)} m (${kotYaz(k.alt!)} → ${kotYaz(k.ust!)}), döşeme ${dCm} cm. Kolon ve perde: kesit × ${tr(net)} m; kiriş: genişlik × mesnetler arası net boy × (h − ${dCm} cm); döşeme: brüt ${tr(o.brutAlan)} m²${bosluk > 0 ? ` (${o.bosluklar.length} boşluk, ${tr(bosluk)} m² düşüldü)` : ""}. Tüm ölçüler çizimden kodla alındı.`,
      guven: o.uyarilar.length ? "orta" : "yuksek",
    });

    // Kalıp (temas yüzeyleri düşülür)
    const kalip: AiKalemSatiri[] = [];
    for (const [tur, liste] of [["Kolon", o.kolonlar], ["Perde", o.perdeler]] as const) {
      for (const l of gruplu(liste, (e) => `${Math.round(e.acikCevre * 100)}`)) {
        kalip.push({ aciklama: `${tur} ${adlar(l)} kalıbı (açık çevre ${tr(l[0].acikCevre)} m)`, adet: l.length, en: yuv(l[0].acikCevre, 3), boy: 0, yukseklik: net });
      }
    }
    const saplanan = gruplu(dusey.flatMap((e) => e.saplananlar), (s) => `${s.b}/${s.h}`);
    for (const l of saplanan) {
      const h = (l[0].h - dCm) / 100;
      if (h > 0) kalip.push({ aciklama: `Minha: kolon/perdeye saplanan kiriş uçları ${l[0].b}/${l[0].h}`, adet: -l.length, en: l[0].b / 100, boy: 0, yukseklik: yuv(h, 3) });
    }
    for (const kr of o.kirisler) {
      const yan = (kr.yanDoseme ?? [true, true]).map((v) => (v ? (kr.h - dCm) / 100 : kr.h / 100));
      kalip.push({
        aciklama: `Kiriş ${kr.ad} (${kr.b}/${kr.h}) taban + yanlar (${tr(kr.b / 100)} + ${yan.map((y) => tr(y)).join(" + ")})`,
        adet: 1, en: yuv(kr.boy, 3), boy: 0, yukseklik: yuv(kr.b / 100 + yan[0] + yan[1], 3),
      });
    }
    const kirisSaplama = gruplu(o.kirisler.flatMap((kr) => kr.saplananlar ?? []), (s) => `${s.b}/${s.h}`);
    for (const l of kirisSaplama) {
      const h = (l[0].h - dCm) / 100;
      if (h > 0) kalip.push({ aciklama: `Minha: kiriş yanına saplanan kiriş uçları ${l[0].b}/${l[0].h}`, adet: -l.length, en: l[0].b / 100, boy: 0, yukseklik: yuv(h, 3) });
    }
    const izDusey = dusey.reduce((t, e) => t + e.alan, 0);
    const izKiris = o.kirisler.reduce((t, e) => t + (e.b / 100) * e.boy, 0);
    kalip.push({ aciklama: "Döşeme altı: brüt alan", adet: 1, en: yuv(o.brutAlan), boy: 0, yukseklik: 0 });
    kalip.push({ aciklama: "Minha: kolon ve perde izleri", adet: -1, en: yuv(izDusey), boy: 0, yukseklik: 0 });
    kalip.push({ aciklama: "Minha: kiriş tabanları", adet: -1, en: yuv(izKiris), boy: 0, yukseklik: 0 });
    const kenar = Math.max(0, o.disCevre + o.boslukCevresi - o.kenarKirisBoyu);
    if (kenar > 0) kalip.push({ aciklama: `Döşeme kenarı (dış çevre ${tr(o.disCevre)} + boşluk kenarları ${tr(o.boslukCevresi)} − kenar kirişleri ${tr(o.kenarKirisBoyu)} m)`, adet: 1, en: yuv(kenar, 3), boy: 0, yukseklik: d });
    ham.kalip = kalip.reduce((t, r) => t + [r.adet, r.en, r.boy, r.yukseklik].filter((v) => v !== 0).reduce((a, v) => a * v, 1), 0);
    kalemler.push({
      kalemId: "kalip", yer: k.ad, katSira: ks, olculdu: true, kaynak,
      satirlar: kalip,
      gerekce: `Temas yüzeyleri düşülerek (Ergen & Bettemir 2023): kolon/perde açık çevre × ${tr(net)} m − saplanan kiriş uçları; kiriş taban + yanlar (döşemeli yanda h − ${dCm} cm, kenarda h); döşeme altı brüt alan − eleman izleri + kirişsiz kenarlar × ${dCm} cm. Elle metrajla henüz karşılaştırılmadı.`,
      guven: "orta",
    });
    if (o.bosluklar.some((b) => b.alan >= 2)) merdivenli.push(k.ad);
  });
  if (merdivenli.length) uyarilar.push(`Merdiven betonu ve kalıbı henüz otomatik ölçülmüyor; merdiven boşluğu olan katlar: ${merdivenli.join(", ")}. Merdiveni elle ekleyin.`);

  const toplam = (id: string) => kalemler.filter((x) => x.kalemId === id).reduce((t, x) => t + x.satirlar.reduce((s, r) => s + [r.adet, r.en, r.boy, r.yukseklik].filter((v) => v !== 0).reduce((a, v) => a * v, 1), 0), 0);
  const ozet = `${katlar.length} kat${radye ? " + radye temel" : ""} statik çizimden kodla ölçüldü: ${tr(toplam(betonKalemi), 1)} m³ ${betonSinifi} beton, ${tr(toplam("kalip"), 0)} m² kalıp${grobeton.length ? `, ${tr(toplam("grobeton"), 1)} m³ grobeton` : ""}. Beton sınıfı: ${betonSinifi}${sinif.kaynak ? ` (${sinif.kaynak})` : ""}.`;
  return {
    katlar: sonucKatlari, kalemler, uyarilar: [...new Set(uyarilar)], ozet, betonSinifi, birimKaynagi,
    ham: { katlar: hamKatlar, radye: radyeHam, grobeton },
    sureMs: Date.now() - t0,
  };
}
