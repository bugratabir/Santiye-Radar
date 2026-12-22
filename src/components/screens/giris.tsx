"use client";
import * as React from "react";
import { HardHat, Wallet, Calculator } from "lucide-react";
import { Logo, ROL_ANA_EKRAN } from "@/components/shell/app-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SifreInput } from "@/components/ui/sifre-input";
import { Label } from "@/components/ui/label";
import { AppLink, useDurum, useNav } from "@/lib/uygulama";
import type { Rol } from "@/lib/ornek-veri";
import { useOturum } from "@/lib/oturum";
import { supabase, hataMetni, apiIstek } from "@/lib/supabase";
import { girisEpostasi } from "@/lib/giris-kimligi";

export function GirisEkrani() {
  const { setRol } = useDurum();
  const { git } = useNav();
  const gir = (r: Rol) => { setRol(r); git(ROL_ANA_EKRAN[r]); };
  const { bagli, profil } = useOturum();
  // Zaten giriş yapılmışsa doğrudan ana ekrana
  React.useEffect(() => { if (bagli && profil) git(ROL_ANA_EKRAN[profil.rol]); }, [bagli, profil, git]);

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="flex items-center gap-2.5">
            <Logo className="size-11" />
            <span className="font-display text-2xl font-bold">ŞantiyeRadar</span>
          </div>
          <h1 className="mt-8 text-[32px] leading-[1.05] font-bold text-balance">Gelecek ay ne kadar nakit lazım, bugünden bilin.</h1>
          <p className="mt-3 text-muted-foreground">Şantiye şefi 60 saniyede raporunu girer, patron tüm şantiyelerin tahminini tek ekranda görür.</p>

          {bagli ? <GercekGiris /> : (
          <form className="mt-8 space-y-4" onSubmit={(e) => { e.preventDefault(); gir("patron"); }}>
            <div className="space-y-2">
              <Label htmlFor="eposta">E-posta</Label>
              <Input id="eposta" type="email" autoComplete="email" defaultValue="ahmet@yildizyapi.com.tr" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="sifre">Şifre</Label>
                <button type="button" className="text-sm font-semibold text-primary">Şifremi unuttum</button>
              </div>
              <SifreInput id="sifre" autoComplete="current-password" defaultValue="••••••••" />
            </div>
            <Button type="submit" size="xl" className="w-full">Giriş yap</Button>
          </form>
          )}

          <div className="mt-6 border-t pt-6 text-center">
            <p className="mb-3 text-sm text-muted-foreground">Firmanız henüz kayıtlı değil mi?</p>
            <AppLink to="kurulum" className={buttonVariants({ variant: "outline", size: "xl" }) + " w-full"}>Kayıt ol</AppLink>
          </div>

          {!bagli && <div className="mt-8 rounded-xl border border-dashed p-4">
            <div className="text-sm font-semibold">Prototip: rolle hızlı giriş</div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Button variant="outline" className="h-auto flex-col py-3" onClick={() => gir("patron")}><Wallet />Patron</Button>
              <Button variant="outline" className="h-auto flex-col py-3" onClick={() => gir("muhasebe")}><Calculator />Muhasebe</Button>
              <Button variant="outline" className="h-auto flex-col py-3" onClick={() => gir("sef")}><HardHat />Şef</Button>
            </div>
          </div>}
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-primary lg:block">
        <GirisResmi />
      </div>
    </div>
  );
}

function GirisResmi() {
  // Vinç + yükselen bina: basit, tekrar eden şekillerle çizim
  const katlar = Array.from({ length: 9 });
  return (
    <svg viewBox="0 0 600 800" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <rect width="600" height="800" fill="var(--primary)" />
      <circle cx="470" cy="170" r="70" fill="#fff" opacity=".18" />
      {/* vinç */}
      <rect x="128" y="150" width="14" height="560" fill="#fff" opacity=".9" />
      <rect x="60" y="150" width="420" height="12" fill="#fff" opacity=".9" />
      <line x1="135" y1="100" x2="60" y2="152" stroke="#fff" strokeWidth="4" />
      <line x1="135" y1="100" x2="470" y2="152" stroke="#fff" strokeWidth="4" />
      <rect x="128" y="96" width="14" height="56" fill="#fff" />
      <line x1="380" y1="162" x2="380" y2="300" stroke="#fff" strokeWidth="3" />
      <rect x="350" y="300" width="60" height="22" fill="#fff" />
      {/* bina */}
      {katlar.map((_, i) => (
        <g key={i} transform={`translate(240 ${700 - (i + 1) * 46})`}>
          <rect width="260" height="46" fill="#fff" opacity={i > 6 ? 0.35 : 0.95} />
          {i <= 6 && [20, 80, 140, 200].map((x) => <rect key={x} x={x} y="10" width="38" height="24" fill="var(--primary)" opacity=".55" />)}
        </g>
      ))}
      <rect x="0" y="700" width="600" height="100" fill="#000" opacity=".22" />
      <text x="40" y="760" fill="#fff" fontFamily="Barlow, sans-serif" fontSize="26" fontWeight="700">4 şantiye · Ocak tahmini hazır</text>
    </svg>
  );
}

