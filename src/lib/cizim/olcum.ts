/**
 * Çizimden KESİN ÖLÇÜ çıkarma (saf TypeScript, yapay zeka yok).
 *
 * Girdi: LibreDWG'nin okuduğu çizim veritabanı (DWG veya DXF). Çıktı: katman
 * bazında çizgi uzunlukları, kapalı şekil alanları, dik dörtgen ölçüleri, blok
 * sayıları, tarama alanları ve yazı örnekleri (CizimOzeti).
 *
 * - Bloklar (INSERT) açılır: blok içindeki geometri, ölçek ve dizi (array)
 *   tekrarıyla çarpılarak sayılır. Blok içinde "0" katmanındaki nesneler bloğun
 *   yerleştirildiği katmana yazılır (AutoCAD davranışı).
 * - Kâğıt alanı (layout) nesneleri sayılmaz; yalnızca model alanı.
 * - Ölçüler çizim birimindedir; metreye çevirme tarayıcıda yapılır.
 */
import type { CizimOzeti, KatmanOzeti } from "./tipler";

// LibreDWG veritabanından kullandığımız alanların sade tipleri.
type P = { x: number; y: number; z?: number };
type Varlik = {
  type: string;
  layer?: string;
  isInPaperSpace?: boolean;
  // ortak olmayan alanlar
  [k: string]: unknown;
};
type BlokKaydi = { name: string; entities?: Varlik[] };
type KatmanKaydi = { name: string; off?: boolean; frozen?: boolean };
export type CizimVeritabani = {
  header?: { INSUNITS?: number; ACADVER?: string; [k: string]: unknown };
  entities: Varlik[];
  tables: { BLOCK_RECORD: { entries: BlokKaydi[] }; LAYER: { entries: KatmanKaydi[] } };
};

// ---------------- Toplayıcı ----------------
class Toplam {
  varlik = 0;
  uzunluk = 0;
  kapaliAdet = 0;
  kapaliAlan = 0;
  kapaliCevre = 0;
  taramaAdet = 0;
  taramaAlan = 0;
  dik = new Map<string, { a: number; b: number; adet: number }>();
  daire = new Map<string, { cap: number; adet: number }>();
  blok = new Map<string, number>();
  yazi = new Set<string>();

  /** Başka bir toplamı ölçek ve tekrar sayısıyla ekler. */
  ekle(t: Toplam, sx = 1, sy = 1, tekrar = 1) {
    const ls = (sx + sy) / 2;
    const as = sx * sy;
    this.varlik += t.varlik * tekrar;
    this.uzunluk += t.uzunluk * ls * tekrar;
    this.kapaliAdet += t.kapaliAdet * tekrar;
    this.kapaliAlan += t.kapaliAlan * as * tekrar;
    this.kapaliCevre += t.kapaliCevre * ls * tekrar;
    this.taramaAdet += t.taramaAdet * tekrar;
    this.taramaAlan += t.taramaAlan * as * tekrar;
    for (const d of t.dik.values()) this.dikEkle(d.a * sx, d.b * sy, d.adet * tekrar);
    for (const d of t.daire.values()) this.daireEkle(d.cap * ls, d.adet * tekrar);
    for (const [ad, n] of t.blok) this.blok.set(ad, (this.blok.get(ad) ?? 0) + n * tekrar);
  }
  dikEkle(a: number, b: number, adet = 1) {
    const [k, u] = a <= b ? [a, b] : [b, a];
    const kk = yuvarla(k), uu = yuvarla(u);
    const anahtar = `${kk}x${uu}`;
    const v = this.dik.get(anahtar) ?? { a: kk, b: uu, adet: 0 };
    v.adet += adet;
    this.dik.set(anahtar, v);
  }
  daireEkle(cap: number, adet = 1) {
    const c = yuvarla(cap);
    const v = this.daire.get(String(c)) ?? { cap: c, adet: 0 };
    v.adet += adet;
    this.daire.set(String(c), v);
  }
}

