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

export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
const AZAMI_DOSYA = 15 * 1024 * 1024; // Gemini satır içi istek sınırı ~20 MB (base64 ile büyür)
const AZAMI_METIN = 8_000;

type Hata = { hata: string; kod: string };
const hata = (durum: number, kod: string, mesaj: string) => Response.json({ hata: mesaj, kod } satisfies Hata, { status: durum });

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

function gemiHatasi(durum: number, govde: string): Response {
  const g = govde.toLowerCase();
  if (g.includes("api_key_invalid") || g.includes("api key not valid"))
    return hata(401, "anahtar-gecersiz", "Gemini API anahtarı geçersiz. .env.local dosyasındaki GEMINI_API_KEY değerini kontrol edip sunucuyu yeniden başlatın.");
  if (durum === 429)
    return hata(429, "kota", "Gemini kullanım kotası doldu veya çok sık istek gönderildi. Bir dakika bekleyip tekrar deneyin.");
  if (durum === 403)
    return hata(403, "yetki", "Bu API anahtarının Gemini'yi kullanma izni yok. Google AI Studio'da anahtarın etkin olduğunu kontrol edin.");
  if (durum === 404)
    return hata(502, "model", `Gemini modeli bulunamadı (${MODEL}). .env.local içindeki GEMINI_MODEL değerini kaldırın veya geçerli bir model adı yazın.`);
  if (durum === 400 && g.includes("location"))
    return hata(400, "bolge", "Gemini API bulunduğunuz bölgede bu anahtarla kullanılamıyor.");
  if (durum >= 500)
    return hata(502, "servis", "Gemini şu anda yanıt vermiyor. Birkaç dakika sonra tekrar deneyin.");
  return hata(502, "gemini", `Gemini isteği reddetti (kod ${durum}). Dosyayı veya metni sadeleştirip tekrar deneyin.`);
}

const sayi = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN);
const kisalt = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function POST(istek: Request) {
  const anahtar = process.env.GEMINI_API_KEY?.trim();
  if (!anahtar)
    return hata(503, "anahtar-yok", "Gemini API anahtarı bulunamadı. Proje klasöründeki .env.local dosyasına GEMINI_API_KEY=... satırını ekleyip npm run dev'i durdurup yeniden başlatın.");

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
  let girdi = `FORM BİLGİLERİ:\n${formMetni(bilgi)}`;
  if (metin) girdi += `\n\nKULLANICININ AÇIKLAMASI:\n${metin}`;

  if (dosya) {
    if (dosya.size > AZAMI_DOSYA) return hata(413, "dosya-buyuk", "Dosya çok büyük (en fazla 15 MB). PDF'i bölerek veya sıkıştırarak yükleyin.");
    const tur = dosyaTuru(dosya);
    if (!tur) return hata(415, "dosya-turu", "Bu dosya türü AI'ya gönderilemiyor. PDF, fotoğraf (JPG/PNG), Excel (.xlsx) veya CSV yükleyin. DWG/DXF çizimleri PDF olarak kaydedip yükleyebilirsiniz.");
    const veri = new Uint8Array(await dosya.arrayBuffer());
    if (tur === "pdf" || tur === "gorsel") {
      parcalar.push({ inlineData: { mimeType: tur === "pdf" ? "application/pdf" : gorselMime(dosya), data: Buffer.from(veri).toString("base64") } });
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

  let cevap: Response;
  try {
    cevap = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": anahtar },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SISTEM }] },
        contents: [{ role: "user", parts: parcalar }],
        generationConfig: { responseMimeType: "application/json", responseSchema: SEMA, temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(55_000),
    });
  } catch (e) {
    const zaman = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return hata(504, zaman ? "zaman-asimi" : "baglanti", zaman
      ? "Gemini 55 saniye içinde yanıt vermedi. Daha küçük bir dosyayla tekrar deneyin."
      : "Gemini'ye bağlanılamadı. İnternet bağlantınızı kontrol edin.");
  }

  if (!cevap.ok) return gemiHatasi(cevap.status, await cevap.text().catch(() => ""));

  type GeminiCevabi = { candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } };
  const veri = (await cevap.json().catch(() => ({}))) as GeminiCevabi;
  if (veri.promptFeedback?.blockReason)
    return hata(422, "engellendi", "Gemini bu içeriği işlemeyi reddetti. Metni veya dosyayı değiştirip tekrar deneyin.");
  const aday = veri.candidates?.[0];
  const ham = aday?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";

  let cozulen: { oneriler?: unknown[]; uyarilar?: unknown[]; ozet?: unknown };
  try {
    cozulen = JSON.parse(ham);
  } catch {
    return hata(502, "cevap", aday?.finishReason === "MAX_TOKENS"
      ? "Gemini'nin cevabı çok uzun olduğu için yarıda kesildi. Dosyayı bölerek tekrar deneyin."
      : "Gemini'nin cevabı anlaşılamadı. Tekrar deneyin.");
  }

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
