"use client";
import * as React from "react";
import { Logo } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SifreInput } from "@/components/ui/sifre-input";
import { Label } from "@/components/ui/label";
import { AppLink } from "@/lib/uygulama";
import { useOturum } from "@/lib/oturum";
import { supabase, hataMetni } from "@/lib/supabase";

/** E-postadaki "şifre yenile" bağlantısından gelinen sayfa: bağlantı kullanıcıyı geçici oturumla getirir, yeni şifre burada belirlenir. */
export function SifreYenile() {
  const { hazir, kullanici } = useOturum();
  const [yeni, setYeni] = React.useState("");
  const [tekrar, setTekrar] = React.useState("");
  const [hata, setHata] = React.useState<string | null>(null);
  const [bekle, setBekle] = React.useState(false);
  const [bitti, setBitti] = React.useState(false);

  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (yeni.length < 8) return setHata("Yeni şifre en az 8 karakter olmalı.");
    if (yeni !== tekrar) return setHata("Şifre ve tekrarı aynı değil.");
    setHata(null); setBekle(true);
    const { error } = await supabase.auth.updateUser({ password: yeni });
    setBekle(false);
    if (error) return setHata(hataMetni(error));
    setBitti(true);
  };

  return (
    <div className="grid min-h-dvh place-items-center px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-2.5"><Logo /><span className="font-display text-xl font-bold">ŞantiyeRadar</span></div>
        <h1 className="text-[26px] leading-tight font-bold">Yeni şifre belirleyin</h1>
        {bitti ? (
          <div role="status" className="mt-6 space-y-3 rounded-xl border bg-card p-5">
            <p className="font-semibold">Şifreniz değiştirildi.</p>
            <AppLink to="panel" className="inline-block font-semibold text-primary">Uygulamaya geç</AppLink>
          </div>
        ) : !hazir ? (
          <p className="mt-6 text-sm text-muted-foreground">Yükleniyor…</p>
        ) : !kullanici ? (
          <p className="mt-6 text-sm text-muted-foreground">Bu bağlantının süresi dolmuş olabilir. <AppLink to="giris" className="font-semibold text-primary">Giriş ekranından</AppLink> “Şifremi unuttum” ile yeni bağlantı isteyin.</p>
        ) : (
          <form onSubmit={gonder} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
            <div className="space-y-2"><Label htmlFor="yy">Yeni şifre (en az 8 karakter)</Label><SifreInput id="yy" required minLength={8} autoComplete="new-password" value={yeni} onChange={(e) => setYeni(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="yt">Yeni şifre (tekrar)</Label><SifreInput id="yt" required minLength={8} autoComplete="new-password" value={tekrar} onChange={(e) => setTekrar(e.target.value)} /></div>
            {hata && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{hata}</p>}
            <Button type="submit" size="xl" className="w-full" disabled={bekle}>{bekle ? "Kaydediliyor…" : "Şifreyi kaydet"}</Button>
          </form>
        )}
      </div>
    </div>
  );
}
