/**
 * Metraj tariflerinin SUNUCU deposu. Şimdilik proje klasöründe `veri/metraj-tarifleri.json`.
 * Dosya yoksa VARSAYILAN_TARIFLER kullanılır. Supabase'e geçişte yalnızca bu dosyadaki iki
 * fonksiyon (tarifleriOku / tarifleriYaz) metraj_tarifleri tablosuna bağlanacak.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { VARSAYILAN_TARIFLER, type MetrajTarifi } from "./tarifler";

const DOSYA = path.join(process.cwd(), "veri", "metraj-tarifleri.json");

export async function tarifleriOku(): Promise<MetrajTarifi[]> {
  try {
    const kayitli = JSON.parse(await fs.readFile(DOSYA, "utf8")) as MetrajTarifi[];
    if (!Array.isArray(kayitli)) return VARSAYILAN_TARIFLER;
    // Sonradan eklenen varsayılan tarifler kaybolmasın
    return [...kayitli, ...VARSAYILAN_TARIFLER.filter((v) => !kayitli.some((k) => k.kalemId === v.kalemId))];
  } catch {
    return VARSAYILAN_TARIFLER;
  }
}

export async function tarifleriYaz(t: MetrajTarifi[]) {
  await fs.mkdir(path.dirname(DOSYA), { recursive: true });
  await fs.writeFile(DOSYA, JSON.stringify(t, null, 2), "utf8");
}
