/**
 * Çizimi DÜNYA KOORDİNATLARINDA sade bir geometri modeline çevirir (saf TypeScript, yapay zeka yok).
 *
 * - Bloklar (INSERT) tam dönüşümle açılır: yer, dönüş, ölçek, dizi (array) ve aynalama (extrusion -Z).
 *   Blok içinde "0" katmanındaki nesneler bloğun yerleştirildiği katmana geçer (AutoCAD davranışı).
 * - Yaylar ve daireler çokgenleştirilir; kapalı şekillerin KESİN alanı (bulge yayları dahil) ayrıca saklanır.
 * - Yazıların hem yerleştirme noktası hem kabaca kutu merkezi tutulur (etiket eşleştirmede merkez kullanılır).
 * - Kâğıt alanı (layout) nesneleri ve kapalı/dondurulmuş katmanlar alınmaz.
 *
 * Bu model ölçüm motorunun (betonarme.ts) girdisidir. Her nesne AutoCAD handle'ını taşır; böylece her
 * rakamın hangi çizim nesnesinden geldiği izlenebilir.
 */
import type { CizimVeritabani } from "./olcum";

export type Nokta = { x: number; y: number };

export type Cizgi = {
  /** Katman */
  k: string;
  /** Köşeler (dünya koordinatı, çizim birimi). Yaylar çokgenleştirilmiştir. */
  p: Nokta[];
  kapali: boolean;
  /** Kapalı şeklin kesin alanı (bulge yayları dahil), çizim birimi² */
  alan?: number;
  /** AutoCAD handle (blok içindeyse en üstteki INSERT'in) */
  h: string;
  /** Kaynak nesne türü: LINE, LWPOLYLINE, ARC, CIRCLE … */
  tur: string;
};

export type Yazi = {
  k: string;
  t: string;
  /** Yerleştirme noktası */
  x: number;
  y: number;
  /** Yazı kutusunun yaklaşık merkezi */
  mx: number;
  my: number;
  /** Yazı yüksekliği (çizim birimi) */
  boy: number;
  /** Yazı yönü (radyan, dünya) */
  aci: number;
  /** Yaklaşık yazı genişliği */
  en: number;
  h: string;
};

export type Geometri = {
  cizgiler: Cizgi[];
  yazilar: Yazi[];
  insunits: number;
  notlar: string[];
};

