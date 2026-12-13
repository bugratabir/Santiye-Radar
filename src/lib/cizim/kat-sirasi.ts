/**
 * Kat adından yapı içindeki sıra (temelden yukarı). Metraj sonuçlarını kat kat sıralamak için.
 * "Radye temel" → -1000, "3. Bodrum Kat" → -3, "Zemin Kat" → 0, "2. Normal Kat" → 2, "Çatı" → 900.
 * Tanınmayan yer adları sona (500) gider; aralarındaki sıra korunur.
 */
export function katSirasi(yer: string): number {
  const s = yer.toLocaleLowerCase("tr").replace(/\s+/g, " ");
  if (/temel|radye|grobeton|kazı|kazi|iksa/.test(s)) return -1000;
  const sayi = /(\d+)\s*\.?\s*(bodrum|b\.?\s?k\b|normal|n\.?\s?k\b|kat\b)/.exec(s);
  if (sayi) {
    const n = Number(sayi[1]);
    return /bodrum|b\.?\s?k/.test(sayi[2]) ? -n : n;
  }
  if (/bodrum/.test(s)) return -1;
  if (/zemin|giriş|giris/.test(s)) return 0;
  if (/asma/.test(s)) return 0.5;
  if (/çekme|cekme/.test(s)) return 800;
  if (/çatı|cati|teras/.test(s)) return 900;
  return 500;
}
