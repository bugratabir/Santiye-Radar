import { Agent, fetch as undiciFetch } from "undici";

/**
 * Gemini çağrıları için ortak SUNUCU yardımcıları (yalnızca route handler'larda kullanılır).
 * Anahtar process.env.GEMINI_API_KEY'den okunur ve tarayıcıya gönderilmez.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
const TABAN = process.env.GEMINI_API_TABAN?.trim() || "https://generativelanguage.googleapis.com"; // test için değiştirilebilir

/*
 * Node'un hazır fetch'i Google'a bağlanmak için yalnızca 10 sn bekler ve bazı Windows
 * ağlarında (bozuk IPv6, yavaş DNS, antivirüs/VPN) bu süre aşılıp "fetch failed" olur.
 * Bu yüzden Gemini istekleri, bağlantı için 30 sn bekleyen ve IPv4/IPv6'yı sırayla
 * deneyen ayrı bir undici bağlantı havuzuyla gider; bağlantı hatalarında 2 kez yeniden denenir.
 * TLS oturumu yeniden kullanılmaz (maxCachedSessions: 0): HTTPS tarayan antivirüsler ve bazı
 * VPN'ler önceki oturumu reddedip ERR_SSL_INVALID_SESSION_ID hatası verdiriyor; her bağlantı
 * tam el sıkışmayla kurulur (yalnızca birkaç ms fark eder).
 */
const ajan = new Agent({
  connect: { timeout: 30_000, autoSelectFamily: true, autoSelectFamilyAttemptTimeout: 1_000, keepAlive: true, keepAliveInitialDelay: 10_000, maxCachedSessions: 0 },
  headersTimeout: 300_000,
  bodyTimeout: 300_000,
});

const BAGLANTI_KODLARI = new Set(["UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENETUNREACH", "EHOSTUNREACH", "EAI_AGAIN", "ENOTFOUND"]);
/** TLS el sıkışma hataları (ERR_SSL_…, ERR_TLS_…): istek henüz gitmediği için yeniden denemek güvenli. */
const tlsHatasi = (kod: string) => kod.startsWith("ERR_SSL_") || kod.startsWith("ERR_TLS_");
const baglantiHatasi = (kod: string) => BAGLANTI_KODLARI.has(kod) || tlsHatasi(kod);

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
      // Yalnızca bağlantı KURULAMADIYSA burada dene; kurulup koptuysa (ECONNRESET) üst katman bir kez dener.
      if (zaman || deneme >= 2 || !baglantiHatasi(kod) || kod === "ECONNRESET" || kod === "UND_ERR_SOCKET") throw e;
      console.warn(`[gemini] bağlantı hatası (${kod}), ${deneme + 1}. yeniden deneme…`);
      await new Promise((r) => setTimeout(r, 1500 * (deneme + 1)));
    }
  }
}

/*
 * Dakikalık kota bekçisi (bu sunucu sürecindeki tüm Gemini istekleri için ortak).
 * Ücretsiz katman: dakikada 5 istek, 250 bin girdi token'ı. Ücretli katmanda .env.local'a
 * GEMINI_RPM / GEMINI_TPM yazılarak yükseltilir. Sınır dolacaksa istek gönderilmeden beklenir;
 * böylece paralel parçalar birbirini 429'a düşürmez.
 */
const RPM = Math.max(1, Number(process.env.GEMINI_RPM) || 5);
const TPM = Math.max(10_000, Number(process.env.GEMINI_TPM) || 250_000);
const pencere: { t: number; token: number }[] = [];
let kuyruk: Promise<void> = Promise.resolve();
function kotaBekle(token: number): Promise<void> {
  const is = kuyruk.then(async () => {
    const tok = Math.min(token, TPM);
    for (;;) {
      const simdi = Date.now();
      while (pencere.length && simdi - pencere[0].t > 60_000) pencere.shift();
      const kullanilan = pencere.reduce((a, x) => a + x.token, 0);
      if (pencere.length < RPM && kullanilan + tok <= TPM) { pencere.push({ t: simdi, token: tok }); return; }
      const bekle = Math.max(500, 60_000 - (simdi - pencere[0].t) + 250);
      console.info(`[gemini] dakikalık kota dolu (${pencere.length}/${RPM} istek, ~${Math.round(kullanilan / 1000)}k/${Math.round(TPM / 1000)}k token), ${Math.round(bekle / 1000)} sn bekleniyor…`);
      await new Promise((ok) => setTimeout(ok, bekle));
    }
  });
  kuyruk = is.catch(() => undefined);
  return is;
}