// ---------------- Dönüşüm (2B afin) ----------------
/** x' = a·x + c·y + e ; y' = b·x + d·y + f */
type Donusum = { a: number; b: number; c: number; d: number; e: number; f: number };
const BIRIM: Donusum = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const uygula = (m: Donusum, p: Nokta): Nokta => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
/** m1 ∘ m2 (önce m2, sonra m1) */
const bilesik = (m1: Donusum, m2: Donusum): Donusum => ({
  a: m1.a * m2.a + m1.c * m2.b,
  b: m1.b * m2.a + m1.d * m2.b,
  c: m1.a * m2.c + m1.c * m2.d,
  d: m1.b * m2.c + m1.d * m2.d,
  e: m1.a * m2.e + m1.c * m2.f + m1.e,
  f: m1.b * m2.e + m1.d * m2.f + m1.f,
});
const oteleme = (x: number, y: number): Donusum => ({ a: 1, b: 0, c: 0, d: 1, e: x, f: y });
const donme = (r: number): Donusum => ({ a: Math.cos(r), b: Math.sin(r), c: -Math.sin(r), d: Math.cos(r), e: 0, f: 0 });
const olcek = (sx: number, sy: number): Donusum => ({ a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 });
/** Extrusion (0,0,-1) olan 2B nesnelerde OCS x ekseni dünyada -x'tir. */
const AYNA: Donusum = { a: -1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const determinant = (m: Donusum) => m.a * m.d - m.b * m.c;
const olcekKatsayisi = (m: Donusum) => Math.sqrt(Math.abs(determinant(m)));

// ---------------- Yardımcılar ----------------
type Ham = { type: string; layer?: string; handle?: string; isInPaperSpace?: boolean; [k: string]: unknown };
const sayi = (v: unknown, varsayilan = 0) => (typeof v === "number" && Number.isFinite(v) ? v : varsayilan);
const nokta = (v: unknown): Nokta | null => {
  const p = v as Nokta | undefined;
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
};
const ters = (v: unknown) => {
  const e = v as { z?: number } | undefined;
  return !!e && typeof e.z === "number" && e.z < -0.5;
};

/** AutoCAD yazı biçim kodlarını temizler, Türkçe karakterleri ve çap işaretini düzeltir. */
export function yaziTemizle(t: unknown): string {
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
    .slice(0, 160);
}

/** Yay noktaları (merkez, yarıçap, başlangıç/bitiş açısı radyan, saat yönünün tersine). */
function yay(m: Nokta, r: number, a0: number, a1: number, rx = r, ry = r, don = 0): Nokta[] {
  let fark = a1 - a0;
  while (fark <= 0) fark += Math.PI * 2;
  if (fark > Math.PI * 2 + 1e-9) fark = Math.PI * 2;
  const adim = Math.max(4, Math.ceil(fark / (Math.PI / 36))); // en fazla 5°
  const cos = Math.cos(don), sin = Math.sin(don);
  const s: Nokta[] = [];
  for (let i = 0; i <= adim; i++) {
    const a = a0 + (fark * i) / adim;
    const x = rx * Math.cos(a), y = ry * Math.sin(a);
    s.push({ x: m.x + x * cos - y * sin, y: m.y + x * sin + y * cos });
  }
  return s;
}

type Kose = { x: number; y: number; bulge?: number };

/** Bulge'lu polyline'ı çokgenleştirir ve kesin alanını (yay parçaları dahil) hesaplar. */
function polylineAc(k: Kose[], kapali: boolean): { p: Nokta[]; alan: number } {
  const n = k.length;
  const p: Nokta[] = [];
  let alan2 = 0, yayAlan = 0;
  const parcaSayisi = kapali ? n : n - 1;
  for (let i = 0; i < parcaSayisi; i++) {
    const a = k[i], b = k[(i + 1) % n];
    p.push({ x: a.x, y: a.y });
    alan2 += a.x * b.y - b.x * a.y;
    const bulge = a.bulge ?? 0;
    const c = Math.hypot(b.x - a.x, b.y - a.y);
    if (Math.abs(bulge) > 1e-9 && c > 0) {
      const th = 4 * Math.atan(bulge); // işaretli merkez açı (+: saat yönünün tersi)
      const r = c / (2 * Math.abs(Math.sin(th / 2)));
      const ux = (b.x - a.x) / c, uy = (b.y - a.y) / c;
      const d = c / 2 / Math.tan(th / 2);
      const merkez = { x: (a.x + b.x) / 2 - uy * d, y: (a.y + b.y) / 2 + ux * d };
      const a0 = Math.atan2(a.y - merkez.y, a.x - merkez.x);
      const adim = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 36)));
      for (let j = 1; j < adim; j++) {
        const aci = a0 + (th * j) / adim;
        p.push({ x: merkez.x + r * Math.cos(aci), y: merkez.y + r * Math.sin(aci) });
      }
      yayAlan += Math.sign(bulge) * (r * r / 2) * (Math.abs(th) - Math.sin(Math.abs(th)));
    }
  }
  if (!kapali && n) p.push({ x: k[n - 1].x, y: k[n - 1].y });
  return { p, alan: kapali ? Math.abs(alan2 / 2 + yayAlan) : 0 };
}

export function cokgenAlani(p: Nokta[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s / 2);
}

// ---------------- Ana fonksiyon ----------------
const AZAMI_NESNE = 600_000;

