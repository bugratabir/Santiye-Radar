/**
 * Statik çizimlerdeki ELEMAN ETİKETLERİNİ okur (saf TypeScript).
 *
 * Türk statik programları (STA4CAD, ideCAD, Probina …) elemanları aynı düzenle adlandırır:
 *   S101 (35/60)   kolon, 35×60 cm         P118 (30/471)  perde, 30 cm kalın, 471 cm uzun
 *   K101 (30/40)   kiriş, 30 genişlik, 40 yükseklik (cm)      D101 … d=12cm  döşeme
 * Ad ile ölçü bazen iki ayrı yazıdır ("K101" + "(30/40)", "S101" alt satırda "(35/60)"); bunlar
 * konumlarına göre birleştirilir. Ölçüler her zaman santimetredir.
 */
import type { Yazi } from "./geometri";

export type ElemanTuru = "kolon" | "perde" | "kiris" | "doseme";

/** Etiket ön ekinden eleman türü. AI planı bunu projeye göre değiştirebilir. */
export const VARSAYILAN_ONEKLER: Record<string, ElemanTuru> = { S: "kolon", SZ: "kolon", C: "kolon", P: "perde", K: "kiris", D: "doseme" };

export type Etiket = {
  ad: string;
  onek: string;
  tur: ElemanTuru;
  /** Ölçüler (cm): kolon a/b, perde kalınlık/uzunluk, kiriş genişlik/yükseklik */
  a?: number;
  b?: number;
  /** Döşeme kalınlığı (cm) */
  kalinlik?: number;
  /** Yazı merkezi (çizim birimi) */
  x: number;
  y: number;
  /** Yazı yönü (radyan) */
  aci: number;
  /** Yazı yüksekliği */
  boy: number;
  /** Ad yazısının genişliği (yaklaşık) */
  en: number;
  /** Kaynak yazılar */
  yazilar: Yazi[];
};

const SAYI = String.raw`(\d{1,4}(?:[.,]\d+)?)`;
const OLCU = new RegExp(String.raw`^\(?\s*${SAYI}\s*[/xX×*]\s*${SAYI}\s*\)?$`);
const AD = /^([A-ZÇĞİÖŞÜ]{1,2})\s?-?\s?(\d{1,4}[a-zA-Z]?)(?![\d])/;
const ADOLCU = new RegExp(String.raw`^([A-ZÇĞİÖŞÜ]{1,2})\s?-?\s?(\d{1,4}[a-zA-Z]?)\s*\(?\s*${SAYI}\s*[/xX×*]\s*${SAYI}\s*\)?\s*$`);
const KALINLIK = /(?:^|[^A-Za-z])[dhDH]\s*=\s*(\d{1,3}(?:[.,]\d+)?)\s*(?:cm)?\s*$|^(\d{1,3}(?:[.,]\d+)?)\s*cm$/;
const ondalik = (s: string) => Number(s.replace(",", "."));

/** Eğim farkı (yazı yönleri arasındaki açı, 0-90°). */
const yonFarki = (a: number, b: number) => {
  let d = Math.abs(a - b) % Math.PI;
  if (d > Math.PI / 2) d = Math.PI - d;
  return d;
};

/**
 * Yazılardan eleman etiketlerini çıkarır. onekler: ön ek → tür (ör. {S:"kolon"}).
 * Yazılar tek bir görünüşün (pafta) yazıları olmalıdır.
 */