/** Kayan nokta gürültüsünü atmak için 3 ondalık (çizim biriminde). */
const yuvarla = (n: number) => Math.round(n * 1000) / 1000;
const sayi = (v: unknown, varsayilan = 0) => (typeof v === "number" && Number.isFinite(v) ? v : varsayilan);
const nokta = (v: unknown): P | null => {
  const p = v as P | undefined;
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
};

// ---------------- Geometri ----------------
type Kose = { x: number; y: number; bulge?: number };

/** Bulge'lu polyline: uzunluk ve işaretli alan (bulge yayları dahil). */
function polylineOlc(k: Kose[], kapali: boolean) {
  let uzunluk = 0;
  let alan2 = 0; // shoelace × 2
  let yayAlan = 0;
  const n = k.length;
  const son = kapali ? n : n - 1;
  for (let i = 0; i < son; i++) {
    const p = k[i], q = k[(i + 1) % n];
    const c = Math.hypot(q.x - p.x, q.y - p.y);
    const b = p.bulge ?? 0;
    if (Math.abs(b) > 1e-9 && c > 0) {
      const th = 4 * Math.atan(Math.abs(b));
      const r = c / (2 * Math.sin(th / 2));
      uzunluk += th * r;
      yayAlan += Math.sign(b) * (r * r / 2) * (th - Math.sin(th));
    } else uzunluk += c;
    alan2 += p.x * q.y - q.x * p.y;
  }
  const isaretli = alan2 / 2 + yayAlan;
  return { uzunluk, alan: kapali ? Math.abs(isaretli) : 0 };
}

/** 4 köşeli, yaysız, dik açılı kapalı şekil mi? Öyleyse kenar ölçüleri. */
function dikdortgenMi(k: Kose[]): [number, number] | null {
  let v = k;
  if (v.length === 5 && Math.hypot(v[0].x - v[4].x, v[0].y - v[4].y) < 1e-6) v = v.slice(0, 4);
  if (v.length !== 4 || v.some((p) => Math.abs(p.bulge ?? 0) > 1e-9)) return null;
  const kenar = (i: number) => ({ x: v[(i + 1) % 4].x - v[i].x, y: v[(i + 1) % 4].y - v[i].y });
  for (let i = 0; i < 4; i++) {
    const a = kenar(i), b = kenar((i + 1) % 4);
    const la = Math.hypot(a.x, a.y), lb = Math.hypot(b.x, b.y);
    if (la === 0 || lb === 0) return null;
    if (Math.abs((a.x * b.x + a.y * b.y) / (la * lb)) > 0.01) return null;
  }
  const a = kenar(0), b = kenar(1);
  return [Math.hypot(a.x, a.y), Math.hypot(b.x, b.y)];
}

const alanNoktalar = (k: P[]) => {
  let s = 0;
  for (let i = 0; i < k.length; i++) {
    const p = k[i], q = k[(i + 1) % k.length];
    s += p.x * q.y - q.x * p.y;
  }
  return Math.abs(s / 2);
};

/** Yay örnekleme (radyan). */
function yayNoktalari(m: P, r: number, a0: number, a1: number, ccw: boolean, ry = r, don = 0): P[] {
  let fark = ccw ? a1 - a0 : a0 - a1;
  while (fark <= 0) fark += Math.PI * 2;
  if (fark > Math.PI * 2 + 1e-9) fark = Math.PI * 2;
  const adim = Math.max(4, Math.ceil(fark / (Math.PI / 36)));
  const cos = Math.cos(don), sin = Math.sin(don);
  const sonuc: P[] = [];
  for (let i = 0; i <= adim; i++) {
    const a = a0 + (ccw ? 1 : -1) * (fark * i) / adim;
    const x = r * Math.cos(a), y = ry * Math.sin(a);
    sonuc.push({ x: m.x + x * cos - y * sin, y: m.y + x * sin + y * cos });
  }
  return sonuc;
}

