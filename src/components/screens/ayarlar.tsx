"use client";
import * as React from "react";
import { Building, Lock, RotateCcw, Save, UserPlus, Users, Wallet } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDurum } from "@/lib/uygulama";
import { fmtTL, type BirimFiyat } from "@/lib/hesap";
import { BIRIM_FIYATLAR, KULLANICILAR, ROL_ADLARI, SIRKET, bugunISO, santiyeBul } from "@/lib/ornek-veri";

function gunFarki(iso: string) {
  const [y, m, g] = iso.split("-").map(Number);
  return Math.round((Date.now() - new Date(y, m - 1, g).getTime()) / 86_400_000);
}

export function AyarlarEkrani() {
  const { rol } = useDurum();
  return (
    <>
      <EkranBasligi baslik={rol === "muhasebe" ? "Birim fiyat kartı" : "Fiyatlar ve ekip"} aciklama="Tahminler bu fiyatlarla hesaplanır. Enflasyona karşı güncel tutun." />
      {rol === "muhasebe" ? <FiyatKarti /> : (
        <Tabs defaultValue="fiyat">
          <TabsList>
            <TabsTrigger value="fiyat"><Wallet />Birim fiyatlar</TabsTrigger>
            <TabsTrigger value="ekip"><Users />Ekip ve roller</TabsTrigger>
            <TabsTrigger value="sirket"><Building />Şirket</TabsTrigger>
          </TabsList>
          <TabsContent value="fiyat"><FiyatKarti /></TabsContent>
          <TabsContent value="ekip"><Ekip /></TabsContent>
          <TabsContent value="sirket"><Sirket /></TabsContent>
        </Tabs>
      )}
    </>
  );
}

function FiyatKarti() {
  const { fiyatlar, setFiyatlar } = useDurum();
  const [taslak, setTaslak] = React.useState<BirimFiyat[]>(fiyatlar);
  const [kaydedildi, setKaydedildi] = React.useState(false);
  React.useEffect(() => setTaslak(fiyatlar), [fiyatlar]);
  const degisti = JSON.stringify(taslak) !== JSON.stringify(fiyatlar);

  const degistir = (id: string, alan: "fiyat" | "fireOrani", v: string) => {
    const n = Number(v.replace(/\./g, "").replace(",", ".")) || 0;
    setTaslak((l) => l.map((f) => (f.id === id ? { ...f, [alan]: n } : f)));
    setKaydedildi(false);
  };
  const kaydet = () => {
    const bugun = bugunISO();
    setFiyatlar(taslak.map((f) => {
      const eski = fiyatlar.find((x) => x.id === f.id);
      return eski && (eski.fiyat !== f.fiyat || eski.fireOrani !== f.fireOrani) ? { ...f, guncelleme: bugun } : f;
    }));
    setKaydedildi(true);
  };

  const grup = (k: "malzeme" | "iscilik", baslik: string) => (
    <Card>
      <CardHeader><CardTitle>{baslik}</CardTitle></CardHeader>
      <CardContent>
        <ul className="divide-y">
          {taslak.filter((f) => f.kategori === k).map((f) => {
            const gun = gunFarki(f.guncelleme);
            return (
              <li key={f.id} className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_9rem_5rem]">
                <div className="min-w-0">
                  <div className="font-medium">{f.ad}</div>
                  <div className="text-xs text-muted-foreground">
                    {f.birim} başına · {gun <= 0 ? "bugün güncellendi" : `${gun} gün önce`}
                    {gun > 30 && <Badge variant="warning" className="ml-2">Eski fiyat</Badge>}
                  </div>
                </div>
                <div className="relative">
                  <Input inputMode="decimal" aria-label={`${f.ad} fiyatı`} value={String(f.fiyat).replace(".", ",")} onChange={(e) => degistir(f.id, "fiyat", e.target.value)} className="pr-8 text-right font-semibold tabular" />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">₺</span>
                </div>
                {k === "malzeme" ? (
                  <div className="relative col-start-2 sm:col-start-auto">
                    <Input inputMode="decimal" aria-label={`${f.ad} fire oranı`} value={f.fireOrani} onChange={(e) => degistir(f.id, "fireOrani", e.target.value)} className="h-10 pr-7 text-right text-sm tabular" />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                  </div>
                ) : <span className="hidden sm:block" />}
              </li>
            );
          })}
        </ul>
        {k === "malzeme" && <p className="mt-2 text-xs text-muted-foreground">Sağdaki küçük kutu fire payıdır; tahmine otomatik eklenir.</p>}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {grup("malzeme", "Malzeme fiyatları")}
        {grup("iscilik", "İşçilik ve taşeron fiyatları")}
      </div>
      <div className="sticky bottom-20 z-10 flex gap-2 rounded-xl border bg-card p-3 shadow-lg lg:bottom-4">
        <Button variant="outline" size="lg" onClick={() => { setFiyatlar(BIRIM_FIYATLAR); setKaydedildi(false); }}><RotateCcw />Örneğe dön</Button>
        <Button size="lg" className="flex-1" onClick={kaydet} disabled={!degisti}><Save />{kaydedildi && !degisti ? "Kaydedildi" : "Fiyatları kaydet"}</Button>
      </div>
      <p className="text-xs text-muted-foreground">Fiyatlar KDV hariç girilir. Örnek fiyatlar Aralık 2026 için tahminidir; kendi anlaşma fiyatlarınızı yazın. Kaydettiğinizde panel ve iş planı anında yeniden hesaplanır.</p>
    </div>
  );
}

