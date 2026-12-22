/**
 * SUNUCU TARAFI: hesap bilgisi e-postası. Şimdilik Resend (ücretsiz plan) kullanılır; sağlayıcı bu dosyada değiştirilebilir.
 * RESEND_API_KEY ve EPOSTA_GONDEREN tanımlı değilse e-posta gönderilmez; arayüz geçici şifreyi ekranda gösterir.
 */
export const epostaHazir = () => Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EPOSTA_GONDEREN?.trim());

const kac = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type HesapEpostasi = { alici: string; adSoyad: string; sirketAdi: string; kimlik: string; sifre: string; adres: string };

export async function hesapEpostasiGonder(h: HesapEpostasi): Promise<{ ok: boolean; hata?: string }> {
  const anahtar = process.env.RESEND_API_KEY?.trim();
  const gonderen = process.env.EPOSTA_GONDEREN?.trim();
  if (!anahtar || !gonderen) return { ok: false, hata: "E-posta gönderimi ayarlanmamış." };
  const giris = `${h.adres.replace(/\/$/, "")}/giris`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#222;max-width:480px">
<p>Merhaba ${kac(h.adSoyad)},</p>
<p><b>${kac(h.sirketAdi)}</b> için ŞantiyeRadar hesabınız açıldı.</p>
<table style="background:#f4f4f5;border-radius:8px;padding:12px;margin:12px 0">
<tr><td style="padding:2px 12px 2px 0;color:#666">Giriş adresi</td><td><a href="${kac(giris)}">${kac(giris)}</a></td></tr>
<tr><td style="padding:2px 12px 2px 0;color:#666">Kullanıcı</td><td><b>${kac(h.kimlik)}</b></td></tr>
<tr><td style="padding:2px 12px 2px 0;color:#666">Geçici şifre</td><td><b style="font-family:monospace;font-size:17px">${kac(h.sifre)}</b></td></tr>
</table>
<p>İlk girişte kendi şifrenizi belirlemeniz istenecek. Bu e-postayı kimseyle paylaşmayın.</p></div>`;
  const metin = `Merhaba ${h.adSoyad},\n\n${h.sirketAdi} için ŞantiyeRadar hesabınız açıldı.\nGiriş adresi: ${giris}\nKullanıcı: ${h.kimlik}\nGeçici şifre: ${h.sifre}\n\nİlk girişte kendi şifrenizi belirlemeniz istenecek.`;
  try {
    const c = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${anahtar}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: gonderen, to: [h.alici], subject: "ŞantiyeRadar giriş bilgileriniz", html, text: metin }),
    });
    if (!c.ok) return { ok: false, hata: `E-posta sağlayıcısı reddetti (${c.status}). Gönderen alan adının doğrulandığından emin olun.` };
    return { ok: true };
  } catch {
    return { ok: false, hata: "E-posta sunucusuna ulaşılamadı." };
  }
}

/** İstekten sitenin adresi (e-postadaki giriş bağlantısı için) */
export function siteAdresi(istek: Request): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (env) return env;
  return istek.headers.get("origin") ?? new URL(istek.url).origin;
}