export function geometriCikar(db: CizimVeritabani): Geometri {
  const notlar = new Set<string>();
  const cizgiler: Cizgi[] = [];
  const yazilar: Yazi[] = [];
  const bloklar = new Map<string, { entities?: Ham[]; basePoint?: Nokta }>();
  for (const b of db.tables.BLOCK_RECORD.entries as unknown as { name: string; entities?: Ham[]; basePoint?: Nokta }[]) bloklar.set(b.name, b);
  const gizli = new Set(db.tables.LAYER.entries.filter((l) => l.off || l.frozen).map((l) => l.name));
  const islenen = new Set<string>();

  const cizgiEkle = (c: Cizgi) => { if (cizgiler.length < AZAMI_NESNE) cizgiler.push(c); else notlar.add("Çizim çok büyük; nesnelerin bir kısmı ölçüme alınmadı."); };

  function isle(varliklar: Ham[], m: Donusum, ustKatman: string | null, ustHandle: string | null, derinlik: number) {
    const s = olcekKatsayisi(m);
    for (const e of varliklar) {
      if (e.isInPaperSpace) continue;
      let k = String(e.layer ?? "0") || "0";
      if (ustKatman !== null && k === "0") k = ustKatman;
      if (gizli.has(k)) { notlar.add("Kapalı veya dondurulmuş katmanlardaki nesneler ölçüme alınmadı."); continue; }
      const h = ustHandle ?? String(e.handle ?? "");
      // OCS → dünya: extrusion -Z ise x aynalanır (LINE, ELLIPSE, SPLINE, MTEXT dünyada verilir)
      const mo = ters(e.extrusionDirection) ? bilesik(m, AYNA) : m;
      switch (e.type) {
        case "LINE": {
          const a = nokta(e.startPoint), b = nokta(e.endPoint);
          if (a && b) cizgiEkle({ k, p: [uygula(m, a), uygula(m, b)], kapali: false, h, tur: "LINE" });
          break;
        }
        case "LWPOLYLINE":
        case "POLYLINE2D":
        case "POLYLINE3D": {
          const bayrak = sayi(e.flag);
          if (e.type === "POLYLINE2D" && bayrak & (16 | 64)) break; // mesh / polyface
          const kose = ((e.vertices as Kose[] | undefined) ?? []).filter((v) => Number.isFinite(v?.x) && Number.isFinite(v?.y));
          if (kose.length < 2) break;
          let kapali = e.type === "LWPOLYLINE" ? (bayrak & 512) !== 0 || (bayrak & 1) !== 0 : (bayrak & 1) !== 0;
          if (!kapali && kose.length >= 4 && Math.hypot(kose[0].x - kose[kose.length - 1].x, kose[0].y - kose[kose.length - 1].y) < 1e-9) kapali = true;
          const ac = polylineAc(e.type === "POLYLINE3D" ? kose.map((v) => ({ x: v.x, y: v.y })) : kose, kapali);
          const mm = e.type === "POLYLINE3D" ? m : mo;
          let p = ac.p.map((q) => uygula(mm, q));
          if (kapali && p.length > 2 && Math.hypot(p[0].x - p[p.length - 1].x, p[0].y - p[p.length - 1].y) < 1e-9) p = p.slice(0, -1);
          cizgiEkle({ k, p, kapali, alan: kapali ? ac.alan * s * s : undefined, h, tur: String(e.type) });
          break;
        }
        case "CIRCLE": {
          const r = sayi(e.radius), c = nokta(e.center);
          if (r <= 0 || !c) break;
          const p = yay(c, r, 0, Math.PI * 2).slice(0, -1).map((q) => uygula(mo, q));
          cizgiEkle({ k, p, kapali: true, alan: Math.PI * r * r * s * s, h, tur: "CIRCLE" });
          break;
        }
        case "ARC": {
          const r = sayi(e.radius), c = nokta(e.center);
          if (r <= 0 || !c) break;
          cizgiEkle({ k, p: yay(c, r, sayi(e.startAngle), sayi(e.endAngle)).map((q) => uygula(mo, q)), kapali: false, h, tur: "ARC" });
          break;
        }
        case "ELLIPSE": {
          const c = nokta(e.center), ma = nokta(e.majorAxisEndPoint);
          if (!c || !ma) break;
          const rx = Math.hypot(ma.x, ma.y), ry = rx * sayi(e.axisRatio, 1);
          const a0 = sayi(e.startAngle), a1 = sayi(e.endAngle, Math.PI * 2);
          const tam = Math.abs(a1 - a0 - Math.PI * 2) < 1e-6 || Math.abs(a1 - a0) < 1e-9;
          let p = yay(c, rx, a0, tam ? a0 + Math.PI * 2 : a1, rx, ry, Math.atan2(ma.y, ma.x)).map((q) => uygula(m, q));
          if (tam) p = p.slice(0, -1);
          cizgiEkle({ k, p, kapali: tam, alan: tam ? Math.PI * rx * ry * s * s : undefined, h, tur: "ELLIPSE" });
          break;
        }
        case "SPLINE": {
          const fit = (e.fitPoints as Nokta[] | undefined) ?? [];
          const cp = (e.controlPoints as Nokta[] | undefined) ?? [];
          const p = (fit.length >= 2 ? fit : cp).map(nokta).filter((q): q is Nokta => !!q).map((q) => uygula(m, q));
          if (p.length >= 2) cizgiEkle({ k, p, kapali: false, h, tur: "SPLINE" });
          break;
        }
        case "SOLID": {
          const p = [e.corner1, e.corner2, e.corner4 ?? e.corner3, e.corner3].map(nokta).filter((q): q is Nokta => !!q).map((q) => uygula(mo, q));
          if (p.length >= 3) cizgiEkle({ k, p, kapali: true, alan: cokgenAlani(p), h, tur: "SOLID" });
          break;
        }
        case "TEXT":
        case "ATTRIB":
        case "MTEXT": {
          const t = yaziTemizle(e.text);
          if (!t) break;
          const mtext = e.type === "MTEXT";
          const ins = nokta(mtext ? e.insertionPoint : e.startPoint);
          if (!ins) break;
          const mm = mtext ? m : mo;
          const boy = sayi(e.textHeight, sayi(e.height, 1)) * s;
          // Yön: MTEXT'te direction vektörü, diğerlerinde rotation (radyan, OCS)
          let aciYerel = sayi(e.rotation);
          const dir = nokta(e.direction);
          if (mtext && dir && Math.hypot(dir.x, dir.y) > 1e-9) aciYerel = Math.atan2(dir.y, dir.x);
          const ux0 = uygula(mm, { x: ins.x + Math.cos(aciYerel), y: ins.y + Math.sin(aciYerel) });
          const p0 = uygula(mm, ins);
          const aci = Math.atan2(ux0.y - p0.y, ux0.x - p0.x);
          const ux = Math.cos(aci), uy = Math.sin(aci);
          const vx = -uy, vy = ux;
          const en = mtext
            ? (sayi(e.extentsWidth) || Math.min(sayi(e.rectWidth) || Infinity, t.length * boy * 0.75)) * (sayi(e.extentsWidth) ? s : 1)
            : t.length * boy * 0.72 * sayi(e.xScale, 1);
          let dx: number, dy: number; // merkez, yerleştirme noktasına göre (yazı ekseninde)
          let taban = p0;
          if (mtext) {
            const ap = Math.min(9, Math.max(1, sayi(e.attachmentPoint, 1)));
            const sut = (ap - 1) % 3, sat = Math.floor((ap - 1) / 3);
            const yuk = (sayi(e.extentsHeight) * s) || boy;
            dx = sut === 0 ? en / 2 : sut === 1 ? 0 : -en / 2;
            dy = sat === 0 ? -yuk / 2 : sat === 1 ? 0 : yuk / 2;
          } else {
            const ha = sayi(e.halign), va = sayi(e.valign);
            const hiza = nokta(e.endPoint);
            if ((ha !== 0 || va !== 0) && hiza) taban = uygula(mm, hiza);
            if (ha === 3 || ha === 5) { // aligned / fit: iki nokta arası
              const b2 = hiza ? uygula(mm, hiza) : p0;
              taban = { x: (p0.x + b2.x) / 2, y: (p0.y + b2.y) / 2 };
              dx = 0;
            } else dx = ha === 0 ? en / 2 : ha === 2 ? -en / 2 : 0;
            dy = ha === 4 || va === 2 ? 0 : va === 3 ? -boy / 2 : boy / 2;
          }
          yazilar.push({
            k, t, x: p0.x, y: p0.y,
            mx: taban.x + ux * dx + vx * dy, my: taban.y + uy * dx + vy * dy,
            boy, aci, en, h,
          });
          break;
        }
        case "INSERT": {
          const ad = String(e.name ?? "");
          const ins = nokta(e.insertionPoint) ?? { x: 0, y: 0 };
          const sx = sayi(e.xScale, 1) || 1, sy = sayi(e.yScale, 1) || 1;
          const nx = Math.max(1, Math.round(sayi(e.columnCount, 1))), ny = Math.max(1, Math.round(sayi(e.rowCount, 1)));
          const ax = sayi(e.columnSpacing), ay = sayi(e.rowSpacing);
          const r = sayi(e.rotation);
          const blok = bloklar.get(ad);
          for (const a of (e.attribs as Ham[] | undefined) ?? []) isle([{ ...a, type: "ATTRIB" }], m, ustKatman === null ? null : ustKatman, h, derinlik);
          if (!blok) { if (ad) notlar.add("Bazı bloklar (dış referans/xref olabilir) çizimde bulunamadı."); break; }
          if (derinlik >= 8) { notlar.add("Çok derin iç içe bloklar tam açılamadı."); break; }
          if (islenen.has(ad)) break; // döngü koruması
          const taban = nokta(blok.basePoint) ?? { x: 0, y: 0 };
          islenen.add(ad);
          for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
            // OCS'de: yer + dönüş(dizi ofseti + ölçek(nokta - taban))
            const yerel = bilesik(oteleme(ins.x, ins.y), bilesik(donme(r), bilesik(oteleme(i * ax, j * ay), bilesik(olcek(sx, sy), oteleme(-taban.x, -taban.y)))));
            isle(blok.entities ?? [], bilesik(mo, yerel), k, h, derinlik + 1);
          }
          islenen.delete(ad);
          break;
        }
        case "3DSOLID":
        case "REGION":
        case "BODY":
        case "SURFACE":
        case "MESH":
          notlar.add("3B katı modeller (3DSOLID, REGION) ölçüme alınmadı; yalnızca 2B çizim ölçülür.");
          break;
        default:
          break; // DIMENSION, HATCH, VIEWPORT, LEADER … ölçü geometrisi değildir
      }
    }
  }

  isle(db.entities as unknown as Ham[], BIRIM, null, null, 0);
  return { cizgiler, yazilar, insunits: sayi(db.header?.INSUNITS), notlar: [...notlar] };
}

