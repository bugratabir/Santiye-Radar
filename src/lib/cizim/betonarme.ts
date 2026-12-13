/**
 * BETONARME ÖLÇÜM MOTORU (saf TypeScript, yapay zeka yok).
 *
 * Bir kalıp planı görünüşünden kolon, perde, kiriş ve döşemeyi geometriden ölçer:
 *  - Kolon / perde: etiketin ("S101 (35/60)", "P118 (30/471)") yanındaki kapalı şekil bulunur, alanı
 *    şeklin kendisinden alınır (eğik cephedeki yamuk kesitler de kesin çıkar). Etiketteki ölçü yalnızca
 *    doğru şekli seçmek ve kontrol için kullanılır.
 *  - Kiriş: etiketin ("K101 (30/40)") yönünde, aralarındaki mesafe kiriş genişliğine eşit iki paralel
 *    kenar çizgisi aranır; kiriş boyu bu kenarların mesnetler (kolon/perde) arasındaki NET boyudur.
 *  - Döşeme: plan 0,5 cm'lik ızgaraya çizilir, kapalı bölgeler bulunur. İçinde döşeme etiketi (D101)
 *    olan bölge döşemedir; etiketsiz iç bölge boşluktur (merdiven, şaft). Döşemenin BRÜT alanı,
 *    binanın dış sınırı içindeki her şeydir (kiriş, kolon, perde üstü dahil) eksi boşluklar.
 *
 * Tüm sonuçlar metre cinsindendir. Her eleman AutoCAD handle'ını taşır (izlenebilirlik).
 */
import { icindeMi, cokgenUzakligi, kutuIcinde, kutuKesisir, yonluKutu, kutuBul, type Cizgi, type Geometri, type Kutu, type Nokta, type Yazi } from "./geometri";
import type { Etiket } from "./etiket";
import { cokgenCevresi, cokgenIsaretliAlan, sadelestir, sinirDonguleri } from "./kontur";
import type { Gorunus } from "./gorunus";

export type Guven = "yuksek" | "orta" | "dusuk";

export type DuseyEleman = {
  ad: string;
  tur: "kolon" | "perde";
  /** Etiket ölçüsü (cm) */
  etiketOlcu?: [number, number];
  /** Kesit alanı (m²) — şekilden */
  alan: number;
  /** Çevre (m) */
  cevre: number;
  /** Yönlü kutu kenarları (m) */
  kisa: number;
  uzun: number;
  katman: string;
  handle: string;
  guven: Guven;
  not?: string;
  /** Başka bir kolon/perdeyle ortak olmayan çevre (m) — kalıp bu çevreye kurulur */
  acikCevre: number;
  /** Bu elemana saplanan kirişler (b, h cm) — kalıbından b × (h − d) düşülür */
  saplananlar: { ad: string; b: number; h: number }[];
  /** Şeklin köşeleri (çizim birimi) — çizim üzerinde göstermek için */
  sekil: Nokta[];
  /** Uzun yüzlerinden biri bina dışına bakıyor (çevre / bodrum perdesi) */
  cevrede?: boolean;
};

export type Kiris = {
  ad: string;
  /** Genişlik ve yükseklik (cm, etiketten) */
  b: number;
  h: number;
  /** Net boy (m): iki kenar çizgisinin mesnetler arası ortalaması */
  boy: number;
  kenarBoylari: [number, number];
  eksen: [Nokta, Nokta];
  /** Uçların oturduğu düşey eleman (kolonlar + perdeler listesinde sıra; -1: başka kirişe veya boşluğa) */
  mesnetler: [number, number];
  /** Kenarlarda döşeme var mı (sol, sağ — eksen yönüne göre). Yoksa yan kalıp tam kiriş yüksekliğidir. */
  yanDoseme?: [boolean, boolean];
  /** Bu kirişin yanına saplanan kirişler (b, h cm) — yan kalıbından düşülür */
  saplananlar?: { ad: string; b: number; h: number }[];
  handles: string[];
  guven: Guven;
  not?: string;
};

export type Doseme = {
  ad: string;
  /** Kalınlık (cm, etiketten) */
  kalinlik?: number;
  /** Net alan (m²): kirişler arasında kalan açıklık */
  alan: number;
  merkez: Nokta;
};

export type GorunusOlcumu = {
  gorunusId: string;
  baslik: string;
  kolonlar: DuseyEleman[];
  perdeler: DuseyEleman[];
  kirisler: Kiris[];
  dosemeler: Doseme[];
  /** Brüt döşeme alanı (m²): dış sınır içi, boşluklar düşülmüş */
  brutAlan: number;
  /** Boşluklar (merdiven, şaft): alan (m²) ve merkez */
  bosluklar: { alan: number; merkez: Nokta }[];
  /** Bina dışındaki etiketsiz kapalı alanlar (sayılmadı) */
  disAlanlar: { alan: number; merkez: Nokta }[];
  /** Çoğunluk döşeme kalınlığı (cm) */
  dosemeKalinligi: number | null;
  /** Kat kotu yazıları (döşeme etiketlerinin yanındaki üst/alt kot) */
  dosemeKotlari: { ust: number; alt: number }[];
  /** Dış sınırın kapladığı alan (boşluklar dahil, m²) */
  disKonturAlani: number;
  /** Dış çevre ve boşluk kenarları (m) — döşeme kenar kalıbı için */
  disCevre: number;
  boslukCevresi: number;
  /** Yanında döşeme olmayan kiriş yüzlerinin toplam boyu (m): bu kenarlarda döşeme kenarını kiriş kalıbı karşılar */
  kenarKirisBoyu: number;
  uyarilar: string[];
};

/** Ölçüye girmeyen (açıklama) katmanları: ölçü, aks, yazı, donatı, tarama, pafta, kesit işareti … */
export const ACIKLAMA_KATMANI = /DIM|ÖLÇÜ|OLCU|ÖLCÜ|OLÇU|OLCÜ|AKS|AXIS|GRID|TEXT|YAZI|YAZ_|REBAR|DONATI|DONATİ|DEMİR|DEMIR|TIE_BAR|ETR[İI]YE|HATCH|TARAMA|DEFPOINTS|PENC|PAFTA|FRAME|ANTET|SEMBOL|SYMBOL|LEADER|SECTION|KES[İI]T|NOT\b|NOTE/i;

const ortanca = (d: number[]) => {
  if (!d.length) return 0;
  const s = [...d].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

class Kume {
  ata: Int32Array;
  constructor(n: number) { this.ata = new Int32Array(n); for (let i = 0; i < n; i++) this.ata[i] = i; }
  bul(i: number): number { while (this.ata[i] !== i) { this.ata[i] = this.ata[this.ata[i]]; i = this.ata[i]; } return i; }
  birlestir(a: number, b: number) { const x = this.bul(a), y = this.bul(b); if (x !== y) this.ata[x] = y; }
}

type Parca = { a: Nokta; b: Nokta; ci: number };

/** O + t·u doğrusunun çokgenin içinde kaldığı t aralıkları. */
export function dogruCokgenAraliklari(O: Nokta, u: Nokta, cokgen: Nokta[]): [number, number][] {
  const ts: number[] = [];
  const n = cokgen.length;
  for (let i = 0; i < n; i++) {
    const p = cokgen[i], q = cokgen[(i + 1) % n];
    const ex = q.x - p.x, ey = q.y - p.y;
    const den = u.x * ey - u.y * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = p.x - O.x, wy = p.y - O.y;
    const t = (wx * ey - wy * ex) / den;
    const s = (wx * u.y - wy * u.x) / den;
    if (s >= 0 && s < 1) ts.push(t);
  }
  ts.sort((a, b) => a - b);
  const r: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) if (ts[i + 1] - ts[i] > 1e-9) r.push([ts[i], ts[i + 1]]);
  return r;
}

