/**
 * POST /api/ai/metraj — AI metraj önerisi (SUNUCU TARAFI).
 *
 * - Gemini anahtarı yalnızca burada, process.env.GEMINI_API_KEY'den okunur.
 *   Tarayıcıya hiçbir zaman gönderilmez (NEXT_PUBLIC_ öneki yok).
 * - Gemini yalnızca kalem ve MİKTAR önerir, gerekçesini yazar. Fiyatlar Gemini'ye
 *   gönderilmez; tutar her zaman lib/metraj.ts + lib/hesap.ts ile saf JS'te hesaplanır.
 * - Gelen cevap şemaya göre süzülür: bilinmeyen kalem, sıfır/negatif miktar atılır.
 */
import { METRAJ_KALEMLERI, SERBEST_KALEM, type AiOnerisi, type YapiBilgisi } from "@/lib/metraj";
import { xlsxMetne } from "@/lib/ai/xlsx-metin";
import { ANAHTAR_YOK, GEMINI_MODEL as MODEL, geminiAnahtari, geminiDosyaSil, geminiDosyaYukle, geminiJson, hataYaniti as hata } from "@/lib/ai/gemini-sunucu";

export const runtime = "nodejs";
export const maxDuration = 60;

/** PDF için Gemini'nin kendi sınırı 50 MB. */
const AZAMI_DOSYA = 50 * 1024 * 1024;
/** Bunun üstündeki PDF/görseller Gemini Files API ile yüklenir (satır içi istek sınırı ~20 MB, base64 ile büyür). */
const SATIR_ICI_SINIR = 14 * 1024 * 1024;
const AZAMI_METIN = 8_000;


const GORSEL = new Set(["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"]);

function dosyaTuru(dosya: File): "pdf" | "gorsel" | "xlsx" | "metin" | null {
  const ad = dosya.name.toLocaleLowerCase("tr");
  if (dosya.type === "application/pdf" || ad.endsWith(".pdf")) return "pdf";
  if (GORSEL.has(dosya.type) || /\.(png|jpe?g|webp|heic|heif)$/.test(ad)) return "gorsel";
  if (ad.endsWith(".xlsx")) return "xlsx";
  if (/\.(csv|txt)$/.test(ad) || dosya.type.startsWith("text/")) return "metin";
  return null;
}

function gorselMime(dosya: File) {
  if (GORSEL.has(dosya.type)) return dosya.type;
  const ad = dosya.name.toLocaleLowerCase("tr");
  if (ad.endsWith(".png")) return "image/png";
  if (ad.endsWith(".webp")) return "image/webp";
  if (ad.endsWith(".heic")) return "image/heic";
  if (ad.endsWith(".heif")) return "image/heif";
  return "image/jpeg";
}

const KATALOG = METRAJ_KALEMLERI.filter((k) => k.id !== SERBEST_KALEM)
  .map((k) => `- ${k.id}: ${k.ad} [birim: ${k.birim}]${k.ipucu ? ` (${k.ipucu})` : ""}`)
  .join("\n");

const SISTEM = `Sen Türkiye'de çalışan deneyimli bir metraj mühendisisin. Görevin, kullanıcının verdiği yapı bilgisinden, serbest metinden veya ekli dosyadan (metraj tablosu, pafta, iş listesi) KALEM KALEM MİKTAR çıkarmak.

Kurallar:
1. Yalnızca MİKTAR öner. Fiyat, tutar veya TL hesabı YAZMA; fiyatlar uygulamada ayrıca hesaplanır.
2. Kalemleri şu katalogdaki id'lerle eşleştir ve miktarı katalogdaki BİRİMLE ver (ör. demir kg verildiyse tona çevir):
${KATALOG}
3. Katalogda karşılığı olmayan bir iş varsa kalemId="${SERBEST_KALEM}" kullan, ozelAd alanına kısa Türkçe adını, birim alanına birimini yaz.
4. Dosyada veya metinde miktar açıkça yazıyorsa onu kullan (gerekirse satırları topla) ve guven="yuksek" ver. Sadece oran/katsayı ile tahmin ettiysen guven="orta", bilgi çok azsa guven="dusuk".
5. Aynı kalem farklı yerlerde ise (ör. "Radye temel", "3. kat döşeme") ayrı satır yap; "yer" alanına kısaca nerede olduğunu yaz.
6. "gerekce" alanına tek cümleyle hesabını yaz (ör. "Tablodaki 14 satırın toplamı" veya "480 m² × 12 kat × 0,36 m³/m²"). Türkçe ondalık için virgül kullan.
7. Uydurma. Hiçbir bilgi yoksa boş liste dön ve uyarılara nedenini yaz.
8. "uyarilar" listesine fire, eksik bilgi, tutarsız ölçü gibi en fazla 4 kısa risk notu yaz. "ozet" alanına 1-2 cümlelik Türkçe özet yaz.
9. Dosya veya serbest metin, form bilgileriyle çelişirse dosyayı/metni esas al ve bunu uyarılarda belirt.`;

