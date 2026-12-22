"use client";
import * as React from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { GeciciSifreKutusu, type Eposta } from "@/components/gecici-sifre-kutusu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { useOturum } from "@/lib/oturum";
import { apiIstek, supabase } from "@/lib/supabase";
import { ROL_ADLARI, type Rol } from "@/lib/ornek-veri";

type Uye = { id: string; ad_soyad: string; rol: Rol; giris_kimligi: string | null; telefon: string | null; aktif: boolean; sifre_degistir: boolean };
const YONETICI_ADI: Record<Rol, string> = { ...ROL_ADLARI, patron: "Yönetici" };

/** Gerçek hesapta ekip: yönetici kullanıcı ekler, rol verir, geçici şifre üretir. Kullanıcılar sunucuda oluşturulur. */
export function EkipYonetimi() {
  const { profil } = useOturum();
  const [uyeler, setUyeler] = React.useState<Uye[]>([]);
  const [ad, setAd] = React.useState("");
  const [kimlik, setKimlik] = React.useState("");
  const [rol, setRol] = React.useState<Rol>("sef");
  const [hata, setHata] = React.useState<string | null>(null);
  const [bekle, setBekle] = React.useState(false);
  const [sifre, setSifre] = React.useState<{ ad: string; kimlik: string; sifre: string; eposta?: Eposta } | null>(null);

  const yukle = React.useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("profiller").select("id, ad_soyad, rol, giris_kimligi, telefon, aktif, sifre_degistir").order("olusturma");
    setUyeler((data ?? []) as Uye[]);
  }, []);
  React.useEffect(() => { void yukle(); }, [yukle]);

  const ekle = async (e: React.FormEvent) => {
    e.preventDefault();
    setHata(null); setBekle(true);
    const s = await apiIstek<{ kimlik: string; sifre: string; eposta?: Eposta }>("/api/ekip", "POST", { adSoyad: ad, kimlik, rol });
    setBekle(false);
    if (!s.ok) return setHata(s.hata);
    setSifre({ ad: ad.trim(), kimlik: s.veri.kimlik, sifre: s.veri.sifre, eposta: s.veri.eposta });
    setAd(""); setKimlik("");
    void yukle();
  };
  const sifirla = async (u: Uye) => {
    if (!window.confirm(`${u.ad_soyad} için yeni bir geçici şifre üretilsin mi? Eski şifresi geçersiz olur.`)) return;
    const s = await apiIstek<{ kimlik: string; sifre: string; eposta?: Eposta }>("/api/ekip/sifre-sifirla", "POST", { id: u.id });
    if (!s.ok) return setHata(s.hata);
    setSifre({ ad: u.ad_soyad, kimlik: s.veri.kimlik ?? u.giris_kimligi ?? "", sifre: s.veri.sifre, eposta: s.veri.eposta });
    void yukle();
  };
  const degistir = async (u: Uye, d: { rol?: Rol; aktif?: boolean }) => {
    const s = await apiIstek("/api/ekip", "PATCH", { id: u.id, ...d });
    if (!s.ok) setHata(s.hata);
    void yukle();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
      <Card>
        <CardHeader><CardTitle>Ekip</CardTitle><CardDescription>{uyeler.length} kişi · rolü ve erişimi buradan yönetirsiniz</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y">
            {uyeler.map((u) => {
              const ben = u.id === profil?.id;
              return (
                <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold">{u.ad_soyad.split(" ").map((p) => p[0]).join("").slice(0, 2).toLocaleUpperCase("tr-TR")}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{u.ad_soyad}{ben && " (siz)"}</div>
                    <div className="truncate text-xs text-muted-foreground">{u.giris_kimligi}{u.sifre_degistir && " · ilk giriş bekliyor"}{!u.aktif && " · pasif"}</div>
                  </div>
                  {ben ? <Badge>{YONETICI_ADI[u.rol]}</Badge> : (
                    <>
                      <NativeSelect aria-label={`${u.ad_soyad} rolü`} className="h-9 w-auto text-sm" value={u.rol} onChange={(e) => void degistir(u, { rol: e.target.value as Rol })}>
                        <option value="sef">Şantiye Şefi</option><option value="muhasebe">Muhasebe</option><option value="patron">Yönetici</option>
                      </NativeSelect>
                      <Button variant="ghost" size="icon" aria-label={`${u.ad_soyad} için yeni şifre`} onClick={() => void sifirla(u)}><KeyRound /></Button>
                      <Button variant="outline" size="sm" onClick={() => void degistir(u, { aktif: !u.aktif })}>{u.aktif ? "Pasife al" : "Aç"}</Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      <div className="space-y-4">
        {sifre && <GeciciSifreKutusu {...sifre} onKapat={() => setSifre(null)} />}
        <Card>
          <CardHeader><CardTitle><UserPlus className="mr-2 inline size-5" />Kullanıcı ekle</CardTitle><CardDescription>Şifreyi sistem üretir. E-postayla eklenen kişiye giriş bilgisi otomatik e-postayla gider.</CardDescription></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={ekle}>
              <div className="space-y-2"><Label htmlFor="uad">Ad soyad</Label><Input id="uad" required value={ad} onChange={(e) => setAd(e.target.value)} /></div>
              <div className="space-y-2">
                <Label htmlFor="ukimlik">E-posta, telefon veya kullanıcı adı</Label>
                <Input id="ukimlik" required value={kimlik} onChange={(e) => setKimlik(e.target.value)} placeholder="murat@firma.com · 0532 123 45 67 · murat.kaya" />
                <p className="text-xs text-muted-foreground">E-posta tercih edilir. E-postası olmayan şefler için telefon numarası veya kullanıcı adı yazın; bilgiyi WhatsApp ile iletirsiniz.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="urol">Rol</Label>
                <NativeSelect id="urol" value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
                  <option value="sef">Şantiye Şefi (yalnızca atandığı şantiye)</option><option value="muhasebe">Muhasebe (finans ve fiyatlar)</option><option value="patron">Yönetici (tüm yetkiler)</option>
                </NativeSelect>
              </div>
              {hata && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{hata}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={bekle}>{bekle ? "Ekleniyor…" : "Kullanıcıyı ekle"}</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
