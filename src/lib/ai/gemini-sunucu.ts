/**
 * Gemini çağrıları için ortak SUNUCU yardımcıları (yalnızca route handler'larda kullanılır).
 * Anahtar process.env.GEMINI_API_KEY'den okunur ve tarayıcıya gönderilmez.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
const TABAN = "https://generativelanguage.googleapis.com";

export const hataYaniti = (durum: number, kod: string, mesaj: string) => Response.json({ hata: mesaj, kod }, { status: durum });

export function geminiAnahtari(): string | null {
  return process.env.GEMINI_API_KEY?.trim() || null;
}

export const ANAHTAR_YOK = () =>
  hataYaniti(503, "anahtar-yok", "Gemini API anahtarı bulunamadı. Proje klasöründeki .env.local dosyasına GEMINI_API_KEY=... satırını ekleyip npm run dev'i durdurup yeniden başlatın.");

export function geminiHatasi(durum: number, govde: string): Response {
  const g = govde.toLowerCase();
  if (g.includes("api_key_invalid") || g.includes("api key not valid"))
    return hataYaniti(401, "anahtar-gecersiz", "Gemini API anahtarı geçersiz. .env.local dosyasındaki GEMINI_API_KEY değerini kontrol edip sunucuyu yeniden başlatın.");
  if (durum === 429)
    return hataYaniti(429, "kota", "Gemini kullanım kotası doldu veya çok sık istek gönderildi. Bir dakika bekleyip tekrar deneyin.");
  if (durum === 403)
    return hataYaniti(403, "yetki", "Bu API anahtarının Gemini'yi kullanma izni yok. Google AI Studio'da anahtarın etkin olduğunu kontrol edin.");
  if (durum === 404)
    return hataYaniti(502, "model", `Gemini modeli bulunamadı (${GEMINI_MODEL}). .env.local içindeki GEMINI_MODEL değerini kaldırın veya geçerli bir model adı yazın.`);
  if (durum === 400 && g.includes("location"))
    return hataYaniti(400, "bolge", "Gemini API bulunduğunuz bölgede bu anahtarla kullanılamıyor.");
  if (durum >= 500)
    return hataYaniti(502, "servis", "Gemini şu anda yanıt vermiyor. Birkaç dakika sonra tekrar deneyin.");
  return hataYaniti(502, "gemini", `Gemini isteği reddetti (kod ${durum}). Dosyayı veya metni sadeleştirip tekrar deneyin.`);
}

type Sonuc<T> = { ok: true; veri: T } | { ok: false; yanit: Response };

/** JSON şemalı tek Gemini çağrısı. Cevap ayrıştırılmış nesne olarak döner. */
export async function geminiJson<T>(o: { anahtar: string; sistem: string; parcalar: Record<string, unknown>[]; sema: unknown; zamanAsimiMs?: number; azamiCikti?: number }): Promise<Sonuc<T>> {
  const sure = o.zamanAsimiMs ?? 55_000;
  let cevap: Response;
  try {
    cevap = await fetch(`${TABAN}/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": o.anahtar },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: o.sistem }] },
        contents: [{ role: "user", parts: o.parcalar }],
        generationConfig: { responseMimeType: "application/json", responseSchema: o.sema, temperature: 0.2, ...(o.azamiCikti ? { maxOutputTokens: o.azamiCikti } : {}) },
      }),
      signal: AbortSignal.timeout(sure),
    });
  } catch (e) {
    const zaman = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return {
      ok: false,
      yanit: hataYaniti(504, zaman ? "zaman-asimi" : "baglanti", zaman
        ? `Gemini ${Math.round(sure / 1000)} saniye içinde yanıt vermedi. Daha küçük bir dosyayla tekrar deneyin.`
        : "Gemini'ye bağlanılamadı. İnternet bağlantınızı kontrol edin."),
    };
  }
  if (!cevap.ok) return { ok: false, yanit: geminiHatasi(cevap.status, await cevap.text().catch(() => "")) };

  type GeminiCevabi = { candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } };
  const veri = (await cevap.json().catch(() => ({}))) as GeminiCevabi;
  if (veri.promptFeedback?.blockReason)
    return { ok: false, yanit: hataYaniti(422, "engellendi", "Gemini bu içeriği işlemeyi reddetti. Metni veya dosyayı değiştirip tekrar deneyin.") };
  const aday = veri.candidates?.[0];
  const ham = aday?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  try {
    return { ok: true, veri: JSON.parse(ham) as T };
  } catch {
    return {
      ok: false,
      yanit: hataYaniti(502, "cevap", aday?.finishReason === "MAX_TOKENS"
        ? "Gemini'nin cevabı çok uzun olduğu için yarıda kesildi. Dosyayı bölerek tekrar deneyin."
        : "Gemini'nin cevabı anlaşılamadı. Tekrar deneyin."),
    };
  }
}

/**
 * Büyük dosyaları (satır içi sınırını aşan PDF/görsel) Gemini Files API'ye yükler.
 * Dönen fileUri, istekte { fileData: { mimeType, fileUri } } olarak kullanılır.
 * Dosya Google tarafında 48 saat sonra kendiliğinden silinir; biz de iş bitince sileriz.
 */
export async function geminiDosyaYukle(anahtar: string, veri: Uint8Array, mime: string, ad: string): Promise<Sonuc<{ uri: string; ad: string }>> {
  const basarisiz = (mesaj: string): Sonuc<{ uri: string; ad: string }> => ({ ok: false, yanit: hataYaniti(502, "dosya-yukleme", mesaj) });
  try {
    const baslat = await fetch(`${TABAN}/upload/v1beta/files`, {
      method: "POST",
      headers: {
        "x-goog-api-key": anahtar,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(veri.byteLength),
        "X-Goog-Upload-Header-Content-Type": mime,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ file: { display_name: ad.slice(0, 120) } }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!baslat.ok) return { ok: false, yanit: geminiHatasi(baslat.status, await baslat.text().catch(() => "")) };
    const adres = baslat.headers.get("x-goog-upload-url");
    if (!adres) return basarisiz("Gemini dosya yükleme adresi vermedi. Tekrar deneyin.");

    const yukle = await fetch(adres, {
      method: "POST",
      headers: { "Content-Length": String(veri.byteLength), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
      body: veri as unknown as BodyInit,
      signal: AbortSignal.timeout(120_000),
    });
    if (!yukle.ok) return { ok: false, yanit: geminiHatasi(yukle.status, await yukle.text().catch(() => "")) };
    const dosya = ((await yukle.json().catch(() => ({}))) as { file?: { name?: string; uri?: string; state?: string } }).file;
    if (!dosya?.name || !dosya.uri) return basarisiz("Dosya Gemini'ye yüklenemedi. Tekrar deneyin.");

    // PDF'ler kısa bir işleme sürecinden geçer; ACTIVE olana kadar bekle (en çok ~40 sn).
    let durum = dosya.state;
    for (let i = 0; durum === "PROCESSING" && i < 20; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const d = await fetch(`${TABAN}/v1beta/${dosya.name}`, { headers: { "x-goog-api-key": anahtar } }).catch(() => null);
      durum = ((await d?.json().catch(() => ({}))) as { state?: string } | undefined)?.state ?? durum;
    }
    if (durum === "FAILED") return basarisiz("Gemini dosyayı işleyemedi. PDF bozuk veya parola korumalı olabilir.");
    if (durum === "PROCESSING") return basarisiz("Gemini dosyayı işlemeyi zamanında bitiremedi. Biraz sonra tekrar deneyin.");
    return { ok: true, veri: { uri: dosya.uri, ad: dosya.name } };
  } catch (e) {
    const zaman = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return basarisiz(zaman ? "Dosya Gemini'ye yüklenirken zaman aşımı oldu. İnternet bağlantınızı kontrol edin." : "Dosya Gemini'ye yüklenemedi. İnternet bağlantınızı kontrol edin.");
  }
}

export async function geminiDosyaSil(anahtar: string, ad: string) {
  await fetch(`${TABAN}/v1beta/${ad}`, { method: "DELETE", headers: { "x-goog-api-key": anahtar } }).catch(() => undefined);
}