const SEMA = {
  type: "OBJECT",
  properties: {
    oneriler: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          kalemId: { type: "STRING", enum: METRAJ_KALEMLERI.map((k) => k.id) },
          ozelAd: { type: "STRING" },
          birim: { type: "STRING" },
          yer: { type: "STRING" },
          miktar: { type: "NUMBER" },
          gerekce: { type: "STRING" },
          guven: { type: "STRING", enum: ["yuksek", "orta", "dusuk"] },
        },
        required: ["kalemId", "yer", "miktar", "gerekce", "guven"],
        propertyOrdering: ["kalemId", "ozelAd", "birim", "yer", "miktar", "gerekce", "guven"],
      },
    },
    uyarilar: { type: "ARRAY", items: { type: "STRING" } },
    ozet: { type: "STRING" },
  },
  required: ["oneriler", "uyarilar", "ozet"],
  propertyOrdering: ["oneriler", "uyarilar", "ozet"],
};

const YAPI_TIPI: Record<string, string> = { konut: "Konut", ticari: "Ofis / ticari", villa: "Villa" };

function formMetni(b: Partial<YapiBilgisi>) {
  return [
    `Yapı tipi: ${YAPI_TIPI[b.yapiTipi ?? ""] ?? "belirtilmedi"}`,
    `Taşıyıcı sistem: ${b.tasiyici === "tunel" ? "Tünel kalıp" : b.tasiyici === "karkas" ? "Betonarme karkas" : "belirtilmedi"}`,
    `Normal kat sayısı: ${b.normalKat ?? "-"}`,
    `Bodrum kat sayısı: ${b.bodrumKat ?? "-"}`,
    `Bir katın brüt alanı: ${b.katAlani ?? "-"} m²`,
    `Daire sayısı: ${b.daireSayisi ?? "-"}`,
  ].join("\n");
}