/**
 * Görünüşteki çizgileri seçer: bölge içinde kalan, açıklama katmanında olmayan nesneler.
 */
export function gorunusCizgileri(g: Geometri, kutu: Kutu): Cizgi[] {
  return g.cizgiler.filter((c) => {
    if (ACIKLAMA_KATMANI.test(c.k)) return false;
    const k = kutuBul(c.p);
    return kutuKesisir(k, kutu) && kutuIcinde(kutu, { x: (k.x0 + k.x1) / 2, y: (k.y0 + k.y1) / 2 });
  });
}

export const gorunusYazilari = (g: Geometri, kutu: Kutu): Yazi[] => g.yazilar.filter((y) => kutuIcinde(kutu, { x: y.mx, y: y.my }));

// ------------------------------------------------------------------------------------
// Kolon ve perde: etiket ↔ kapalı şekil eşleştirme
// ------------------------------------------------------------------------------------
function duseyElemanlariEsle(etiketler: Etiket[], cizgiler: Cizgi[], cmBirim: number, m: number) {
  const sekiller = cizgiler.filter((c) => c.kapali && c.p.length >= 4 && (c.alan ?? 0) > 0);
  const obb = new Map(sekiller.map((c) => [c, yonluKutu(c.p)]));
  const hedef = etiketler.filter((e) => e.tur === "kolon" || e.tur === "perde");
  type Aday = { e: Etiket; c: Cizgi; puan: number; hata: number };
  const adaylar: Aday[] = [];
  for (const e of hedef) {
    const olculu = e.a && e.b;
    const dmin = olculu ? Math.min(e.a!, e.b!) * cmBirim : 0, dmax = olculu ? Math.max(e.a!, e.b!) * cmBirim : 0;
    const R = olculu ? Math.max(4 * dmax, 15 * e.boy) : 10 * e.boy;
    for (const c of sekiller) {
      const o = obb.get(c)!;
      if (olculu) {
        const e1 = Math.max(Math.abs(o.kisa / dmin - 1), Math.abs(o.uzun / dmax - 1));
        const e2 = Math.abs((c.alan ?? 0) / (dmin * dmax) - 1);
        const hata = Math.min(e1, e2);
        if (hata > 0.35) continue;
        const d = cokgenUzakligi({ x: e.x, y: e.y }, c.p);
        if (d > R) continue;
        // Kenarları tutmayıp yalnızca alanı tutan (eğik kesit) ya da ölçüsü etiketten çok farklı şekil
        // ancak etiketin hemen yanındaysa kabul edilir; ikincisi başka aday yoksa alınır (güven düşük).
        if (e1 > 0.12) {
          if (d > 4 * e.boy) continue;
          if (hata > 0.12) { adaylar.push({ e, c, puan: 1000 + d / e.boy + 30 * hata, hata }); continue; }
        }
        adaylar.push({ e, c, puan: d / e.boy + 30 * hata, hata });
      } else {
        // Ölçüsüz etiket ("P118"): yakındaki, makul boyutlu kapalı şekil
        if (o.kisa < 10 * cmBirim || o.kisa > 150 * cmBirim) continue;
        const d = cokgenUzakligi({ x: e.x, y: e.y }, c.p);
        if (d > R) continue;
        adaylar.push({ e, c, puan: d / e.boy + 5, hata: 1 });
      }
    }
  }
  adaylar.sort((a, b) => a.puan - b.puan);
  const eAlindi = new Set<Etiket>(), cAlindi = new Set<Cizgi>();
  const kolonlar: DuseyEleman[] = [], perdeler: DuseyEleman[] = [];
  for (const a of adaylar) {
    if (eAlindi.has(a.e) || cAlindi.has(a.c)) continue;
    eAlindi.add(a.e); cAlindi.add(a.c);
    const o = obb.get(a.c)!;
    let cevre = 0;
    for (let i = 0; i < a.c.p.length; i++) { const p = a.c.p[i], q = a.c.p[(i + 1) % a.c.p.length]; cevre += Math.hypot(q.x - p.x, q.y - p.y); }
    const el: DuseyEleman = {
      ad: a.e.ad, tur: a.e.tur as "kolon" | "perde",
      etiketOlcu: a.e.a && a.e.b ? [a.e.a, a.e.b] : undefined,
      alan: (a.c.alan ?? 0) * m * m, cevre: cevre * m, kisa: o.kisa * m, uzun: o.uzun * m,
      katman: a.c.k, handle: a.c.h, acikCevre: cevre * m, saplananlar: [],
      guven: a.hata <= 0.05 ? "yuksek" : a.hata <= 0.12 ? "orta" : "dusuk",
      sekil: a.c.p,
    };
    if (a.hata > 0.05 && a.hata !== 1) el.not = `Çizilen kesit (${(o.kisa * m * 100).toFixed(0)}×${(o.uzun * m * 100).toFixed(0)} cm) etiketteki ölçüden (${a.e.a}/${a.e.b}) %${Math.round(a.hata * 100)} farklı; çizim esas alındı.`;
    if (a.hata === 1) el.not = "Etikette ölçü yok; yakındaki şekil alındı.";
    (el.tur === "kolon" ? kolonlar : perdeler).push(el);
  }
  const bulunamayan = hedef.filter((e) => !eAlindi.has(e));
  return { kolonlar, perdeler, kullanilanSekiller: cAlindi, bulunamayan };
}

const bulunamayanUyarisi = (b: Etiket[]) =>
  `Çizimde şekli bulunamayan ${b.length} kolon/perde etiketi: ${b.slice(0, 8).map((e) => e.ad).join(", ")}${b.length > 8 ? " …" : ""}.`;

/**
 * Kapalı şekli olmayan perdeler: bazı programlar (ör. bodrum perdelerini) kiriş gibi, kalınlık kadar
 * aralıklı iki kenar çizgisiyle çizer ("P108 (30/401)" = 30 cm kalınlık, 401 cm boy). Bu perdeler kiriş
 * ölçümüyle (iki kenar çizgisi, mesnetler arası net boy) ölçülür; kesit = kalınlık × ölçülen boy.
 */