function GercekGiris() {
  const [eposta, setEposta] = React.useState("");
  const [sifre, setSifre] = React.useState("");
  const [hata, setHata] = React.useState<string | null>(null);
  const [bekle, setBekle] = React.useState(false);
  const { hazir, kullanici, profil } = useOturum();
  // Giriş başarılı ama şirket profili bulunamadıysa (SQL kurulumu eksik) kullanıcıya söyle
  React.useEffect(() => {
    if (!(bekle && hazir && kullanici && !profil)) return;
    // Profili olmayan kullanıcı ürün yöneticisi olabilir: şirket açma sayfasına gönder
    void apiIstek<{ yonetici: boolean }>("/api/yonetim/ben", "GET").then((r) => {
      if (r.ok && r.veri.yonetici) { window.location.assign("/yonetim/sirketler"); return; }
      setBekle(false);
      setHata("Giriş yapıldı ama hesabınız bir şirkete bağlı değil. Şirketinizin yöneticisiyle görüşün.");
    });
  }, [bekle, hazir, kullanici, profil]);
  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setHata(null); setBekle(true);
    const k = girisEpostasi(eposta);
    if (!k) { setBekle(false); setHata("E-posta, telefon numarası (05xx…) veya kullanıcı adınızı kontrol edin."); return; }
    const { error } = await supabase.auth.signInWithPassword({ email: k.eposta, password: sifre });
    if (error) { setBekle(false); setHata(hataMetni(error)); }
    // Başarılıysa bekle açık kalır: OturumSaglayici profili yükler, ekran kullanıcıyı rolüne göre yönlendirir.
  };
  return (
    <form className="mt-8 space-y-4" onSubmit={gonder}>
      <div className="space-y-2">
        <Label htmlFor="eposta">E-posta, telefon veya kullanıcı adı</Label>
        <Input id="eposta" type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="username" required value={eposta} onChange={(e) => setEposta(e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="sifre">Şifre</Label>
        <SifreInput id="sifre" autoComplete="current-password" required value={sifre} onChange={(e) => setSifre(e.target.value)} />
      </div>
      {hata && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{hata}</p>}
      <Button type="submit" size="xl" className="w-full" disabled={bekle}>{bekle ? "Giriş yapılıyor…" : "Giriş yap"}</Button>
      <SifremiUnuttum eposta={eposta} />
    </form>
  );
}

function SifremiUnuttum({ eposta }: { eposta: string }) {
  const [durum, setDurum] = React.useState<"" | "bekle" | "gitti" | string>("");
  const gonder = async () => {
    if (!supabase) return;
    const k = girisEpostasi(eposta);
    if (!k || k.tur !== "eposta") return setDurum("Yukarıya e-posta adresinizi yazın. Telefon veya kullanıcı adıyla giriş yapıyorsanız yöneticinizden yeni şifre isteyin.");
    setDurum("bekle");
    const { error } = await supabase.auth.resetPasswordForEmail(k.eposta, { redirectTo: window.location.origin + "/sifre-yenile" });
    setDurum(error ? hataMetni(error) : "gitti");
  };
  return (
    <div className="text-center text-sm">
      <button type="button" className="font-semibold text-primary" onClick={() => void gonder()} disabled={durum === "bekle"}>Şifremi unuttum</button>
      {durum === "gitti" && <p role="status" className="mt-2 text-muted-foreground">Bu e-posta kayıtlıysa şifre yenileme bağlantısı gönderildi. Gelen kutunuzu ve spam klasörünü kontrol edin.</p>}
      {durum && durum !== "gitti" && durum !== "bekle" && <p role="alert" className="mt-2 text-destructive">{durum}</p>}
    </div>
  );
}
