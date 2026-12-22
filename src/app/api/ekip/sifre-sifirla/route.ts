/** POST /api/ekip/sifre-sifirla — yönetici, ekip üyesine yeni geçici şifre üretir (ilk girişte değiştirmesi istenir). */
import { hesapEpostasiGonder, siteAdresi } from "@/lib/sunucu/eposta";
import { cagiran, gecicSifre, sifreCalisiyorMu, sirketYoneticisi } from "@/lib/sunucu/yonetici-supabase";

export const runtime = "nodejs";

export async function POST(istek: Request) {
  const c = await cagiran(istek);
  if ("hata" in c) return c.hata;
  const y = await sirketYoneticisi(c.db, c.kullanici.id);
  if (!y) return Response.json({ hata: "Bu işlem için şirket yöneticisi olmalısınız." }, { status: 403 });
  const { id } = (await istek.json().catch(() => ({}))) as { id?: string };
  if (!id) return Response.json({ hata: "Kullanıcı seçin." }, { status: 400 });
  const { data: hedef } = await c.db.from("profiller").select("id, giris_kimligi, eposta, ad_soyad").eq("id", id).eq("sirket_id", y.sirketId).maybeSingle();
  if (!hedef) return Response.json({ hata: "Kullanıcı bulunamadı." }, { status: 404 });
  const sifre = gecicSifre();
  const { error } = await c.db.auth.admin.updateUserById(id, { password: sifre });
  if (error) return Response.json({ hata: "Şifre yenilenemedi." }, { status: 500 });
  const { data: kul } = await c.db.auth.admin.getUserById(id);
  if (kul.user?.email && !(await sifreCalisiyorMu(kul.user.email, sifre))) return Response.json({ hata: "Yeni geçici şifre doğrulanamadı. Tekrar deneyin." }, { status: 500 });
  await c.db.from("profiller").update({ sifre_degistir: true }).eq("id", id);
  let eposta: { gitti: boolean; hata?: string } | undefined;
  if (hedef.eposta) {
    const { data: sirket } = await c.db.from("sirketler").select("ad").eq("id", y.sirketId).maybeSingle();
    const r = await hesapEpostasiGonder({ alici: hedef.eposta as string, adSoyad: hedef.ad_soyad as string, sirketAdi: (sirket?.ad as string) ?? "şirketiniz", kimlik: hedef.giris_kimligi as string, sifre, adres: siteAdresi(istek) });
    eposta = { gitti: r.ok, hata: r.hata };
  }
  return Response.json({ kimlik: hedef.giris_kimligi, sifre, eposta });
}