function cizgiPerdeleriniOlc(etiketler: Etiket[], cizgiler: Cizgi[], mesnetler: Nokta[][], cmBirim: number, m: number) {
  const sahte = etiketler.map((e) => ({ ...e, tur: "kiris" as const, a: Math.min(e.a!, e.b!), b: Math.max(e.a!, e.b!) }));
  const olculen = kirisleriOlc(sahte, cizgiler, mesnetler, cmBirim, m, []);
  const perdeler: DuseyEleman[] = [];
  const handles = new Set<string>();
  for (const k of olculen) {
    const e = sahte.find((x) => x.ad === k.ad)!;
    const [p, q] = k.eksen;
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l < 1e-9 || k.boy <= 0) continue;
    const t = k.b / 100;
    const nx = (-(q.y - p.y) / l) * (k.b * cmBirim) / 2, ny = ((q.x - p.x) / l) * (k.b * cmBirim) / 2;
    const sekil = [{ x: p.x + nx, y: p.y + ny }, { x: q.x + nx, y: q.y + ny }, { x: q.x - nx, y: q.y - ny }, { x: p.x - nx, y: p.y - ny }];
    const etiketBoyu = e.b / 100;
    const fark = Math.abs(k.boy - etiketBoyu) / etiketBoyu;
    const el: DuseyEleman = {
      ad: k.ad, tur: "perde", etiketOlcu: [e.a, e.b],
      alan: t * k.boy, cevre: 2 * (t + k.boy), kisa: t, uzun: k.boy,
      katman: "", handle: k.handles[0] ?? "", acikCevre: 2 * (t + k.boy), saplananlar: [],
      guven: fark <= 0.05 ? "yuksek" : fark <= 0.15 ? "orta" : "dusuk",
      not: `Perde iki kenar çizgisiyle çizilmiş; boy kenarlardan ölçüldü (${k.boy.toFixed(2)} m, etikette ${etiketBoyu.toFixed(2)} m).`,
      sekil,
    };
    perdeler.push(el);
    for (const h of k.handles) handles.add(h);
  }
  return { perdeler, handles };
}

// ------------------------------------------------------------------------------------
// Kiriş: etiket yönünde, kiriş genişliği kadar aralıklı iki paralel kenar çizgisi
// ------------------------------------------------------------------------------------
function kirisleriOlc(etiketler: Etiket[], cizgiler: Cizgi[], mesnetler: Nokta[][], cmBirim: number, m: number, uyarilar: string[]): Kiris[] {
  const parcalar: Parca[] = [];
  cizgiler.forEach((c, ci) => {
    const n = c.p.length;
    const son = c.kapali ? n : n - 1;
    for (let i = 0; i < son; i++) {
      const a = c.p[i], b = c.p[(i + 1) % n];
      if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-6) parcalar.push({ a, b, ci });
    }
  });
  const kirisEtiketleri = etiketler.filter((e) => e.tur === "kiris" && e.a && e.b);
  const azamiGenislik = Math.max(0, ...kirisEtiketleri.map((e) => Math.min(e.a!, e.b!)), ...etiketler.filter((e) => e.tur !== "doseme" && e.a).map((e) => Math.min(e.a!, e.b!)));
  const sonuc: Kiris[] = [];
  const egimTol = Math.sin((4 * Math.PI) / 180);
  const mesnetIcinde = (p: Nokta) => mesnetler.some((s) => icindeMi(p, s));

  for (const e of kirisEtiketleri) {
    const bw = e.a! * cmBirim; // "K101 (30/40)": ilk sayı genişlik
    const tolB = Math.max(0.6 * cmBirim, 0.04 * bw);
    let ux = Math.cos(e.aci), uy = Math.sin(e.aci);
    // Etiket yönüne paralel adaylar
    type Hat = { ofset: number; t0: number; t1: number; p: Parca };
    const hatlar: Hat[] = [];
    for (const p of parcalar) {
      const dx = p.b.x - p.a.x, dy = p.b.y - p.a.y, l = Math.hypot(dx, dy);
      if (Math.abs((dx * uy - dy * ux) / l) > egimTol) continue;
      const of = -(p.a.x - e.x) * uy + (p.a.y - e.y) * ux;
      if (Math.abs(of) > bw + 4 * e.boy) continue;
      const ta = (p.a.x - e.x) * ux + (p.a.y - e.y) * uy, tb = (p.b.x - e.x) * ux + (p.b.y - e.y) * uy;
      hatlar.push({ ofset: of, t0: Math.min(ta, tb), t1: Math.max(ta, tb), p });
    }
    // Ofsete göre doğrulara grupla
    hatlar.sort((a, b) => a.ofset - b.ofset);
    const dogrular: Hat[][] = [];
    for (const h of hatlar) {
      const son = dogrular[dogrular.length - 1];
      if (son && Math.abs(h.ofset - son[son.length - 1].ofset) < 0.4 * cmBirim) son.push(h); else dogrular.push([h]);
    }
    const dOfset = (d: Hat[]) => d.reduce((t, h) => t + h.ofset * (h.t1 - h.t0), 0) / Math.max(1e-9, d.reduce((t, h) => t + (h.t1 - h.t0), 0));
    // Etiketin izdüşümüne değen veya yakın olan doğru çiftleri
    const yarim = e.en / 2 + 2 * e.boy;
    const kapsar = (d: Hat[]) => d.some((h) => h.t0 <= yarim && h.t1 >= -yarim);
    let en: { d1: Hat[]; d2: Hat[]; puan: number } | null = null;
    for (let i = 0; i < dogrular.length; i++) for (let j = i + 1; j < dogrular.length; j++) {
      const o1 = dOfset(dogrular[i]), o2 = dOfset(dogrular[j]);
      if (Math.abs(o2 - o1 - bw) > tolB) continue;
      if (!kapsar(dogrular[i]) || !kapsar(dogrular[j])) continue;
      const icinde = o1 <= 0.6 * e.boy && o2 >= -0.6 * e.boy;
      const puan = (icinde ? 0 : 10) + Math.abs((o1 + o2) / 2) / e.boy;
      if (!en || puan < en.puan) en = { d1: dogrular[i], d2: dogrular[j], puan };
    }
    if (!en) { uyarilar.push(`${e.ad} (${e.a}/${e.b}) için ${e.a} cm aralıklı iki kenar çizgisi bulunamadı; kiriş ölçülmedi.`); continue; }
    // Yönü kenar çizgilerinden incelt (etiket yönü yuvarlanmış olabilir)
    const enUzun = [...en.d1, ...en.d2].sort((a, b) => (b.t1 - b.t0) - (a.t1 - a.t0))[0].p;
    {
      let dx = enUzun.b.x - enUzun.a.x, dy = enUzun.b.y - enUzun.a.y;
      const l = Math.hypot(dx, dy);
      dx /= l; dy /= l;
      if (dx * ux + dy * uy < 0) { dx = -dx; dy = -dy; }
      ux = dx; uy = dy;
    }
    const ortaOfset = (dOfset(en.d1) + dOfset(en.d2)) / 2;
    // Aynı eksendeki diğer kiriş etiketleri: açıklık onların önünde biter
    const digerT = kirisEtiketleri.filter((f) => f !== e).map((f) => {
      const of = -(f.x - e.x) * uy + (f.y - e.y) * ux;
      return Math.abs(of - ortaOfset) < bw ? (f.x - e.x) * ux + (f.y - e.y) * uy : null;
    }).filter((t): t is number => t !== null);
    const eksenNoktasi = (t: number): Nokta => ({ x: e.x + ux * t - uy * ortaOfset, y: e.y + uy * t + ux * ortaOfset });
    const azamiBosluk = 1.25 * azamiGenislik * cmBirim + 2 * cmBirim;

    const acikligiBul = (d: Hat[]) => {
      const aralik = d.map((h) => {
        const ta = (h.p.a.x - e.x) * ux + (h.p.a.y - e.y) * uy, tb = (h.p.b.x - e.x) * ux + (h.p.b.y - e.y) * uy;
        return [Math.min(ta, tb), Math.max(ta, tb)] as [number, number];
      }).sort((a, b) => a[0] - b[0]);
      // Dokunan/üst üste binen parçaları birleştir
      const kosu: [number, number][] = [];
      for (const r of aralik) {
        const s = kosu[kosu.length - 1];
        if (s && r[0] <= s[1] + 0.5 * cmBirim) s[1] = Math.max(s[1], r[1]); else kosu.push([r[0], r[1]]);
      }
      // Etiketin izdüşümünü içeren (yoksa en yakın) koşu
      let k = kosu.findIndex((r) => r[0] <= 0 && r[1] >= 0);
      if (k < 0) k = kosu.reduce((en, r, i) => (Math.min(Math.abs(r[0]), Math.abs(r[1])) < Math.min(Math.abs(kosu[en][0]), Math.abs(kosu[en][1])) ? i : en), 0);
      let [bas, son] = kosu[k];
      // Sağa uzat: boşluk kısa, mesnet değil ve başka etiketin açıklığı değilse
      for (let i = k + 1; i < kosu.length; i++) {
        const bosluk = kosu[i][0] - son;
        const orta = (son + kosu[i][0]) / 2;
        if (bosluk > azamiBosluk || mesnetIcinde(eksenNoktasi(orta)) || digerT.some((t) => t > son && t <= kosu[i][1] + e.boy)) break;
        son = kosu[i][1];
      }
      for (let i = k - 1; i >= 0; i--) {
        const bosluk = bas - kosu[i][1];
        const orta = (bas + kosu[i][1]) / 2;
        if (bosluk > azamiBosluk || mesnetIcinde(eksenNoktasi(orta)) || digerT.some((t) => t < bas && t >= kosu[i][0] - e.boy)) break;
        bas = kosu[i][0];
      }
      return [bas, son] as [number, number];
    };
    const a1 = acikligiBul(en.d1), a2 = acikligiBul(en.d2);
    const l1 = (a1[1] - a1[0]) * m, l2 = (a2[1] - a2[0]) * m;
    // Uçlar: iki kenarın ortalaması; ama eksen bir mesnede (kolon/perde) daha önce giriyorsa orada biter.
    // (Cephede kolonla aynı hizadaki kenar kolon boyunca devam eder; ortalama boyu şişirir.)
    let bas = (a1[0] + a2[0]) / 2, son = (a1[1] + a2[1]) / 2;
    const orta = (Math.max(a1[0], a2[0]) + Math.min(a1[1], a2[1])) / 2;
    const O = eksenNoktasi(0);
    let mesnetBas = false, mesnetSon = false;
    let basMesnet = -1, sonMesnet = -1;
    mesnetler.forEach((s, si) => {
      for (const [t0, t1] of dogruCokgenAraliklari(O, { x: ux, y: uy }, s)) {
        if (t1 <= bas || t0 >= son) continue;
        if (t0 >= orta && t0 < son) { son = t0; mesnetSon = true; sonMesnet = si; }
        else if (t1 <= orta && t1 > bas) { bas = t1; mesnetBas = true; basMesnet = si; }
      }
    });
    // Mesnede girmeden biten uç, mesnede birkaç cm kala bitiyorsa da o mesnede oturur
    const yakinMesnet = (t: number) => {
      const p = eksenNoktasi(t);
      let en = -1, ed = 3 * cmBirim;
      mesnetler.forEach((s, si) => { const d = cokgenUzakligi(p, s); if (d < ed) { ed = d; en = si; } });
      return en;
    };
    if (basMesnet < 0) basMesnet = yakinMesnet(bas);
    if (sonMesnet < 0) sonMesnet = yakinMesnet(son);
    const boy = (son - bas) * m;
    const fark = Math.abs(l1 - l2);
    const aciklanan = fark <= 0.05 * Math.max(l1, l2) + 0.02 || ((mesnetBas || mesnetSon) && boy <= Math.max(l1, l2) + 0.02 && boy >= Math.min(l1, l2) - 0.02);
    const k: Kiris = {
      ad: e.ad, b: e.a!, h: e.b!, boy, kenarBoylari: [l1, l2],
      eksen: [eksenNoktasi(bas), eksenNoktasi(son)],
      mesnetler: [basMesnet, sonMesnet],
      handles: [...new Set([...en.d1, ...en.d2].map((h) => cizgiler[h.p.ci].h))],
      guven: aciklanan ? "yuksek" : "orta",
    };
    if (!aciklanan) k.not = `İki kenar boyu farklı (${l1.toFixed(2)} / ${l2.toFixed(2)} m); eksen boyu ${boy.toFixed(2)} m alındı.`;
    sonuc.push(k);
  }
  return sonuc;
}

