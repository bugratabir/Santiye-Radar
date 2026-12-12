/**
 * AI metraj önerisi — TARAYICI TARAFI TEK GİRİŞ NOKTASI.
 *
 * Arayüz yalnızca `metrajOnerisiIste` fonksiyonunu çağırır. Bu fonksiyon
 * `/api/ai/metraj` route'una (src/app/api/ai/metraj/route.ts) istek atar;
 * Gemini anahtarı yalnızca o route'ta, sunucuda okunur ve tarayıcıya gelmez.
 *
 * Gemini yalnızca miktar ÖNERİR ve gerekçesini yazar. Para hesabı her zaman
 * `lib/metraj.ts` + `lib/hesap.ts` içinde saf JavaScript ile yapılır.
 *
 * `prototipOnerisi`: Gemini'ye ulaşılamazsa kullanıcı isterse örnek
 * katsayılarla (AI'sız) öneri üretir.
 */
import { aiOneriUret, type AiOnerisi, type YapiBilgisi } from "@/lib/metraj";

export type MetrajAiIstegi = { bilgi: YapiBilgisi; metin?: string; dosya?: File | null };
export type MetrajAiCevabi = {
  oneriler: AiOnerisi[];
  uyarilar: string[];
  ozet: string;
  kaynak: "prototip" | "gemini";
  model?: string;
};

/** Kullanıcıya gösterilecek Türkçe mesajı taşıyan hata. */
export class MetrajAiHatasi extends Error {
  kod: string;
  constructor(message: string, kod: string) {
    super(message);
    this.kod = kod;
    this.name = "MetrajAiHatasi";
  }
}

export async function metrajOnerisiIste(istek: MetrajAiIstegi, sinyal?: AbortSignal): Promise<MetrajAiCevabi> {
  const form = new FormData();
  form.set("bilgi", JSON.stringify(istek.bilgi));
  if (istek.metin?.trim()) form.set("metin", istek.metin.trim());
  if (istek.dosya) form.set("dosya", istek.dosya, istek.dosya.name);

  let cevap: Response;
  try {
    cevap = await fetch("/api/ai/metraj", { method: "POST", body: form, signal: sinyal });
  } catch {
    throw new MetrajAiHatasi("Sunucuya ulaşılamadı. Uygulamanın npm run dev ile çalıştığından ve internet bağlantınızdan emin olun.", "ag");
  }

  const veri = (await cevap.json().catch(() => null)) as
    | { hata?: string; kod?: string; oneriler?: AiOnerisi[]; uyarilar?: string[]; ozet?: string; model?: string }
    | null;

  if (!cevap.ok || !veri || veri.hata) {
    if (cevap.status === 404 || cevap.status === 405)
      throw new MetrajAiHatasi("AI servisi bu sürümde yok (statik önizleme). Gerçek AI için uygulamayı npm run dev ile çalıştırın.", "servis-yok");
    throw new MetrajAiHatasi(veri?.hata ?? `Beklenmeyen bir hata oluştu (kod ${cevap.status}). Tekrar deneyin.`, veri?.kod ?? "bilinmiyor");
  }

  return { oneriler: veri.oneriler ?? [], uyarilar: veri.uyarilar ?? [], ozet: veri.ozet ?? "", kaynak: "gemini", model: veri.model };
}

/** AI'sız yedek: örnek sektör katsayılarıyla öneri. */
export function prototipOnerisi(bilgi: YapiBilgisi): MetrajAiCevabi {
  return {
    oneriler: aiOneriUret(bilgi, false),
    uyarilar: [],
    ozet: "Bu öneri AI ile değil, örnek sektör katsayılarıyla üretildi. Yalnızca kaba bir başlangıç olarak kullanın.",
    kaynak: "prototip",
  };
}
