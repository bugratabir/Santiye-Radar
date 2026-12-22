"use client";
import * as React from "react";
import { Logo } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SifreInput } from "@/components/ui/sifre-input";
import { Label } from "@/components/ui/label";
import { useOturum } from "@/lib/oturum";
import { supabase, hataMetni } from "@/lib/supabase";

/** Şifre değiştirme. `zorunlu`: yöneticinin verdiği geçici şifreyle ilk girişte, değiştirmeden uygulamaya geçilemez. */
export function SifreDegistirEkrani({ zorunlu = false, onTamam }: { zorunlu?: boolean; onTamam?: () => void }) {
  const { kullanici, yenile, cikisYap } = useOturum();
  const [f, setF] = React.useState({ mevcut: "", yeni: "", tekrar: "" });
  const [hata, setHata] = React.useState<string | null>(null);
  const [bekle, setBekle] = React.useState(false);
  const ayarla = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !kullanici?.email) return;
    if (f.yeni.length < 8) return setHata("Yeni şifre en az 8 karakter olmalı.");
    if (f.yeni !== f.tekrar) return setHata("Yeni şifre ve tekrarı aynı değil.");
    setHata(null); setBekle(true);
    // Önce eski (geçici) şifreyi doğrula: yanlışsa bunu söyle. Sonra yeni şifrenin farklı olduğuna bak.
    const dogrula = await supabase.auth.signInWithPassword({ email: kullanici.email, password: f.mevcut });
    if (dogrula.error) { setBekle(false); return setHata(zorunlu ? "Geçici şifre hatalı. Bu alana size iletilen geçici şifreyi yazın (tarayıcınızın kayıtlı şifresini değil)." : "Mevcut şifre hatalı."); }
    if (f.yeni === f.mevcut) { setBekle(false); return setHata(zorunlu ? "Yeni şifre, size verilen geçici şifreyle aynı olamaz. Kendinize farklı bir şifre belirleyin." : "Yeni şifre mevcut şifrenizden farklı olmalı."); }
    const { error } = await supabase.auth.updateUser({ password: f.yeni });
    if (error) { setBekle(false); return setHata(hataMetni(error)); }
    await supabase.rpc("sifre_degistirildi");
    setBekle(false);
    await yenile();
    onTamam?.();
  };

  return (
    <div className={zorunlu ? "grid min-h-dvh place-items-center px-4 py-8" : ""}>
      <div className="mx-auto w-full max-w-md">
        {zorunlu && (
          <div className="mb-6 flex items-center gap-2.5">
            <Logo />
            <span className="font-display text-xl font-bold">ŞantiyeRadar</span>
          </div>
        )}
        <h1 className="text-[26px] leading-tight font-bold">{zorunlu ? "Yeni şifrenizi belirleyin" : "Şifre değiştir"}</h1>
        {zorunlu && <p className="mt-1 text-muted-foreground">Size verilen geçici şifreyi yalnızca bir kez kullanabilirsiniz. Devam etmek için kendinize yeni bir şifre belirleyin.</p>}
        <form onSubmit={gonder} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
          <div className="space-y-2">
            <Label htmlFor="smevcut">{zorunlu ? "Geçici şifre" : "Mevcut şifre"}</Label>
            {/* Zorunlu ekranda tarayıcının kayıtlı şifresi bu alana dolmasın (one-time-code), kullanıcı iletilen geçici şifreyi yazsın */}
            <SifreInput id="smevcut" required autoComplete={zorunlu ? "one-time-code" : "current-password"} value={f.mevcut} onChange={ayarla("mevcut")} />
            {zorunlu && <p className="text-xs text-muted-foreground">Size WhatsApp veya e-postayla iletilen geçici şifre. Tarayıcı başka bir şifre doldurduysa silip geçici şifreyi yazın.</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="syeni">Yeni şifre (en az 8 karakter)</Label>
            <SifreInput id="syeni" required minLength={8} autoComplete="new-password" name="yeni-sifre" value={f.yeni} onChange={ayarla("yeni")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="stekrar">Yeni şifre (tekrar)</Label>
            <SifreInput id="stekrar" required minLength={8} autoComplete="new-password" value={f.tekrar} onChange={ayarla("tekrar")} />
          </div>
          {hata && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{hata}</p>}
          <Button type="submit" size="xl" className="w-full" disabled={bekle}>{bekle ? "Kaydediliyor…" : "Şifreyi değiştir"}</Button>
          {zorunlu && <button type="button" className="block w-full text-center text-sm font-semibold text-muted-foreground" onClick={() => void cikisYap()}>Çıkış yap</button>}
        </form>
      </div>
    </div>
  );
}
