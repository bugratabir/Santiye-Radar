/**
 * POST /api/kayit/tamamla — kendi kayıt olan kişinin şirketini kurar ve onu Yönetici (tam yetkili) yapar.
 * Yalnızca e-postasını doğrulamış ve henüz bir şirkete bağlı olmayan kullanıcı için çalışır.
 * Ekip üyeleri bu yolla şirket KURAMAZ: onlar yönetici tarafından eklenir ve zaten profilleri vardır.
 */
import { cagiran } from "@/lib/sunucu/yonetici-supabase";
import { IC_ALAN_ADI } from "@/lib/giris-kimligi";

export const runtime = "nodejs";

export async function POST(istek: Request) {
  const c = await cagiran(istek);
  if ("hata" in c) return c.hata;
  const u = c.kullanici;

  // Zaten bir şirkete bağlıysa hiçbir şey yapma (aynı anda gelen çift istek de güvenle geçer)
  const { data: mevcut } = await c.db.from("profiller").select("sirket_id").eq("id", u.id).maybeSingle();
  if (mevcut) return Response.json({ ok: true, yeni: false });

  if (!u.email || u.email.endsWith("@" + IC_ALAN_ADI)) return Response.json({ hata: "Bu hesap kendi kaydıyla şirket kuramaz." }, { status: 403 });
  if (!u.email_confirmed_at) return Response.json({ hata: "Önce e-posta adresinizi onaylayın. Gelen kutunuzdaki bağlantıya tıklayın." }, { status: 403 });

  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const sirketAdi = typeof meta.sirket_adi === "string" ? meta.sirket_adi.trim().slice(0, 200) : "";
  const adSoyad = typeof meta.ad_soyad === "string" ? meta.ad_soyad.trim().slice(0, 120) : "";
  const telefon = typeof meta.telefon === "string" && meta.telefon.trim() ? meta.telefon.trim().slice(0, 30) : null;
  if (sirketAdi.length < 2) return Response.json({ hata: "Bu hesap için şirket adı bulunamadı. Şirket kurmak için kayıt ekranını kullanın; ekip üyesiyseniz yöneticinizden hesap isteyin." }, { status: 403 });

  const { data: sirket, error } = await c.db.from("sirketler").insert({ ad: sirketAdi, kisa_ad: sirketAdi }).select("id").single();
  if (error || !sirket) return Response.json({ hata: "Şirket kurulamadı. SQL dosyalarının (0001-0004) çalıştırıldığından emin olun." }, { status: 500 });

  const { error: pe } = await c.db.from("profiller").insert({
    id: u.id, sirket_id: sirket.id, rol: "patron", ad_soyad: adSoyad.length >= 2 ? adSoyad : u.email.split("@")[0],
    telefon, eposta: u.email.toLowerCase(), giris_kimligi: u.email.toLowerCase(), sifre_degistir: false,
  });
  if (pe) {
    // Aynı anda başka bir istek profili kurmuş olabilir: bizim yarım şirketi geri al
    await c.db.from("sirketler").delete().eq("id", sirket.id);
    const { data: simdi } = await c.db.from("profiller").select("id").eq("id", u.id).maybeSingle();
    return simdi ? Response.json({ ok: true, yeni: false }) : Response.json({ hata: "Hesap kurulamadı. Biraz sonra tekrar deneyin." }, { status: 500 });
  }
  return Response.json({ ok: true, yeni: true });
}