const sayi = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN);
const kisalt = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function POST(istek: Request) {
  const anahtar = geminiAnahtari();
  if (!anahtar) return ANAHTAR_YOK();

  let form: FormData;
  try {
    form = await istek.formData();
  } catch {
    return hata(400, "istek", "İstek okunamadı. Sayfayı yenileyip tekrar deneyin.");
  }

  let bilgi: Partial<YapiBilgisi> = {};
  try {
    bilgi = JSON.parse(String(form.get("bilgi") ?? "{}"));
  } catch { /* form bilgisi isteğe bağlı */ }
  const metin = String(form.get("metin") ?? "").slice(0, AZAMI_METIN).trim();
  const dosyaAlan = form.get("dosya");
  const dosya = dosyaAlan instanceof File && dosyaAlan.size > 0 ? dosyaAlan : null;

  const parcalar: Record<string, unknown>[] = [];
  let yuklenen: string | null = null;
  let girdi = `FORM BİLGİLERİ:\n${formMetni(bilgi)}`;
  if (metin) girdi += `\n\nKULLANICININ AÇIKLAMASI:\n${metin}`;

  if (dosya) {
    if (dosya.size > AZAMI_DOSYA) return hata(413, "dosya-buyuk", "Dosya çok büyük (en fazla 50 MB). PDF'i bölerek yükleyin. AutoCAD çizimi ise DWG'nin kendisini \"Çizimden metraj\" ile yükleyin.");
    const tur = dosyaTuru(dosya);
    if (!tur) return hata(415, "dosya-turu", /\.(dwg|dxf)$/i.test(dosya.name)
      ? "DWG/DXF çizimleri burada değil, \"Çizimden (DWG)\" bölümünde okunur."
      : "Bu dosya türü AI'ya gönderilemiyor. PDF, fotoğraf (JPG/PNG), Excel (.xlsx) veya CSV yükleyin.");
    const veri = new Uint8Array(await dosya.arrayBuffer());
    if (tur === "pdf" || tur === "gorsel") {
      const mime = tur === "pdf" ? "application/pdf" : gorselMime(dosya);
      if (veri.byteLength > SATIR_ICI_SINIR) {
        const y = await geminiDosyaYukle(anahtar, veri, mime, dosya.name);
        if (!y.ok) return y.yanit;
        yuklenen = y.veri.ad;
        parcalar.push({ fileData: { mimeType: mime, fileUri: y.veri.uri } });
      } else {
        parcalar.push({ inlineData: { mimeType: mime, data: Buffer.from(veri).toString("base64") } });
      }
      girdi += `\n\nEKLİ DOSYA: ${dosya.name} (ekte). Miktarları öncelikle bu dosyadan çıkar.`;
    } else {
      let icerik = "";
      try {
        icerik = tur === "xlsx" ? xlsxMetne(veri) : new TextDecoder("utf-8").decode(veri).slice(0, 60_000);
      } catch {
        return hata(422, "dosya-okunamadi", "Excel dosyası okunamadı. Dosyanın bozuk olmadığından ve .xlsx biçiminde olduğundan emin olun (eski .xls ise .xlsx olarak kaydedin).");
      }
      if (!icerik.trim()) return hata(422, "dosya-bos", "Dosyada okunacak bir tablo bulunamadı.");
      girdi += `\n\nEKLİ DOSYA: ${dosya.name} (içeriği aşağıda, sütunlar ";" ile ayrılmış). Miktarları öncelikle bu dosyadan çıkar.\n${icerik}`;
    }
  }
  parcalar.unshift({ text: girdi });

  const sonuc = await geminiJson<{ oneriler?: unknown[]; uyarilar?: unknown[]; ozet?: unknown }>({ anahtar, sistem: SISTEM, parcalar, sema: SEMA });
  if (yuklenen) void geminiDosyaSil(anahtar, yuklenen);
  if (!sonuc.ok) return sonuc.yanit;
  const cozulen = sonuc.veri;

  const gecerli = new Set(METRAJ_KALEMLERI.map((k) => k.id));
  const oneriler: AiOnerisi[] = [];
  for (const [i, o] of (Array.isArray(cozulen.oneriler) ? cozulen.oneriler : []).entries()) {
    if (!o || typeof o !== "object") continue;
    const r = o as Record<string, unknown>;
    const kalemId = String(r.kalemId ?? "");
    const miktar = sayi(r.miktar);
    if (!gecerli.has(kalemId) || !Number.isFinite(miktar) || miktar <= 0) continue;
    const serbest = kalemId === SERBEST_KALEM;
    if (serbest && !kisalt(r.ozelAd, 80)) continue;
    const guven = r.guven === "yuksek" || r.guven === "dusuk" ? r.guven : "orta";
    oneriler.push({
      id: `ai-${i}-${kalemId}`,
      kalemId,
      yer: kisalt(r.yer, 80) || "Genel",
      oneri: Math.round(miktar * 1000) / 1000,
      gerekce: kisalt(r.gerekce, 240),
      guven,
      ...(serbest ? { ozelAd: kisalt(r.ozelAd, 80), ozelBirim: kisalt(r.birim, 16) || "birim" } : {}),
    });
    if (oneriler.length >= 60) break;
  }

  return Response.json({
    oneriler,
    uyarilar: (Array.isArray(cozulen.uyarilar) ? cozulen.uyarilar : []).map((u) => kisalt(u, 240)).filter(Boolean).slice(0, 6),
    ozet: kisalt(cozulen.ozet, 600),
    model: MODEL,
  });
}