// ------------------------------------------------------------------------------------
// Döşeme: ızgara üzerinde kapalı bölgeler
// ------------------------------------------------------------------------------------
type BolgeSonucu = {
  brutAlan: number;
  dosemeler: Doseme[];
  bosluklar: { alan: number; merkez: Nokta }[];
  disAlanlar: { alan: number; merkez: Nokta }[];
  /** Dış sınırın kapladığı alan (boşluklar dahil, m²) ve çevresi (m) */
  disKonturAlani: number;
  disCevre: number;
  /** Boşluk (merdiven, şaft) kenarlarının toplam uzunluğu (m) */
  boslukCevresi: number;
  /** Dış sınır çokgenleri (çizim birimi) */
  disKonturlar: Nokta[][];
  /** Bir noktanın sınıfı: bina (döşeme/eleman), boşluk ya da dış */
  sinif: (p: Nokta) => "bina" | "bosluk" | "dis";
};

/**
 * Izgara (raster) ile bölge analizi.
 * etiketNoktalari: döşeme etiketleri; elemanNoktalari: kolon/perde/kiriş iç noktaları (bunların
 * bulunduğu bölgeler binaya aittir). tumIcSayilir: true ise (radye) dış sınır içindeki her şey sayılır.
 */
export function bolgeleriOlc(
  cizgiler: Cizgi[], kutu: Kutu, cmBirim: number, m: number,
  dosemeEtiketleri: { ad: string; x: number; y: number; kalinlik?: number }[],
  elemanNoktalari: Nokta[], yapisalCizgiler: Set<Cizgi>, tumIcSayilir: boolean,
): BolgeSonucu {
  const W = kutu.x1 - kutu.x0, H = kutu.y1 - kutu.y0;
  let c = 0.5 * cmBirim;
  if ((W / c) * (H / c) > 9e6) c = Math.sqrt((W * H) / 9e6);
  const nx = Math.ceil(W / c) + 2, ny = Math.ceil(H / c) + 2;
  const N = nx * ny;
  const ix = (x: number) => Math.floor((x - kutu.x0) / c) + 1;
  const iy = (y: number) => Math.floor((y - kutu.y0) / c) + 1;
  const hucreMerkez = (i: number): Nokta => ({ x: kutu.x0 + ((i % nx) - 0.5) * c, y: kutu.y0 + (Math.floor(i / nx) - 0.5) * c });

  // 1) Süs (etiket çerçevesi, kot simgesi) ayıklama: küçük ve yapıya dokunmayan çizgi grupları
  const sahip = new Int32Array(N).fill(-1);
  const kume = new Kume(cizgiler.length);
  const ciz = (ci: number, isaretle: (h: number) => void) => {
    const p = cizgiler[ci].p, n = p.length, son = cizgiler[ci].kapali ? n : n - 1;
    for (let i = 0; i < son; i++) {
      const a = p[i], b = p[(i + 1) % n];
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      const adim = Math.max(1, Math.ceil(l / (0.5 * c)));
      for (let s = 0; s <= adim; s++) {
        const x = a.x + ((b.x - a.x) * s) / adim, y = a.y + ((b.y - a.y) * s) / adim;
        const cx = ix(x), cy = iy(y);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const gx = cx + dx, gy = cy + dy;
          if (gx >= 0 && gy >= 0 && gx < nx && gy < ny) isaretle(gy * nx + gx);
        }
      }
    }
  };
  for (let ci = 0; ci < cizgiler.length; ci++) ciz(ci, (h) => { if (sahip[h] < 0) sahip[h] = ci; else kume.birlestir(sahip[h], ci); });
  const grupKutu = new Map<number, Kutu>();
  const grupYapisal = new Set<number>();
  cizgiler.forEach((cz, ci) => {
    const r = kume.bul(ci);
    const k = kutuBul(cz.p);
    const o = grupKutu.get(r);
    grupKutu.set(r, o ? { x0: Math.min(o.x0, k.x0), y0: Math.min(o.y0, k.y0), x1: Math.max(o.x1, k.x1), y1: Math.max(o.y1, k.y1) } : k);
    if (yapisalCizgiler.has(cz)) grupYapisal.add(r);
  });
  const susEsigi = 150 * cmBirim;
  const sus = (ci: number) => {
    const r = kume.bul(ci);
    if (grupYapisal.has(r)) return false;
    const k = grupKutu.get(r)!;
    return Math.hypot(k.x1 - k.x0, k.y1 - k.y0) < susEsigi;
  };
  const engel = new Uint8Array(N);
  for (let ci = 0; ci < cizgiler.length; ci++) if (!sus(ci)) ciz(ci, (h) => { engel[h] = 1; });

  // 2) Dışarıyı doldur, kalan boşlukları bölgelere ayır (4-komşuluk)
  const bolge = new Int32Array(N).fill(-2); // -2: atanmadı, -1: dış
  const kuyruk = new Int32Array(N);
  const doldur = (bas: number, deger: number) => {
    let q0 = 0, q1 = 0;
    kuyruk[q1++] = bas; bolge[bas] = deger;
    let sayi = 0, sx = 0, sy = 0;
    while (q0 < q1) {
      const h = kuyruk[q0++];
      sayi++; sx += h % nx; sy += Math.floor(h / nx);
      const x = h % nx, y = (h - x) / nx;
      if (x > 0) { const k = h - 1; if (!engel[k] && bolge[k] === -2) { bolge[k] = deger; kuyruk[q1++] = k; } }
      if (x < nx - 1) { const k = h + 1; if (!engel[k] && bolge[k] === -2) { bolge[k] = deger; kuyruk[q1++] = k; } }
      if (y > 0) { const k = h - nx; if (!engel[k] && bolge[k] === -2) { bolge[k] = deger; kuyruk[q1++] = k; } }
      if (y < ny - 1) { const k = h + nx; if (!engel[k] && bolge[k] === -2) { bolge[k] = deger; kuyruk[q1++] = k; } }
    }
    return { sayi, sx, sy };
  };
  for (let x = 0; x < nx; x++) for (const y of [0, ny - 1]) { const h = y * nx + x; if (!engel[h] && bolge[h] === -2) doldur(h, -1); }
  for (let y = 0; y < ny; y++) for (const x of [0, nx - 1]) { const h = y * nx + x; if (!engel[h] && bolge[h] === -2) doldur(h, -1); }
  const bolgeler: { sayi: number; merkez: Nokta }[] = [];
  for (let h = 0; h < N; h++) {
    if (engel[h] || bolge[h] !== -2) continue;
    const r = doldur(h, bolgeler.length);
    bolgeler.push({ sayi: r.sayi, merkez: { x: kutu.x0 + (r.sx / r.sayi - 0.5) * c, y: kutu.y0 + (r.sy / r.sayi - 0.5) * c } });
  }
  const hucreAlani = c * c * m * m;

  // 3) Bölgeleri sınıflandır
  const noktaBolgesi = (p: Nokta, yaricap: number): number => {
    const cx = ix(p.x), cy = iy(p.y);
    const R = Math.ceil(yaricap / c);
    for (let r = 0; r <= R; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const gx = cx + dx, gy = cy + dy;
      if (gx < 0 || gy < 0 || gx >= nx || gy >= ny) continue;
      const b = bolge[gy * nx + gx];
      if (b >= 0) return b;
      if (b === -1 && r === 0) return -1;
    }
    return -1;
  };
  const dosemeBolgesi = new Map<number, { ad: string; kalinlik?: number }>();
  for (const d of dosemeEtiketleri) {
    const b = noktaBolgesi(d, 2 * cmBirim);
    if (b >= 0 && !dosemeBolgesi.has(b)) dosemeBolgesi.set(b, d);
  }
  const elemanBolgesi = new Set<number>();
  for (const p of elemanNoktalari) { const b = noktaBolgesi(p, 1 * cmBirim); if (b >= 0) elemanBolgesi.add(b); }

  // Komşuluk: engel şeritlerinin iki yanındaki bölgeler (yatay ve düşey tarama)
  const disKomsu = new Set<number>();
  const azamiSerit = 8;
  const engelPayi = new Float32Array(N); // her engel hücresinin binaya ait payı (0, 0.5, 1)
  const engelSayac = new Uint8Array(N);
  const sinifi = (b: number) => (b === -1 ? "dis" : tumIcSayilir || dosemeBolgesi.has(b) || elemanBolgesi.has(b) ? "bina" : "etiketsiz");
  const tara = (bas: number, adim: number, uzunluk: number) => {
    let i = 0;
    while (i < uzunluk) {
      const h = bas + i * adim;
      if (!engel[h]) { i++; continue; }
      let j = i;
      while (j < uzunluk && engel[bas + j * adim]) j++;
      const sol = i > 0 ? bolge[bas + (i - 1) * adim] : -1;
      const sag = j < uzunluk ? bolge[bas + j * adim] : -1;
      if (j - i <= azamiSerit) {
        if (sol === -1 && sag >= 0) disKomsu.add(sag);
        if (sag === -1 && sol >= 0) disKomsu.add(sol);
        const s1 = sinifi(sol), s2 = sinifi(sag);
        const pay = (s1 === "bina" ? 0.5 : 0) + (s2 === "bina" ? 0.5 : 0);
        for (let k = i; k < j; k++) { const hh = bas + k * adim; engelPayi[hh] += pay; engelSayac[hh]++; }
      }
      i = j;
    }
  };
  for (let y = 0; y < ny; y++) tara(y * nx, 1, nx);
  for (let x = 0; x < nx; x++) tara(x, nx, ny);

  // Etiketsiz bölgeler: dışa değmeyen büyük olanlar boşluk, küçük/ince olanlar binaya dahil
  const bosluklar: { alan: number; merkez: Nokta }[] = [];
  const disAlanlar: { alan: number; merkez: Nokta }[] = [];
  const binaya = new Set<number>([...dosemeBolgesi.keys(), ...elemanBolgesi]);
  const boslukBolgesi = new Set<number>();
  bolgeler.forEach((b, i) => {
    if (binaya.has(i)) return;
    const alan = b.sayi * hucreAlani;
    if (tumIcSayilir) { binaya.add(i); return; }
    if (disKomsu.has(i)) { if (alan > 0.25) disAlanlar.push({ alan, merkez: b.merkez }); return; }
    if (alan >= 0.05) { bosluklar.push({ alan, merkez: b.merkez }); boslukBolgesi.add(i); }
    else binaya.add(i);
  });
  // Brüt alan: binaya ait bölgeler + engel hücrelerinin binaya düşen payı
  let hucre = 0;
  for (const i of binaya) hucre += bolgeler[i].sayi;
  for (let h = 0; h < N; h++) {
    if (!engel[h]) continue;
    if (engelSayac[h]) {
      // Payı yeniden hesapla (binaya sonradan eklenen küçük bölgeler için yaklaşık; çoğunlukla aynı)
      hucre += engelPayi[h] / engelSayac[h];
    } else {
      // Kalın düğüm noktaları: çevresinde binaya ait bölge varsa sayılır
      const x = h % nx, y = (h - x) / nx;
      let var_ = false;
      for (let d = 1; d <= azamiSerit && !var_; d++) for (const [ddx, ddy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
        const gx = x + ddx, gy = y + ddy;
        if (gx < 0 || gy < 0 || gx >= nx || gy >= ny) continue;
        const b = bolge[gy * nx + gx];
        if (b >= 0 && binaya.has(b)) { var_ = true; break; }
      }
      if (var_) hucre += 1;
    }
  }
  void hucreMerkez;
  const dosemeler: Doseme[] = [...dosemeBolgesi.entries()].map(([b, d]) => ({ ad: d.ad, kalinlik: d.kalinlik, alan: bolgeler[b].sayi * hucreAlani, merkez: bolgeler[b].merkez }));

  // 4) Bina maskesi → sınır çokgenleri (kenar kalıbı, radye çevresi)
  const icMi = (h: number) => {
    if (!engel[h]) return bolge[h] >= 0 && binaya.has(bolge[h]);
    if (engelSayac[h]) return engelPayi[h] / engelSayac[h] >= 0.5 - 1e-6;
    const x = h % nx, y = (h - x) / nx;
    for (let d = 1; d <= azamiSerit; d++) for (const [ddx, ddy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
      const gx = x + ddx, gy = y + ddy;
      if (gx < 0 || gy < 0 || gx >= nx || gy >= ny) continue;
      const b = bolge[gy * nx + gx];
      if (b >= 0 && binaya.has(b)) return true;
    }
    return false;
  };
  const maske = new Uint8Array(N);
  for (let h = 0; h < N; h++) if (icMi(h)) maske[h] = 1;
  let disKonturAlani = 0, disCevre = 0, boslukCevresi = 0;
  const disKonturlar: Nokta[][] = [];
  const minAlan = 0.05 / (m * m); // çizim birimi²
  for (const d of sinirDonguleri(maske, nx, ny)) {
    const w = sadelestir(d.map((q) => ({ x: kutu.x0 + (q.x - 1) * c, y: kutu.y0 + (q.y - 1) * c })), 1.5 * c);
    const a = cokgenIsaretliAlan(w);
    if (Math.abs(a) < minAlan) continue;
    const l = cokgenCevresi(w) * m;
    if (a > 0) { disKonturAlani += a * m * m; disCevre += l; disKonturlar.push(w); } else boslukCevresi += l;
  }
  const sinif = (p: Nokta): "bina" | "bosluk" | "dis" => {
    const gx = ix(p.x), gy = iy(p.y);
    if (gx < 0 || gy < 0 || gx >= nx || gy >= ny) return "dis";
    // Çizgi üstüne denk gelirse en yakın boş hücreye bak
    for (let r = 0; r <= azamiSerit; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = gx + dx, y = gy + dy;
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      const h = y * nx + x;
      if (engel[h]) continue;
      const b = bolge[h];
      return b >= 0 && binaya.has(b) ? "bina" : b >= 0 && boslukBolgesi.has(b) ? "bosluk" : "dis";
    }
    return maske[gy * nx + gx] ? "bina" : "dis";
  };
  return { brutAlan: hucre * hucreAlani, dosemeler, bosluklar, disAlanlar, disKonturAlani, disCevre, boslukCevresi, disKonturlar, sinif };
}

// ------------------------------------------------------------------------------------
// Temaslar (kalıp minhaları): kolon-kolon/perde ortak yüzleri, kiriş uçları, kiriş yanındaki döşeme
// ------------------------------------------------------------------------------------
function temaslariBul(dusey: DuseyEleman[], kirisler: Kiris[], sinif: (p: Nokta) => "bina" | "bosluk" | "dis", cmBirim: number, m: number) {
  const tol = 1.5 * cmBirim;
  const kenarlar = (p: Nokta[]) => p.map((a, i) => [a, p[(i + 1) % p.length]] as [Nokta, Nokta]);
  // 1) Bitişik düşey elemanların ortak yüzleri kalıp almaz
  for (let i = 0; i < dusey.length; i++) {
    let ortak = 0;
    for (const [a, b] of kenarlar(dusey[i].sekil)) {
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l < 1e-9) continue;
      const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
      const araliklar: [number, number][] = [];
      for (let j = 0; j < dusey.length; j++) {
        if (j === i) continue;
        for (const [c, d] of kenarlar(dusey[j].sekil)) {
          const dist = (q: Nokta) => Math.abs((q.x - a.x) * uy - (q.y - a.y) * ux);
          if (dist(c) > tol || dist(d) > tol) continue;
          const tc = (c.x - a.x) * ux + (c.y - a.y) * uy, td = (d.x - a.x) * ux + (d.y - a.y) * uy;
          const t0 = Math.max(0, Math.min(tc, td)), t1 = Math.min(l, Math.max(tc, td));
          if (t1 > t0) araliklar.push([t0, t1]);
        }
      }
      araliklar.sort((x, y) => x[0] - y[0]);
      let son = -Infinity;
      for (const [t0, t1] of araliklar) { const bas = Math.max(t0, son); if (t1 > bas) ortak += t1 - bas; son = Math.max(son, t1); }
    }
    dusey[i].acikCevre = Math.max(0, dusey[i].acikCevre - ortak * m);
  }
  // 2) Kiriş uçları: mesnede (kolon/perde) ya da başka bir kirişin yanına saplanır
  for (const k of kirisler) {
    const uclar = [k.eksen[0], k.eksen[1]];
    k.mesnetler.forEach((mi, u) => {
      if (mi >= 0) { dusey[mi].saplananlar.push({ ad: k.ad, b: k.b, h: k.h }); return; }
      const p = uclar[u];
      for (const o of kirisler) {
        if (o === k) continue;
        const [a, b] = o.eksen;
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        if (l < 1e-9) continue;
        const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l;
        if (t < 0 || t > l) continue;
        const d = Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / l;
        if (Math.abs(d - (o.b * cmBirim) / 2) <= 3 * cmBirim) { (o.saplananlar ??= []).push({ ad: k.ad, b: k.b, h: k.h }); return; }
      }
    });
  }
  // 3) Kiriş yanlarında döşeme var mı (yoksa yan kalıp döşeme kalınlığı dahil tam yüksekliktir)
  for (const k of kirisler) {
    const [a, b] = k.eksen;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-9) { k.yanDoseme = [true, true]; continue; }
    const nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
    const of = (k.b / 2 + 4) * cmBirim;
    const yan = (isaret: number) => {
      let dos = 0, toplam = 0;
      for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        const p = { x: a.x + (b.x - a.x) * f + isaret * nx * of, y: a.y + (b.y - a.y) * f + isaret * ny * of };
        toplam++;
        if (sinif(p) === "bina") dos++;
      }
      return dos * 2 > toplam;
    };
    k.yanDoseme = [yan(1), yan(-1)];
  }
  void m;
}