function Ekip() {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
      <Card>
        <CardHeader><CardTitle>Ekip</CardTitle><CardDescription>{KULLANICILAR.length} kişi</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y">
            {KULLANICILAR.map((k) => (
              <li key={k.id} className="flex items-center gap-3 py-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold">{k.ad.split(" ").map((p) => p[0]).join("")}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{k.ad}</div>
                  <div className="truncate text-xs text-muted-foreground">{k.santiyeId ? santiyeBul(k.santiyeId)?.ad : k.eposta}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={k.rol === "patron" ? "default" : k.rol === "muhasebe" ? "accent" : "secondary"}>{ROL_ADLARI[k.rol]}</Badge>
                  {!k.aktif && <span className="text-xs text-muted-foreground">Davet bekliyor</span>}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="size-5" />Kişi davet et</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(e) => e.preventDefault()}>
              <div className="space-y-2"><Label htmlFor="dad">Ad soyad</Label><Input id="dad" placeholder="Örn: Kemal Arslan" /></div>
              <div className="space-y-2"><Label htmlFor="dep">E-posta veya telefon</Label><Input id="dep" placeholder="kemal@firma.com" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label htmlFor="drol">Rol</Label><NativeSelect id="drol" defaultValue="sef"><option value="sef">Şantiye Şefi</option><option value="muhasebe">Muhasebe</option><option value="patron">Patron</option></NativeSelect></div>
                <div className="space-y-2"><Label htmlFor="dsan">Şantiye</Label><NativeSelect id="dsan" defaultValue="s3"><option value="s1">Kartal B Blok</option><option value="s2">Bornova</option><option value="s3">Çayyolu</option><option value="s4">Nilüfer</option></NativeSelect></div>
              </div>
              <Button size="lg" className="w-full">Davet gönder</Button>
              <p className="text-xs text-muted-foreground">Prototipte davet gönderilmez.</p>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Lock className="size-5" />Kim neyi görür?</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1.5 font-medium"></th><th className="py-1.5 text-center font-medium">Patron</th><th className="py-1.5 text-center font-medium">Muhasebe</th><th className="py-1.5 text-center font-medium">Şef</th></tr></thead>
              <tbody className="divide-y">
                {[
                  ["Tüm şantiyeler", "✓", "✓", "Sadece kendi"],
                  ["Nakit tahmini ve kasa", "✓", "✓", "—"],
                  ["Günlük rapor girme", "✓", "—", "✓"],
                  ["Gelecek ay hedefi", "✓", "Görür", "Kendi şantiyesi"],
                  ["Birim fiyatlar", "Düzenler", "Düzenler", "—"],
                  ["Ekip yönetimi", "✓", "—", "—"],
                ].map(([a, ...h]) => (
                  <tr key={a}><td className="py-2 font-medium">{a}</td>{h.map((x, i) => <td key={i} className="py-2 text-center text-muted-foreground">{x}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Sirket() {
  return (
    <Card className="max-w-xl">
      <CardHeader><CardTitle>Şirket bilgileri</CardTitle><CardDescription>Şirket kimliği: {SIRKET.id} · tüm veriler bu kimlikle ayrılır</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-2"><Label htmlFor="su">Unvan</Label><Input id="su" defaultValue={SIRKET.ad} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2"><Label htmlFor="sv">Vergi no</Label><Input id="sv" defaultValue={SIRKET.vergiNo} /></div>
          <div className="space-y-2"><Label htmlFor="ss">Şehir</Label><Input id="ss" defaultValue={SIRKET.sehir} /></div>
        </div>
        <div className="rounded-lg bg-muted p-3 text-sm">Paket: <span className="font-semibold">Deneme (14 gün)</span> · 4 / 5 şantiye · {fmtTL(0)} </div>
        <Button size="lg">Kaydet</Button>
      </CardContent>
    </Card>
  );
}