export function etiketleriBul(yazilar: Yazi[], onekler: Record<string, ElemanTuru> = VARSAYILAN_ONEKLER): Etiket[] {
  const etiketler: Etiket[] = [];
  const yalinAdlar: { y: Yazi; onek: string; ad: string }[] = [];
  const olculer: { y: Yazi; a: number; b: number; kullanildi: boolean }[] = [];
  const kalinliklar: { y: Yazi; d: number; kullanildi: boolean }[] = [];

  for (const y of yazilar) {
    const t = y.t.replace(/\s+/g, " ").trim();
    const tam = ADOLCU.exec(t);
    if (tam && onekler[tam[1]]) {
      etiketler.push({ ad: `${tam[1]}${tam[2]}`, onek: tam[1], tur: onekler[tam[1]], a: ondalik(tam[3]), b: ondalik(tam[4]), x: y.mx, y: y.my, aci: y.aci, boy: y.boy, en: y.en, yazilar: [y] });
      continue;
    }
    const o = OLCU.exec(t);
    if (o) { olculer.push({ y, a: ondalik(o[1]), b: ondalik(o[2]), kullanildi: false }); continue; }
    const kal = KALINLIK.exec(t);
    if (kal) { kalinliklar.push({ y, d: ondalik(kal[1] ?? kal[2]), kullanildi: false }); continue; }
    const ad = AD.exec(t);
    if (ad && onekler[ad[1]]) {
      // "D101 d=12cm" gibi tek yazıda kalınlık
      const ic = /[dhDH]\s*=\s*(\d{1,3}(?:[.,]\d+)?)/.exec(t.slice(ad[0].length));
      const kalan = t.slice(ad[0].length).trim();
      if (kalan && !ic && kalan.length > 2) continue; // "K1 KAT PLANI" gibi başka yazılar
      yalinAdlar.push({ y, onek: ad[1], ad: `${ad[1]}${ad[2]}` });
      if (ic) kalinliklar.push({ y, d: ondalik(ic[1]), kullanildi: false });
    }
  }

  // Yalın adları en yakın ölçü yazısıyla birleştir: aynı satırda sağda veya hemen altta.
  type Aday = { i: number; j: number; puan: number };
  const adaylar: Aday[] = [];
  yalinAdlar.forEach((n, i) => {
    const tur = onekler[n.onek];
    if (tur === "doseme") return;
    olculer.forEach((o, j) => {
      if (yonFarki(n.y.aci, o.y.aci) > 0.1) return;
      const ux = Math.cos(n.y.aci), uy = Math.sin(n.y.aci);
      const dx = o.y.mx - n.y.mx, dy = o.y.my - n.y.my;
      const boyuna = dx * ux + dy * uy; // yazı yönünde
      const enine = -dx * uy + dy * ux; // yazıya dik (yukarı +)
      const h = Math.max(n.y.boy, o.y.boy);
      const ayniSatir = Math.abs(enine) < 0.6 * h && boyuna > 0 && boyuna < n.y.en / 2 + o.y.en / 2 + 3 * h;
      const altSatir = enine < 0 && enine > -2.6 * h && Math.abs(boyuna) < Math.max(n.y.en, o.y.en);
      if (!ayniSatir && !altSatir) return;
      adaylar.push({ i, j, puan: Math.hypot(boyuna, enine) / h });
    });
  });
  adaylar.sort((p, q) => p.puan - q.puan);
  const adAlindi = new Set<number>();
  for (const c of adaylar) {
    if (adAlindi.has(c.i) || olculer[c.j].kullanildi) continue;
    adAlindi.add(c.i);
    olculer[c.j].kullanildi = true;
    const n = yalinAdlar[c.i], o = olculer[c.j];
    etiketler.push({ ad: n.ad, onek: n.onek, tur: onekler[n.onek], a: o.a, b: o.b, x: (n.y.mx + o.y.mx) / 2, y: (n.y.my + o.y.my) / 2, aci: n.y.aci, boy: n.y.boy, en: n.y.en, yazilar: [n.y, o.y] });
  }
  yalinAdlar.forEach((n, i) => {
    if (adAlindi.has(i)) return;
    etiketler.push({ ad: n.ad, onek: n.onek, tur: onekler[n.onek], x: n.y.mx, y: n.y.my, aci: n.y.aci, boy: n.y.boy, en: n.y.en, yazilar: [n.y] });
  });

  // Döşeme etiketlerine kalınlığı bağla: etiketin altındaki birkaç satır içinde "d=12cm" / "12cm"
  for (const e of etiketler) {
    if (e.tur !== "doseme" || e.kalinlik) continue;
    let en: (typeof kalinliklar)[number] | null = null, enD = Infinity;
    for (const k of kalinliklar) {
      if (k.kullanildi && k.y !== e.yazilar[0]) continue;
      const dx = k.y.mx - e.x, dy = k.y.my - e.y;
      const h = e.boy;
      if (dy > 0.6 * h || dy < -5 * h || Math.abs(dx) > 6 * h) continue;
      const d = Math.hypot(dx, dy);
      if (d < enD) { en = k; enD = d; }
    }
    if (en) { e.kalinlik = en.d; en.kullanildi = true; }
  }
  return etiketler;
}

/** Kot yazısı mı? ("+3.88", "-4.40", "±0.00", " -1.80") → sayı */
export function kotOku(t: string): number | null {
  const m = /^\s*([+\-±]?)\s?(\d{1,3}[.,]\d{2})\s*$/.exec(t);
  if (!m) return null;
  const v = ondalik(m[2]);
  return m[1] === "-" ? -v : v;
}
