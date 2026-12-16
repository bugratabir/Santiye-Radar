/**
 * Fotoğrafı yüklemeden önce tarayıcıda küçültür ve JPEG olarak sıkıştırır.
 * Uzun kenar en fazla `maks` piksel olur. Kota ve mobil veri tasarrufu için.
 *
 * `damga` verilirse fotoğrafın altına tarih, saat, şantiye ve konum satırları yazılır. Damga resmin
 * içine işlendiği için fotoğraf WhatsApp'a, Şantiye-M'e veya başka yere gönderilse de kanıt olarak kalır.
 */
export async function fotoSikistir(
  dosya: File,
  maks = 1600,
  kalite = 0.72,
  damga?: string[]
): Promise<{ blob: Blob; url: string; genislik: number; yukseklik: number }> {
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
  if (damga?.length) damgaBas(ctx, g, y, damga);
  const blob = await new Promise<Blob>((ok, hata) => canvas.toBlob((b) => (b ? ok(b) : hata(new Error("Sıkıştırılamadı"))), "image/jpeg", kalite));
  return { blob, url: URL.createObjectURL(blob), genislik: g, yukseklik: y };
}

function damgaBas(ctx: CanvasRenderingContext2D, g: number, y: number, satirlar: string[]) {
  const boy = Math.max(13, Math.round(Math.min(g, y) * 0.032));
  const bosluk = Math.round(boy * 0.5);
  const yukseklik = satirlar.length * boy * 1.3 + bosluk * 2;
  ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
  ctx.fillRect(0, y - yukseklik, g, yukseklik);
  ctx.fillStyle = "#fff";
  ctx.font = `600 ${boy}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textBaseline = "top";
  satirlar.forEach((s, i) => ctx.fillText(s, bosluk, y - yukseklik + bosluk + i * boy * 1.3, g - bosluk * 2));
}

/** Damga için "16.12.2026 17:42" biçiminde tarih-saat */
export function damgaZamani(d = new Date()) {
  return `${d.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" })} ${d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}`;
}

export function boyutMetni(bayt: number) {
  if (bayt >= 1024 * 1024) return `${(bayt / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
  return `${Math.round(bayt / 1024)} KB`;
}
