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
import { cn } from "@/lib/utils";

const ADIMLAR = [
  { ad: "Şirket", ikon: Building },
  { ad: "İlk şantiye", ikon: MapPin },
  { ad: "Ekip", ikon: UserPlus },
];

export function KurulumEkrani() {
  const { bagli } = useOturum();
  return bagli ? <HesapBilgisi /> : <PrototipKurulum />;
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

/** Gerçek hesapta herkese açık kayıt yoktur: şirketi ürün yöneticisi açar, ekibi şirket yöneticisi ekler. */
function HesapBilgisi() {
  return (
    <div className="min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-lg">
        <AppLink to="giris" className="flex items-center gap-2.5">
          <Logo />
          <span className="font-display text-xl font-bold">ŞantiyeRadar</span>
        </AppLink>
        <h1 className="mt-8 text-[30px] leading-tight font-bold">Hesabınızı nasıl açarsınız?</h1>
        <ol className="mt-6 space-y-3 rounded-xl border bg-card p-5 text-sm">
          <li><b>Şirketiniz için:</b> ŞantiyeRadar ekibi şirketinizi açar ve belirleyeceğiniz bir yöneticiye giriş bilgilerini iletir.</li>
          <li><b>Ekip arkadaşlarınız için:</b> şirketinizin yöneticisi sizi Ayarlar &gt; Ekip bölümünden ekler. Size e-posta, telefon veya kullanıcı adı ile geçici bir şifre iletir; ilk girişte kendi şifrenizi belirlersiniz.</li>
        </ol>
        <AppLink to="giris" className="mt-6 inline-block font-semibold text-primary">Giriş ekranına dön</AppLink>
      </div>
    </div>
  );
}