/** Şeklin uzun kenarlarından birinin dışı (kenara dik, `of` kadar ötesi) bina dışında mı? */
function disaBakar(sekil: Nokta[], sinif: (p: Nokta) => "bina" | "bosluk" | "dis", of: number): boolean {
  const n = sekil.length;
  if (n < 3) return false;
  const cx = sekil.reduce((t, p) => t + p.x, 0) / n, cy = sekil.reduce((t, p) => t + p.y, 0) / n;
  const boylar = sekil.map((a, i) => Math.hypot(sekil[(i + 1) % n].x - a.x, sekil[(i + 1) % n].y - a.y));
  const enUzun = Math.max(...boylar);
  return sekil.some((a, i) => {
    if (boylar[i] < 0.5 * enUzun) return false;
    const b = sekil[(i + 1) % n];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    let nx = -(b.y - a.y) / boylar[i], ny = (b.x - a.x) / boylar[i];
    if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }
    return [0.25, 0.5, 0.75].filter((f) => sinif({ x: a.x + (b.x - a.x) * f + nx * of, y: a.y + (b.y - a.y) * f + ny * of }) === "dis").length >= 2;
  });
}

// ------------------------------------------------------------------------------------
// Görünüş ölçümü
// ------------------------------------------------------------------------------------
export function kalipPlaniniOlc(g: Geometri, v: Gorunus, cmBirim: number, m: number): GorunusOlcumu {
  const uyarilar: string[] = [];
  const cizgiler = gorunusCizgileri(g, v.kutu);
  const { kolonlar, perdeler, kullanilanSekiller, bulunamayan } = duseyElemanlariEsle(v.etiketler, cizgiler, cmBirim, m);
  const kirisCizgileri = cizgiler.filter((c) => !kullanilanSekiller.has(c));
  const cizgiPerde = cizgiPerdeleriniOlc(bulunamayan.filter((e) => e.tur === "perde" && e.a && e.b), kirisCizgileri, [...kolonlar, ...perdeler].map((e) => e.sekil), cmBirim, m);
  perdeler.push(...cizgiPerde.perdeler);
  const kalan = bulunamayan.filter((e) => !cizgiPerde.perdeler.some((p) => p.ad === e.ad));
  if (kalan.length) uyarilar.push(bulunamayanUyarisi(kalan));
  for (const el of [...kolonlar, ...perdeler]) if (el.guven === "dusuk" && el.not) uyarilar.push(`${el.ad}: ${el.not} Kontrol edin.`);
  const mesnetler = [...kolonlar, ...perdeler].map((e) => e.sekil);
  const kirisler = kirisleriOlc(v.etiketler, kirisCizgileri, mesnetler, cmBirim, m, uyarilar);

  // Yapısal çizgiler: eşleşen şekiller + kiriş ve çizgi perde kenarları (süs ayıklamada korunur)
  const yapisal = new Set<Cizgi>(kullanilanSekiller);
  const handleSet = new Set([...kirisler.flatMap((k) => k.handles), ...cizgiPerde.handles]);
  for (const c of cizgiler) if (handleSet.has(c.h)) yapisal.add(c);

  const dosemeEtiketleri = v.etiketler.filter((e) => e.tur === "doseme").map((e) => ({ ad: e.ad, x: e.x, y: e.y, kalinlik: e.kalinlik }));
  const elemanNoktalari: Nokta[] = [
    ...mesnetler.map((s) => {
      // Şeklin içinde kalan bir nokta: ağırlık merkezi (dışbükey kesitlerde içeride)
      const x = s.reduce((t, p) => t + p.x, 0) / s.length, y = s.reduce((t, p) => t + p.y, 0) / s.length;
      return { x, y };
    }),
    ...kirisler.map((k) => ({ x: (k.eksen[0].x + k.eksen[1].x) / 2, y: (k.eksen[0].y + k.eksen[1].y) / 2 })),
  ];
  const bolge = bolgeleriOlc(cizgiler, v.kutu, cmBirim, m, dosemeEtiketleri, elemanNoktalari, yapisal, false);
  temaslariBul([...kolonlar, ...perdeler], kirisler, bolge.sinif, cmBirim, m);
  for (const p of perdeler) p.cevrede = disaBakar(p.sekil, bolge.sinif, 10 * cmBirim);
  const kenarKirisBoyu = kirisler.reduce((t, k) => t + (k.yanDoseme ?? [true, true]).filter((x) => !x).length * k.boy, 0);

  const kalinliklar = bolge.dosemeler.filter((d) => d.kalinlik).map((d) => d.kalinlik!);
  const dosemeKalinligi = kalinliklar.length ? ortanca(kalinliklar) : null;
  const etiketsizDoseme = dosemeEtiketleri.filter((d) => !bolge.dosemeler.some((x) => x.ad === d.ad));
  if (etiketsizDoseme.length) uyarilar.push(`Kapalı bir alan içinde bulunamayan döşeme etiketleri: ${etiketsizDoseme.map((d) => d.ad).join(", ")}. Bu döşemelerin kenar çizgileri kapanmıyor olabilir.`);
  for (const d of bolge.disAlanlar) uyarilar.push(`Bina dışında etiketsiz kapalı alan (${d.alan.toFixed(2)} m²) sayılmadı.`);

  // Döşeme etiketlerinin yanındaki üst/alt kot ("-1.80 / -1.92")
  const kotlar = gorunusYazilari(g, v.kutu).map((y) => ({ y, kot: /^\s*([+\-±]?)\s?(\d{1,3}[.,]\d{2})\s*$/.exec(y.t) })).filter((x) => x.kot);
  const dosemeKotlari: { ust: number; alt: number }[] = [];
  for (const d of v.etiketler.filter((e) => e.tur === "doseme")) {
    const yakin = kotlar.filter(({ y }) => Math.hypot(y.mx - d.x, y.my - d.y) < 8 * d.boy).map(({ kot, y }) => ({ v: (kot![1] === "-" ? -1 : 1) * Number(kot![2].replace(",", ".")), y: y.my, x: y.mx }));
    const sirali = yakin.sort((a, b) => b.y - a.y);
    if (sirali.length >= 2 && sirali[0].v > sirali[1].v) dosemeKotlari.push({ ust: sirali[0].v, alt: sirali[1].v });
  }

  return {
    gorunusId: v.id, baslik: v.baslik,
    kolonlar, perdeler, kirisler,
    dosemeler: bolge.dosemeler,
    brutAlan: bolge.brutAlan, bosluklar: bolge.bosluklar, disAlanlar: bolge.disAlanlar,
    dosemeKalinligi, dosemeKotlari,
    disKonturAlani: bolge.disKonturAlani, disCevre: bolge.disCevre, boslukCevresi: bolge.boslukCevresi, kenarKirisBoyu,
    uyarilar,
  };
}

