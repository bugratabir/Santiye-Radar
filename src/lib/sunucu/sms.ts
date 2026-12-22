/**
 * SMS gönderimi için değiştirilebilir sağlayıcı arayüzü.
 * Şimdilik ücretli SMS KULLANILMIYOR: geçici şifre yöneticiye ekranda gösterilir (kopyala / WhatsApp).
 * İleride Netgsm, İleti Merkezi vb. bir sağlayıcı eklemek için `SmsSaglayici` arayüzünü uygulayıp
 * `smsSaglayici()` içinden döndürmek yeterlidir; çağıran kod değişmez.
 */
export interface SmsSaglayici {
  ad: string;
  gonder(telefon: string, metin: string): Promise<{ ok: boolean; hata?: string }>;
}

const yok: SmsSaglayici = { ad: "yok", gonder: async () => ({ ok: false, hata: "SMS sağlayıcısı tanımlı değil." }) };

export function smsSaglayici(): SmsSaglayici {
  // Örn: if (process.env.SMS_SAGLAYICI === "netgsm") return netgsm;
  return yok;
}
