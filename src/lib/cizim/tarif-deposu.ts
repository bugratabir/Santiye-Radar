/**
 * Metraj tariflerinin SUNUCU deposu. Şimdilik proje klasöründe `veri/metraj-tarifleri.json`.
 * Dosya yoksa VARSAYILAN_TARIFLER kullanılır. Supabase'e geçişte yalnızca bu dosyadaki iki
 * fonksiyon (tarifleriOku / tarifleriYaz) metraj_tarifleri tablosuna bağlanacak.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { VARSAYILAN_TARIFLER, type MetrajTarifi } from "./tarifler";

/** Sunucu dosya sistemi yazmaya kapalı (örn. Vercel). */
export class TarifYazilamadi extends Error {}

const DOSYA = path.join(process.cwd(), "veri", "metraj-tarifleri.json");

const ayni = (a: MetrajTarifi, b: MetrajTarifi) => a.baslik === b.baslik && a.tarif.trim() === b.tarif.trim() && a.aktif === b.aktif;

/**
 * Varsayılan tarifler + kaydedilmiş DEĞİŞİKLİKLER. Dosyada yalnızca varsayılandan farklı tarifler
 * tutulur; böylece ürün varsayılanları güncellendiğinde (yeni öğrenilen yöntemler) değiştirilmemiş
 * tarifler otomatik olarak yenilenir.
 */
export async function tarifleriOku(): Promise<MetrajTarifi[]> {
  try {
    const kayitli = JSON.parse(await fs.readFile(DOSYA, "utf8")) as MetrajTarifi[];
    if (!Array.isArray(kayitli)) return VARSAYILAN_TARIFLER;
    return [
      ...VARSAYILAN_TARIFLER.map((v) => kayitli.find((k) => k.kalemId === v.kalemId) ?? v),
      ...kayitli.filter((k) => !VARSAYILAN_TARIFLER.some((v) => v.kalemId === k.kalemId)),
    ];
  } catch {
    return VARSAYILAN_TARIFLER;
  }
}

export async function tarifleriYaz(t: MetrajTarifi[]) {
  const degisen = t.filter((x) => {
    const v = VARSAYILAN_TARIFLER.find((d) => d.kalemId === x.kalemId);
    return !v || !ayni(v, x);
  });
  try {
    await fs.mkdir(path.dirname(DOSYA), { recursive: true });
    await fs.writeFile(DOSYA, JSON.stringify(degisen, null, 2), "utf8");
  } catch {
    // Vercel gibi salt-okunur sunucularda dosyaya yazılamaz (tarifler Supabase'e taşınana kadar).
    throw new TarifYazilamadi();
  }
}