const BAGLANTI_MESAJI = (kod: string) => tlsHatasi(kod)
  ? `Google ile güvenli bağlantı (TLS) kurulurken hata oldu (${kod}); birkaç kez yeniden denendi. ` +
    "Genelde antivirüsün HTTPS/SSL tarama (web koruması) özelliği veya VPN araya girdiğinde olur. Tekrar deneyin; sürerse antivirüste bu özelliği kapatın ya da başka bir ağda deneyin."
  : `Bilgisayarınız Gemini sunucusuna (generativelanguage.googleapis.com) bağlanamadı (hata: ${kod}). ` +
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
  if (durum >= 500) {
    // Google'ın kendi tarafındaki geçici hatalar: 503 aşırı yoğunluk, 500 iç hata, 504 süre aşımı
    const neden = durum === 503 || g.includes("overloaded") || g.includes("unavailable")
      ? "Google'ın Gemini sunucuları şu an aşırı yoğun"
      : durum === 504 || g.includes("deadline")
        ? "Gemini isteği kendi süresi içinde işleyemedi"
        : "Gemini sunucusunda geçici bir iç hata oluştu";
    return hataYaniti(502, "servis", `${neden} (HTTP ${durum}). Bu hata bizden değil Google'dan kaynaklanır; genelde birkaç dakika içinde geçer.`);
  }
  return hataYaniti(502, "gemini", `Gemini isteği reddetti (kod ${durum}). Dosyayı veya metni sadeleştirip tekrar deneyin.`);
}

type Sonuc<T> = { ok: true; veri: T; kesik?: boolean } | { ok: false; yanit: Response };

/**
 * Yarıda kesilmiş JSON'u kurtarır: son tamamlanmış nesne/dizi sonuna kadar keser ve
 * açık kalan parantezleri kapatır. Kurtarılamazsa null döner.
 */
export function jsonOnar(ham: string): unknown | null {
  const yigin: string[] = [];
  const noktalar: { i: number; kapat: string }[] = [];
  let metin = false, kacis = false;
  for (let i = 0; i < ham.length; i++) {
    const c = ham[i];
    if (metin) {
      if (kacis) kacis = false;
      else if (c === "\\") kacis = true;
      else if (c === '"') metin = false;
      continue;
    }
    if (c === '"') metin = true;
    else if (c === "{" || c === "[") yigin.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") {
      yigin.pop();
      noktalar.push({ i: i + 1, kapat: [...yigin].reverse().join("") });
    }
  }
  for (let k = noktalar.length - 1; k >= 0 && k >= noktalar.length - 400; k--) {
    try {
      return JSON.parse(ham.slice(0, noktalar[k].i) + noktalar[k].kapat);
    } catch {
      /* bir önceki noktayı dene */
    }
  }
  return null;
}

type Parca = { text?: string; thought?: boolean };
type Olay = { candidates?: { finishReason?: string; content?: { parts?: Parca[] } }[]; promptFeedback?: { blockReason?: string }; usageMetadata?: Record<string, number> };

