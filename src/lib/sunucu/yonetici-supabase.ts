/**
 * SUNUCU TARAFI: service key ile Supabase yönetici işlemleri (kullanıcı oluşturma vb.).
 * Bu dosya yalnızca src/app/api/** içindeki sunucu kodundan içe aktarılır. SUPABASE_SERVICE_ROLE_KEY
 * NEXT_PUBLIC_ önekiyle başlamaz, tarayıcıya gönderilmez ve depoya yazılmaz.
 */
import { randomInt } from "node:crypto";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { Rol } from "@/lib/ornek-veri";

let istemci: SupabaseClient | null = null;
export function yonetici(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !anahtar) return null;
  return (istemci ??= createClient(url, anahtar, { auth: { persistSession: false, autoRefreshToken: false } }));
}

export const YAPILANDIRMA_HATASI = "Sunucuda SUPABASE_SERVICE_ROLE_KEY tanımlı değil. Kurulum rehberindeki 6. adıma bakın.";

/** İstekteki oturum anahtarından (Authorization: Bearer) kullanıcıyı doğrular. */
export async function cagiran(istek: Request): Promise<{ db: SupabaseClient; kullanici: User } | { hata: Response }> {
  const db = yonetici();
  if (!db) return { hata: Response.json({ hata: YAPILANDIRMA_HATASI }, { status: 503 }) };
  const jeton = (istek.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jeton) return { hata: Response.json({ hata: "Oturum bulunamadı. Tekrar giriş yapın." }, { status: 401 }) };
  const { data, error } = await db.auth.getUser(jeton);
  if (error || !data.user) return { hata: Response.json({ hata: "Oturumunuz geçersiz. Tekrar giriş yapın." }, { status: 401 }) };
  return { db, kullanici: data.user };
}

export async function platformYoneticisiMi(db: SupabaseClient, uid: string) {
  const { data } = await db.from("platform_yoneticileri").select("kullanici_id").eq("kullanici_id", uid).maybeSingle();
  return Boolean(data);
}

/** Şirketin yöneticisi (patron rolü) mü? Öyleyse şirket kimliğini döndürür. */
export async function sirketYoneticisi(db: SupabaseClient, uid: string): Promise<{ sirketId: string } | null> {
  const { data } = await db.from("profiller").select("sirket_id, rol, aktif").eq("id", uid).maybeSingle();
  return data && data.rol === "patron" && data.aktif ? { sirketId: data.sirket_id as string } : null;
}

/** Karıştırılan harfler (0/O, 1/l/I) olmadan, telefonda okunması ve yazılması kolay geçici şifre. */
export function gecicSifre(uzunluk = 10): string {
  const harf = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < uzunluk; i++) s += harf[randomInt(harf.length)];
  return s;
}

export type YeniUyeGirdisi = { sirketId: string; adSoyad: string; rol: Rol; eposta: string; kimlik: string; gercekEposta: string | null; telefon: string | null };

/** Kullanıcıyı (geçici şifreyle) ve profilini oluşturur. Profil yazılamazsa kullanıcı geri silinir. */
export async function uyeOlustur(db: SupabaseClient, g: YeniUyeGirdisi): Promise<{ id: string; sifre: string } | { hata: string }> {
  const sifre = gecicSifre();
  const { data, error } = await db.auth.admin.createUser({ email: g.eposta, password: sifre, email_confirm: true, user_metadata: { ad_soyad: g.adSoyad } });
  if (error || !data.user) {
    const m = (error?.message ?? "").toLowerCase();
    return { hata: m.includes("already") || m.includes("registered") ? "Bu e-posta, telefon veya kullanıcı adı zaten kayıtlı. Mevcut bir kullanıcıyı yeni şirkete bağlamak güvenli olmadığı için yapılmaz: önce Supabase > Authentication > Users bölümünden o kullanıcıyı silin ya da başka bir adres kullanın." : "Kullanıcı oluşturulamadı. Biraz sonra tekrar deneyin." };
  }
  if (!(await sifreCalisiyorMu(g.eposta, sifre))) {
    await db.auth.admin.deleteUser(data.user.id);
    return { hata: "Geçici şifre doğrulanamadı, kullanıcı oluşturulmadı. Tekrar deneyin; sürerse Supabase'de Authentication ayarlarındaki şifre kurallarını kontrol edin." };
  }
  const { error: pe } = await db.from("profiller").insert({
    id: data.user.id, sirket_id: g.sirketId, rol: g.rol, ad_soyad: g.adSoyad, telefon: g.telefon, eposta: g.gercekEposta, giris_kimligi: g.kimlik, sifre_degistir: true,
  });
  if (pe) {
    await db.auth.admin.deleteUser(data.user.id);
    return { hata: "Kullanıcı profili kaydedilemedi. SQL dosyalarının (0001-0004) çalıştırıldığından emin olun." };
  }
  return { id: data.user.id, sifre };
}

/**
 * Üretilen geçici şifrenin gerçekten çalıştığını doğrular: yönetici ekranda gösterilen şifreyle giriş yapılabileceğinden emin olur.
 * (Herkese açık anahtarla, oturum saklamadan, tek seferlik giriş denemesi.)
 */
export async function sifreCalisiyorMu(eposta: string, sifre: string): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anahtar = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)?.trim();
  if (!url || !anahtar) return true; // doğrulanamıyor; engelleme
  const { data, error } = await createClient(url, anahtar, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email: eposta, password: sifre });
  return !error && Boolean(data.session);
}

export const ROLLER: Rol[] = ["patron", "muhasebe", "sef"];
