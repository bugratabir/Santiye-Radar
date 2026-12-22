/**
 * Ürün yöneticisi (siz) için: GET şirket listesi, POST yeni şirket + başlangıç yöneticisi.
 * Yetki: platform_yoneticileri tablosundaki kullanıcılar. Kullanıcı oluşturma service key ile sunucuda yapılır.
 */
import { cagiran, platformYoneticisiMi, uyeOlustur } from "@/lib/sunucu/yonetici-supabase";
import { hesapEpostasiGonder, siteAdresi } from "@/lib/sunucu/eposta";
import { girisEpostasi, telefonNormallestir } from "@/lib/giris-kimligi";

export const runtime = "nodejs";

export async function GET(istek: Request) {
  const c = await cagiran(istek);
  if ("hata" in c) return c.hata;
  if (!(await platformYoneticisiMi(c.db, c.kullanici.id))) return Response.json({ hata: "Bu sayfa yalnızca ürün yöneticisi içindir." }, { status: 403 });
  const { data: sirketler } = await c.db.from("sirketler").select("id, ad, olusturma").order("olusturma", { ascending: false });
  const { data: profiller } = await c.db.from("profiller").select("sirket_id, rol, ad_soyad, giris_kimligi, aktif");
  return Response.json({
    sirketler: (sirketler ?? []).map((s) => {
      const ekip = (profiller ?? []).filter((p) => p.sirket_id === s.id);
      return { id: s.id, ad: s.ad, olusturma: s.olusturma, kisiSayisi: ekip.length, yonetici: ekip.find((p) => p.rol === "patron")?.ad_soyad ?? null };
    }),
  });
}

export async function POST(istek: Request) {
  const c = await cagiran(istek);
  if ("hata" in c) return c.hata;
  if (!(await platformYoneticisiMi(c.db, c.kullanici.id))) return Response.json({ hata: "Bu işlem yalnızca ürün yöneticisi içindir." }, { status: 403 });

  const g = (await istek.json().catch(() => ({}))) as { sirketAdi?: string; adSoyad?: string; kimlik?: string; telefon?: string };
  const sirketAdi = (g.sirketAdi ?? "").trim();
  const adSoyad = (g.adSoyad ?? "").trim();
  const k = girisEpostasi(g.kimlik ?? "");
  if (sirketAdi.length < 2) return Response.json({ hata: "Şirket adını yazın." }, { status: 400 });
  if (adSoyad.length < 2) return Response.json({ hata: "Yöneticinin adını soyadını yazın." }, { status: 400 });
  if (!k) return Response.json({ hata: "Yönetici için geçerli bir e-posta, telefon numarası veya kullanıcı adı yazın." }, { status: 400 });

  const { data: sirket, error } = await c.db.from("sirketler").insert({ ad: sirketAdi, kisa_ad: sirketAdi }).select("id").single();
  if (error || !sirket) return Response.json({ hata: "Şirket oluşturulamadı. SQL dosyalarının (0001-0004) çalıştırıldığından emin olun." }, { status: 500 });

  const telefon = k.tur === "telefon" ? k.kimlik : g.telefon ? telefonNormallestir(g.telefon) : null;
  const sonuc = await uyeOlustur(c.db, {
    sirketId: sirket.id as string, adSoyad, rol: "patron", eposta: k.eposta, kimlik: k.kimlik, gercekEposta: k.tur === "eposta" ? k.kimlik : null, telefon,
  });
  if ("hata" in sonuc) {
    await c.db.from("sirketler").delete().eq("id", sirket.id); // yarım kalan şirketi geri al
    return Response.json({ hata: sonuc.hata }, { status: 400 });
  }
  let eposta: { gitti: boolean; hata?: string } | undefined;
  if (k.tur === "eposta") {
    const r = await hesapEpostasiGonder({ alici: k.kimlik, adSoyad, sirketAdi, kimlik: k.kimlik, sifre: sonuc.sifre, adres: siteAdresi(istek) });
    eposta = { gitti: r.ok, hata: r.hata };
  }
  return Response.json({ sirketId: sirket.id, kimlik: k.kimlik, sifre: sonuc.sifre, eposta });
}
