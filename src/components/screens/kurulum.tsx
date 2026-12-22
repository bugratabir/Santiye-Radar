"use client";
import * as React from "react";
import { Check, Building, MapPin, UserPlus } from "lucide-react";
import { Logo } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

/** Gerçek kayıt: e-posta + şifre ile hesap açar, şirketi kurar (veya davetle mevcut şirkete katılır). */
function KayitEkrani() {
  const { profil } = useOturum();
  const { git } = useNav();
  const [tur, setTur] = React.useState<"sirket" | "davet">("sirket");
  const [f, setF] = React.useState({ sirket: "", ad: "", telefon: "", eposta: "", sifre: "" });
  const [hata, setHata] = React.useState<string | null>(null);
  const [bekle, setBekle] = React.useState(false);
  const [onayBekliyor, setOnayBekliyor] = React.useState(false);
  const ayarla = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  React.useEffect(() => { if (profil) git(ROL_ANA_EKRAN[profil.rol]); }, [profil, git]);

  const gonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (f.sifre.length < 8) { setHata("Şifre en az 8 karakter olmalı."); return; }
    if (tur === "sirket" && f.sirket.trim().length < 2) { setHata("Şirket unvanını yazın."); return; }
    setHata(null); setBekle(true);
    // Davetle katılıyorsa e-postaya gerçekten davet verilmiş olmalı; ekip üyesi kendi başına şirket kuramaz.
    if (tur === "davet") {
      const { data: var_ } = await supabase.rpc("davet_var_mi", { p_eposta: f.eposta.trim() });
      if (!var_) { setBekle(false); setHata("Bu e-posta adresine bir davet bulunamadı. Patronunuzdan, sizi Ayarlar > Ekip bölümünden bu e-postayla davet etmesini isteyin."); return; }
    }
    const { data, error } = await supabase.auth.signUp({
      email: f.eposta.trim(),
      password: f.sifre,
      options: { data: { sirket_adi: tur === "sirket" ? f.sirket.trim() : "", ad_soyad: f.ad.trim(), telefon: f.telefon.trim() }, emailRedirectTo: window.location.origin + "/giris" },
    });
    if (error) { setBekle(false); setHata(hataMetni(error)); return; }
    // E-posta onayı açıksa oturum hemen gelmez: kullanıcı bağlantıya tıklayıp giriş yapınca şirket kurulur.
    if (!data.session) { setBekle(false); setOnayBekliyor(true); }
    // Oturum geldiyse OturumSaglayici şirketi kurar ve ekran yönlenir.
  };

  return (
    <div className="min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-lg">
        <AppLink to="giris" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-xl font-bold">ŞantiyeRadar</span>
        </AppLink>
        <h1 className="mt-8 text-[30px] leading-tight font-bold">Şirketinizi kurun</h1>
        <p className="mt-1 text-muted-foreground">Verileriniz yalnızca sizin şirketinize görünür. Başka hiçbir firma erişemez.</p>

        {onayBekliyor ? (
          <div role="status" className="mt-6 space-y-3 rounded-xl border bg-card p-5">
            <p className="font-semibold">E-postanızı kontrol edin</p>
            <p className="text-sm text-muted-foreground"><b>{f.eposta}</b> adresine bir onay bağlantısı gönderdik. Bağlantıya tıkladıktan sonra giriş yapın; şirketiniz o zaman kurulur.</p>
            <AppLink to="giris" className="inline-block font-semibold text-primary">Giriş ekranına git</AppLink>
          </div>
        ) : (
          <form onSubmit={gonder} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Kayıt türü">
              {([["sirket", "Müteahhit / şirket sahibiyim", "Şirketimi kuracağım"], ["davet", "Ekibe davet edildim", "Şef veya muhasebeciyim"]] as const).map(([k, b, a]) => (
                <button key={k} type="button" role="radio" aria-checked={tur === k} onClick={() => { setTur(k); setHata(null); }}
                  className={cn("rounded-lg border p-3 text-left", tur === k ? "border-primary bg-accent" : "bg-card")}>
                  <div className="text-sm font-semibold">{b}</div>
                  <div className="text-xs text-muted-foreground">{a}</div>
                </button>
              ))}
            </div>
            {tur === "sirket" ? (
              <div className="space-y-2">
                <Label htmlFor="ksirket">Şirket unvanı</Label>
                <Input id="ksirket" value={f.sirket} onChange={ayarla("sirket")} autoComplete="organization" placeholder="Örn: Yıldız Yapı İnşaat Ltd. Şti." />
                <p className="text-xs text-muted-foreground">Şirketi kuran kişi Patron olur. Ekibinizi sonra davet edersiniz.</p>
              </div>
            ) : (
              <p className="rounded-lg bg-secondary p-3 text-sm text-muted-foreground">Patronunuzun sizi davet ettiği e-posta adresiyle kayıt olun. Rolünüz (Şantiye Şefi, Muhasebe…) davetten gelir; şirket kurulmaz.</p>
            )}
            <div className="space-y-2">
              <Label htmlFor="kad">Adınız soyadınız</Label>
              <Input id="kad" required value={f.ad} onChange={ayarla("ad")} autoComplete="name" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ktel">Cep telefonu (isteğe bağlı)</Label>
              <Input id="ktel" type="tel" inputMode="tel" value={f.telefon} onChange={ayarla("telefon")} autoComplete="tel" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="keposta">E-posta</Label>
              <Input id="keposta" type="email" required value={f.eposta} onChange={ayarla("eposta")} autoComplete="email" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ksifre">Şifre (en az 8 karakter)</Label>
              <Input id="ksifre" type="password" required minLength={8} value={f.sifre} onChange={ayarla("sifre")} autoComplete="new-password" />
            </div>
            {hata && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{hata}</p>}
            <Button type="submit" size="xl" className="w-full" disabled={bekle}>{bekle ? "Kaydediliyor…" : tur === "sirket" ? "Kayıt ol ve şirketi kur" : "Kayıt ol ve ekibe katıl"}</Button>
            <p className="text-center text-sm text-muted-foreground">Zaten hesabınız var mı? <AppLink to="giris" className="font-semibold text-primary">Giriş yapın</AppLink></p>
          </form>
        )}
      </div>
    </div>
  );
}
