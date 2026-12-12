import { Agent, fetch as undiciFetch } from "undici";

/**
 * Gemini çağrıları için ortak SUNUCU yardımcıları (yalnızca route handler'larda kullanılır).
 * Anahtar process.env.GEMINI_API_KEY'den okunur ve tarayıcıya gönderilmez.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
const TABAN = "https://generativelanguage.googleapis.com";

/*
 * Node'un hazır fetch'i Google'a bağlanmak için yalnızca 10 sn bekler ve bazı Windows
 * ağlarında (bozuk IPv6, yavaş DNS, antivirüs/VPN) bu süre aşılıp "fetch failed" olur.
 * Bu yüzden Gemini istekleri, bağlantı için 30 sn bekleyen ve IPv4/IPv6'yı sırayla
 * deneyen ayrı bir undici bağlantı havuzuyla gider; bağlantı hatalarında 2 kez yeniden denenir.
 */
const ajan = new Agent({
  connect: { timeout: 30_000, autoSelectFamily: true, autoSelectFamilyAttemptTimeout: 1_000 },
  headersTimeout: 300_000,
  bodyTimeout: 300_000,
});

const BAGLANTI_KODLARI = new Set(["UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENETUNREACH", "EHOSTUNREACH", "EAI_AGAIN", "ENOTFOUND"]);

/** Hatanın asıl sebebinin kodu (ör. UND_ERR_CONNECT_TIMEOUT). */
function hataKodu(e: unknown): string {
  let h: unknown = e;
  for (let i = 0; i < 4 && h; i++) {
    const kod = (h as { code?: unknown }).code;
    if (typeof kod === "string") return kod;
    h = (h as { cause?: unknown }).cause;
  }
  return e instanceof Error ? e.name : "bilinmiyor";
}

/** Gemini'ye istek: uzun bağlantı süresi + bağlantı hatalarında yeniden deneme. */
async function gFetch(adres: string, ayar: RequestInit = {}): Promise<Response> {
  for (let deneme = 0; ; deneme++) {
    try {
      return (await undiciFetch(adres, { ...(ayar as object), dispatcher: ajan } as Parameters<typeof undiciFetch>[1])) as unknown as Response;
    } catch (e) {
      const kod = hataKodu(e);
      const zaman = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
      if (zaman || deneme >= 2 || !BAGLANTI_KODLARI.has(kod)) throw e;
      console.warn(`[gemini] bağlantı hatası (${kod}), ${deneme + 1}. yeniden deneme…`);
      await new Promise((r) => setTimeout(r, 1500 * (deneme + 1)));
    }
  }
}

const BAGLANTI_MESAJI = (kod: string) =>
  `Bilgisayarınız Gemini sunucusuna (generativelanguage.googleapis.com) bağlanamadı (hata: ${kod}). ` +
  "VPN, kurumsal ağ, antivirüs veya güvenlik duvarı Google'ı engelliyor olabilir. Başka bir ağda (ör. telefon interneti) tekrar deneyin.";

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
    cevap = await gFetch(`${TABAN}/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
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
    if (!zaman) console.error("[gemini] istek başarısız:", e);
    return {
      ok: false,
      yanit: hataYaniti(504, zaman ? "zaman-asimi" : "baglanti", zaman
        ? `Gemini ${Math.round(sure / 1000)} saniye içinde yanıt vermedi. Daha küçük bir dosyayla tekrar deneyin.`
        : BAGLANTI_MESAJI(hataKodu(e))),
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
    const baslat = await gFetch(`${TABAN}/upload/v1beta/files`, {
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

    const yukle = await gFetch(adres, {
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
      const d = await gFetch(`${TABAN}/v1beta/${dosya.name}`, { headers: { "x-goog-api-key": anahtar } }).catch(() => null);
      durum = ((await d?.json().catch(() => ({}))) as { state?: string } | undefined)?.state ?? durum;
    }
    if (durum === "FAILED") return basarisiz("Gemini dosyayı işleyemedi. PDF bozuk veya parola korumalı olabilir.");
    if (durum === "PROCESSING") return basarisiz("Gemini dosyayı işlemeyi zamanında bitiremedi. Biraz sonra tekrar deneyin.");
    return { ok: true, veri: { uri: dosya.uri, ad: dosya.name } };
  } catch (e) {
    const zaman = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    if (!zaman) console.error("[gemini] dosya yükleme başarısız:", e);
    return basarisiz(zaman ? "Dosya Gemini'ye yüklenirken zaman aşımı oldu. İnternet bağlantınızı kontrol edin." : BAGLANTI_MESAJI(hataKodu(e)));
  }
}

export async function geminiDosyaSil(anahtar: string, ad: string) {
  await gFetch(`${TABAN}/v1beta/${ad}`, { method: "DELETE", headers: { "x-goog-api-key": anahtar } }).catch(() => undefined);
}
