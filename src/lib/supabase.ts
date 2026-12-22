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
  if (m.includes("rate limit") || m.includes("too many")) return "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar deneyin.";
  if (m.includes("invalid email") || m.includes("unable to validate email")) return "E-posta adresi geçerli görünmüyor.";
  if (m.includes("şirket adı gerekli")) return "Şirket adını yazın. (Patronunuz sizi davet ettiyse, davet edilen e-posta adresiyle kayıt olun.)";
  if (m.includes("failed to fetch") || m.includes("network")) return "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.";
  return "Bir sorun oluştu. Biraz sonra tekrar deneyin.";
}
