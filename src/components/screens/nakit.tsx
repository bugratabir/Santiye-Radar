"use client";
import * as React from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CsvButonu } from "@/components/csv-butonu";
import { csvTL } from "@/lib/csv";
import { useDepo } from "@/lib/depo";
import { ayAdi, ayAnahtari } from "@/lib/is-programi";
import {
  DURUM_ADI_NAKIT, GRUP_ADI, KAYNAK_ADI, acilisBakiyesiAyarla, aylikOzet, duzelt, duzeltmeyiGeriAl, elleKalemEkle, elleKalemSil, kuralDegistir, nakitDeposu, useNakitKalemleri,
  type NakitDurum, type NakitGrup, type NakitKalemi, type NakitYon,
} from "@/lib/nakit";
import { cn } from "@/lib/utils";
import { AppLink } from "@/lib/uygulama";
import { Kutu, SantiyeSecici, TutarGirdisi, kisaTL, kisaTarih, tlMetni, useSantiyeAdi } from "./ortak-finans";

const DURUM_ROZET: Record<NakitDurum, "secondary" | "warning" | "success"> = { tahmin: "secondary", kesin: "warning", gerceklesti: "success" };

export function NakitEkrani() {
  const { kalemler, veri, bugun } = useNakitKalemleri();
  const santiyeAdi = useSantiyeAdi();
  const [santiyeId, setSantiyeId] = React.useState("");
  const ozet = aylikOzet(kalemler, bugun, santiyeId ? 0 : veri.acilisBakiyeKurus, 6, santiyeId || undefined);
  const [secAy, setSecAy] = React.useState<string | null>(null);
  const ay = secAy ?? ozet[0]?.ay;
  const [duzenlenen, setDuzenlenen] = React.useState<NakitKalemi | null>(null);
  const [yeniAcik, setYeniAcik] = React.useState(false);

  const gorunen = kalemler.filter((k) => !santiyeId || k.santiyeId === santiyeId);
  const buAy = ozet[0];
  const gelecekAy = ozet[1];
  const enDusuk = ozet.reduce((a, o) => (o.bakiye < a.bakiye ? o : a), ozet[0]);
  const ayKalemleri = gorunen.filter((k) => {
    const gerceklesti = k.durum === "gerceklesti";
    const t = gerceklesti ? k.gerceklesenTarih ?? k.tarih : k.tarih;
    const kAy = !gerceklesti && t < bugun ? ayAnahtari(bugun) : ayAnahtari(t);
    return kAy === ay;
  });

  const ayCikis = (o: (typeof ozet)[number]) => o.cikis.tahmin + o.cikis.kesin + o.cikis.gerceklesti;
  const ayGiris = (o: (typeof ozet)[number]) => o.giris.tahmin + o.giris.kesin + o.giris.gerceklesti;

  return (
    <>
      <EkranBasligi
        baslik="Nakit akışı"
        aciklama="Kasadan ne zaman ne çıkacak, ne girecek: iş programı, hakediş, sipariş, çek ve satışlardan otomatik"
        sag={
          <div className="flex flex-wrap gap-2">
            <CsvButonu
              dosyaAdi={`nakit-akisi-${bugun}`}
              basliklar={["Tarih", "Şantiye", "Açıklama", "Yön", "Grup", "Kaynak", "Durum", "Tahmini tutar (TL)", "Tutar (TL)", "Gerçekleşen (TL)", "Gerçekleşme tarihi", "Ödeme aracı", "Elle değişti", "Not"]}
              satirlar={() => gorunen.map((k) => [k.tarih, santiyeAdi(k.santiyeId), k.ad, k.yon === "giris" ? "Giriş" : "Çıkış", GRUP_ADI[k.grup], KAYNAK_ADI[k.kaynak], DURUM_ADI_NAKIT[k.durum], csvTL(k.ilkTutarKurus), csvTL(k.tutarKurus), k.gerceklesenKurus !== undefined ? csvTL(k.gerceklesenKurus) : "", k.gerceklesenTarih ?? "", k.arac ?? "", !!k.elle, k.not ?? ""])}
            />
            <Button onClick={() => setYeniAcik(true)}><Plus />Kalem ekle</Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px] sm:items-end">
        <div className="space-y-2"><Label htmlFor="nk-s">Şantiye</Label><SantiyeSecici id="nk-s" deger={santiyeId} onChange={setSantiyeId} /></div>
        {!santiyeId && (
          <div className="space-y-2">
            <Label htmlFor="nk-b">Bugünkü kasa + banka</Label>
            <TutarGirdisi id="nk-b" kurus={veri.acilisBakiyeKurus} onChange={acilisBakiyesiAyarla} />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kutu etiket={`${ayAdi(buAy.ay)} net`} deger={kisaTL(buAy.net)} vurgu={buAy.net < 0 ? "kotu" : "iyi"} alt={`Giriş ${kisaTL(ayGiris(buAy))} · Çıkış ${kisaTL(ayCikis(buAy))}`} />
        <Kutu etiket={`${ayAdi(gelecekAy.ay)} net`} deger={kisaTL(gelecekAy.net)} vurgu={gelecekAy.net < 0 ? "kotu" : "iyi"} alt={`Çıkışın ${kisaTL(gelecekAy.cikis.kesin)} kısmı kesin`} />
        <Kutu etiket="Gecikmiş ödeme / tahsilat" deger={kisaTL(buAy.gecikmis)} vurgu={buAy.gecikmis ? "uyari" : undefined} alt="Tarihi geçmiş, gerçekleşmedi olarak duruyor" />
        {santiyeId
          ? <Kutu etiket="6 ay toplam net" deger={kisaTL(ozet.reduce((a, o) => a + o.net, 0))} alt="Bu şantiyenin giriş − çıkış farkı" />
          : <Kutu etiket="En düşük ay sonu bakiyesi" deger={kisaTL(enDusuk.bakiye)} vurgu={enDusuk.bakiye < 0 ? "kotu" : undefined} alt={ayAdi(enDusuk.ay)} />}
      </div>
      {!santiyeId && enDusuk.bakiye < 0 && (
        <p className="mt-3 flex gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          {ayAdi(enDusuk.ay)} sonunda kasa {kisaTL(-enDusuk.bakiye)} eksiye düşüyor. Tahsilatları öne çekmek, çek vadelerini uzatmak ya da kredi limiti ayarlamak gerekebilir.
        </p>
      )}

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Ay ay nakit tablosu</CardTitle>
          <CardDescription>Bir aya dokunun, altında o ayın kalemleri açılsın. Kesin: sipariş, çek, onaylı hakediş. Tahmin: plan ve iş programı.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2 pr-2 font-semibold">Ay</th>
                <th className="py-2 pr-2 text-right font-semibold">Giriş (kesin)</th>
                <th className="py-2 pr-2 text-right font-semibold">Giriş (tahmin)</th>
                <th className="py-2 pr-2 text-right font-semibold">Çıkış (kesin)</th>
                <th className="py-2 pr-2 text-right font-semibold">Çıkış (tahmin)</th>
                <th className="py-2 pr-2 text-right font-semibold">Net</th>
                {!santiyeId && <th className="py-2 text-right font-semibold">Ay sonu bakiye</th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {ozet.map((o) => (
                <tr key={o.ay} onClick={() => setSecAy(o.ay)} className={cn("cursor-pointer hover:bg-muted/60", o.ay === ay && "bg-turuncu-yuzey font-semibold")}>
                  <td className="py-2.5 pr-2">{ayAdi(o.ay)}</td>
                  <td className="py-2.5 pr-2 text-right tabular">{kisaTL(o.giris.kesin + o.giris.gerceklesti)}</td>
                  <td className="py-2.5 pr-2 text-right tabular text-muted-foreground">{kisaTL(o.giris.tahmin)}</td>
                  <td className="py-2.5 pr-2 text-right tabular">{kisaTL(o.cikis.kesin + o.cikis.gerceklesti)}</td>
                  <td className="py-2.5 pr-2 text-right tabular text-muted-foreground">{kisaTL(o.cikis.tahmin)}</td>
                  <td className={cn("py-2.5 pr-2 text-right tabular", o.net < 0 ? "text-destructive" : "text-success")}>{kisaTL(o.net)}</td>
                  {!santiyeId && <td className={cn("py-2.5 text-right tabular", o.bakiye < 0 && "text-destructive")}>{kisaTL(o.bakiye)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Tabs defaultValue="kalemler" className="mt-4">
        <TabsList>
          <TabsTrigger value="kalemler">{ayAdi(ay)} kalemleri</TabsTrigger>
          <TabsTrigger value="kiyas">Tahmin ve gerçekleşen</TabsTrigger>
          <TabsTrigger value="kurallar">Ödeme vadeleri</TabsTrigger>
        </TabsList>
        <TabsContent value="kalemler">
          <KalemListesi kalemler={ayKalemleri} bugun={bugun} onDuzenle={setDuzenlenen} santiyeAdi={santiyeAdi} />
        </TabsContent>
        <TabsContent value="kiyas"><Kiyas kalemler={gorunen} santiyeAdi={santiyeAdi} /></TabsContent>
        <TabsContent value="kurallar"><Kurallar /></TabsContent>
      </Tabs>

      {duzenlenen && <DuzenlePenceresi kalem={kalemler.find((k) => k.id === duzenlenen.id) ?? duzenlenen} kapat={() => setDuzenlenen(null)} />}
      <YeniKalemPenceresi acik={yeniAcik} kapat={() => setYeniAcik(false)} bugun={bugun} varsayilanSantiye={santiyeId} />
    </>
  );
}

function KalemListesi({ kalemler, bugun, onDuzenle, santiyeAdi }: { kalemler: NakitKalemi[]; bugun: string; onDuzenle: (k: NakitKalemi) => void; santiyeAdi: (id?: string) => string }) {
  const [yon, setYon] = React.useState<"" | NakitYon>("");
  const l = kalemler.filter((k) => !yon || k.yon === yon);
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex gap-1 rounded-xl bg-secondary p-1 sm:w-fit" role="radiogroup" aria-label="Yön">
          {([["", "Hepsi"], ["cikis", "Çıkışlar"], ["giris", "Girişler"]] as const).map(([v, ad]) => (
            <button key={v} role="radio" aria-checked={yon === v} onClick={() => setYon(v)} className={cn("h-10 flex-1 rounded-lg px-3 text-sm font-semibold text-muted-foreground sm:flex-none", yon === v && "bg-accent text-accent-foreground")}>{ad}</button>
          ))}
        </div>
        {!l.length && <p className="py-6 text-center text-sm text-muted-foreground">Bu ay için kalem yok.</p>}
        <ul className="divide-y">
          {l.map((k) => {
            const gecikmis = k.durum !== "gerceklesti" && k.tarih < bugun;
            const tutar = k.durum === "gerceklesti" ? k.gerceklesenKurus ?? k.tutarKurus : k.tutarKurus;
            return (
              <li key={k.id}>
                <button onClick={() => onDuzenle(k)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-muted/50">
                  <div className="w-16 shrink-0 text-sm font-semibold">{kisaTarih(k.durum === "gerceklesti" ? k.gerceklesenTarih ?? k.tarih : k.tarih)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{k.ad}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{santiyeAdi(k.santiyeId)}</span>·<span>{KAYNAK_ADI[k.kaynak]}</span>
                      {k.vadeGun !== undefined && k.isTarihi && <span>· iş {kisaTarih(k.isTarihi)}, vade {k.vadeGun} gün</span>}
                      {k.arac && <span>· {k.arac}</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={cn("font-semibold tabular whitespace-nowrap", k.yon === "giris" ? "text-success" : "")}>{k.yon === "giris" ? "+" : "−"}{tlMetni(tutar)}</div>
                    <div className="mt-0.5 flex justify-end gap-1">
                      {gecikmis && <Badge variant="danger">Gecikti</Badge>}
                      {k.elle && <Badge variant="outline">Elle</Badge>}
                      <Badge variant={DURUM_ROZET[k.durum]}>{DURUM_ADI_NAKIT[k.durum]}</Badge>
                    </div>
                  </div>
                  <Pencil className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

function DuzenlePenceresi({ kalem, kapat }: { kalem: NakitKalemi; kapat: () => void }) {
  const [tarih, setTarih] = React.useState(kalem.tarih);
  const [tutar, setTutar] = React.useState(kalem.tutarKurus);
  const [durum, setDurum] = React.useState<NakitDurum>(kalem.durum);
  const [gercek, setGercek] = React.useState(kalem.gerceklesenKurus ?? kalem.tutarKurus);
  const [gercekTarih, setGercekTarih] = React.useState(kalem.gerceklesenTarih ?? kalem.tarih);
  const [not, setNot] = React.useState(kalem.not ?? "");
  const kaydet = () => {
    duzelt(kalem.id, { tarih, tutarKurus: tutar, durum, not: not || undefined, ...(durum === "gerceklesti" ? { gerceklesenKurus: gercek, gerceklesenTarih: gercekTarih } : { gerceklesenKurus: undefined, gerceklesenTarih: undefined }) });
    kapat();
  };
  const elleMi = kalem.kaynak === "elle";
  return (
    <Dialog open onOpenChange={(a) => !a && kapat()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{kalem.ad}</DialogTitle>
        <DialogDescription>
          {KAYNAK_ADI[kalem.kaynak]} · {GRUP_ADI[kalem.grup]}. Motorun hesapladığı tutar {tlMetni(kalem.ilkTutarKurus)}; değiştirseniz de tahmin olarak saklanır.
        </DialogDescription>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="dz-t">{kalem.yon === "giris" ? "Tahsil tarihi" : "Ödeme tarihi"}</Label><Input id="dz-t" type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="dz-tu">Tutar</Label><TutarGirdisi id="dz-tu" kurus={tutar} onChange={setTutar} /></div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Durum</Label>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1">
              {(["tahmin", "kesin", "gerceklesti"] as NakitDurum[]).map((d) => (
                <button key={d} onClick={() => setDurum(d)} aria-pressed={durum === d} className={cn("h-11 rounded-lg text-sm font-semibold text-muted-foreground", durum === d && "bg-accent text-accent-foreground")}>{DURUM_ADI_NAKIT[d]}</button>
              ))}
            </div>
          </div>
          {durum === "gerceklesti" && (
            <>
              <div className="space-y-2"><Label htmlFor="dz-gt">Gerçekleşme tarihi</Label><Input id="dz-gt" type="date" value={gercekTarih} onChange={(e) => setGercekTarih(e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="dz-g">Gerçekleşen tutar</Label><TutarGirdisi id="dz-g" kurus={gercek} onChange={setGercek} /></div>
              {gercek !== kalem.ilkTutarKurus && (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  Tahminden fark: <b className={gercek > kalem.ilkTutarKurus === (kalem.yon === "cikis") ? "text-destructive" : "text-success"}>{gercek > kalem.ilkTutarKurus ? "+" : "−"}{tlMetni(Math.abs(gercek - kalem.ilkTutarKurus))}</b>
                </p>
              )}
            </>
          )}
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="dz-n">Not</Label><Input id="dz-n" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Ör. bayi 15 gün erteledi" /></div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="lg" onClick={kaydet}><CheckCircle2 />Kaydet</Button>
          {kalem.elle && !elleMi && <Button size="lg" variant="outline" onClick={() => { duzeltmeyiGeriAl(kalem.id); kapat(); }}><RotateCcw />Otomatik değere dön</Button>}
          {elleMi
            ? <Button size="lg" variant="ghost" className="text-destructive" onClick={() => { elleKalemSil(kalem.id); kapat(); }}><Trash2 />Sil</Button>
            : <Button size="lg" variant="ghost" className="text-destructive" onClick={() => { duzelt(kalem.id, { gizli: true }); kapat(); }}><Trash2 />Tahminden çıkar</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function YeniKalemPenceresi({ acik, kapat, bugun, varsayilanSantiye }: { acik: boolean; kapat: () => void; bugun: string; varsayilanSantiye: string }) {
  const [yon, setYon] = React.useState<NakitYon>("cikis");
  const [ad, setAd] = React.useState("");
  const [santiyeId, setSantiyeId] = React.useState(varsayilanSantiye);
  const [grup, setGrup] = React.useState<NakitGrup>("genel");
  const [tarih, setTarih] = React.useState(bugun);
  const [tutar, setTutar] = React.useState(0);
  const [durum, setDurum] = React.useState<NakitDurum>("tahmin");
  const [tekrar, setTekrar] = React.useState(1);
  React.useEffect(() => { if (acik) { setSantiyeId(varsayilanSantiye); setTarih(bugun); } }, [acik, varsayilanSantiye, bugun]);
  const ekle = () => {
    if (!ad || !tutar) return;
    for (let i = 0; i < tekrar; i++) {
      const [y, m, g] = tarih.split("-").map(Number);
      const d = new Date(y, m - 1 + i, g);
      const t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      elleKalemEkle({ id: `e${Date.now()}-${i}`, ad: tekrar > 1 ? `${ad} (${i + 1}/${tekrar})` : ad, santiyeId: santiyeId || undefined, yon, grup, kaynak: "elle", durum, tarih: t, tutarKurus: tutar, ilkTutarKurus: tutar });
    }
    setAd(""); setTutar(0); kapat();
  };
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && kapat()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Nakit kalemi ekle</DialogTitle>
        <DialogDescription>Kira, SGK, kredi taksidi, avans gibi diğer modüllerden gelmeyen ödeme ve tahsilatlar.</DialogDescription>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1 sm:col-span-2">
            {(["cikis", "giris"] as NakitYon[]).map((v) => (
              <button key={v} onClick={() => setYon(v)} aria-pressed={yon === v} className={cn("h-11 rounded-lg text-sm font-semibold text-muted-foreground", yon === v && "bg-accent text-accent-foreground")}>{v === "cikis" ? "Ödeme (çıkış)" : "Tahsilat (giriş)"}</button>
            ))}
          </div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="yk-a">Açıklama</Label><Input id="yk-a" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Ör. Vinç kirası" /></div>
          <div className="space-y-2"><Label htmlFor="yk-s">Şantiye</Label><SantiyeSecici id="yk-s" deger={santiyeId} onChange={setSantiyeId} /></div>
          <div className="space-y-2"><Label htmlFor="yk-g">Grup</Label>
            <NativeSelect id="yk-g" value={grup} onChange={(e) => setGrup(e.target.value as NakitGrup)}>
              {(Object.keys(GRUP_ADI) as NakitGrup[]).map((g) => <option key={g} value={g}>{GRUP_ADI[g]}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="yk-t">Tarih</Label><Input id="yk-t" type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="yk-tu">Tutar</Label><TutarGirdisi id="yk-tu" kurus={tutar} onChange={setTutar} /></div>
          <div className="space-y-2"><Label htmlFor="yk-d">Durum</Label>
            <NativeSelect id="yk-d" value={durum} onChange={(e) => setDurum(e.target.value as NakitDurum)}>
              {(["tahmin", "kesin", "gerceklesti"] as NakitDurum[]).map((d) => <option key={d} value={d}>{DURUM_ADI_NAKIT[d]}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="yk-r">Her ay tekrarla</Label>
            <NativeSelect id="yk-r" value={tekrar} onChange={(e) => setTekrar(Number(e.target.value))}>
              {[1, 3, 6, 12].map((n) => <option key={n} value={n}>{n === 1 ? "Tek sefer" : `${n} ay`}</option>)}
            </NativeSelect>
          </div>
        </div>
        <Button size="lg" className="mt-5 w-full" onClick={ekle} disabled={!ad || !tutar}><Plus />Ekle</Button>
      </DialogContent>
    </Dialog>
  );
}

function Kiyas({ kalemler, santiyeAdi }: { kalemler: NakitKalemi[]; santiyeAdi: (id?: string) => string }) {
  const gerceklesen = kalemler.filter((k) => k.durum === "gerceklesti" && k.gerceklesenKurus !== undefined && k.yon === "cikis");
  const gruplar = new Map<NakitGrup, { tahmin: number; gercek: number }>();
  gerceklesen.forEach((k) => { const g = gruplar.get(k.grup) ?? { tahmin: 0, gercek: 0 }; g.tahmin += k.ilkTutarKurus; g.gercek += k.gerceklesenKurus!; gruplar.set(k.grup, g); });
  const toplamT = gerceklesen.reduce((a, k) => a + k.ilkTutarKurus, 0);
  const toplamG = gerceklesen.reduce((a, k) => a + (k.gerceklesenKurus ?? 0), 0);
  const sapmalar = gerceklesen.filter((k) => k.gerceklesenKurus !== k.ilkTutarKurus).sort((a, b) => Math.abs(b.gerceklesenKurus! - b.ilkTutarKurus) - Math.abs(a.gerceklesenKurus! - a.ilkTutarKurus));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kutu etiket="Tahmin edilen (gerçekleşen kalemler)" deger={kisaTL(toplamT)} />
        <Kutu etiket="Gerçekte ödenen" deger={kisaTL(toplamG)} />
        <Kutu etiket="Fark" deger={`${toplamG >= toplamT ? "+" : "−"}${kisaTL(Math.abs(toplamG - toplamT))}`} vurgu={toplamG > toplamT ? "kotu" : "iyi"} alt={toplamT ? `%${Math.round(((toplamG - toplamT) / toplamT) * 1000) / 10} sapma` : undefined} />
      </div>
      <Card>
        <CardHeader><CardTitle>Grup bazında</CardTitle><CardDescription>Ödenen kalemlerde tahmin ile gerçek tutar. Bir kalem ödenince “Gerçekleşti” seçip gerçek tutarı girin.</CardDescription></CardHeader>
        <CardContent className="overflow-x-auto">
          {!gruplar.size ? <p className="text-sm text-muted-foreground">Henüz gerçekleşen ödeme yok.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-2">Grup</th><th className="py-2 text-right">Tahmin</th><th className="py-2 text-right">Gerçek</th><th className="py-2 text-right">Fark</th></tr></thead>
              <tbody className="divide-y">
                {[...gruplar.entries()].map(([g, v]) => (
                  <tr key={g}><td className="py-2">{GRUP_ADI[g]}</td><td className="py-2 text-right tabular">{kisaTL(v.tahmin)}</td><td className="py-2 text-right tabular">{kisaTL(v.gercek)}</td>
                    <td className={cn("py-2 text-right tabular", v.gercek > v.tahmin ? "text-destructive" : "text-success")}>{v.gercek >= v.tahmin ? "+" : "−"}{kisaTL(Math.abs(v.gercek - v.tahmin))}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      {sapmalar.length > 0 && (
        <Card>
          <CardHeader><CardTitle>En büyük sapmalar</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {sapmalar.slice(0, 8).map((k) => (
                <li key={k.id} className="flex justify-between gap-3 py-2.5">
                  <span className="min-w-0"><span className="block truncate font-medium">{k.ad}</span><span className="text-xs text-muted-foreground">{santiyeAdi(k.santiyeId)} · tahmin {tlMetni(k.ilkTutarKurus)}</span></span>
                  <span className={cn("font-semibold tabular whitespace-nowrap", k.gerceklesenKurus! > k.ilkTutarKurus ? "text-destructive" : "text-success")}>{k.gerceklesenKurus! > k.ilkTutarKurus ? "+" : "−"}{tlMetni(Math.abs(k.gerceklesenKurus! - k.ilkTutarKurus))}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Kurallar() {
  const veri = useDepo(nakitDeposu);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ödeme vadeleri</CardTitle>
        <CardDescription>Plan ve iş programındaki işler, yapıldığı günden bu kadar gün sonra kasadan çıkmış sayılır. Firmanızın anlaşmalarına göre değiştirin.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {veri.kurallar.map((k) => (
            <li key={k.grup} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_110px_160px] sm:items-center">
              <div><div className="font-medium">{GRUP_ADI[k.grup]}</div><div className="text-xs text-muted-foreground">{k.aciklama}</div></div>
              <div className="relative">
                <Input inputMode="numeric" aria-label={`${GRUP_ADI[k.grup]} vade günü`} value={k.gun} onChange={(e) => kuralDegistir(k.grup, { gun: Number(e.target.value.replace(/\D/g, "")) || 0 })} className="pr-12 text-right tabular" />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">gün</span>
              </div>
              <Input aria-label={`${GRUP_ADI[k.grup]} ödeme aracı`} value={k.arac} onChange={(e) => kuralDegistir(k.grup, { arac: e.target.value })} />
            </li>
          ))}
        </ul>
        <p className="mt-3 flex gap-2 text-xs text-muted-foreground">
          <Info className="size-4 shrink-0" />
          Verilen çekler <AppLink to="cekler" className="font-semibold text-primary">Çek ve Senetler</AppLink> ekranından, siparişler kendi vadesiyle <AppLink to="satinalma" className="font-semibold text-primary">Satın Alma</AppLink>dan gelir; bu kurallar yalnızca tahminlere uygulanır.
        </p>
      </CardContent>
    </Card>
  );
}

/** Panel için küçük özet: önümüzdeki 30 günde kesinleşen çıkış ve giriş */
export function NakitOzetKarti() {
  const { kalemler, bugun } = useNakitKalemleri();
  const sinir = (() => { const [y, m, g] = bugun.split("-").map(Number); const d = new Date(y, m - 1, g + 30); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
  const yakin = kalemler.filter((k) => k.durum !== "gerceklesti" && k.tarih <= sinir);
  const cikis = yakin.filter((k) => k.yon === "cikis").reduce((a, k) => a + k.tutarKurus, 0);
  const giris = yakin.filter((k) => k.yon === "giris").reduce((a, k) => a + k.tutarKurus, 0);
  const cekler = yakin.filter((k) => k.kaynak === "cek" && k.yon === "cikis");
  return (
    <Card>
      <CardHeader>
        <CardTitle>Önümüzdeki 30 gün</CardTitle>
        <CardDescription>Vadesi gelen ödemeler ve beklenen tahsilatlar</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><div className="text-xs text-muted-foreground">Çıkış</div><div className="font-display text-xl font-bold tabular">{kisaTL(cikis)}</div></div>
          <div><div className="text-xs text-muted-foreground">Giriş</div><div className="font-display text-xl font-bold tabular text-success">{kisaTL(giris)}</div></div>
          <div><div className="text-xs text-muted-foreground">Net</div><div className={cn("font-display text-xl font-bold tabular", giris - cikis < 0 && "text-destructive")}>{kisaTL(giris - cikis)}</div></div>
        </div>
        {cekler.length > 0 && <p className="text-sm text-muted-foreground">{cekler.length} çekin vadesi geliyor: toplam {kisaTL(cekler.reduce((a, k) => a + k.tutarKurus, 0))}.</p>}
        <Button asChild variant="outline" className="w-full"><AppLink to="nakit">Nakit akışını aç <ChevronDown className="-rotate-90" /></AppLink></Button>
      </CardContent>
    </Card>
  );
}