type TaramaYolu = {
  boundaryPathTypeFlag?: number;
  vertices?: (P & { bulge?: number })[];
  isClosed?: boolean | number;
  edges?: Record<string, unknown>[];
};

/** Tarama sınırının alanı: polyline yolu veya kenar listesi (çizgi, yay, elips, spline). */
function taramaYoluAlani(y: TaramaYolu): number {
  if (Array.isArray(y.vertices) && y.vertices.length >= 3) return polylineOlc(y.vertices, true).alan;
  if (!Array.isArray(y.edges) || !y.edges.length) return 0;
  const pts: P[] = [];
  const yakin = (p: P | undefined, q: P | undefined) => !!p && !!q && Math.hypot(p.x - q.x, p.y - q.y) < 1e-6 * Math.max(1, Math.abs(p.x) + Math.abs(p.y));
  for (const e of y.edges) {
    let parca: P[] = [];
    const tip = sayi(e.type);
    if (tip === 1) {
      const s = nokta(e.start), t = nokta(e.end);
      if (s && t) parca = [s, t];
    } else if (tip === 2 || tip === 3) {
      const m = nokta(e.center);
      if (!m) continue;
      const ccw = e.isCCW !== false && e.isCCW !== 0;
      let r = sayi(e.radius), ry = r, don = 0;
      if (tip === 3) {
        const uc = nokta(e.end);
        if (!uc) continue;
        r = Math.hypot(uc.x, uc.y);
        ry = r * sayi(e.lengthOfMinorAxis, 1);
        don = Math.atan2(uc.y, uc.x);
      }
      const a0 = sayi(e.startAngle), a1 = sayi(e.endAngle);
      // Saat yönündeki kenarlarda açılar DXF'te aynalanmış saklanır: iki yorumdan
      // önceki noktaya bağlananı seç.
      const secenekler = [yayNoktalari(m, r, a0, a1, true, ry, don), yayNoktalari(m, r, -a0, -a1, false, ry, don)];
      const onceki = pts[pts.length - 1];
      parca = ccw ? secenekler[0] : secenekler[1];
      if (onceki && !yakin(parca[0], onceki)) {
        const alt = secenekler.flatMap((s) => [s, [...s].reverse()]).find((s) => yakin(s[0], onceki));
        if (alt) parca = alt;
      }
    } else if (tip === 4) {
      const fit = (e.fitDatum as P[] | undefined) ?? [];
      const cp = (e.controlPoints as P[] | undefined) ?? [];
      parca = (fit.length >= 2 ? fit : cp).filter((p) => nokta(p));
    }
    if (!parca.length) continue;
    const onceki = pts[pts.length - 1];
    if (onceki && !yakin(parca[0], onceki) && yakin(parca[parca.length - 1], onceki)) parca = [...parca].reverse();
    pts.push(...(yakin(parca[0], onceki) ? parca.slice(1) : parca));
  }
  return pts.length >= 3 ? alanNoktalar(pts) : 0;
}

function taramaAlani(yollar: TaramaYolu[]): number {
  const alanlar = yollar.map((y) => {
    const a = taramaYoluAlani(y);
    return { a, d: y.boundaryPathTypeFlag ?? 0 };
  }).filter((x) => x.a > 0);
  if (!alanlar.length) return 0;
  if (alanlar.length === 1) return alanlar[0].a;
  // En büyük yol dış sınırdır; diğerleri (adalar, boşluklar) düşülür.
  alanlar.sort((x, y) => y.a - x.a);
  const dis = alanlar[0].a;
  const ic = alanlar.slice(1).reduce((t, x) => t + x.a, 0);
  return ic < dis ? dis - ic : alanlar.reduce((t, x) => t + x.a, 0);
}