export type TemelOlcumu = {
  gorunusId: string;
  baslik: string;
  /** Radye brüt alanı (m²) */
  alan: number;
  /** Kalınlık (cm): "d=60cm" yazısından */
  kalinlik: number | null;
  /** Üst ve alt kot (yazılardan) */
  ustKot: number | null;
  altKot: number | null;
  /** Radye çevresi (m) — kenar kalıbı */
  cevre: number;
  uyarilar: string[];
};

/** Radye temel planı: dış sınır içindeki alan ve kalınlık. */
export function temelPlaniniOlc(g: Geometri, v: Gorunus, cmBirim: number, m: number): TemelOlcumu {
  const uyarilar: string[] = [];
  const cizgiler = gorunusCizgileri(g, v.kutu);
  const { kullanilanSekiller } = duseyElemanlariEsle(v.etiketler, cizgiler, cmBirim, m);
  const bolge = bolgeleriOlc(cizgiler, v.kutu, cmBirim, m, [], [], new Set(kullanilanSekiller), true);
  const yazilar = gorunusYazilari(g, v.kutu);
  let kalinlik: number | null = null;
  for (const y of yazilar) {
    const k = /(?:^|[^A-Za-z])[dhDH]\s*=\s*(\d{2,3})\s*(?:cm)?/.exec(y.t) ?? /RADYE.*?\(\s*(\d{2,3})\s*cm\s*\)/i.exec(y.t);
    if (k) { kalinlik = Number(k[1]); break; }
  }
  // Radye etiketinin yanındaki kot çifti
  const radyeYazisi = yazilar.find((y) => /RADYE/i.test(y.t));
  let ustKot: number | null = null, altKot: number | null = null;
  if (radyeYazisi) {
    const yakin = yazilar.map((y) => ({ y, m: /^\s*([+\-±]?)\s?(\d{1,3}[.,]\d{2})\s*$/.exec(y.t) }))
      .filter((x) => x.m && Math.hypot(x.y.mx - radyeYazisi.mx, x.y.my - radyeYazisi.my) < 10 * radyeYazisi.boy)
      .map((x) => ({ v: (x.m![1] === "-" ? -1 : 1) * Number(x.m![2].replace(",", ".")), y: x.y.my }))
      .sort((a, b) => b.y - a.y);
    if (yakin.length >= 2 && yakin[0].v > yakin[1].v) { ustKot = yakin[0].v; altKot = yakin[1].v; }
  }
  if (!kalinlik && ustKot !== null && altKot !== null) kalinlik = Math.round((ustKot - altKot) * 100);
  if (!kalinlik) uyarilar.push("Radye kalınlığı çizimde bulunamadı.");
  return { gorunusId: v.id, baslik: v.baslik, alan: bolge.brutAlan, kalinlik, ustKot, altKot, cevre: bolge.disCevre + bolge.boslukCevresi, uyarilar };
}

