/**
 * DWG / DXF dosyasını LibreDWG (WebAssembly) ile okur. YALNIZCA SUNUCUDA çalışır:
 * LibreDWG GPL-3.0 lisanslıdır, tarayıcıya gönderilmez. API rotası (/api/cizim/oku) ve
 * doğrulama betiği (scripts/metraj-dogrula.ts) bu modülü kullanır.
 */
import type { CizimVeritabani } from "./olcum";

type LibreDwgModulu = typeof import("@mlightcad/libredwg-web");
type LibreDwgOrnegi = Awaited<ReturnType<LibreDwgModulu["LibreDwg"]["create"]>>;

// WebAssembly modülü bir kez yüklenir, sonraki isteklerde yeniden kullanılır.
const g = globalThis as unknown as { __libredwg?: Promise<{ lib: LibreDwgOrnegi; mod: LibreDwgModulu }> };
export function libredwg() {
  g.__libredwg ??= (async () => {
    const mod = await import("@mlightcad/libredwg-web");
    const lib = await mod.LibreDwg.create();
    return { lib, mod };
  })().catch((e) => {
    g.__libredwg = undefined;
    throw e;
  });
  return g.__libredwg;
}

export type DosyaTuru = "dwg" | "dxf" | "dxf-ikili";

/** Dosyanın ilk baytlarından türünü anlar (uzantıya güvenmeden). */
export function turBul(veri: Uint8Array, ad: string): DosyaTuru | null {
  const bas = new TextDecoder("latin1").decode(veri.subarray(0, 32));
  if (/^AC10\d\d/.test(bas) || /^AC\d\.\d/.test(bas)) return "dwg";
  if (bas.startsWith("AutoCAD Binary DXF")) return "dxf-ikili";
  if (/\.dxf$/i.test(ad) || /^\s*0\s*[\r\n]+\s*SECTION/.test(bas) || /^\s*999/.test(bas)) return "dxf";
  return null;
}

export class DwgOkumaHatasi extends Error {
  kod: "bellek" | "okunamadi";
  constructor(kod: "bellek" | "okunamadi", mesaj: string) {
    super(mesaj);
    this.kod = kod;
  }
}

/**
 * Çizimi okur. kritik: dosyanın bir kısmı okunamadı (LibreDWG kritik hata bayrağı).
 * Hata durumunda DwgOkumaHatasi fırlatır.
 */
export async function cizimVeritabaniOku(veri: Uint8Array, tur: "dwg" | "dxf"): Promise<{ db: CizimVeritabani; kritik: boolean }> {
  const { lib, mod } = await libredwg();
  let ham: unknown;
  let kritik = false;
  if (tur === "dwg") {
    // Hata kodunu görebilmek için DWG'yi doğrudan WASM fonksiyonuyla okuyoruz.
    // (İstekler tek iş parçacığında sırayla çalıştığı için sabit dosya adı güvenli.)
    const w = (lib as unknown as { wasmInstance: unknown }).wasmInstance as {
      FS: { writeFile(ad: string, v: Uint8Array): void; unlink(ad: string): void };
      dwg_read_file(ad: string): { error: number; data: unknown };
      dwg_abandon?(d: unknown): void;
    };
    const ad = "cizim.dwg";
    w.FS.writeFile(ad, veri);
    try {
      const r = w.dwg_read_file(ad);
      if (r.error & 0x2000) { // DWG_ERR_OUTOFMEM
        w.dwg_abandon?.(r.data);
        throw new DwgOkumaHatasi("bellek", "bellek");
      }
      kritik = r.error >= 128; // DWG_ERR_CRITICAL
      ham = r.data;
    } finally {
      w.FS.unlink(ad);
    }
  } else {
    ham = lib.dwg_read_data(veri.buffer as ArrayBuffer, mod.Dwg_File_Type.DXF);
  }
  if (!ham) throw new DwgOkumaHatasi("okunamadi", "okunamadı");
  const h = ham as Parameters<typeof lib.convert>[0];
  try {
    return { db: lib.convert(h) as unknown as CizimVeritabani, kritik };
  } finally {
    lib.dwg_free(h);
  }
}
