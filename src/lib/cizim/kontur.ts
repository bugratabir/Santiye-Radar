/**
 * Izgara (raster) maskesinin sınırlarını vektör çokgenlere çevirir.
 *
 * Döşeme ve radye alanları ızgara üzerinde bulunur; kenar (kalıp) uzunlukları için bu alanların sınırı
 * gerekir. Hücre kenarlarından oluşan merdiven biçimli sınır, Douglas-Peucker ile sadeleştirilir:
 * eğik bir cephe çizgisi tek bir doğruya döner, böylece çevre ızgara basamaklarıyla şişmez.
 */
import type { Nokta } from "./geometri";

/**
 * Maskenin (1 = içeride) sınır döngüleri, köşe ızgarası koordinatında (x: 0..nx, y: 0..ny).
 * Dış sınırlar saat yönünün tersine (alan > 0), delikler saat yönünde (alan < 0) döner.
 */
export function sinirDonguleri(maske: Uint8Array, nx: number, ny: number): Nokta[][] {
  const ic = (x: number, y: number) => x >= 0 && y >= 0 && x < nx && y < ny && maske[y * nx + x] === 1;
  const W = nx + 1;
  // Yönlü sınır kenarları: içerisi her zaman solda kalır
  const bas: number[] = [], son: number[] = [];
  const ekle = (x0: number, y0: number, x1: number, y1: number) => { bas.push(y0 * W + x0); son.push(y1 * W + x1); };
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    if (!ic(x, y)) continue;
    if (!ic(x, y - 1)) ekle(x, y, x + 1, y);
    if (!ic(x + 1, y)) ekle(x + 1, y, x + 1, y + 1);
    if (!ic(x, y + 1)) ekle(x + 1, y + 1, x, y + 1);
    if (!ic(x - 1, y)) ekle(x, y + 1, x, y);
  }
  const cikan = new Map<number, number[]>();
  for (let i = 0; i < bas.length; i++) {
    const l = cikan.get(bas[i]);
    if (l) l.push(i); else cikan.set(bas[i], [i]);
  }
  const kullanildi = new Uint8Array(bas.length);
  const yon = (i: number) => {
    const dx = (son[i] % W) - (bas[i] % W), dy = Math.floor(son[i] / W) - Math.floor(bas[i] / W);
    return { dx, dy };
  };
  const donguler: Nokta[][] = [];
  for (let i0 = 0; i0 < bas.length; i0++) {
    if (kullanildi[i0]) continue;
    const d: Nokta[] = [];
    let i = i0;
    while (!kullanildi[i]) {
      kullanildi[i] = 1;
      d.push({ x: bas[i] % W, y: Math.floor(bas[i] / W) });
      const adaylar = (cikan.get(son[i]) ?? []).filter((j) => !kullanildi[j]);
      if (!adaylar.length) break;
      if (adaylar.length === 1) { i = adaylar[0]; continue; }
      // Köşegen temas (eyer noktası): sağa dönüşü seç, iki hücre ayrı kalır
      const g = yon(i);
      const sag = adaylar.find((j) => { const y2 = yon(j); return g.dx * y2.dy - g.dy * y2.dx < 0; });
      i = sag ?? adaylar[0];
    }
    if (d.length >= 4) donguler.push(d);
  }
  return donguler;
}

export function cokgenIsaretliAlan(p: Nokta[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q.x * r.y - r.x * q.y; }
  return a / 2;
}

export function cokgenCevresi(p: Nokta[]): number {
  let c = 0;
  for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; c += Math.hypot(r.x - q.x, r.y - q.y); }
  return c;
}

function dp(p: Nokta[], tol: number): Nokta[] {
  if (p.length < 3) return p;
  const a = p[0], b = p[p.length - 1];
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
  let en = -1, ei = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = l < 1e-12 ? Math.hypot(p[i].x - a.x, p[i].y - a.y) : Math.abs((p[i].x - a.x) * dy - (p[i].y - a.y) * dx) / l;
    if (d > en) { en = d; ei = i; }
  }
  if (en <= tol) return [a, b];
  const s1 = dp(p.slice(0, ei + 1), tol), s2 = dp(p.slice(ei), tol);
  return [...s1.slice(0, -1), ...s2];
}

/** Kapalı döngüyü Douglas-Peucker ile sadeleştirir (tol: aynı koordinat biriminde). */
export function sadelestir(dongu: Nokta[], tol: number): Nokta[] {
  if (dongu.length < 4) return dongu;
  // Başlangıca en uzak noktadan iki parçaya böl
  let ei = 0, en = -1;
  for (let i = 1; i < dongu.length; i++) { const d = Math.hypot(dongu[i].x - dongu[0].x, dongu[i].y - dongu[0].y); if (d > en) { en = d; ei = i; } }
  const s1 = dp(dongu.slice(0, ei + 1), tol), s2 = dp([...dongu.slice(ei), dongu[0]], tol);
  return [...s1.slice(0, -1), ...s2.slice(0, -1)];
}
