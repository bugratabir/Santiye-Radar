"use client";
import * as React from "react";
import { Building, Lock, Plus, RotateCcw, Save, Trash2, UserPlus, Users, Wallet } from "lucide-react";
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
import { BIRIM_FIYATLAR, ROL_ADLARI, bugunISO, kullaniciDeposu, santiyeBul, sirketDeposu, type Kullanici, type Rol } from "@/lib/ornek-veri";
import { useDepo } from "@/lib/depo";
import { useOturum } from "@/lib/oturum";
import { supabase, hataMetni } from "@/lib/supabase";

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
                  <div className="flex items-center gap-1 font-medium">
                    {f.ad}
                    {!BIRIM_FIYATLAR.some((o) => o.id === f.id) && (
                      <button type="button" className="rounded p-1 text-muted-foreground hover:text-destructive" aria-label={`${f.ad} kalemini sil`}
                        onClick={() => { if (window.confirm(`${f.ad} fiyat kartından silinsin mi? Bu kalemi kullanan planlarda tutar 0 görünür.`)) { setTaslak((l) => l.filter((x) => x.id !== f.id)); setKaydedildi(false); } }}>
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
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
        <YeniKalem kategori={k} onEkle={(f) => { setTaslak((l) => [...l, f]); setKaydedildi(false); }} />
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

function YeniKalem({ kategori, onEkle }: { kategori: "malzeme" | "iscilik"; onEkle: (f: BirimFiyat) => void }) {
  const [acik, setAcik] = React.useState(false);
  const [ad, setAd] = React.useState("");
  const [birim, setBirim] = React.useState(kategori === "malzeme" ? "m²" : "m²");
  const [fiyat, setFiyat] = React.useState("");
  const [fire, setFire] = React.useState("");
  const n = Number(fiyat.replace(/\./g, "").replace(",", ".")) || 0;
  if (!acik) return <Button variant="outline" size="sm" className="mt-3" onClick={() => setAcik(true)}><Plus />Yeni kalem ekle</Button>;
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-dashed p-3">
      <div className="space-y-1"><Label htmlFor={`yk-ad-${kategori}`}>Kalem adı</Label><Input id={`yk-ad-${kategori}`} value={ad} onChange={(e) => setAd(e.target.value)} placeholder={kategori === "malzeme" ? "Örn: Gazbeton 20'lik" : "Örn: Alçı sıva işçiliği"} /></div>
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1">
          <Label htmlFor={`yk-b-${kategori}`}>Birim</Label>
          <NativeSelect id={`yk-b-${kategori}`} value={birim} onChange={(e) => setBirim(e.target.value)}>
            {["m²", "m³", "m", "ton", "kg", "adet", "torba", "takım", "gün", "sefer", "götürü"].map((b) => <option key={b}>{b}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1"><Label htmlFor={`yk-f-${kategori}`}>Fiyat (₺)</Label><Input id={`yk-f-${kategori}`} inputMode="decimal" value={fiyat} onChange={(e) => setFiyat(e.target.value)} className="text-right tabular" /></div>
        {kategori === "malzeme" && <div className="space-y-1"><Label htmlFor={`yk-fi-${kategori}`}>Fire (%)</Label><Input id={`yk-fi-${kategori}`} inputMode="decimal" value={fire} onChange={(e) => setFire(e.target.value)} className="text-right tabular" /></div>}
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={() => setAcik(false)}>Vazgeç</Button>
        <Button size="sm" disabled={ad.trim().length < 2 || n <= 0} onClick={() => {
          onEkle({ id: "k-" + Date.now().toString(36), ad: ad.trim(), kategori, birim, fiyat: n, fireOrani: Number(fire.replace(",", ".")) || 0, guncelleme: bugunISO() });
          setAd(""); setFiyat(""); setFire(""); setAcik(false);
        }}><Plus />Ekle</Button>
      </div>
      <p className="text-xs text-muted-foreground">Eklenen kalem &quot;Fiyatları kaydet&quot;e basınca planlarda ve keşifte seçilebilir.</p>
    </div>
  );
}

function Ekip() {
  const { santiyeler } = useDurum();
  const ekip = useDepo(kullaniciDeposu);
  const [ad, setAd] = React.useState("");
  const [iletisim, setIletisim] = React.useState("");
  const [rol, setRol] = React.useState<Rol>("sef");
  const [santiyeId, setSantiyeId] = React.useState(santiyeler[0]?.id ?? "");
  const [mesaj, setMesaj] = React.useState<string | null>(null);
  const guncelle = (id: string, d: Partial<Kullanici>) => kullaniciDeposu.ayarla((l) => l.map((k) => (k.id === id ? { ...k, ...d } : k)));
  const { bagli, profil } = useOturum();
  const ekle = async () => {
    const eposta = iletisim.includes("@") ? iletisim.trim() : "";
    if (bagli && supabase && profil) {
      // Gerçek hesapta davet veritabanına yazılır: davet edilen e-postayla kayıt olan kişi şirkete otomatik katılır.
      if (!eposta) { setMesaj("Davet için e-posta adresi gerekli."); return; }
      // Şantiye atamasını veritabanındaki gerçek şantiye numarasıyla yapabilmek için şantiyeler bağlanınca açılır; örnek şantiye numarası gönderilmez.
      const gercekSantiye = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(santiyeId) ? santiyeId : null;
      const { error } = await supabase.from("davetler").insert({ sirket_id: profil.sirketId, eposta, ad_soyad: ad.trim() || null, rol, santiye_id: rol === "sef" ? gercekSantiye : null });
      if (error) { setMesaj(error.code === "23505" ? "Bu e-posta için bekleyen bir davet zaten var." : hataMetni(error)); return; }
      setMesaj(`${eposta} için davet hazır. Bu kişi ${window.location.origin}/kurulum adresinden aynı e-postayla kayıt olunca ekibinize katılır.`);
      setAd(""); setIletisim("");
      return;
    }
    kullaniciDeposu.ayarla((l) => [...l, { id: "u" + Date.now().toString(36), ad: ad.trim(), eposta, telefon: eposta ? "" : iletisim.trim(), rol, ...(rol === "sef" ? { santiyeId } : {}), aktif: false }]);
    setMesaj(`${ad.trim()} ekibe eklendi. Giriş bağlantısı sunucu bağlantısıyla (Aşama 2) gönderilecek.`);
    setAd(""); setIletisim("");
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
      <Card>
        <CardHeader><CardTitle>Ekip</CardTitle><CardDescription>{ekip.length} kişi · şefin şantiyesini buradan değiştirebilirsiniz</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y">
            {ekip.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold">{k.ad.split(" ").map((p) => p[0]).join("").slice(0, 2)}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{k.ad}</div>
                  <div className="truncate text-xs text-muted-foreground">{k.eposta || k.telefon}{!k.aktif && " · davet bekliyor"}</div>
                </div>
                {k.rol === "sef" ? (
                  <NativeSelect aria-label={`${k.ad} şantiyesi`} className="h-9 w-auto max-w-[12rem] text-sm" value={k.santiyeId ?? ""} onChange={(e) => guncelle(k.id, { santiyeId: e.target.value || undefined })}>
                    <option value="">Şantiye atanmadı</option>
                    {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                    {k.santiyeId && !santiyeler.some((s) => s.id === k.santiyeId) && <option value={k.santiyeId}>{santiyeBul(k.santiyeId)?.ad ?? "Arşivdeki şantiye"}</option>}
                  </NativeSelect>
                ) : null}
                <Badge variant={k.rol === "patron" ? "default" : k.rol === "muhasebe" ? "accent" : "secondary"}>{ROL_ADLARI[k.rol]}</Badge>
                {k.rol !== "patron" && (
                  <Button variant="ghost" size="icon" aria-label={`${k.ad} ekipten çıkar`} onClick={() => { if (window.confirm(`${k.ad} ekipten çıkarılsın mı? Girdiği kayıtlar silinmez.`)) kullaniciDeposu.ayarla((l) => l.filter((x) => x.id !== k.id)); }}><Trash2 /></Button>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="size-5" />Kişi ekle</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ad.trim().length >= 3 && iletisim.trim()) void ekle(); }}>
              <div className="space-y-2"><Label htmlFor="dad">Ad soyad</Label><Input id="dad" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn: Kemal Arslan" /></div>
              <div className="space-y-2"><Label htmlFor="dep">E-posta veya telefon</Label><Input id="dep" value={iletisim} onChange={(e) => setIletisim(e.target.value)} placeholder="kemal@firma.com" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2"><Label htmlFor="drol">Rol</Label><NativeSelect id="drol" value={rol} onChange={(e) => setRol(e.target.value as Rol)}><option value="sef">Şantiye Şefi</option><option value="muhasebe">Muhasebe</option><option value="patron">Patron</option></NativeSelect></div>
                {rol === "sef" && <div className="space-y-2"><Label htmlFor="dsan">Şantiye</Label><NativeSelect id="dsan" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>{santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}</NativeSelect></div>}
              </div>
              <Button type="submit" size="lg" className="w-full" disabled={ad.trim().length < 3 || !iletisim.trim()}>Ekibe ekle</Button>
              {mesaj && <p role="status" className="rounded-lg bg-success-surface p-2.5 text-sm text-success">{mesaj}</p>}
              <p className="text-xs text-muted-foreground">Kişi şantiye şefi listelerinde hemen görünür. Davet SMS / e-postası sunucu bağlantısıyla gelecek.</p>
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
  const sirket = useDepo(sirketDeposu);
  const { santiyeler } = useDurum();
  const [ad, setAd] = React.useState(sirket.ad);
  const [kisaAd, setKisaAd] = React.useState(sirket.kisaAd);
  const [vergiNo, setVergiNo] = React.useState(sirket.vergiNo);
  const [sehir, setSehir] = React.useState(sirket.sehir);
  const [kaydedildi, setKaydedildi] = React.useState(false);
  const degisti = ad !== sirket.ad || kisaAd !== sirket.kisaAd || vergiNo !== sirket.vergiNo || sehir !== sirket.sehir;
  return (
    <Card className="max-w-xl">
      <CardHeader><CardTitle>Şirket bilgileri</CardTitle><CardDescription>Raporlarda, PDF&apos;lerde ve işveren portalında bu bilgiler görünür.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-2"><Label htmlFor="su">Unvan</Label><Input id="su" value={ad} onChange={(e) => { setAd(e.target.value); setKaydedildi(false); }} /></div>
        <div className="space-y-2"><Label htmlFor="sk">Kısa ad (menüde görünür)</Label><Input id="sk" value={kisaAd} onChange={(e) => { setKisaAd(e.target.value); setKaydedildi(false); }} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2"><Label htmlFor="sv">Vergi no</Label><Input id="sv" inputMode="numeric" value={vergiNo} onChange={(e) => { setVergiNo(e.target.value.replace(/\D/g, "").slice(0, 11)); setKaydedildi(false); }} /></div>
          <div className="space-y-2"><Label htmlFor="ss">Şehir</Label><Input id="ss" value={sehir} onChange={(e) => { setSehir(e.target.value); setKaydedildi(false); }} /></div>
        </div>
        <div className="rounded-lg bg-muted p-3 text-sm">Paket: <span className="font-semibold">Deneme</span> · {santiyeler.length} / 5 aktif şantiye · {fmtTL(0)}</div>
        <Button size="lg" disabled={!degisti || ad.trim().length < 2} onClick={() => { sirketDeposu.ayarla((s) => ({ ...s, ad: ad.trim(), kisaAd: kisaAd.trim() || ad.trim().split(" ")[0], vergiNo, sehir: sehir.trim() })); setKaydedildi(true); }}>
          <Save />{kaydedildi && !degisti ? "Kaydedildi" : "Kaydet"}
        </Button>
      </CardContent>
    </Card>
  );
}
