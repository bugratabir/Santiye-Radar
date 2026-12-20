"use client";
import * as React from "react";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2, Plus, Repeat2, Trash2 } from "lucide-react";
import { TUM_TARIHLER, TarihFiltresi, tarihUygun, type TarihAraligi } from "@/components/tarih-filtresi";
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
import { DURUM_ADI, YON_DURUMLARI, acikMi, cekDeposu, cekEkle, cekGuncelle, cekSil, vadeGrubu, type Cek, type CekDurumu, type EvrakTuru, type Yon } from "@/lib/cek";
import { gunFarki } from "@/lib/ornek-veri";
import { useBugun } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { Kutu, SantiyeSecici, TutarGirdisi, kisaTL, kisaTarih, tlMetni, useSantiyeAdi } from "./ortak-finans";

const DURUM_RENK: Partial<Record<CekDurumu, "warning" | "success" | "danger" | "secondary" | "accent">> = {
  bekliyor: "warning", portfoyde: "accent", tahsilde: "warning", odendi: "success", tahsil: "success", ciro: "secondary", karsiliksiz: "danger", iade: "secondary",
};
const yeniId = (on: string) => on + Date.now().toString(36);
const GRUP_ADI = { gecmis: "Vadesi geçti", "bu-hafta": "Bu hafta", "bu-ay": "30 gün içinde", sonra: "Daha sonra" } as const;