/** Tek deneme: akışlı (SSE) istek; uzun cevaplarda bağlantının kopmasını önler. */
async function geminiAkis(o: { anahtar: string; govde: string; sure: number }):
  Promise<{ tur: "hata"; yanit: Response; tekrar: boolean; bekle?: number; durum?: number; dusunceYok?: boolean } | { tur: "tamam"; ham: string; bitis?: string; engel?: string; kullanim?: Record<string, number> }> {
  let cevap: Response;
  const t0 = Date.now();
  const gecen = () => `${(Math.round((Date.now() - t0) / 100) / 10).toString().replace(".", ",")} sn`;
  const boyut = `${Math.round(Buffer.byteLength(o.govde) / 1024)} KB`;
  try {
    cevap = await gFetch(`${TABAN}/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:streamGenerateContent?alt=sse`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": o.anahtar },
      body: o.govde,
      signal: AbortSignal.timeout(o.sure),
    });
  } catch (e) {
    const zaman = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    const kod = hataKodu(e);
    // Bağlantı hatalarında tek satır yeter: ne kadar sürede ve hangi boyuttaki istekte koptuğu teşhis için yazılır
    if (baglantiHatasi(kod)) console.warn(`[gemini] bağlantı koptu: ${kod} · ${boyut} istek · ${gecen()} sonra, Google'dan yanıt gelmeden`);
    else if (!zaman) console.error("[gemini] istek başarısız:", e);
    return {
      tur: "hata", tekrar: !zaman && baglantiHatasi(kod),
      yanit: hataYaniti(504, zaman ? "zaman-asimi" : "baglanti", zaman
        ? `Gemini ${Math.round(o.sure / 1000)} saniye içinde yanıt vermedi. Tekrar deneyin.`
        : BAGLANTI_MESAJI(hataKodu(e))),
    };
  }
  if (!cevap.ok) {
    const govde = await cevap.text().catch(() => "");
    console.error(`[gemini] HTTP ${cevap.status}:`, govde.slice(0, 1000));
    // 429: dakikalık kota (ücretsiz katmanda ~5 istek/dk). Google'ın önerdiği süre kadar bekleyip tekrar dene.
    const gunluk = cevap.status === 429 && /PerDay|per_day|per day/i.test(govde);
    if (gunluk)
      return { tur: "hata", tekrar: false, yanit: hataYaniti(429, "gunluk-kota", "Gemini'nin GÜNLÜK ücretsiz kotası doldu (ücretsiz katmanda günde yaklaşık 20 istek; her proje metrajı 4 istek kullanır). Kota Türkiye saatiyle 11:00 civarında sıfırlanır. Kalıcı çözüm: Google AI Studio'da faturalandırmayı açmak (Tier 1)." ) };
    const oneri = Number(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(govde)?.[1] ?? NaN);
    const bekle = cevap.status === 429 ? Math.min(60_000, (Number.isFinite(oneri) ? oneri : 30) * 1000 + 1000) : 1500;
    return { tur: "hata", yanit: geminiHatasi(cevap.status, govde), tekrar: cevap.status >= 500 || cevap.status === 429, bekle, durum: cevap.status, dusunceYok: cevap.status === 400 && /thinking/i.test(govde) };
  }

  let dusunce = 0;
  let ham = "", bitis: string | undefined, engel: string | undefined, kullanim: Record<string, number> | undefined, tampon = "";
  const isle = (satir: string) => {
    if (!satir.startsWith("data:")) return;
    let olay: Olay;
    try { olay = JSON.parse(satir.slice(5).trim()) as Olay; } catch { return; }
    if (olay.promptFeedback?.blockReason) engel = olay.promptFeedback.blockReason;
    if (olay.usageMetadata) kullanim = olay.usageMetadata;
    const aday = olay.candidates?.[0];
    if (aday?.finishReason) bitis = aday.finishReason;
    for (const p of aday?.content?.parts ?? []) { if (p.thought) dusunce++; else if (p.text) ham += p.text; }
  };
  try {
    const cozucu = new TextDecoder();
    for await (const parca of cevap.body as unknown as AsyncIterable<Uint8Array>) {
      tampon += cozucu.decode(parca, { stream: true });
      let n: number;
      while ((n = tampon.indexOf("\n")) >= 0) { isle(tampon.slice(0, n).replace(/\r$/, "")); tampon = tampon.slice(n + 1); }
    }
    isle(tampon);
  } catch (e) {
    const zaman = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    const kod = hataKodu(e);
    if (baglantiHatasi(kod) || zaman) console.warn(`[gemini] cevap okunurken koptu: ${zaman ? "süre doldu" : kod} · ${gecen()} sonra, ${ham.length} karakter gelmişti`);
    else console.error("[gemini] cevap okunurken koptu:", e);
    if (!ham) return { tur: "hata", tekrar: !zaman, yanit: hataYaniti(504, "kopma", zaman ? `Gemini ${Math.round(o.sure / 1000)} saniye içinde cevabı bitiremedi. Tekrar deneyin.` : "Gemini'nin cevabı yarıda koptu. Tekrar deneyin.") };
    bitis = bitis ?? "KOPMA";
  }
  if (dusunce) console.info(`[gemini] ${dusunce} düşünce parçası alındı`);
  return { tur: "tamam", ham, bitis, engel, kullanim };
}

