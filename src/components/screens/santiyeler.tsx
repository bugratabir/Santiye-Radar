"use client";
import * as React from "react";
import { Archive, Building2, CalendarDays, Pencil, CalendarRange, Check, ClipboardList, Info, MapPin, PlayCircle, Plus, Sparkles, Users, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { AppLink, useBugun, useDurum, useNav } from "@/lib/uygulama";
import { PARA_BIRIMLERI, fmtMilyon, fmtPara, fmtTL, planHesapla, type ParaBirimi } from "@/lib/hesap";
import { DEMO_SEF_ID, GELECEK_AY, kullaniciListesi, PLAN_AYI, kullaniciBul, santiyeDeposu, tarihMetni, type Santiye } from "@/lib/ornek-veri";
import { useDepo } from "@/lib/depo";
import { planAl, planDeposu } from "@/lib/plan";
import { ayAnahtari, ayKisaAdi, programlariBul, santiyeIlerlemesi } from "@/lib/is-programi";
import { cn } from "@/lib/utils";
import { DurumRozeti } from "./ortak";
import { AyPlaniPenceresi } from "./ay-plani";

export function SantiyelerEkrani() {
  const { rol, fiyatlar, santiyeler, programlar, santiyeGuncelle } = useDurum();
  const planlar = useDepo(planDeposu);
  const arsiv = useDepo(santiyeDeposu).filter((s) => s.arsiv);
  const [duzenlenen, setDuzenlenen] = React.useState<Santiye | null>(null);
  const bugun = useBugun();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const liste = rol === "sef" ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;
  const finansGorur = rol !== "sef";
  const [ekleAcik, setEkleAcik] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [planSantiye, setPlanSantiye] = React.useState<string | null>(null);

  return (
    <>
      <EkranBasligi
        baslik={rol === "sef" ? "Şantiyem" : "Şantiyeler"}
        aciklama={rol === "sef" ? "Size atanan şantiye" : `${liste.length} aktif şantiye`}
        sag={rol === "patron" && (
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="outline" asChild><AppLink to="devameden"><PlayCircle />Devam eden şantiyeyi ekle</AppLink></Button>
            <Button size="lg" onClick={() => { setPencereNo((n) => n + 1); setEkleAcik(true); }}><Plus />Yeni şantiye</Button>
          </div>
        )}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {liste.map((s) => {
          const ocak = planHesapla(planAl(s.id, PLAN_AYI, planlar), fiyatlar).genelToplamKurus / 100;
          const d = santiyeIlerlemesi(s, programlar, bugun);
          const progListesi = programlariBul(programlar, s.id);
          const planAyi = progListesi.find((p) => p.ay === ayAnahtari(bugun))?.ay ?? progListesi.find((p) => p.ay > ayAnahtari(bugun))?.ay ?? ayAnahtari(bugun);
          const kaynakMetni = d.kaynak === "is-programi" ? (d.programVar ? "iş programından" : "iş programı bekleniyor") : "elle girildi";
          return (
            <Card key={s.id}>
              <CardContent className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl leading-tight font-semibold">{s.ad}</h2>
                    <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4" />{s.konum} · {s.tip}</div>
                  </div>
                  <DurumRozeti durum={s.durum} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">İlerleme</span><span className="font-semibold">%{d.ilerleme}</span></div>
                  <Progress value={d.ilerleme} barClassName="bg-chart-1" />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Harcanan ÷ {s.bedelTuru === "sozlesme" ? "sözleşme bedeli" : "keşif tutarı"} · harcama {kaynakMetni}
                    {s.paraBirimi !== "TRY" && s.kur ? ` · 1 ${PARA_BIRIMLERI[s.paraBirimi].simge} = ${fmtPara(s.kur)}` : ""}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {finansGorur && <Bilgi etiket={s.bedelTuru === "sozlesme" ? "Sözleşme bedeli" : "Keşif tutarı"} deger={fmtMilyon(s.sozlesmeBedeli, s.paraBirimi)} />}
                  {finansGorur && <Bilgi etiket={`Harcanan (${kaynakMetni})`} deger={fmtMilyon(d.harcanan)} />}
                  {finansGorur && <Bilgi etiket={`${GELECEK_AY.split(" ")[0]} tahmini`} deger={ocak ? fmtMilyon(ocak) : "—"} vurgu />}
                  <Bilgi etiket="Şantiye şefi" deger={kullaniciBul(s.sefId)?.ad ?? "—"} />
                  <Bilgi etiket="Bugün sahada" deger={`${s.bugunIsci} işçi`} ikon={<Users className="size-4" />} />
                  <Bilgi etiket="Teslim" deger={tarihMetni(s.bitis).split(" ").slice(0, 2).join(" ") + " " + s.bitis.slice(0, 4)} ikon={<CalendarDays className="size-4" />} />
                </dl>
                <div className="grid grid-cols-2 gap-2">
                  <Button asChild size="lg"><AppLink to="raporlar"><ClipboardList />Raporlar</AppLink></Button>
                  <Button size="lg" variant="koyu" onClick={() => setPlanSantiye(s.id)}><CalendarRange />{ayKisaAdi(planAyi)} planı</Button>
                </div>
                {rol === "patron" && (
                  <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                    <Button size="sm" variant="outline" onClick={() => { setPencereNo((n) => n + 1); setDuzenlenen(s); }}><Pencil />Düzenle</Button>
                    <NativeSelect aria-label="Şantiye durumu" className="h-9 w-auto text-sm" value={s.durum} onChange={(e) => santiyeGuncelle(s.id, { durum: e.target.value as Santiye["durum"] })}>
                      <option value="yolunda">Durum: Yolunda</option>
                      <option value="dikkat">Durum: Dikkat</option>
                      <option value="risk">Durum: Risk</option>
                    </NativeSelect>
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { if (window.confirm(`${s.ad} arşive alınsın mı? Listelerden ve tahminden düşer, kayıtları silinmez.`)) santiyeGuncelle(s.id, { arsiv: true }); }}><Archive />Bitti, arşivle</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
      {planSantiye && <AyPlaniPenceresi santiyeId={planSantiye} acik={!!planSantiye} onKapat={() => setPlanSantiye(null)} />}
      {rol === "patron" && arsiv.length > 0 && (
        <details className="mt-6 rounded-xl border border-border bg-card p-4">
          <summary className="cursor-pointer font-semibold">Arşivdeki şantiyeler ({arsiv.length})</summary>
          <ul className="mt-3 divide-y divide-border">
            {arsiv.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{s.ad} <span className="text-muted-foreground">· {s.konum}</span></span>
                <Button size="sm" variant="outline" onClick={() => santiyeGuncelle(s.id, { arsiv: false })}>Geri al</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <SantiyeEklePenceresi key={pencereNo} acik={ekleAcik} onKapat={() => setEkleAcik(false)} />
      {duzenlenen && <SantiyeEklePenceresi key={"d" + pencereNo} acik duzenle={duzenlenen} onKapat={() => setDuzenlenen(null)} />}
    </>
  );
}

function Bilgi({ etiket, deger, vurgu, ikon }: { etiket: string; deger: string; vurgu?: boolean; ikon?: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{etiket}</dt>
      <dd className={vurgu ? "flex items-center gap-1.5 font-semibold text-primary" : "flex items-center gap-1.5 font-semibold"}>{ikon}{deger}</dd>
    </div>
  );
}

const yeniSantiyeId = () => "s" + Date.now().toString(36);
const sayi = (v: string) => Number(v.replace(/\./g, "").replace(",", ".")) || 0;
const binlik = (v: string) => { const n = sayi(v); return n ? n.toLocaleString("tr-TR") : ""; };
/** Kur gibi küsuratlı değerler: nokta da virgüle çevrilir, tek virgül kalır ("55.2" → "55,2") */
const ondalik = (v: string) => {
  const t = v.replace(/\./g, ",").replace(/[^\d,]/g, "");
  const i = t.indexOf(",");
  return i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/,/g, "");
};
const PARA_SIRASI: ParaBirimi[] = ["TRY", "EUR", "USD"];
const KUR_ORNEGI: Record<ParaBirimi, string> = { TRY: "", EUR: "Örn: 55,20", USD: "Örn: 51,01" };

/** Büyük düğmeli seçim grubu (2 veya 3 seçenek) */
function Secim<T extends string>({ deger, setDeger, secenekler, etiket }: { deger: T; setDeger: (v: T) => void; secenekler: { v: T; ad: string; simge?: string }[]; etiket?: string }) {
  return (
    <div className={cn("grid gap-1 rounded-xl bg-card p-1", secenekler.length === 3 ? "grid-cols-3" : "grid-cols-2")} role="radiogroup" aria-label={etiket}>
      {secenekler.map((s) => (
        <button key={s.v} type="button" role="radio" aria-checked={deger === s.v} onClick={() => setDeger(s.v)}
          className={cn("h-11 rounded-lg px-2 text-sm font-semibold text-muted-foreground", s.simge && "flex h-14 flex-col items-center justify-center gap-0.5 leading-none whitespace-nowrap", deger === s.v && "bg-celik-soft text-info-text")}>
          {s.simge && <span aria-hidden className="font-display text-lg leading-none">{s.simge}</span>}
          {s.ad}
        </button>
      ))}
    </div>
  );
}

function SantiyeEklePenceresi({ acik, onKapat, duzenle }: { acik: boolean; onKapat: () => void; duzenle?: Santiye }) {
  const { santiyeEkle, santiyeGuncelle } = useDurum();
  const { git } = useNav();
  const sefler = kullaniciListesi().filter((k) => k.rol === "sef");
  const d = duzenle;
  const [ad, setAd] = React.useState(d?.ad ?? "");
  const [konum, setKonum] = React.useState(d && d.konum !== "—" ? d.konum : "");
  const [tip, setTip] = React.useState(d && d.tip !== "—" ? d.tip : "");
  const [sefId, setSefId] = React.useState(d?.sefId ?? sefler[0]?.id ?? "");
  const [baslangic, setBaslangic] = React.useState(d?.baslangic ?? "");
  const [bitis, setBitis] = React.useState(d?.bitis ?? "");
  const [bedelTuru, setBedelTuru] = React.useState<Santiye["bedelTuru"]>(d?.bedelTuru ?? "sozlesme");
  const [paraBirimi, setParaBirimi] = React.useState<ParaBirimi>(d?.paraBirimi ?? "TRY");
  const [kur, setKur] = React.useState(d?.kur ? String(d.kur).replace(".", ",") : "");
  const [bedel, setBedel] = React.useState(d ? binlik(String(Math.round(d.sozlesmeBedeli))) : "");
  const [harcamaKaynagi, setHarcamaKaynagi] = React.useState<Santiye["harcamaKaynagi"]>(d?.harcamaKaynagi ?? "elle");
  const [harcanan, setHarcanan] = React.useState(d?.harcanan ? binlik(String(Math.round(d.harcanan))) : "");
  const [ruhsatNo, setRuhsatNo] = React.useState(d?.ruhsatNo ?? "");

  const para = PARA_BIRIMLERI[paraBirimi];
  const yabanci = paraBirimi !== "TRY";
  const kurSayi = Number(kur.replace(",", ".")) || 0;
  const bedelSayi = sayi(bedel);
  // Harcamalar TL; Euro / Dolar bedel kurla TL'ye çevrilip karşılaştırılır
  const bedelTLSayi = yabanci ? bedelSayi * kurSayi : bedelSayi;
  const harcananSayi = harcamaKaynagi === "elle" ? sayi(harcanan) : 0;
  const tarihHatasi = baslangic && bitis && bitis <= baslangic ? "Bitiş tarihi, başlangıç tarihinden sonra olmalı." : "";
  const eksikler = [
    ad.trim().length < 2 && "şantiye adı",
    !baslangic && "başlangıç tarihi",
    !bitis && "bitiş tarihi",
    bedelSayi <= 0 && (bedelTuru === "sozlesme" ? "sözleşme bedeli" : "keşif tutarı"),
    yabanci && kurSayi <= 0 && `${para.ad} kuru`,
  ].filter((e): e is string => !!e);
  const tamam = eksikler.length === 0 && !tarihHatasi;

  const kaydet = () => {
    if (d) {
      santiyeGuncelle(d.id, {
        ad: ad.trim(), konum: konum.trim() || "—", tip: tip.trim() || "—", bedelTuru, sozlesmeBedeli: bedelSayi, harcamaKaynagi, paraBirimi,
        kur: yabanci ? kurSayi : undefined, harcanan: harcananSayi, sefId, baslangic, bitis, ruhsatNo: ruhsatNo.trim() || undefined,
      });
      onKapat();
      return;
    }
    santiyeEkle({
      id: yeniSantiyeId(),
      ad: ad.trim(),
      konum: konum.trim() || "—",
      tip: tip.trim() || "—",
      ilerleme: 0,
      bedelTuru,
      sozlesmeBedeli: bedelSayi,
      harcamaKaynagi,
      paraBirimi,
      ...(yabanci ? { kur: kurSayi } : {}),
      harcanan: harcananSayi,
      sefId,
      durum: "yolunda",
      bugunIsci: 0,
      sonRapor: "Henüz yok",
      baslangic,
      bitis,
      ...(ruhsatNo.trim() ? { ruhsatNo: ruhsatNo.trim() } : {}),
    });
    onKapat();
  };

  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary"><Building2 className="size-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">{d ? "Şantiyeyi düzenle" : "Yeni şantiye"}</DialogTitle>
            <DialogDescription>İlerleme, harcananın bedele oranıyla hesaplanır.</DialogDescription>
          </div>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="space-y-2">
            <Label htmlFor="s-ad">Şantiye adı<Zorunlu /></Label>
            <Input id="s-ad" required value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn: Pendik Konut A Blok" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="s-konum">Konum</Label><Input id="s-konum" value={konum} onChange={(e) => setKonum(e.target.value)} placeholder="İstanbul, Pendik" /></div>
            <div className="space-y-2"><Label htmlFor="s-tip">Yapı tipi</Label><Input id="s-tip" value={tip} onChange={(e) => setTip(e.target.value)} placeholder="Konut · 8 kat" /></div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-ruhsat">Yapı ruhsatı no</Label>
            <Input id="s-ruhsat" value={ruhsatNo} onChange={(e) => setRuhsatNo(e.target.value)} placeholder="Örn: 2026/0412" aria-describedby="s-ruhsat-not" />
            <p id="s-ruhsat-not" className="text-xs text-muted-foreground">Şantiye-M’de işler ruhsata göre seçilir; şef doğru işi bu numarayla bulur.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-sef">Şantiye şefi</Label>
            <NativeSelect id="s-sef" value={sefId} onChange={(e) => setSefId(e.target.value)}>
              {sefler.map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label htmlFor="s-bas">Başlangıç tarihi<Zorunlu /></Label><Input id="s-bas" type="date" required value={baslangic} onChange={(e) => setBaslangic(e.target.value)} /></div>
              <div className="space-y-2">
                <Label htmlFor="s-bit">Bitiş tarihi<Zorunlu /></Label>
                <Input id="s-bit" type="date" required min={baslangic || undefined} value={bitis} onChange={(e) => setBitis(e.target.value)}
                  aria-invalid={!!tarihHatasi} aria-describedby={tarihHatasi ? "s-tarih-hata" : undefined} className={cn(tarihHatasi && "border-destructive")} />
              </div>
            </div>
            {tarihHatasi && <p id="s-tarih-hata" role="alert" className="text-sm text-destructive">{tarihHatasi}</p>}
          </div>

          <fieldset className="space-y-3 rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-4">
            <legend className="px-1 text-sm font-semibold text-accent-foreground">1. İşin toplam bedeli</legend>
            <Secim deger={bedelTuru} setDeger={setBedelTuru} secenekler={[{ v: "sozlesme", ad: "Sözleşme bedeli var" }, { v: "kesif", ad: "Keşif tutarı gireceğim" }]} />
            <div className="space-y-2">
              <div className="text-sm font-semibold">Para birimi</div>
              <Secim etiket="Para birimi" deger={paraBirimi} setDeger={setParaBirimi} secenekler={PARA_SIRASI.map((k) => ({ v: k, ad: PARA_BIRIMLERI[k].ad, simge: PARA_BIRIMLERI[k].simge }))} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="s-bedel">{bedelTuru === "sozlesme" ? `Sözleşme bedeli (${para.simge}, KDV hariç)` : `Keşif tutarı (${para.simge})`}<Zorunlu /></Label>
              <Input id="s-bedel" required inputMode="numeric" value={bedel} onChange={(e) => setBedel(binlik(e.target.value))} placeholder="Örn: 85.000.000" className="tabular" />
            </div>
            {yabanci && (
              <div className="space-y-2">
                <Label htmlFor="s-kur">{para.ad} kuru (1 {para.simge} kaç ₺)<Zorunlu /></Label>
                <Input id="s-kur" required inputMode="decimal" value={kur} onChange={(e) => setKur(ondalik(e.target.value))} placeholder={KUR_ORNEGI[paraBirimi]} className="tabular" />
                <p className="text-xs text-accent-foreground">
                  Harcamalar TL tutulduğu için ilerleme bu kurla hesaplanır.
                  {bedelSayi > 0 && kurSayi > 0 && <> <span className="font-semibold tabular">{fmtMilyon(bedelSayi, paraBirimi)} ≈ {fmtMilyon(bedelTLSayi)}</span></>}
                </p>
              </div>
            )}
            {bedelTuru === "kesif" && (
              <div className="rounded-lg border border-dashed border-turuncu-cizgi bg-card p-3">
                <p className="text-sm">Keşif yapmadınız mı? Proje dosyasını yükleyin, AI birkaç dakikada metraj ve keşif çıkarsın.</p>
                <Button type="button" variant="koyu" className="mt-2 w-full" onClick={() => { onKapat(); try { window.sessionStorage.setItem("sr-metraj-sekme", "ai"); } catch { /* yoksay */ } git("metraj"); }}><Sparkles />AI ile metraj / keşif hesapla</Button>
              </div>
            )}
          </fieldset>

          <fieldset className="space-y-3 rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-4">
            <legend className="px-1 text-sm font-semibold text-accent-foreground">2. Harcanan tutar</legend>
            <Secim deger={harcamaKaynagi} setDeger={setHarcamaKaynagi} secenekler={[{ v: "elle", ad: "Elle gireceğim" }, { v: "is-programi", ad: "İş programından" }]} />
            {harcamaKaynagi === "elle" ? (
              <div className="space-y-2">
                <Label htmlFor="s-harc">Bugüne kadar harcanan (₺)</Label>
                <Input id="s-harc" inputMode="numeric" value={harcanan} onChange={(e) => setHarcanan(binlik(e.target.value))} placeholder="Yeni başladıysa boş bırakın" className="tabular" />
              </div>
            ) : (
              <p className="flex gap-2 text-sm text-accent-foreground"><Info className="mt-0.5 size-4 shrink-0" />Kaydettikten sonra İş Programı ekranından Excel veya Primavera dosyasını yükleyin. Harcama, programdaki işlerin gün gün tamamlanan kısmından hesaplanır.</p>
            )}
          </fieldset>
        </div>

        <div className="sticky bottom-0 space-y-3 border-t border-yuzey-border bg-card px-5 py-4">
          <div className="flex items-baseline justify-between gap-3 rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground">
            <span>{d ? "İlerleme" : "Başlangıç ilerlemesi"}</span>
            <span className="font-display text-xl font-bold text-primary tabular">
              {bedelTLSayi ? `%${Math.min(100, Math.round((harcananSayi / bedelTLSayi) * 100))}` : "—"}
              {harcananSayi > 0 && <span className="ml-2 text-sm font-semibold text-accent-foreground">({fmtTL(harcananSayi)})</span>}
            </span>
          </div>
          {!tamam && eksikler.length > 0 && (
            <p className="text-sm text-muted-foreground">Doldurulması gereken: {eksikler.join(", ")}</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Vazgeç</Button>
            <Button type="button" size="xl" disabled={!tamam} onClick={kaydet}><Check />{d ? "Kaydet" : "Şantiyeyi ekle"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Zorunlu alan işareti */
function Zorunlu() {
  return <span aria-hidden className="ml-0.5 text-destructive">*</span>;
}