/**
 * Birim kalibrasyonu: etiketteki ölçü (cm) ile çizilen kesit karşılaştırılarak 1 cm'nin kaç çizim
 * birimi olduğu bulunur. INSUNITS boş/yanlış olsa da doğru birim seçilir.
 */
export function birimBul(g: Geometri, gorunusler: Gorunus[]): { cmBirim: number; kaynak: string } {
  const insunits: Record<number, number> = { 1: 1 / 2.54, 4: 10, 5: 1, 6: 0.01 };
  const ornek = [...gorunusler.filter((v) => v.tur === "kalip"), ...gorunusler.filter((v) => v.tur === "aplikasyon")].slice(0, 4);
  if (!ornek.length) return { cmBirim: insunits[g.insunits] ?? 1, kaynak: g.insunits ? "INSUNITS" : "varsayılan (cm)" };
  const cizgiler = ornek.map((v) => gorunusCizgileri(g, v.kutu));
  // Bilinen birimlerin yanında, kâğıt ölçeğinde çizilmiş paftalar için (ör. 1/50 ölçekte metre: 1 birim
  // = 50 m) ölçek etiket–şekil oranlarından tahmin edilir; aday ne olursa olsun puanı eşleşen kolon sayısı.
  const adaylar = [1, 10, 0.01, 1 / 2.54, ...olcekAdaylari(ornek, cizgiler)];
  let en = { cm: insunits[g.insunits] ?? 1, sayi: -1 };
  for (const cm of adaylar) {
    let sayi = 0;
    ornek.forEach((v, i) => {
      sayi += duseyElemanlariEsle(v.etiketler, cizgiler[i], cm, 0.01 / cm).kolonlar.filter((k) => k.etiketOlcu).length;
    });
    if (sayi > en.sayi || (sayi === en.sayi && cm === insunits[g.insunits])) en = { cm, sayi };
  }
  return { cmBirim: en.cm, kaynak: en.sayi > 0 ? "etiket ölçüleri ile çizim karşılaştırması" : "INSUNITS" };
}

