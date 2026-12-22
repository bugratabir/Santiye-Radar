/**
 * Giriş kimliği: kullanıcı e-posta, telefon numarası veya kullanıcı adıyla giriş yapabilir.
 * Supabase Auth e-posta + şifre ile çalıştığı için telefon ve kullanıcı adı, iç kullanım için
 * sahte bir e-posta adresine çevrilir (bu adrese hiçbir zaman e-posta gönderilmez).
 * Hem tarayıcı hem sunucu aynı çeviriyi kullanır.
 */
export const IC_ALAN_ADI = "giris.santiyeradar.app";

export type KimlikTuru = "eposta" | "telefon" | "kullanici";

/** Türkiye cep telefonunu 90XXXXXXXXXX biçimine getirir; geçersizse null. */
export function telefonNormallestir(girdi: string): string | null {
  let d = girdi.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = "90" + d.slice(1);
  else if (d.length === 10 && d.startsWith("5")) d = "90" + d;
  return /^905\d{9}$/.test(d) ? d : null;
}

export function kimlikTuru(girdi: string): KimlikTuru {
  const g = girdi.trim();
  if (g.includes("@")) return "eposta";
  if (/^[\d\s+()-]+$/.test(g)) return "telefon";
  return "kullanici";
}

/** Kullanıcı adı: küçük harf, rakam, nokta, alt çizgi, tire; 3-30 karakter; yalnız rakamdan oluşamaz. */
export function kullaniciAdiGecerli(ad: string): boolean {
  return /^[a-z0-9._-]{3,30}$/.test(ad) && !/^\d+$/.test(ad);
}

export function kullaniciAdiNormallestir(girdi: string): string {
  return girdi.trim().toLocaleLowerCase("tr-TR").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c");
}

/**
 * Girilen kimlikten Supabase'e verilecek e-postayı ve ekranda gösterilecek kimliği üretir.
 * Geçersizse null döner.
 */
export function girisEpostasi(girdi: string): { eposta: string; kimlik: string; tur: KimlikTuru } | null {
  const g = girdi.trim();
  if (!g) return null;
  const tur = kimlikTuru(g);
  if (tur === "eposta") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g) ? { eposta: g.toLowerCase(), kimlik: g.toLowerCase(), tur } : null;
  if (tur === "telefon") {
    const t = telefonNormallestir(g);
    return t ? { eposta: `${t}@${IC_ALAN_ADI}`, kimlik: t, tur } : null;
  }
  const k = kullaniciAdiNormallestir(g);
  return kullaniciAdiGecerli(k) ? { eposta: `${k}@${IC_ALAN_ADI}`, kimlik: k, tur } : null;
}