// ---------------- Yazı temizleme ----------------
function yaziTemizle(t: unknown): string {
  if (typeof t !== "string") return "";
  return t
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\P/g, " ")
    .replace(/\\[A-OQ-Za-z][^;\\{}]*;/g, "")
    .replace(/\\[LlOoKk]/g, "")
    .replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°").replace(/%%[pP]/g, "±")
    .replace(/[{}ÿ]/g, "")
    .replace(/ƒ/g, "Ø") // Türk statik programlarının yazı tipinde ƒ, çap (Ø) işaretidir
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

// ---------------- Yazı seçimi ----------------
/**
 * Metraj için anlamlı yazıları seçer: eleman etiketleri ("S101 (35/60)"), başlıklar
 * ("ZEMİN KAT KALIP PLANI"), kalınlıklar ("d=12cm"), kotlar ("+3.88"), donatılar ("12Ø16 l=425"),
 * mahal adları. Ölçü rakamları gibi tek başına anlamsız sayılar atılır.
 */
const ETIKET = /^[A-ZÇĞİÖŞÜ]{1,3}\s?-?\d{1,4}[a-z]?\s*\(?\s*\d+([.,]\d+)?\s*[/xX×]\s*\d+/;
const BASLIK = /(KAT|PLAN|KES[İI]T|G[ÖO]R[ÜU]N[ÜU][ŞS]|DETAY|TEMEL|RADYE|KUYU|KAZIK|ANKRAJ|[İI]KSA|MERD[İI]VEN|[ÇC]ATI|BODRUM|ZEM[İI]N|NORMAL|TABLO|APL[İI]KASYON|KALIP|PERDE|KOLON|K[İI]R[İI][ŞS]|D[ÖO][ŞS]EME|KAZI|DOLGU|YALITIM|DUVAR)/i;
// Kesit altındaki yalın ölçü yazısı: "35/60", "(30x50)"
const KESIT_OLCUSU = /^\(?\s*\d{2,3}\s*[/xX×]\s*\d{2,4}\s*\)?$/;
const KALINLIK = /(^|[^a-z])[dhb]\s*=\s*\d/i;
const KOT = /^[+±-]?\s?\d{1,3}[.,]\d{2}$/;
const DONATI = /\d+\s*Ø\s*\d+|Ø\s?\d+\s*\/\s*\d+/;
const MAHAL = /m²|m2\b|SALON|OTURMA|YATAK|ODA\b|BANYO|\bWC\b|MUTFAK|ANTRE|HOL\b|BALKON|TERAS|DEPO|KAZAN|SI[ĞG]INAK|OTOPARK|D[ÜU]KKAN|OF[İI]S|KOR[İI]DOR|EBEVEYN|GİYİNME|ÇAMAŞIR|K[İI]LER|AS[ÖO]NS[ÖO]R/i;

export function metinleriSec(m: CizimOzeti["metinler"]): CizimOzeti["metinler"] {
  const kova: CizimOzeti["metinler"][] = [[], [], [], []];
  for (const x of m) {
    const t = x.t;
    if (t.length < 2) continue;
    if (ETIKET.test(t) || KESIT_OLCUSU.test(t) || (BASLIK.test(t) && t.length <= 70) || KALINLIK.test(t)) kova[0].push(x);
    else if (KOT.test(t) || MAHAL.test(t)) kova[1].push(x);
    else if (DONATI.test(t)) kova[2].push(x);
    else if (/[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(t) && t.length <= 60) kova[3].push(x);
  }
  return [...kova[0].slice(0, 900), ...kova[1].slice(0, 500), ...kova[2].slice(0, 1000), ...kova[3].slice(0, 300)];
}

// ---------------- Ana fonksiyon ----------------
type BlokOlcusu = Map<string, Toplam>; // katman → toplam ("0" = yerleştirildiği katmana)

export function cizimiOlc(db: CizimVeritabani, dosyaAdi: string, tur: "dwg" | "dxf"): CizimOzeti {
  const t0 = Date.now();
  const notlar = new Set<string>();
  const bloklar = new Map<string, BlokKaydi>();
  for (const b of db.tables.BLOCK_RECORD.entries) bloklar.set(b.name, b);
  const blokOnbellek = new Map<string, BlokOlcusu>();
  const islenen = new Set<string>();

  // Kapsam için nokta örnekleri (aykırı uçları atmak için yüzdelik kullanılır)
  const xs: number[] = [], ys: number[] = [];
  const noktaEkle = (p: P | null) => { if (p && xs.length < 200_000) { xs.push(p.x); ys.push(p.y); } };
  const sekiller: CizimOzeti["sekiller"] = [];
  const metinler: CizimOzeti["metinler"] = [];
  const metinGordum = new Set<string>();
  const metinEkle = (t: string, k: string, p: P | null) => {
    if (!t || !p || metinler.length >= 20_000) return;
    const a = `${t}|${Math.round(p.x)}|${Math.round(p.y)}`;
    if (metinGordum.has(a)) return;
    metinGordum.add(a);
    metinler.push({ t, k, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 });
  };

  /** Bir nesne listesini (model alanı veya blok içi) katman toplamlarına işler. */
  function isle(varliklar: Varlik[], hedef: (katman: string) => Toplam, ust: boolean, derinlik: number) {
    for (const e of varliklar) {
      if (e.isInPaperSpace) continue;
      const katman = String(e.layer ?? "0") || "0";
      const t = () => hedef(katman);
      switch (e.type) {
        case "LINE": {
          const s = nokta(e.startPoint), b = nokta(e.endPoint);
          if (!s || !b) break;
          const tt = t(); tt.varlik++; tt.uzunluk += Math.hypot(b.x - s.x, b.y - s.y);
          if (ust) { noktaEkle(s); noktaEkle(b); }
          break;
        }
        case "LWPOLYLINE":
        case "POLYLINE2D":
        case "POLYLINE3D": {
          const bayrak = sayi(e.flag);
          if (e.type === "POLYLINE2D" && bayrak & (16 | 64)) break; // mesh / polyface
          const k = ((e.vertices as Kose[] | undefined) ?? []).filter((v) => Number.isFinite(v?.x) && Number.isFinite(v?.y));
          if (k.length < 2) break;
          let kapali = e.type === "LWPOLYLINE" ? (bayrak & 512) !== 0 || (bayrak & 1) !== 0 : (bayrak & 1) !== 0;
          if (!kapali && k.length >= 4 && Math.hypot(k[0].x - k[k.length - 1].x, k[0].y - k[k.length - 1].y) < 1e-9) kapali = true;
          const o = polylineOlc(e.type === "POLYLINE3D" ? k.map((v) => ({ x: v.x, y: v.y })) : k, kapali);
          const tt = t(); tt.varlik++;
          if (kapali && o.alan > 0) {
            tt.kapaliAdet++; tt.kapaliAlan += o.alan; tt.kapaliCevre += o.uzunluk;
            const d = dikdortgenMi(k);
            if (d) {
              tt.dikEkle(d[0], d[1]);
              if (ust && sekiller.length < 5000) {
                const cx = k.slice(0, 4).reduce((t, v) => t + v.x, 0) / 4, cy = k.slice(0, 4).reduce((t, v) => t + v.y, 0) / 4;
                sekiller.push({ k: katman, x: yuvarla(cx), y: yuvarla(cy), a: yuvarla(Math.min(d[0], d[1])), b: yuvarla(Math.max(d[0], d[1])) });
              }
            }
          } else tt.uzunluk += o.uzunluk;
          if (ust) { noktaEkle(k[0]); noktaEkle(k[Math.floor(k.length / 2)]); }
          break;
        }
        case "CIRCLE": {
          const r = sayi(e.radius);
          if (r <= 0) break;
          const tt = t(); tt.varlik++; tt.kapaliAdet++;
          tt.kapaliAlan += Math.PI * r * r; tt.kapaliCevre += 2 * Math.PI * r; tt.daireEkle(2 * r);
          if (ust) noktaEkle(nokta(e.center));
          break;
        }
        case "ARC": {
          const r = sayi(e.radius);
          let fark = sayi(e.endAngle) - sayi(e.startAngle);
          while (fark <= 0) fark += Math.PI * 2;
          const tt = t(); tt.varlik++; tt.uzunluk += r * fark;
          break;
        }
        case "ELLIPSE": {
          const m = nokta(e.majorAxisEndPoint);
          if (!m) break;
          const a = Math.hypot(m.x, m.y), b = a * sayi(e.axisRatio, 1);
          let fark = sayi(e.endAngle, Math.PI * 2) - sayi(e.startAngle);
          while (fark <= 0) fark += Math.PI * 2;
          const tamCevre = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
          const tt = t(); tt.varlik++;
          if (fark >= Math.PI * 2 - 1e-6) { tt.kapaliAdet++; tt.kapaliAlan += Math.PI * a * b; tt.kapaliCevre += tamCevre; }
          else tt.uzunluk += tamCevre * (fark / (Math.PI * 2));
          break;
        }
        case "SPLINE": {
          const fit = (e.fitPoints as P[] | undefined) ?? [];
          const cp = (e.controlPoints as P[] | undefined) ?? [];
          const k = (fit.length >= 2 ? fit : cp).filter((p) => nokta(p));
          if (k.length < 2) break;
          const tt = t(); tt.varlik++; tt.uzunluk += polylineOlc(k, false).uzunluk;
          notlar.add("Eğri (spline) uzunlukları yaklaşık hesaplandı.");
          break;
        }
        case "HATCH": {
          const a = taramaAlani((e.boundaryPaths as TaramaYolu[] | undefined) ?? []);
          const tt = t(); tt.varlik++;
          if (a > 0) { tt.taramaAdet++; tt.taramaAlan += a; }
          break;
        }
        case "SOLID": {
          const k = [e.corner1, e.corner2, e.corner4 ?? e.corner3, e.corner3].map(nokta).filter((p): p is P => !!p);
          const tt = t(); tt.varlik++;
          if (k.length >= 3) { tt.taramaAdet++; tt.taramaAlan += alanNoktalar(k); }
          break;
        }
        case "TEXT":
        case "MTEXT":
        case "ATTRIB": {
          const y = yaziTemizle(e.text);
          const tt = t(); tt.varlik++;
          if (ust && y && tt.yazi.size < 25) tt.yazi.add(y);
          if (ust && y) metinEkle(y, katman, nokta(e.type === "MTEXT" ? e.insertionPoint : e.startPoint));
          break;
        }
        case "INSERT": {
          const ad = String(e.name ?? "");
          const sx = Math.abs(sayi(e.xScale, 1)) || 1, sy = Math.abs(sayi(e.yScale, 1)) || 1;
          const tekrar = Math.max(1, Math.round(sayi(e.columnCount, 1))) * Math.max(1, Math.round(sayi(e.rowCount, 1)));
          const tt = t();
          const gorunenAd = ad.startsWith("*U") ? "(isimsiz dinamik blok)" : ad;
          tt.blok.set(gorunenAd, (tt.blok.get(gorunenAd) ?? 0) + tekrar);
          if (ust) noktaEkle(nokta(e.insertionPoint));
          for (const a of (e.attribs as Varlik[] | undefined) ?? []) {
            const y = yaziTemizle(a.text);
            if (ust && y && tt.yazi.size < 25) tt.yazi.add(y);
            if (ust && y) metinEkle(y, katman, nokta(a.startPoint) ?? nokta(e.insertionPoint));
          }
          if (derinlik >= 8) { notlar.add("Çok derin iç içe bloklar tam açılamadı."); break; }
          const bo = blokOlc(ad, derinlik + 1);
          if (!bo) break;
          for (const [k, v] of bo) hedef(k === "0" ? katman : k).ekle(v, sx, sy, tekrar);
          break;
        }
        case "DIMENSION":
        case "VIEWPORT":
        case "POINT":
        case "XLINE":
        case "RAY":
        case "ATTDEF":
        case "LEADER":
        case "MULTILEADER":
        case "WIPEOUT":
        case "IMAGE":
          break;
        case "3DSOLID":
        case "REGION":
        case "BODY":
        case "SURFACE":
        case "MESH":
          notlar.add("3B katı modeller (3DSOLID, REGION) hesaba katılmadı; yalnızca 2B çizim ölçülür.");
          break;
        default:
          break;
      }
    }
  }

  function blokOlc(ad: string, derinlik: number): BlokOlcusu | null {
    const hazir = blokOnbellek.get(ad);
    if (hazir) return hazir;
    const b = bloklar.get(ad);
    if (!b) {
      if (ad) notlar.add("Bazı bloklar (dış referans/xref olabilir) çizimde bulunamadı, sayılmadı.");
      return null;
    }
    if (islenen.has(ad)) return null; // döngü koruması
    islenen.add(ad);
    const olcu: BlokOlcusu = new Map();
    const al = (k: string) => { let v = olcu.get(k); if (!v) { v = new Toplam(); olcu.set(k, v); } return v; };
    isle(b.entities ?? [], al, false, derinlik);
    islenen.delete(ad);
    blokOnbellek.set(ad, olcu);
    return olcu;
  }

  const katmanlar = new Map<string, Toplam>();
  const katmanAl = (k: string) => { let v = katmanlar.get(k); if (!v) { v = new Toplam(); katmanlar.set(k, v); } return v; };
  isle(db.entities, katmanAl, true, 0);

  const gizli = new Map(db.tables.LAYER.entries.map((l) => [l.name, !!(l.off || l.frozen)]));
  const ozet: KatmanOzeti[] = [...katmanlar.entries()]
    .filter(([, v]) => v.varlik > 0 || v.blok.size > 0)
    .map(([ad, v]) => ({
      ad,
      gizli: gizli.get(ad) ?? false,
      varlik: v.varlik,
      uzunluk: v.uzunluk,
      kapaliAdet: v.kapaliAdet,
      kapaliAlan: v.kapaliAlan,
      kapaliCevre: v.kapaliCevre,
      dikdortgenler: [...v.dik.values()].sort((a, b) => b.adet - a.adet).slice(0, 30),
      daireler: [...v.daire.values()].sort((a, b) => b.adet - a.adet).slice(0, 15),
      taramaAdet: v.taramaAdet,
      taramaAlan: v.taramaAlan,
      bloklar: [...v.blok.entries()].map(([ad, adet]) => ({ ad, adet })).sort((a, b) => b.adet - a.adet).slice(0, 30),
      yazilar: [...v.yazi],
    }))
    .sort((a, b) => a.ad.localeCompare(b.ad, "tr"));

  const yuzdelik = (d: number[], p: number) => d[Math.min(d.length - 1, Math.max(0, Math.floor(p * (d.length - 1))))];
  let kapsam: CizimOzeti["kapsam"] = null;
  if (xs.length >= 2) {
    const sx = [...xs].sort((a, b) => a - b), sy = [...ys].sort((a, b) => a - b);
    const alt = xs.length > 50 ? 0.01 : 0, ust = 1 - alt;
    kapsam = { genislik: yuzdelik(sx, ust) - yuzdelik(sx, alt), yukseklik: yuzdelik(sy, ust) - yuzdelik(sy, alt) };
  }

  return {
    dosyaAdi,
    tur,
    surum: String(db.header?.ACADVER ?? ""),
    insunits: sayi(db.header?.INSUNITS),
    varlikSayisi: ozet.reduce((t, k) => t + k.varlik, 0),
    kapsam,
    katmanlar: ozet,
    metinler: metinleriSec(metinler),
    sekiller,
    notlar: [...notlar],
    sureMs: Date.now() - t0,
  };
}

/** Test ve hata ayıklama için dışa açık geometri yardımcıları. */
export const _geometri = { polylineOlc, dikdortgenMi, taramaAlani };