/**
 * Ölçeği bilinmeyen paftalar için aday "cm başına çizim birimi" değerleri: her ölçülü kolon/perde
 * etiketinin yakınındaki kapalı şekillerden en/boy oranı etiketle tutanların ölçek oranı toplanır,
 * en sık görülen birkaç değer döner (log ölçekte %2'lik kovalar).
 */
function olcekAdaylari(ornek: Gorunus[], cizgiler: Cizgi[][]): number[] {
  const kova = new Map<number, { n: number; toplam: number }>();
  ornek.forEach((v, i) => {
    const sekiller = cizgiler[i].filter((c) => c.kapali && c.p.length >= 4).map((c) => {
      const k = kutuBul(c.p);
      return { w: k.x1 - k.x0, h: k.y1 - k.y0, x: (k.x0 + k.x1) / 2, y: (k.y0 + k.y1) / 2 };
    }).filter((s) => s.w > 0 && s.h > 0);
    for (const e of v.etiketler) {
      if (e.tur === "kiris" || e.tur === "doseme" || !e.a || !e.b || e.a === e.b) continue; // kare kesit oran ayırt etmez
      const r = 15 * (e.boy || 0);
      for (const s of sekiller) {
        if (!r || Math.hypot(s.x - e.x, s.y - e.y) > r) continue;
        for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) {
          const o1 = s.w / a, o2 = s.h / b;
          if (Math.abs(o1 - o2) > 0.03 * o1) continue;
          const anahtar = Math.round(Math.log(o1) / Math.log(1.02));
          const x = kova.get(anahtar) ?? { n: 0, toplam: 0 };
          x.n++; x.toplam += o1;
          kova.set(anahtar, x);
        }
      }
    }
  });
  return [...kova.values()].filter((x) => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 4).map((x) => x.toplam / x.n);
}
