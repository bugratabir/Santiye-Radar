/**
 * AI metraj önerisi — TEK GİRİŞ NOKTASI.
 *
 * Arayüz yalnızca `metrajOnerisiIste` fonksiyonunu çağırır. Şimdilik (prototip)
 * öneri tarayıcıda, örnek katsayılarla üretilir. Gemini bağlanınca sadece bu
 * dosyanın gövdesi değişir:
 *
 *   1. `src/app/api/ai/metraj/route.ts` adında bir POST route oluşturulur.
 *      Gemini anahtarı (GEMINI_API_KEY) yalnızca orada, sunucuda okunur;
 *      tarayıcıya asla gönderilmez.
 *   2. Route, yapı bilgisini ve varsa dosyayı Gemini'ye yollar, cevabı
 *      `AiOnerisi[]` biçiminde (kalemId, yer, oneri, gerekce, guven) döndürür.
 *   3. Aşağıdaki gövde `fetch("/api/ai/metraj", { method: "POST", body })` olur.
 *
 * Gemini yalnızca miktar ÖNERİR ve gerekçesini yazar. Para hesabı her zaman
 * `lib/metraj.ts` + `lib/hesap.ts` içinde saf JavaScript ile yapılır.
 */
import { aiOneriUret, type AiOnerisi, type YapiBilgisi } from "@/lib/metraj";

export type MetrajAiIstegi = { bilgi: YapiBilgisi; dosya?: File | null };
export type MetrajAiCevabi = { oneriler: AiOnerisi[]; kaynak: "prototip" | "gemini" };

export async function metrajOnerisiIste(istek: MetrajAiIstegi): Promise<MetrajAiCevabi> {
  // PROTOTİP: gerçek AI yok, örnek katsayılarla öneri.
  return { oneriler: aiOneriUret(istek.bilgi, !!istek.dosya), kaynak: "prototip" };
}