// ---------------- Geometri yardımcıları (ölçüm motoru için) ----------------
export type Kutu = { x0: number; y0: number; x1: number; y1: number };
export const kutuBul = (p: Nokta[]): Kutu => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) { if (q.x < x0) x0 = q.x; if (q.y < y0) y0 = q.y; if (q.x > x1) x1 = q.x; if (q.y > y1) y1 = q.y; }
  return { x0, y0, x1, y1 };
};
export const kutuKesisir = (a: Kutu, b: Kutu, pay = 0) => a.x0 - pay <= b.x1 && b.x0 - pay <= a.x1 && a.y0 - pay <= b.y1 && b.y0 - pay <= a.y1;
export const kutuIcinde = (k: Kutu, p: Nokta) => p.x >= k.x0 && p.x <= k.x1 && p.y >= k.y0 && p.y <= k.y1;

/** Nokta çokgenin içinde mi (çift-tek kuralı). */
export function icindeMi(p: Nokta, c: Nokta[]): boolean {
  let ic = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const a = c[i], b = c[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) ic = !ic;
  }
  return ic;
}

/** Noktanın doğru parçasına uzaklığı. */
export function parcaUzakligi(p: Nokta, a: Nokta, b: Nokta): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Noktanın çokgen sınırına uzaklığı (içerideyse 0). */
export function cokgenUzakligi(p: Nokta, c: Nokta[]): number {
  if (icindeMi(p, c)) return 0;
  let en = Infinity;
  for (let i = 0; i < c.length; i++) en = Math.min(en, parcaUzakligi(p, c[i], c[(i + 1) % c.length]));
  return en;
}

/** Çokgenin yönlendirilmiş en küçük kutusu (kenar yönlerinden): kısa ve uzun kenar. */
export function yonluKutu(c: Nokta[]): { kisa: number; uzun: number; aci: number } {
  let en: { kisa: number; uzun: number; aci: number; alan: number } = { kisa: 0, uzun: 0, aci: 0, alan: Infinity };
  for (let i = 0; i < c.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-9) continue;
    const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
    let t0 = Infinity, t1 = -Infinity, s0 = Infinity, s1 = -Infinity;
    for (const q of c) {
      const t = q.x * ux + q.y * uy, s = -q.x * uy + q.y * ux;
      if (t < t0) t0 = t; if (t > t1) t1 = t; if (s < s0) s0 = s; if (s > s1) s1 = s;
    }
    const w = t1 - t0, hgt = s1 - s0;
    if (w * hgt < en.alan) en = { kisa: Math.min(w, hgt), uzun: Math.max(w, hgt), aci: w >= hgt ? Math.atan2(uy, ux) : Math.atan2(ux, -uy), alan: w * hgt };
  }
  return { kisa: en.kisa, uzun: en.uzun, aci: en.aci };
}
