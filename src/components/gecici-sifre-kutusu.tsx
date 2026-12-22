"use client";
import * as React from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Yeni kullanıcının giriş bilgisini yöneticiye bir kez gösterir. Şifre sunucuda saklanmaz, sayfa kapanınca bir daha görülemez.
 * Ücretli SMS yerine kopyalama ve WhatsApp ile paylaşım (SMS sağlayıcısı sonradan eklenebilir: lib/sunucu/sms.ts).
 */
export type Eposta = { gitti: boolean; hata?: string };

export function GeciciSifreKutusu({ ad, kimlik, sifre, eposta, onKapat }: { ad: string; kimlik: string; sifre: string; eposta?: Eposta; onKapat: () => void }) {
  const [kopyalandi, setKopyalandi] = React.useState(false);
  const adres = typeof window !== "undefined" ? `${window.location.origin}/giris` : "/giris";
  const goster = /^905\d{9}$/.test(kimlik) ? "0" + kimlik.slice(2) : kimlik;
  const metin = `ŞantiyeRadar giriş bilgileriniz\nAdres: ${adres}\nKullanıcı: ${goster}\nGeçici şifre: ${sifre}\nİlk girişte yeni bir şifre belirlemeniz istenecek.`;
  const wa = `https://wa.me/${/^905\d{9}$/.test(kimlik) ? kimlik : ""}?text=${encodeURIComponent(metin)}`;
  const kopyala = async () => { try { await navigator.clipboard.writeText(metin); setKopyalandi(true); } catch { /* panoya erişilemezse metin ekranda zaten görünür */ } };
  return (
    <div role="status" className="space-y-3 rounded-xl border-2 border-primary bg-card p-4">
      <div className="font-semibold">{ad} için giriş bilgileri hazır</div>
      {eposta?.gitti ? (
        <p className="rounded-lg bg-success/10 p-2.5 text-sm font-medium text-success">✓ Giriş bilgileri <b>{kimlik}</b> adresine e-postayla gönderildi.</p>
      ) : eposta ? (
        <p className="rounded-lg bg-destructive/5 p-2.5 text-sm text-destructive">E-posta gönderilemedi{eposta.hata ? `: ${eposta.hata}` : "."} Aşağıdaki bilgileri WhatsApp ile iletebilirsiniz.</p>
      ) : null}
      <p className="text-sm text-muted-foreground">Bu şifre <b>yalnızca şimdi</b> görünür. {eposta?.gitti ? "E-posta ulaşmazsa aşağıdaki yollarla da iletebilirsiniz." : "Kişiye iletin"}; ilk girişte kendi şifresini belirleyecek.</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg bg-secondary p-3 text-sm">
        <dt className="text-muted-foreground">Kullanıcı</dt><dd className="font-mono font-semibold break-all">{goster}</dd>
        <dt className="text-muted-foreground">Geçici şifre</dt><dd className="font-mono text-base font-bold tracking-wide">{sifre}</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={kopyala}>{kopyalandi ? <Check /> : <Copy />}{kopyalandi ? "Kopyalandı" : "Kopyala"}</Button>
        <Button type="button" asChild><a href={wa} target="_blank" rel="noreferrer"><MessageCircle />WhatsApp ile gönder</a></Button>
        <Button type="button" variant="ghost" onClick={onKapat}>Tamam, ilettim</Button>
      </div>
    </div>
  );
}