/**
 * JSON şemalı Gemini çağrısı. Bozuk cevapta yeniden dener; Google tarafındaki geçici
 * hatalarda (503 aşırı yoğunluk, 500 iç hata) 5, 10, 20, 40, 60 sn bekleyerek tekrar dener.
 * Yeniden denemeye ancak cevabın üretilmesine yetecek süre kaldıysa başlanır.
 */
/** Bir Gemini çağrısının izi (analiz kaydı için): her deneme, ham cevap, bitiş sebebi, token kullanımı. */
export type GeminiIzi = {
  model: string;
  denemeler: { baslangic: string; sureMs: number; sonuc: "tamam" | "hata" | "cozulemedi"; durum?: number; kod?: string; mesaj?: string; bekleMs?: number }[];
  ham?: string;
  bitis?: string;
  kesik?: boolean;
  kullanim?: Record<string, number>;
};

export async function geminiJson<T>(o: { anahtar: string; sistem: string; parcalar: Record<string, unknown>[]; sema: unknown; zamanAsimiMs?: number; azamiCikti?: number; iz?: GeminiIzi }): Promise<Sonuc<T>> {
  const sure = o.zamanAsimiMs ?? 55_000;
  const bitisZamani = Date.now() + sure;
  const govdeYap = (dusunceli: boolean) => JSON.stringify({
    systemInstruction: { parts: [{ text: o.sistem }] },
    contents: [{ role: "user", parts: o.parcalar }],
    generationConfig: {
      responseMimeType: "application/json", responseSchema: o.sema, temperature: 0.2,
      ...(o.azamiCikti ? { maxOutputTokens: o.azamiCikti } : {}),
      // Düşünce özetleri akışta birkaç saniyede bir gelir: Gemini uzun süre düşünürken hat
      // sessiz kalmaz, böylece modem/antivirüs/ağ "boşta" sanıp bağlantıyı koparmaz (ECONNRESET).
      ...(dusunceli ? { thinkingConfig: { includeThoughts: true } } : {}),
    },
  });
  let govde = govdeYap(true);

  // Uzun cevaplar (proje metrajı) dakikalarca sürer: süresi yetmeyecek bir denemeye başlanmaz
  const gerekenSure = Math.max(30_000, Math.min(120_000, sure * 0.4));
  let son: Sonuc<T> | null = null;
  let sunucuHatasi = 0, baglantiKopmasi = 0;
  for (let deneme = 0; deneme < 8; deneme++) {
    const kalan = bitisZamani - Date.now();
    if (deneme > 0 && kalan < gerekenSure) break;
    await kotaBekle(Math.ceil(govde.length / 3));
    const t0 = Date.now();
    const r = await geminiAkis({ anahtar: o.anahtar, govde, sure: Math.max(30_000, bitisZamani - Date.now()) });
    const bilgi = { baslangic: new Date(t0).toISOString(), sureMs: Date.now() - t0 };
    if (r.tur === "hata") {
      son = { ok: false, yanit: r.yanit };
      const j = o.iz ? ((await r.yanit.clone().json().catch(() => ({}))) as { hata?: string; kod?: string }) : {};
      const izDenemesi: GeminiIzi["denemeler"][number] = { ...bilgi, sonuc: "hata", durum: r.durum, kod: j.kod, mesaj: j.hata };
      o.iz?.denemeler.push(izDenemesi);
      if (r.dusunceYok) { console.warn("[gemini] model düşünce özetini desteklemiyor, onsuz deneniyor…"); govde = govdeYap(false); continue; }
      if (r.tekrar) {
        // 5xx: 5, 10, 20, 40, 60 sn · 429: Google'ın önerdiği süre · bağlantı kopması: 3, 6, 12, 24, 30 sn
        const bekle = r.durum && r.durum >= 500
          ? Math.min(60_000, 5_000 * 2 ** sunucuHatasi++) + Math.round(Math.random() * 1500)
          : r.durum === 429 ? r.bekle ?? 30_000
            : Math.min(30_000, 3_000 * 2 ** baglantiKopmasi++) + Math.round(Math.random() * 1000);
        if (bitisZamani - Date.now() - bekle < gerekenSure) return son;
        izDenemesi.bekleMs = bekle;
        console.warn(`[gemini] ${r.durum ? `HTTP ${r.durum}; ` : ""}${Math.round(bekle / 1000)} sn sonra yeniden deneniyor…`);
        await new Promise((ok) => setTimeout(ok, bekle));
        continue;
      }
      return son;
    }
    if (r.engel) {
      o.iz?.denemeler.push({ ...bilgi, sonuc: "hata", kod: "engellendi", mesaj: r.engel });
      return { ok: false, yanit: hataYaniti(422, "engellendi", `Gemini bu içeriği işlemeyi reddetti (${r.engel}).`) };
    }
    console.info(`[gemini] bitti: ${r.bitis ?? "?"} · ${r.ham.length} karakter · kullanım ${JSON.stringify(r.kullanim ?? {})}`);
    if (o.iz) Object.assign(o.iz, { ham: r.ham, bitis: r.bitis, kullanim: r.kullanim });
    try {
      const veri = JSON.parse(r.ham) as T;
      o.iz?.denemeler.push({ ...bilgi, sonuc: "tamam" });
      return { ok: true, veri };
    } catch {
      const onarilan = jsonOnar(r.ham);
      if (onarilan && typeof onarilan === "object") {
        console.warn(`[gemini] cevap yarım geldi (${r.bitis}), kurtarılan kısım kullanılıyor.`);
        o.iz?.denemeler.push({ ...bilgi, sonuc: "tamam", mesaj: "Cevap yarım geldi; kurtarılabilen kısım kullanıldı." });
        if (o.iz) o.iz.kesik = true;
        return { ok: true, veri: onarilan as T, kesik: true };
      }
      o.iz?.denemeler.push({ ...bilgi, sonuc: "cozulemedi", mesaj: `Cevap JSON olarak çözülemedi (bitiş: ${r.bitis ?? "?"})` });
      console.error(`[gemini] cevap çözülemedi (${r.bitis}). İlk 500 karakter:`, r.ham.slice(0, 500));
      son = {
        ok: false,
        yanit: hataYaniti(502, "cevap", r.bitis === "MAX_TOKENS"
          ? "Gemini'nin cevabı çok uzun olduğu için yarıda kesildi. Tekrar deneyin."
          : `Gemini'nin cevabı anlaşılamadı (bitiş: ${r.bitis ?? "bilinmiyor"}, ${r.ham.length} karakter). Tekrar deneyin.`),
      };
    }
  }
  return son ?? { ok: false, yanit: hataYaniti(504, "zaman-asimi", "Gemini zamanında yanıt vermedi. Tekrar deneyin.") };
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
