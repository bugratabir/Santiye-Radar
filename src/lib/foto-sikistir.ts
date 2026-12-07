/**
 * Fotoğrafı yüklemeden önce tarayıcıda küçültür ve JPEG olarak sıkıştırır.
 * Uzun kenar en fazla `maks` piksel olur. Kota ve mobil veri tasarrufu için.
 */
export async function fotoSikistir(dosya: File, maks = 1600, kalite = 0.72): Promise<{ blob: Blob; url: string; genislik: number; yukseklik: number }> {
  const bitmap = await createImageBitmap(dosya);
  const oran = Math.min(1, maks / Math.max(bitmap.width, bitmap.height));
  const g = Math.round(bitmap.width * oran);
  const y = Math.round(bitmap.height * oran);
  const canvas = document.createElement("canvas");
  canvas.width = g;
  canvas.height = y;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Tuval desteklenmiyor");
  ctx.drawImage(bitmap, 0, 0, g, y);
  bitmap.close?.();
  const blob = await new Promise<Blob>((ok, hata) => canvas.toBlob((b) => (b ? ok(b) : hata(new Error("Sıkıştırılamadı"))), "image/jpeg", kalite));
  return { blob, url: URL.createObjectURL(blob), genislik: g, yukseklik: y };
}

export function boyutMetni(bayt: number) {
  if (bayt >= 1024 * 1024) return `${(bayt / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
  return `${Math.round(bayt / 1024)} KB`;
}
