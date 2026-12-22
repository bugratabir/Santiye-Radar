/**
 * Şirket yöneticisi için ekip yönetimi.
 *  POST  /api/ekip  → yeni kullanıcı (e-posta, telefon veya kullanıcı adıyla) + otomatik geçici şifre
 *  PATCH /api/ekip  → rol değiştir veya kullanıcıyı pasife al / geri aç
 * Yalnızca kendi şirketinin kullanıcıları üzerinde işlem yapılabilir.
 */
import { cagiran, sirketYoneticisi, uyeOlustur, ROLLER } from "@/lib/sunucu/yonetici-supabase";
import { hesapEpostasiGonder, siteAdresi } from "@/lib/sunucu/eposta";
import { girisEpostasi, telefonNormallestir } from "@/lib/giris-kimligi";
import type { Rol } from "@/lib/ornek-veri";

export const runtime = "nodejs";

export async function POST(istek: Request) {
  const c = await cagiran(istek);
  if ("hata" in c) return c.hata;
  const y = await sirketYoneticisi(c.db, c.kullanici.id);
  if (!y) return Response.json({ hata: "Kullanıcı eklemek için şirket yöneticisi olmalısınız." }, { status: 403 });

  const g = (await istek.json().catch(() => ({}))) as { adSoyad?: string; kimlik?: string; rol?: string; telefon?: string; santiyeId?: string };
  const adSoyad = (g.adSoyad ?? "").trim();
  const k = girisEpostasi(g.kimlik ?? "");
  const rol = g.rol as Rol;
  if (adSoyad.length < 2) return Response.json({ hata: "Adını soyadını yazın." }, { status: 400 });
  if (!k) return Response.json({ hata: "Geçerli bir e-posta, telefon numarası (05xx…) veya kullanıcı adı (harf/rakam, en az 3 karakter) yazın." }, { status: 400 });
  if (!ROLLER.includes(rol)) return Response.json({ hata: "Geçerli bir rol seçin." }, { status: 400 });

  const telefon = k.tur === "telefon" ? k.kimlik : g.telefon ? telefonNormallestir(g.telefon) : null;
  const sonuc = await uyeOlustur(c.db, {
    sirketId: y.sirketId, adSoyad, rol, eposta: k.eposta, kimlik: k.kimlik, gercekEposta: k.tur === "eposta" ? k.kimlik : null, telefon,
  });
  if ("hata" in sonuc) return Response.json({ hata: sonuc.hata }, { status: 400 });

  // Şef için şantiye ataması (gerçek şantiye numarası verilmişse ve aynı şirkete aitse)
  if (rol === "sef" && g.santiyeId) {
    const { data: s } = await c.db.from("santiyeler").select("id").eq("id", g.santiyeId).eq("sirket_id", y.sirketId).maybeSingle();
    if (s) await c.db.from("sef_atamalari").insert({ profil_id: sonuc.id, santiye_id: s.id, sirket_id: y.sirketId });
  }
  // E-postayla eklendiyse giriş bilgisi e-postayla da gider (öncelikli yol); telefon/kullanıcı adı için yalnızca ekrandan iletilir
  let eposta: { gitti: boolean; hata?: string } | undefined;
  if (k.tur === "eposta") {
    const { data: sirket } = await c.db.from("sirketler").select("ad").eq("id", y.sirketId).maybeSingle();
    const r = await hesapEpostasiGonder({ alici: k.kimlik, adSoyad, sirketAdi: (sirket?.ad as string) ?? "şirketiniz", kimlik: k.kimlik, sifre: sonuc.sifre, adres: siteAdresi(istek) });
    eposta = { gitti: r.ok, hata: r.hata };
  }
  return Response.json({ id: sonuc.id, kimlik: k.kimlik, sifre: sonuc.sifre, eposta });
}

export async function PATCH(istek: Request) {
  const c = await cagiran(istek);
  if ("hata" in c) return c.hata;
  const y = await sirketYoneticisi(c.db, c.kullanici.id);
  if (!y) return Response.json({ hata: "Bu işlem için şirket yöneticisi olmalısınız." }, { status: 403 });

  const g = (await istek.json().catch(() => ({}))) as { id?: string; rol?: string; aktif?: boolean };
  if (!g.id || g.id === c.kullanici.id) return Response.json({ hata: "Kendi rolünüzü veya durumunuzu değiştiremezsiniz." }, { status: 400 });
  const { data: hedef } = await c.db.from("profiller").select("id").eq("id", g.id).eq("sirket_id", y.sirketId).maybeSingle();
  if (!hedef) return Response.json({ hata: "Kullanıcı bulunamadı." }, { status: 404 });

  const degisen: { rol?: Rol; aktif?: boolean } = {};
  if (g.rol !== undefined) { if (!ROLLER.includes(g.rol as Rol)) return Response.json({ hata: "Geçerli bir rol seçin." }, { status: 400 }); degisen.rol = g.rol as Rol; }
  if (g.aktif !== undefined) degisen.aktif = Boolean(g.aktif);
  const { error } = await c.db.from("profiller").update(degisen).eq("id", g.id);
  if (error) return Response.json({ hata: "Kaydedilemedi." }, { status: 500 });
  if (degisen.aktif !== undefined) await c.db.auth.admin.updateUserById(g.id, { ban_duration: degisen.aktif ? "none" : "876000h" });
  return Response.json({ ok: true });
}
