/**
 * POST /api/cizim/oku — DWG veya DXF çizimini SUNUCUDA okur, kesin ölçü özetini döner.
 *
 * - Okuma LibreDWG (WebAssembly, @mlightcad/libredwg-web) ile yapılır. LibreDWG
 *   GPL-3.0 lisanslıdır; bu yüzden yalnızca sunucuda çalışır, tarayıcıya gönderilmez.
 * - Ölçüleri (uzunluk, alan, adet) lib/cizim/olcum.ts saf TypeScript ile hesaplar.
 *   Yapay zeka bu adımda kullanılmaz; çizim dosyası AI'ya hiç gönderilmez.
 * - Dönen özet birkaç KB'tır; AI'ya yalnızca bu özet (katman listesi) gider.
 */
import { cizimiOlc, type CizimVeritabani } from "@/lib/cizim/olcum";

export const runtime = "nodejs";
export const maxDuration = 60;

const AZAMI = 150 * 1024 * 1024;

const OKUNAMADI_DWG = "DWG dosyası okunamadı. Dosya bozuk, parola korumalı veya desteklenmeyen bir sürümde olabilir. AutoCAD'de \"Farklı Kaydet\" ile AutoCAD 2018 DWG olarak kaydedip tekrar deneyin.";

const hata = (durum: number, kod: string, mesaj: string) => Response.json({ hata: mesaj, kod }, { status: durum });

type LibreDwgModulu = typeof import("@mlightcad/libredwg-web");
type LibreDwgOrnegi = Awaited<ReturnType<LibreDwgModulu["LibreDwg"]["create"]>>;

// WebAssembly modülü bir kez yüklenir, sonraki isteklerde yeniden kullanılır.
const g = globalThis as unknown as { __libredwg?: Promise<{ lib: LibreDwgOrnegi; mod: LibreDwgModulu }> };
function libredwg() {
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

/** Dosyanın ilk baytlarından türünü anlar (uzantıya güvenmeden). */
function turBul(veri: Uint8Array, ad: string): "dwg" | "dxf" | "dxf-ikili" | null {
  const bas = new TextDecoder("latin1").decode(veri.subarray(0, 32));
  if (/^AC10\d\d/.test(bas) || /^AC\d\.\d/.test(bas)) return "dwg";
  if (bas.startsWith("AutoCAD Binary DXF")) return "dxf-ikili";
  if (/\.dxf$/i.test(ad) || /^\s*0\s*[\r\n]+\s*SECTION/.test(bas) || /^\s*999/.test(bas)) return "dxf";
  return null;
}

export async function POST(istek: Request) {
  const baslangic = Date.now();
  let form: FormData;
  try {
    form = await istek.formData();
  } catch {
    return hata(400, "istek", "Dosya sunucuya ulaşmadı. Sayfayı yenileyip tekrar deneyin.");
  }
  const dosya = form.get("dosya");
  if (!(dosya instanceof File) || dosya.size === 0) return hata(400, "dosya-yok", "Çizim dosyası seçilmedi.");
  if (dosya.size > AZAMI) return hata(413, "dosya-buyuk", "Çizim çok büyük (en fazla 150 MB). AutoCAD'de PURGE ve AUDIT komutlarıyla temizleyip tekrar deneyin.");

  const veri = new Uint8Array(await dosya.arrayBuffer());
  const tur = turBul(veri, dosya.name);
  if (tur === "dxf-ikili")
    return hata(415, "dxf-ikili", "İkili (binary) DXF desteklenmiyor. DWG dosyasının kendisini yükleyin ya da DXF'i ASCII olarak kaydedin.");
  if (!tur) return hata(415, "dosya-turu", "Bu dosya bir AutoCAD çizimi (DWG veya DXF) gibi görünmüyor.");

  let ortam: Awaited<ReturnType<typeof libredwg>>;
  try {
    ortam = await libredwg();
  } catch (e) {
    console.error("LibreDWG yüklenemedi", e);
    return hata(500, "okuyucu", "Çizim okuyucu başlatılamadı. Sunucuyu (npm run dev) durdurup yeniden başlatın.");
  }

  const { lib, mod } = ortam;
  let db: CizimVeritabani;
  let kritik = false;
  try {
    let ham: unknown;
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
          return hata(413, "bellek", "Çizim çok büyük, bellek yetmedi. AutoCAD'de PURGE ile temizleyip veya planı ayrı dosyaya (WBLOCK) alıp tekrar deneyin.");
        }
        kritik = r.error >= 128; // DWG_ERR_CRITICAL
        ham = r.data;
      } finally {
        w.FS.unlink(ad);
      }
    } else {
      ham = lib.dwg_read_data(veri.buffer as ArrayBuffer, mod.Dwg_File_Type.DXF);
    }
    if (!ham) throw new Error("okunamadı");
    const h = ham as Parameters<typeof lib.convert>[0];
    try {
      db = lib.convert(h) as unknown as CizimVeritabani;
    } finally {
      lib.dwg_free(h);
    }
  } catch (e) {
    console.error("Çizim okunamadı", e);
    return hata(422, "okunamadi", tur === "dwg"
      ? OKUNAMADI_DWG
      : "DXF dosyası okunamadı. AutoCAD'de \"Farklı Kaydet > AutoCAD 2018 DXF\" ile yeniden kaydedip deneyin.");
  }

  try {
    const ozet = cizimiOlc(db, dosya.name, tur);
    if (kritik && !ozet.katmanlar.length) return hata(422, "okunamadi", OKUNAMADI_DWG);
    if (kritik) ozet.notlar.unshift("Dosyanın bir kısmı okunamadı (bozuk veya desteklenmeyen nesneler). Sonuçları dikkatle kontrol edin.");
    if (!ozet.katmanlar.length)
      return hata(422, "bos", "Çizimin model alanında ölçülecek nesne bulunamadı. Çizim yalnızca kâğıt alanında (layout) veya dış referansta (xref) olabilir; xref'leri BIND ile çizime bağlayıp tekrar deneyin.");
    ozet.sureMs = Date.now() - baslangic;
    return Response.json(ozet);
  } catch (e) {
    console.error("Ölçüm hatası", e);
    return hata(500, "olcum", "Çizim okundu ama ölçüler hesaplanamadı. Dosyayı bize iletirseniz inceleyelim.");
  }
}
