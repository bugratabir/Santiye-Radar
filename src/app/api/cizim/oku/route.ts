/**
 * POST /api/cizim/oku — DWG veya DXF çizimini SUNUCUDA okur, kesin ölçü özetini döner.
 *
 * - Okuma LibreDWG (WebAssembly, @mlightcad/libredwg-web) ile yapılır. LibreDWG
 *   GPL-3.0 lisanslıdır; bu yüzden yalnızca sunucuda çalışır, tarayıcıya gönderilmez.
 * - Ölçüleri (uzunluk, alan, adet) lib/cizim/olcum.ts saf TypeScript ile hesaplar.
 * - Statik çizimlerde betonarme metrajını (kat kat kolon, perde, kiriş, döşeme, radye, grobeton,
 *   kalıp) lib/cizim/betonarme-metraj.ts geometriden ÖLÇER.
 *   Yapay zeka bu adımda kullanılmaz; çizim dosyası AI'ya hiç gönderilmez.
 * - Dönen özet birkaç KB'tır; AI'ya yalnızca bu özet (katman listesi) gider.
 */
import { cizimiOlc, type CizimVeritabani } from "@/lib/cizim/olcum";
import { DwgOkumaHatasi, cizimVeritabaniOku, libredwg, turBul } from "@/lib/cizim/dwg-oku";
import { geometriCikar } from "@/lib/cizim/geometri";
import { tabloMetrajiCikar } from "@/lib/cizim/tablo-metraji";
import { mahalMetrajiCikar } from "@/lib/cizim/mahal";
import { betonarmeMetrajiCikar } from "@/lib/cizim/betonarme-metraj";

export const runtime = "nodejs";
export const maxDuration = 120;

const AZAMI = 150 * 1024 * 1024;

const OKUNAMADI_DWG = "DWG dosyası okunamadı. Dosya bozuk, parola korumalı veya desteklenmeyen bir sürümde olabilir. AutoCAD'de \"Farklı Kaydet\" ile AutoCAD 2018 DWG olarak kaydedip tekrar deneyin.";

const hata = (durum: number, kod: string, mesaj: string) => Response.json({ hata: mesaj, kod }, { status: durum });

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

  try {
    await libredwg();
  } catch (e) {
    console.error("LibreDWG yüklenemedi", e);
    return hata(500, "okuyucu", "Çizim okuyucu başlatılamadı. Sunucuyu (npm run dev) durdurup yeniden başlatın.");
  }

  let db: CizimVeritabani;
  let kritik = false;
  try {
    ({ db, kritik } = await cizimVeritabaniOku(veri, tur));
  } catch (e) {
    if (e instanceof DwgOkumaHatasi && e.kod === "bellek")
      return hata(413, "bellek", "Çizim çok büyük, bellek yetmedi. AutoCAD'de PURGE ile temizleyip veya planı ayrı dosyaya (WBLOCK) alıp tekrar deneyin.");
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
    // Betonarme metrajı: kalıp planı olan (statik) çizimlerde kolon, perde, kiriş, döşeme ve radye KODLA ölçülür.
    // Geoteknik çizimlerde müellifin metraj özeti tablosu (kuyu temel betonu, demiri, kalıbı) kodla okunur.
    try {
      const geometri = geometriCikar(db);
      try {
        ozet.betonarme = betonarmeMetrajiCikar(geometri);
      } catch (e) {
        console.error("Betonarme ölçümü yapılamadı", e);
        ozet.notlar.push("Betonarme elemanları otomatik ölçülemedi; betonarme kalemleri AI ile çıkarılacak.");
      }
      try {
        ozet.tabloMetraji = tabloMetrajiCikar(geometri);
      } catch (e) {
        console.error("Metraj tablosu okunamadı", e);
      }
      // Mimari çizimlerde oda damgalarından (Alan + Döşeme/Duvar/Tavan) kaplama alanları kat kat toplanır.
      try {
        ozet.mahal = mahalMetrajiCikar(geometri);
      } catch (e) {
        console.error("Oda damgaları okunamadı", e);
      }
    } catch (e) {
      console.error("Geometri çıkarılamadı", e);
      ozet.notlar.push("Betonarme elemanları otomatik ölçülemedi; betonarme kalemleri AI ile çıkarılacak.");
    }
    ozet.sureMs = Date.now() - baslangic;
    return Response.json(ozet);
  } catch (e) {
    console.error("Ölçüm hatası", e);
    return hata(500, "olcum", "Çizim okundu ama ölçüler hesaplanamadı. Dosyayı bize iletirseniz inceleyelim.");
  }
}
