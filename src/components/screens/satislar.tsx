"use client";
import * as React from "react";
import { CheckCircle2, Home, Plus } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CsvButonu } from "@/components/csv-butonu";
import { csvTL } from "@/lib/csv";
import { useDepo } from "@/lib/depo";
import { gunFarki } from "@/lib/ornek-veri";
import {
  ODEME_ARACI_ADI, TALEP_DURUM_ADI, daireAdi, kalanAlacak, muteahhitDaireleri, satisDeposu, secimDeposu, tahsilEdilen, taksitPlaniUret, talepDeposu,
  type DegisiklikTalebi, type OdemeAraci, type Satis, type TalepDurumu,
} from "@/lib/satis";
import { AppLink, useBugun } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { Kutu, TutarGirdisi, kisaTL, kisaTarih, tlMetni } from "./ortak-finans";

const SANTIYE = "s1"; // Satış modülü daire planı olan şantiyede çalışır (örnek: Kartal B Blok)

export function SatislarEkrani() {
  const satislar = useDepo(satisDeposu);
  const secimler = useDepo(secimDeposu);
  const talepler = useDepo(talepDeposu);
  const bugun = useBugun();
  const [secili, setSecili] = React.useState<Satis | null>(null);
  const [yeniDaire, setYeniDaire] = React.useState<number | null>(null);

  const aktif = satislar.filter((s) => s.durum !== "iptal" && s.santiyeId === SANTIYE);
  const daireler = muteahhitDaireleri(SANTIYE);
  const satisBul = (no: number) => aktif.find((s) => s.daireNo === no);
  const toplamBedel = aktif.filter((s) => s.durum === "satildi").reduce((a, s) => a + s.bedelKurus, 0);
  const tahsil = aktif.reduce((a, s) => a + tahsilEdilen(s), 0);
  const geciken = aktif.flatMap((s) => s.taksitler.filter((t) => !t.odendi && t.tarih < bugun).map((t) => ({ s, t })));

  return (
    <>
      <EkranBasligi
        baslik="Daire satışı ve alıcılar"
        aciklama="Satışlar, ödeme planları, alıcı seçimleri ve değişiklik talepleri. Taksitler nakit akışına giriş olarak düşer."
        sag={
          <CsvButonu
            dosyaAdi={`satislar-${bugun}`}
            basliklar={["Daire", "Alıcı", "Telefon", "Satış tarihi", "Durum", "Bedel (TL)", "Tahsil edilen (TL)", "Kalan (TL)", "Taksit tarihi", "Taksit (TL)", "Ödeme aracı", "Ödendi"]}
            satirlar={() => aktif.flatMap((s) => s.taksitler.map((t) => [daireAdi(s.santiyeId, s.daireNo), s.alici, s.telefon ?? "", s.tarih, s.durum === "opsiyon" ? "Opsiyon" : "Satıldı", csvTL(s.bedelKurus), csvTL(tahsilEdilen(s)), csvTL(kalanAlacak(s)), t.tarih, csvTL(t.tutarKurus), ODEME_ARACI_ADI[t.arac], t.odendi ?? ""]))}
          />
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kutu etiket="Satılan daire" deger={`${aktif.filter((s) => s.durum === "satildi").length} / ${daireler.length}`} alt={`${aktif.filter((s) => s.durum === "opsiyon").length} opsiyonlu`} />
        <Kutu etiket="Satış toplamı" deger={kisaTL(toplamBedel)} />
        <Kutu etiket="Tahsil edilen" deger={kisaTL(tahsil)} vurgu="iyi" alt={`Kalan ${kisaTL(aktif.reduce((a, s) => a + kalanAlacak(s), 0))}`} />
        <Kutu etiket="Geciken taksit" deger={kisaTL(geciken.reduce((a, x) => a + x.t.tutarKurus, 0))} vurgu={geciken.length ? "kotu" : undefined} alt={`${geciken.length} taksit`} />
      </div>

      <Tabs defaultValue="daireler" className="mt-4">
        <TabsList>
          <TabsTrigger value="daireler">Daireler</TabsTrigger>
          <TabsTrigger value="tahsilat">Tahsilat takvimi</TabsTrigger>
          <TabsTrigger value="secimler">Seçimler</TabsTrigger>
          <TabsTrigger value="talepler">Değişiklik talepleri</TabsTrigger>
        </TabsList>

        <TabsContent value="daireler">
          <Card>
            <CardHeader><CardTitle>Kartal Konut Projesi B Blok</CardTitle><CardDescription>Arsa sahibine düşen daireler listede yok. Boş daireye dokunup satış girin.</CardDescription></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {daireler.map((no) => {
                  const s = satisBul(no);
                  const oran = s ? Math.round((tahsilEdilen(s) / s.bedelKurus) * 100) : 0;
                  return (
                    <button key={no} onClick={() => (s ? setSecili(s) : setYeniDaire(no))}
                      className={cn("rounded-xl border p-3 text-left hover:border-primary", s?.durum === "satildi" && "bg-success-surface border-success/20", s?.durum === "opsiyon" && "bg-warning-surface border-warning/20")}>
                      <div className="flex items-center justify-between"><span className="font-semibold">D{no}</span>{s && <Badge variant={s.durum === "satildi" ? "success" : "warning"}>{s.durum === "satildi" ? "Satıldı" : "Opsiyon"}</Badge>}</div>
                      <div className="mt-1 truncate text-xs text-muted-foreground">{s ? s.alici : daireAdi(SANTIYE, no).split(" · ").slice(1).join(" · ")}</div>
                      {s && <Progress value={oran} className="mt-2 h-1.5" barClassName="bg-success" />}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tahsilat">
          <Card>
            <CardHeader><CardTitle>Bekleyen taksitler</CardTitle><CardDescription>Ödenince “Tahsil edildi” deyin; nakit akışında gerçekleşen olur.</CardDescription></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {aktif.flatMap((s) => s.taksitler.filter((t) => !t.odendi).map((t) => ({ s, t }))).sort((a, b) => a.t.tarih.localeCompare(b.t.tarih)).map(({ s, t }) => {
                  const gecikti = t.tarih < bugun;
                  return (
                    <li key={s.id + t.id} className="flex items-center gap-3 py-3">
                      <div className={cn("w-16 shrink-0 text-sm font-semibold", gecikti && "text-destructive")}>{kisaTarih(t.tarih)}</div>
                      <div className="min-w-0 flex-1"><div className="truncate font-medium">{s.alici} · D{s.daireNo}</div><div className="text-xs text-muted-foreground">{ODEME_ARACI_ADI[t.arac]}{t.not ? ` · ${t.not}` : ""}{gecikti ? ` · ${gunFarki(t.tarih, bugun)} gün gecikti` : ""}</div></div>
                      <div className="font-semibold tabular whitespace-nowrap">{tlMetni(t.tutarKurus)}</div>
                      <Button size="sm" variant="outline" onClick={() => taksitOde(s.id, t.id, bugun)}><CheckCircle2 />Tahsil edildi</Button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">Çekle alınan taksitlerde çeki <AppLink to="cekler" className="font-semibold text-primary">Çek ve Senetler</AppLink>e de girin ve taksidi tahsil edildi sayın; böylece çift sayılmaz.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="secimler">
          <Card>
            <CardHeader><CardTitle>Alıcı seçimleri</CardTitle><CardDescription>Seramik, kapı, mutfak gibi alıcının seçeceği kalemler. Son tarihi geçenler satın almayı geciktirir.</CardDescription></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {secimler.map((sc) => {
                  const s = satislar.find((x) => x.id === sc.satisId);
                  const kalan = gunFarki(bugun, sc.sonTarih);
                  return (
                    <li key={sc.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_260px] sm:items-center">
                      <div>
                        <div className="font-medium">{sc.kalem}</div>
                        <div className="text-xs text-muted-foreground">{s?.alici} · D{s?.daireNo} · son tarih {kisaTarih(sc.sonTarih)}{sc.durum === "bekliyor" && (kalan < 0 ? ` · ${-kalan} gün geçti` : ` · ${kalan} gün kaldı`)}</div>
                      </div>
                      <NativeSelect value={sc.secilen ?? ""} aria-label={`${sc.kalem} seçimi`} onChange={(e) => secimDeposu.ayarla((l) => l.map((x) => (x.id === sc.id ? { ...x, secilen: e.target.value || undefined, durum: e.target.value ? "secildi" : "bekliyor" } : x)))}>
                        <option value="">Seçilmedi</option>
                        {sc.secenekler.map((o) => <option key={o} value={o}>{o}</option>)}
                      </NativeSelect>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="talepler"><Talepler talepler={talepler} satislar={aktif} bugun={bugun} /></TabsContent>
      </Tabs>

      {secili && <SatisDetay satis={satislar.find((s) => s.id === secili.id) ?? secili} kapat={() => setSecili(null)} />}
      {yeniDaire !== null && <YeniSatis daireNo={yeniDaire} kapat={() => setYeniDaire(null)} bugun={bugun} />}
    </>
  );
}

function taksitOde(satisId: string, taksitId: string, bugun: string) {
  satisDeposu.ayarla((l) => l.map((s) => (s.id === satisId ? { ...s, taksitler: s.taksitler.map((t) => (t.id === taksitId ? { ...t, odendi: bugun } : t)) } : s)));
}

function SatisDetay({ satis, kapat }: { satis: Satis; kapat: () => void }) {
  const bugun = useBugun();
  return (
    <Dialog open onOpenChange={(a) => !a && kapat()}>
      <DialogContent>
        <DialogTitle>{satis.alici}</DialogTitle>
        <DialogDescription>{daireAdi(satis.santiyeId, satis.daireNo)} · {satis.telefon} · satış {kisaTarih(satis.tarih)}</DialogDescription>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Kutu etiket="Bedel" deger={kisaTL(satis.bedelKurus)} />
          <Kutu etiket="Tahsil" deger={kisaTL(tahsilEdilen(satis))} vurgu="iyi" />
          <Kutu etiket="Kalan" deger={kisaTL(kalanAlacak(satis))} />
        </div>
        {satis.not && <p className="mt-3 rounded-lg bg-warning/10 p-3 text-sm">{satis.not}</p>}
        <h3 className="mt-4 mb-1 font-semibold">Ödeme planı</h3>
        <ul className="divide-y text-sm">
          {satis.taksitler.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5">
              <span className="w-20 shrink-0 font-medium">{kisaTarih(t.tarih)}</span>
              <span className="flex-1 text-muted-foreground">{ODEME_ARACI_ADI[t.arac]}{t.not ? ` · ${t.not}` : ""}</span>
              <span className="font-semibold tabular">{tlMetni(t.tutarKurus)}</span>
              {t.odendi ? <Badge variant="success">Tahsil edildi</Badge> : <Button size="sm" variant="outline" onClick={() => taksitOde(satis.id, t.id, bugun)}>Tahsil edildi</Button>}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          {satis.durum === "opsiyon" && <Button onClick={() => satisDeposu.ayarla((l) => l.map((s) => (s.id === satis.id ? { ...s, durum: "satildi" } : s)))}>Satışa çevir</Button>}
          <Button variant="ghost" className="text-destructive" onClick={() => { satisDeposu.ayarla((l) => l.map((s) => (s.id === satis.id ? { ...s, durum: "iptal" } : s))); kapat(); }}>Satışı iptal et</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function YeniSatis({ daireNo, kapat, bugun }: { daireNo: number; kapat: () => void; bugun: string }) {
  const [alici, setAlici] = React.useState("");
  const [telefon, setTelefon] = React.useState("");
  const [bedel, setBedel] = React.useState(0);
  const [pesinat, setPesinat] = React.useState(0);
  const [ay, setAy] = React.useState(12);
  const [arac, setArac] = React.useState<OdemeAraci>("cek");
  const [opsiyon, setOpsiyon] = React.useState(false);
  const plan = bedel ? taksitPlaniUret(bedel, pesinat, ay, bugun, arac) : [];
  const kaydet = () => {
    if (!alici || !bedel) return;
    satisDeposu.ayarla((l) => [...l, { id: "st" + Date.now(), santiyeId: SANTIYE, daireNo, alici, telefon, tarih: bugun, bedelKurus: bedel, taksitler: plan, durum: opsiyon ? "opsiyon" : "satildi" }]);
    kapat();
  };
  return (
    <Dialog open onOpenChange={(a) => !a && kapat()}>
      <DialogContent>
        <DialogTitle><Home className="mr-2 inline size-5 text-primary" />{daireAdi(SANTIYE, daireNo)}</DialogTitle>
        <DialogDescription>Satış ve ödeme planı. Taksitleri sonra tek tek değiştirebilirsiniz.</DialogDescription>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="ys-a">Alıcı</Label><Input id="ys-a" value={alici} onChange={(e) => setAlici(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="ys-t">Telefon</Label><Input id="ys-t" inputMode="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="ys-b">Satış bedeli</Label><TutarGirdisi id="ys-b" kurus={bedel} onChange={setBedel} /></div>
          <div className="space-y-2"><Label htmlFor="ys-p">Peşinat</Label><TutarGirdisi id="ys-p" kurus={pesinat} onChange={setPesinat} /></div>
          <div className="space-y-2"><Label htmlFor="ys-ay">Kalanı kaç ayda?</Label>
            <NativeSelect id="ys-ay" value={ay} onChange={(e) => setAy(Number(e.target.value))}>{[0, 3, 6, 12, 18, 24, 36].map((n) => <option key={n} value={n}>{n ? `${n} ay` : "Peşin"}</option>)}</NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="ys-ar">Taksitler nasıl?</Label>
            <NativeSelect id="ys-ar" value={arac} onChange={(e) => setArac(e.target.value as OdemeAraci)}>{(Object.keys(ODEME_ARACI_ADI) as OdemeAraci[]).map((a) => <option key={a} value={a}>{ODEME_ARACI_ADI[a]}</option>)}</NativeSelect>
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="size-5" checked={opsiyon} onChange={(e) => setOpsiyon(e.target.checked)} />Henüz opsiyon (kesin satış değil)</label>
        </div>
        {plan.length > 0 && <p className="mt-3 text-sm text-muted-foreground">{plan.length} ödeme: {plan.slice(0, 3).map((t) => `${kisaTarih(t.tarih)} ${kisaTL(t.tutarKurus)}`).join(", ")}{plan.length > 3 ? " …" : ""}</p>}
        <Button size="lg" className="mt-4 w-full" onClick={kaydet} disabled={!alici || !bedel}><Plus />Satışı kaydet</Button>
      </DialogContent>
    </Dialog>
  );
}

function Talepler({ talepler, satislar, bugun }: { talepler: DegisiklikTalebi[]; satislar: Satis[]; bugun: string }) {
  const [satisId, setSatisId] = React.useState(satislar[0]?.id ?? "");
  const [aciklama, setAciklama] = React.useState("");
  const guncelle = (id: string, d: Partial<DegisiklikTalebi>) => talepDeposu.ayarla((l) => l.map((t) => (t.id === id ? { ...t, ...d } : t)));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
      <Card>
        <CardHeader><CardTitle>Talepler</CardTitle><CardDescription>Alıcının istediği değişikliğe fiyat verin, onay alın. Onaylanan bedel nakit akışına tahsilat olarak düşer.</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y">
            {talepler.map((t) => {
              const s = satislar.find((x) => x.id === t.satisId);
              const kar = t.bedelKurus && t.maliyetKurus ? t.bedelKurus - t.maliyetKurus : undefined;
              return (
                <li key={t.id} className="space-y-2 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div><div className="font-medium">{t.aciklama}</div><div className="text-xs text-muted-foreground">{s?.alici} · D{s?.daireNo} · {kisaTarih(t.tarih)}</div></div>
                    <Badge variant={t.durum === "onaylandi" ? "success" : t.durum === "reddedildi" ? "danger" : "warning"}>{TALEP_DURUM_ADI[t.durum]}</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <TutarGirdisi aria-label="Alıcıya fiyat" placeholder="Fiyat" kurus={t.bedelKurus} onChange={(k) => guncelle(t.id, { bedelKurus: k, durum: t.durum === "fiyat-bekliyor" && k ? "onay-bekliyor" : t.durum })} />
                    <TutarGirdisi aria-label="Bize maliyeti" placeholder="Maliyet" kurus={t.maliyetKurus} onChange={(k) => guncelle(t.id, { maliyetKurus: k })} />
                    <NativeSelect aria-label="Durum" value={t.durum} onChange={(e) => guncelle(t.id, { durum: e.target.value as TalepDurumu })}>
                      {(Object.keys(TALEP_DURUM_ADI) as TalepDurumu[]).map((d) => <option key={d} value={d}>{TALEP_DURUM_ADI[d]}</option>)}
                    </NativeSelect>
                    <div className="flex items-center justify-end text-sm">{kar !== undefined && <span className={cn("font-semibold", kar >= 0 ? "text-success" : "text-destructive")}>Kâr {kisaTL(kar)}</span>}</div>
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Yeni talep</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2"><Label htmlFor="dt-s">Alıcı</Label>
            <NativeSelect id="dt-s" value={satisId} onChange={(e) => setSatisId(e.target.value)}>{satislar.map((s) => <option key={s.id} value={s.id}>{s.alici} · D{s.daireNo}</option>)}</NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="dt-a">Ne istiyor?</Label><Input id="dt-a" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Ör. Balkona ek priz" /></div>
          <Button className="w-full" disabled={!aciklama || !satisId} onClick={() => { talepDeposu.ayarla((l) => [{ id: "dt" + Date.now(), satisId, tarih: bugun, aciklama, durum: "fiyat-bekliyor" }, ...l]); setAciklama(""); }}><Plus />Talebi ekle</Button>
        </CardContent>
      </Card>
    </div>
  );
}