export function CeklerEkrani() {
  const cekler = useDepo(cekDeposu);
  const bugun = useBugun();
  const santiyeAdi = useSantiyeAdi();
  const [santiyeId, setSantiyeId] = React.useState("");
  const [duzenlenen, setDuzenlenen] = React.useState<Cek | null>(null);
  const [yeni, setYeni] = React.useState<Yon | null>(null);
  const [ciro, setCiro] = React.useState<Cek | null>(null);

  const l = cekler.filter((c) => !santiyeId || c.santiyeId === santiyeId);
  const [vadeF, setVadeF] = React.useState<TarihAraligi>(TUM_TARIHLER);
  const [durumF, setDurumF] = React.useState<"hepsi" | "acik" | "kapali">("hepsi");
  const listeF = (y: Yon) => l.filter((c) => c.yon === y && tarihUygun(c.vade, vadeF, bugun) && (durumF === "hepsi" || (durumF === "acik" ? acikMi(c) : !acikMi(c))));
  const verilenAcik = l.filter((c) => c.yon === "verilen" && acikMi(c));
  const alinanAcik = l.filter((c) => c.yon === "alinan" && acikMi(c));
  const top = (x: Cek[]) => x.reduce((a, c) => a + c.tutarKurus, 0);
  const otuzGun = (x: Cek[]) => x.filter((c) => gunFarki(bugun, c.vade) <= 30);
  const acik30 = top(otuzGun(verilenAcik)) - top(otuzGun(alinanAcik));

  return (
    <>
      <EkranBasligi
        baslik="Çek ve senetler"
        aciklama="Verilen ve alınan çekler, vade takvimi ve ciro. Vadeler nakit akışına kendiliğinden düşer."
        sag={
          <CsvButonu
            dosyaAdi={`cek-senet-${bugun}`}
            basliklar={["Tür", "Yön", "No", "Banka", "Karşı taraf", "Tutar (TL)", "Düzenleme", "Vade", "Şantiye", "Durum", "Ciro edilen", "Ciro tarihi", "Not"]}
            satirlar={() => l.map((c) => [c.tur === "cek" ? "Çek" : "Senet", c.yon === "verilen" ? "Verilen" : "Alınan", c.no, c.banka ?? "", c.karsiTaraf, csvTL(c.tutarKurus), c.duzenleme, c.vade, santiyeAdi(c.santiyeId), DURUM_ADI[c.durum], c.ciroEdilen ?? "", c.ciroTarihi ?? "", c.not ?? ""])}
          />
        }
      />
      <div className="mb-4 max-w-md space-y-2"><Label htmlFor="ck-s">Şantiye</Label><SantiyeSecici id="ck-s" deger={santiyeId} onChange={setSantiyeId} /></div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kutu etiket="Verilen, vadesi gelmemiş" deger={kisaTL(top(verilenAcik))} alt={`${verilenAcik.length} evrak`} />
        <Kutu etiket="Portföydeki alınan" deger={kisaTL(top(alinanAcik))} alt={`${alinanAcik.length} evrak`} vurgu="iyi" />
        <Kutu etiket="30 gün içinde ödenecek" deger={kisaTL(top(otuzGun(verilenAcik)))} vurgu="uyari" />
        <Kutu etiket="30 günlük çek açığı" deger={kisaTL(Math.max(0, acik30))} vurgu={acik30 > 0 ? "kotu" : "iyi"} alt={acik30 > 0 ? "Ödenecek çek, tahsil edilecekten fazla" : "Tahsil edilecekler karşılıyor"} />
      </div>
      {verilenAcik.some((c) => c.vade < bugun) && (
        <p className="mt-3 flex gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />Vadesi geçmiş ama “ödendi” işaretlenmemiş çek var. Hesaptan çıktıysa işaretleyin.
        </p>
      )}

      <Tabs defaultValue="takvim" className="mt-4">
        <TabsList>
          <TabsTrigger value="takvim">Vade takvimi</TabsTrigger>
          <TabsTrigger value="verilen">Verilen</TabsTrigger>
          <TabsTrigger value="alinan">Alınan</TabsTrigger>
        </TabsList>
        <TabsContent value="takvim">
          <div className="grid gap-4 lg:grid-cols-2">
            {(["gecmis", "bu-hafta", "bu-ay", "sonra"] as const).map((g) => {
              const grup = [...verilenAcik, ...alinanAcik].filter((c) => vadeGrubu(c.vade, bugun) === g).sort((a, b) => a.vade.localeCompare(b.vade));
              if (!grup.length) return null;
              const net = top(grup.filter((c) => c.yon === "alinan")) - top(grup.filter((c) => c.yon === "verilen"));
              return (
                <Card key={g} className={cn(g === "gecmis" && "border-destructive/40")}>
                  <CardHeader><CardTitle>{GRUP_ADI[g]}</CardTitle><CardDescription>Net {net >= 0 ? "+" : "−"}{tlMetni(Math.abs(net))}</CardDescription></CardHeader>
                  <CardContent><CekListesi cekler={grup} bugun={bugun} santiyeAdi={santiyeAdi} onSec={setDuzenlenen} /></CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
        {(["verilen", "alinan"] as Yon[]).map((y) => (
          <TabsContent key={y} value={y}>
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div><CardTitle>{y === "verilen" ? "Verdiğimiz çek ve senetler" : "Aldığımız çek ve senetler"}</CardTitle>
                  <CardDescription>{y === "verilen" ? "Tedarikçi ve taşeronlara" : "İşveren ve daire alıcılarından; tedarikçiye ciro edilebilir"}</CardDescription></div>
                <Button onClick={() => setYeni(y)}><Plus />{y === "verilen" ? "Çek / senet ver" : "Çek / senet al"}</Button>
              </CardHeader>
              <CardContent>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <NativeSelect aria-label="Durum" className="h-10 w-auto text-sm" value={durumF} onChange={(e) => setDurumF(e.target.value as typeof durumF)}>
                    <option value="hepsi">Durum: tümü</option>
                    <option value="acik">Açık (vadesi bekleniyor / portföyde)</option>
                    <option value="kapali">Kapanmış (ödendi, tahsil, ciro)</option>
                  </NativeSelect>
                  <TarihFiltresi deger={vadeF} onDegis={setVadeF} etiket="Vade" secenekler={["hepsi", "buay", "gecenay", "30gun", "ozel"]} />
                </div>
                <CekListesi cekler={listeF(y).sort((a, b) => b.vade.localeCompare(a.vade))} bugun={bugun} santiyeAdi={santiyeAdi} onSec={setDuzenlenen} onCiro={y === "alinan" ? setCiro : undefined} />
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>

      {duzenlenen && <CekPenceresi cek={cekler.find((c) => c.id === duzenlenen.id) ?? duzenlenen} kapat={() => setDuzenlenen(null)} />}
      {yeni && <CekPenceresi yon={yeni} kapat={() => setYeni(null)} varsayilanSantiye={santiyeId} />}
      {ciro && <CiroPenceresi cek={ciro} kapat={() => setCiro(null)} bugun={bugun} />}
    </>
  );
}

function CekListesi({ cekler, bugun, santiyeAdi, onSec, onCiro }: { cekler: Cek[]; bugun: string; santiyeAdi: (id?: string) => string; onSec: (c: Cek) => void; onCiro?: (c: Cek) => void }) {
  if (!cekler.length) return <p className="py-4 text-center text-sm text-muted-foreground">Kayıt yok.</p>;
  return (
    <ul className="divide-y">
      {cekler.map((c) => {
        const kalan = gunFarki(bugun, c.vade);
        return (
          <li key={c.id} className="flex items-center gap-3 py-3">
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", c.yon === "verilen" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>
              {c.yon === "verilen" ? <ArrowUpRight className="size-5" /> : <ArrowDownLeft className="size-5" />}
            </span>
            <button className="min-w-0 flex-1 text-left" onClick={() => onSec(c)}>
              <div className="truncate font-medium">{c.karsiTaraf}</div>
              <div className="text-xs text-muted-foreground">
                {c.tur === "cek" ? "Çek" : "Senet"} {c.no}{c.banka ? ` · ${c.banka}` : ""} · {santiyeAdi(c.santiyeId)}
                {c.ciroEdilen && ` · ${c.ciroEdilen}'e ciro`}
              </div>
            </button>
            <div className="text-right">
              <div className="font-semibold tabular whitespace-nowrap">{tlMetni(c.tutarKurus)}</div>
              <div className="mt-0.5 flex items-center justify-end gap-1 text-xs">
                <span className={cn("text-muted-foreground", acikMi(c) && kalan < 0 && "font-semibold text-destructive")}>
                  {kisaTarih(c.vade)}{acikMi(c) && (kalan >= 0 ? ` · ${kalan} gün` : ` · ${-kalan} gün geçti`)}
                </span>
                <Badge variant={DURUM_RENK[c.durum] ?? "secondary"}>{DURUM_ADI[c.durum]}</Badge>
              </div>
            </div>
            {onCiro && (c.durum === "portfoyde") && <Button size="sm" variant="outline" onClick={() => onCiro(c)} aria-label="Ciro et"><Repeat2 />Ciro</Button>}
          </li>
        );
      })}
    </ul>
  );
}

function CekPenceresi({ cek, yon, kapat, varsayilanSantiye = "" }: { cek?: Cek; yon?: Yon; kapat: () => void; varsayilanSantiye?: string }) {
  const bugun = useBugun();
  const y = cek?.yon ?? yon ?? "verilen";
  const [f, setF] = React.useState<Cek>(() => cek ?? { id: yeniId("c"), tur: "cek", yon: y, no: "", banka: "", karsiTaraf: "", tutarKurus: 0, duzenleme: bugun, vade: bugun, santiyeId: varsayilanSantiye || undefined, durum: y === "verilen" ? "bekliyor" : "portfoyde" });
  const d = (x: Partial<Cek>) => setF((e) => ({ ...e, ...x }));
  const kaydet = () => { if (!f.karsiTaraf || !f.tutarKurus) return; if (cek) cekGuncelle(cek.id, f); else cekEkle(f); kapat(); };
  return (
    <Dialog open onOpenChange={(a) => !a && kapat()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{cek ? `${f.tur === "cek" ? "Çek" : "Senet"} ${f.no}` : y === "verilen" ? "Çek / senet ver" : "Çek / senet al"}</DialogTitle>
        <DialogDescription>{y === "verilen" ? "Vade günü nakit akışına ödeme olarak düşer." : "Vade günü nakit akışına tahsilat olarak düşer; ciro edilirse düşmez."}</DialogDescription>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1 sm:col-span-2">
            {(["cek", "senet"] as EvrakTuru[]).map((t) => (
              <button key={t} onClick={() => d({ tur: t })} aria-pressed={f.tur === t} className={cn("h-11 rounded-lg text-sm font-semibold text-muted-foreground", f.tur === t && "bg-accent text-accent-foreground")}>{t === "cek" ? "Çek" : "Senet"}</button>
            ))}
          </div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="ck-k">{y === "verilen" ? "Kime (lehtar)" : "Kimden (keşideci)"}</Label><Input id="ck-k" value={f.karsiTaraf} onChange={(e) => d({ karsiTaraf: e.target.value })} placeholder={y === "verilen" ? "Ör. Marmara Hazır Beton" : "Ör. İşveren veya daire alıcısı"} /></div>
          <div className="space-y-2"><Label htmlFor="ck-n">No</Label><Input id="ck-n" value={f.no} onChange={(e) => d({ no: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="ck-b">Banka</Label><Input id="ck-b" value={f.banka ?? ""} onChange={(e) => d({ banka: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="ck-t">Tutar</Label><TutarGirdisi id="ck-t" kurus={f.tutarKurus} onChange={(k) => d({ tutarKurus: k })} /></div>
          <div className="space-y-2"><Label htmlFor="ck-v">Vade</Label><Input id="ck-v" type="date" value={f.vade} onChange={(e) => d({ vade: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="ck-s2">Şantiye</Label><SantiyeSecici id="ck-s2" deger={f.santiyeId ?? ""} onChange={(v) => d({ santiyeId: v || undefined })} /></div>
          <div className="space-y-2"><Label htmlFor="ck-d">Durum</Label>
            <NativeSelect id="ck-d" value={f.durum} onChange={(e) => d({ durum: e.target.value as CekDurumu })}>
              {YON_DURUMLARI[y].map((x) => <option key={x} value={x}>{DURUM_ADI[x]}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="ck-no">Not</Label><Input id="ck-no" value={f.not ?? ""} onChange={(e) => d({ not: e.target.value })} /></div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="lg" onClick={kaydet} disabled={!f.karsiTaraf || !f.tutarKurus}><CheckCircle2 />Kaydet</Button>
          {cek && acikMi(cek) && (
            <Button size="lg" variant="outline" onClick={() => { cekGuncelle(cek.id, { durum: cek.yon === "verilen" ? "odendi" : "tahsil" }); kapat(); }}>
              {cek.yon === "verilen" ? "Ödendi işaretle" : "Tahsil edildi işaretle"}
            </Button>
          )}
          {cek && <Button size="lg" variant="ghost" className="text-destructive" onClick={() => { cekSil(cek.id); kapat(); }}><Trash2 />Sil</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CiroPenceresi({ cek, kapat, bugun }: { cek: Cek; kapat: () => void; bugun: string }) {
  const [kime, setKime] = React.useState("");
  return (
    <Dialog open onOpenChange={(a) => !a && kapat()}>
      <DialogContent className="max-w-md">
        <DialogTitle>Çeki ciro et</DialogTitle>
        <DialogDescription>{cek.karsiTaraf} çeki ({tlMetni(cek.tutarKurus)}, vade {kisaTarih(cek.vade)}) tedarikçiye verilecek. Nakit akışında tahsilat olarak görünmez, borç kapanır.</DialogDescription>
        <div className="mt-4 space-y-2"><Label htmlFor="ciro-k">Kime ciro ediliyor?</Label><Input id="ciro-k" value={kime} onChange={(e) => setKime(e.target.value)} placeholder="Ör. Kardemir Bayi" /></div>
        <Button size="lg" className="mt-4 w-full" disabled={!kime} onClick={() => { cekGuncelle(cek.id, { durum: "ciro", ciroEdilen: kime, ciroTarihi: bugun }); kapat(); }}><Repeat2 />Ciro et</Button>
      </DialogContent>
    </Dialog>
  );
}
