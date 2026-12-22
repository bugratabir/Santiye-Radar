import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase istemcisi. Anahtarlar .env.local dosyasından okunur (bkz. .env.example).
 * Burada yalnızca herkese açık anahtar kullanılır (Publishable / anon). "secret" veya "service_role"
 * anahtarı tarayıcıya ve depoya ASLA konmaz. Verileri koruyan şey bu anahtarın gizliliği değil, RLS kurallarıdır.
 *
 * Anahtarlar boşsa `supabase` null olur ve uygulama mevcut örnek veriyle (prototip) çalışmaya devam eder.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const anahtar = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)?.trim();

export const supabaseHazir = Boolean(url && anahtar && /^https?:\/\//.test(url));

export const supabase: SupabaseClient | null = supabaseHazir
  ? createClient(url as string, anahtar as string, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

/** Supabase'in İngilizce hata mesajlarını sade Türkçeye çevirir. */
export function hataMetni(e: unknown): string {
  const m = (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e ?? "")).toLowerCase();
  if (m.includes("invalid login")) return "E-posta veya şifre hatalı.";
  if (m.includes("not confirmed")) return "E-postanızı henüz onaylamadınız. Gelen kutunuzdaki onay bağlantısına tıklayın.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Bu e-posta ile daha önce kayıt olunmuş. Giriş yapmayı deneyin.";
  if (m.includes("password should be") || m.includes("weak password")) return "Şifre en az 8 karakter olmalı.";
  if (m.includes("not authorized")) return "Bu adrese şu an onay e-postası gönderilemiyor: e-posta servisi henüz ayarlanmamış. ŞantiyeRadar ekibiyle görüşün.";
  if (m.includes("rate limit") || m.includes("too many")) return "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar deneyin.";
  if (m.includes("invalid email") || m.includes("unable to validate email")) return "E-posta adresi geçerli görünmüyor.";
  if (m.includes("şirket adı gerekli")) return "Şirket adını yazın. (Patronunuz sizi davet ettiyse, davet edilen e-posta adresiyle kayıt olun.)";
  if (m.includes("failed to fetch") || m.includes("network")) return "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.";
  return "Bir sorun oluştu. Biraz sonra tekrar deneyin.";
}

/** Sunucu API'sine oturum anahtarıyla istek atar (kullanıcı oluşturma gibi service key gerektiren işler sunucuda yapılır). */
export async function apiIstek<T = Record<string, unknown>>(yol: string, yontem: "GET" | "POST" | "PATCH", govde?: unknown): Promise<{ ok: true; veri: T } | { ok: false; hata: string }> {
  if (!supabase) return { ok: false, hata: "Supabase bağlı değil." };
  const { data } = await supabase.auth.getSession();
  const jeton = data.session?.access_token;
  if (!jeton) return { ok: false, hata: "Oturumunuz kapanmış. Tekrar giriş yapın." };
  try {
    const c = await fetch(yol, { method: yontem, headers: { Authorization: `Bearer ${jeton}`, ...(govde ? { "Content-Type": "application/json" } : {}) }, body: govde ? JSON.stringify(govde) : undefined });
    const j = (await c.json().catch(() => ({}))) as Record<string, unknown>;
    if (!c.ok) return { ok: false, hata: typeof j.hata === "string" ? j.hata : "İşlem tamamlanamadı." };
    return { ok: true, veri: j as T };
  } catch {
    return { ok: false, hata: "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin." };
  }
}
