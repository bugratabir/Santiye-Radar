"use client";
import * as React from "react";
import { Check, Building, MapPin, UserPlus } from "lucide-react";
import { Logo } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SifreInput } from "@/components/ui/sifre-input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { AppLink, useDurum, useNav } from "@/lib/uygulama";
import { useOturum } from "@/lib/oturum";
import { supabase, hataMetni } from "@/lib/supabase";
import { ROL_ANA_EKRAN } from "@/components/shell/app-shell";
import { cn } from "@/lib/utils";

const ADIMLAR = [
  { ad: "Şirket", ikon: Building },
  { ad: "İlk şantiye", ikon: MapPin },
  { ad: "Ekip", ikon: UserPlus },
];

export function KurulumEkrani() {
  const { bagli } = useOturum();
  return bagli ? <KayitEkrani /> : <PrototipKurulum />;
}

function PrototipKurulum() {
  const [adim, setAdim] = React.useState(0);
  const { setRol } = useDurum();
  const { git } = useNav();
  const ileri = (e: React.FormEvent) => {
    e.preventDefault();
    if (adim < 2) setAdim(adim + 1);
    else { setRol("patron"); git("panel"); }
  };

  return (
    <div className="min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-lg">
        <AppLink to="giris" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-xl font-bold">ŞantiyeRadar</span>
        </AppLink>
        <h1 className="mt-8 text-[30px] leading-tight font-bold">Şirketinizi 2 dakikada kurun</h1>
        <p className="mt-1 text-muted-foreground">Verileriniz yalnızca sizin şirketinize görünür. Başka hiçbir firma erişemez.</p>

        <ol className="mt-6 grid grid-cols-3 gap-2">
          {ADIMLAR.map((a, i) => (
            <li key={a.ad} className={cn("flex items-center gap-2 rounded-lg border bg-card p-2.5 text-sm font-semibold", i === adim && "border-primary text-primary", i < adim && "text-success")}>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-xs", i === adim && "bg-primary text-primary-foreground", i < adim && "bg-success text-white")}>
                {i < adim ? <Check className="size-4" /> : i + 1}
              </span>
              <span className="truncate">{a.ad}</span>
            </li>
          ))}
        </ol>

        <form onSubmit={ileri} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
          {adim === 0 && (
            <>
              <Alan id="sad" etiket="Şirket unvanı" deger="Yıldız Yapı İnşaat Taahhüt Ltd. Şti." />
              <div className="grid gap-4 sm:grid-cols-2">
                <Alan id="vno" etiket="Vergi numarası" deger="9480012345" mod="numeric" />
                <div className="space-y-2">
                  <Label htmlFor="sehir">Merkez şehir</Label>
                  <NativeSelect id="sehir" defaultValue="İstanbul">
                    {["İstanbul", "Ankara", "İzmir", "Bursa", "Antalya", "Kocaeli", "Konya"].map((s) => <option key={s}>{s}</option>)}
                  </NativeSelect>
                </div>
              </div>
              <Alan id="ad" etiket="Adınız soyadınız" deger="Ahmet Yıldız" />
              <Alan id="tel" etiket="Cep telefonu" deger="0532 410 22 18" mod="tel" />
            </>
          )}
          {adim === 1 && (
            <>
              <Alan id="san" etiket="Şantiye adı" deger="Kartal Konut Projesi B Blok" />
              <Alan id="kon" etiket="Konum" deger="İstanbul, Kartal" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Alan id="bed" etiket="Sözleşme bedeli (₺)" deger="186.000.000" mod="numeric" />
                <Alan id="bit" etiket="Planlanan bitiş" deger="2027-11-30" tip="date" />
              </div>
            </>
          )}
          {adim === 2 && (
            <>
              <p className="text-sm text-muted-foreground">Şantiye şefinize davet gönderin. Şef yalnızca atandığı şantiyeyi görür.</p>
              <Alan id="sefad" etiket="Şef adı soyadı" deger="Murat Kaya" />
              <Alan id="sefep" etiket="Şefin e-postası veya telefonu" deger="murat@yildizyapi.com.tr" />
              <div className="space-y-2">
                <Label htmlFor="rol">Rol</Label>
                <NativeSelect id="rol" defaultValue="sef">
                  <option value="sef">Şantiye Şefi</option>
                  <option value="muhasebe">Muhasebe</option>
                  <option value="patron">Patron (tam yetki)</option>
                </NativeSelect>
              </div>
            </>
          )}
          <div className="flex gap-2 pt-2">
            {adim > 0 && <Button type="button" variant="outline" size="lg" onClick={() => setAdim(adim - 1)}>Geri</Button>}
            <Button type="submit" size="lg" className="flex-1">{adim < 2 ? "Devam et" : "Kurulumu bitir ve panele geç"}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Alan({ id, etiket, deger, tip = "text", mod }: { id: string; etiket: string; deger: string; tip?: string; mod?: "numeric" | "tel" }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{etiket}</Label>
      <Input id={id} type={tip} inputMode={mod} defaultValue={deger} />
    </div>
  );
}

/** Gerçek kayıt: e-posta + şifre + şirket adı. E-posta onaylanınca şirket kurulur ve kişi Yönetici olur. Ekip üyeleri kayıt olmaz, yönetici ekler. */
function KayitEkrani() {
  const { profil } = useOturum();
  const { git } = useNav();
  const [f, setF] = React.useState({ sirket: "", ad: "", telefon: "", eposta: "", sifre: "", website: "" });
  const [hata, setHata] = React.useState<string | null>(null);
  const [bekle, setBekle] = React.useState(false);
  const [onayBekliyor, setOnayBekliyor] = React.useState(false);
  const acilis = React.useRef(Date.now());
  const ayarla = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  React.useEffect(() => { if (profil) git(ROL_ANA_EKRAN[profil.rol]); }, [profil, git]);

  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    // Bot önlemi: gizli alan dolu ya da form 2 saniyeden kısa sürede gönderildiyse sessizce yoksay
    if (f.website || Date.now() - acilis.current < 2000) return;
    if (f.sirket.trim().length < 2) return setHata("Şirket unvanını yazın.");
    if (f.sifre.length < 8) return setHata("Şifre en az 8 karakter olmalı.");
    setHata(null); setBekle(true);
    const { data, error } = await supabase.auth.signUp({
      email: f.eposta.trim().toLowerCase(),
      password: f.sifre,
      options: { data: { sirket_adi: f.sirket.trim(), ad_soyad: f.ad.trim(), telefon: f.telefon.trim() }, emailRedirectTo: window.location.origin + "/giris" },
    });
    if (error) { setBekle(false); return setHata(hataMetni(error)); }
    // Supabase, kayıtlı bir e-posta için de hata vermeden boş kimlik listesi döndürür
    if (data.user && data.user.identities && data.user.identities.length === 0) { setBekle(false); return setHata("Bu e-posta ile daha önce kayıt olunmuş. Giriş yapmayı deneyin."); }
    setBekle(false);
    if (!data.session) setOnayBekliyor(true); // e-posta onayı açık: bağlantıya tıklayınca şirket kurulur
  };

  return (
    <div className="min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-lg">
        <AppLink to="giris" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-xl font-bold">ŞantiyeRadar</span>
        </AppLink>
        <h1 className="mt-8 text-[30px] leading-tight font-bold">Şirketinizi kurun</h1>
        <p className="mt-1 text-muted-foreground">Kayıt olan kişi şirketin <b>Yöneticisi</b> olur ve tüm yetkilere sahip olur. Verileriniz yalnızca sizin şirketinize görünür.</p>

        {onayBekliyor ? (
          <div role="status" className="mt-6 space-y-3 rounded-xl border bg-card p-5">
            <p className="font-semibold">E-postanızı kontrol edin</p>
            <p className="text-sm text-muted-foreground"><b>{f.eposta}</b> adresine bir onay bağlantısı gönderdik. Bağlantıya tıklayınca şirketiniz kurulur ve giriş yapılır. Gelmezse spam klasörüne bakın.</p>
            <AppLink to="giris" className="inline-block font-semibold text-primary">Giriş ekranına git</AppLink>
          </div>
        ) : (
          <form onSubmit={gonder} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
            <div className="space-y-2"><Label htmlFor="ksirket">Şirket unvanı</Label><Input id="ksirket" required value={f.sirket} onChange={ayarla("sirket")} autoComplete="organization" placeholder="Örn: Yıldız Yapı İnşaat Ltd. Şti." /></div>
            <div className="space-y-2"><Label htmlFor="kad">Adınız soyadınız</Label><Input id="kad" required value={f.ad} onChange={ayarla("ad")} autoComplete="name" /></div>
            <div className="space-y-2"><Label htmlFor="ktel">Cep telefonu (isteğe bağlı)</Label><Input id="ktel" type="tel" inputMode="tel" value={f.telefon} onChange={ayarla("telefon")} autoComplete="tel" /></div>
            <div className="space-y-2"><Label htmlFor="keposta">E-posta</Label><Input id="keposta" type="email" required value={f.eposta} onChange={ayarla("eposta")} autoComplete="email" /></div>
            <div className="space-y-2"><Label htmlFor="ksifre">Şifre (en az 8 karakter)</Label><SifreInput id="ksifre" required minLength={8} value={f.sifre} onChange={ayarla("sifre")} autoComplete="new-password" /></div>
            {/* Bot tuzağı: insanlar görmez */}
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Web sitesi<input tabIndex={-1} autoComplete="off" value={f.website} onChange={ayarla("website")} /></label></div>
            {hata && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{hata}</p>}
            <Button type="submit" size="xl" className="w-full" disabled={bekle}>{bekle ? "Kaydediliyor…" : "Kayıt ol ve şirketi kur"}</Button>
            <p className="text-center text-sm text-muted-foreground">Zaten hesabınız var mı? <AppLink to="giris" className="font-semibold text-primary">Giriş yapın</AppLink></p>
            <p className="text-center text-xs text-muted-foreground">Bir şirketin ekibindeyseniz kayıt olmayın: yöneticiniz sizi ekler ve giriş bilgilerinizi iletir.</p>
          </form>
        )}
      </div>
    </div>
  );
}
