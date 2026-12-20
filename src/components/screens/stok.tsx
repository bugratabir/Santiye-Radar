"use client";
import * as React from "react";
import { AlertTriangle, Boxes, Camera, Check, Loader2, PackageMinus, PackagePlus, ScanLine, ShoppingCart, Sparkles, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { fmtSayi } from "@/lib/hesap";
import { DEMO_SEF_ID, gunEkle, kullaniciBul, tarihMetni } from "@/lib/ornek-veri";
import { useDepo } from "@/lib/depo";
import {
  STOK_KAYNAK_ADI, STOK_ONERILERI, STOK_SANTIYE_ID, hareketDeposu, hareketSantiyesi, kalemSantiyesi, stokDeposu, stokHareketEkle, stokMiktarDegistir, type StokKalemi, type StokOnerisi,
} from "@/lib/stok";
import { yeniTalepOlustur } from "@/lib/satin-alma";
import { useBugun, useDurum, useNav } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";
import { TUM_TARIHLER, TarihFiltresi, tarihUygun } from "@/components/tarih-filtresi";

const sayi = (v: string) => Number(v.replace(/\./g, "").replace(",", ".")) || 0;

export function StokEkrani() {
  const tumStok = useDepo(stokDeposu);
  const tumHareket = useDepo(hareketDeposu);
  const { rol, santiyeler } = useDurum();
  const { git } = useNav();
  const bugun = useBugun();
  // Her şantiyenin kendi deposu var; şef yalnızca kendi şantiyesini görür
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? STOK_SANTIYE_ID;
  const liste = rol === "sef" ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;
  const [santiyeSecim, setSantiyeId] = React.useState(STOK_SANTIYE_ID);
  const santiyeId = rol === "sef" ? sefSantiye : liste.some((s) => s.id === santiyeSecim) ? santiyeSecim : liste[0]?.id ?? STOK_SANTIYE_ID;
  const santiyeAdi = liste.find((s) => s.id === santiyeId)?.ad ?? "";
  const stok = tumStok.filter((k) => kalemSantiyesi(k) === santiyeId);
  const [tarihF, setTarihF] = React.useState(TUM_TARIHLER);
  const [yonF, setYonF] = React.useState<"hepsi" | "giris" | "cikis">("hepsi");
  const santiyeHareketleri = tumHareket.filter((h) => hareketSantiyesi(h) === santiyeId);
  const hareketler = santiyeHareketleri.filter((h) => (yonF === "hepsi" || h.yon === yonF) && tarihUygun(h.gun, tarihF, bugun));
  const ornekDepo = santiyeId === STOK_SANTIYE_ID;
  const [oneriler, setOneriler] = React.useState<StokOnerisi[]>(STOK_ONERILERI);
  const [manuel, setManuel] = React.useState<"giris" | "cikis" | null>(null);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [incelenen, setIncelenen] = React.useState<StokOnerisi | null>(null);
  const [tarandi, setTarandi] = React.useState<"bos" | "okunuyor" | "hazir">("bos");
  const tara = () => { setTarandi("okunuyor"); window.setTimeout(() => setTarandi("hazir"), 1400); };

  const hareketEkle = (h: Parameters<typeof stokHareketEkle>[0]) => stokHareketEkle({ ...h, santiyeId });
  const miktarDegistir = (id: string, fark: number) => stokMiktarDegistir(id, fark, santiyeId);
  /** Kritik seviyenin altındaki malzeme için satın alma talebi açar (kritik seviyenin iki katına tamamlar) */
  const talepAc = (k: StokKalemi) => {
    yeniTalepOlustur({
      santiyeId, malzeme: k.ad, stokId: k.id, miktar: Math.ceil(k.min * 2 - k.miktar), birim: k.birim,
      ihtiyacTarihi: gunEkle(bugun, 5), acil: false, rol, not: `Stok ${fmtSayi(k.miktar)} ${k.birim}, kritik seviye ${fmtSayi(k.min)} ${k.birim}`,
    });
    git("satinalma");
  };
  const ac = (y: "giris" | "cikis") => { setPencereNo((n) => n + 1); setManuel(y); };

  return (
    <>
      <EkranBasligi
        baslik="Malzeme ve stok"
        aciklama={`${santiyeAdi} deposu`}
        sag={
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={() => ac("giris")}><PackagePlus />Malzeme girişi</Button>
            <Button size="lg" variant="koyu" onClick={() => ac("cikis")}><PackageMinus />Malzeme çıkışı</Button>
            <CsvButonu className="h-12" dosyaAdi={`stok-${santiyeId}`} basliklar={["Malzeme", "Miktar", "Birim", "Kritik seviye", "Durum"]} satirlar={() => stok.map((k) => [k.ad, k.miktar, k.birim, k.min, k.miktar < k.min ? "Kritik" : "Yeterli"])} />
          </div>
        }
      />

      {liste.length > 1 && (
        <div className="mb-4 max-w-md space-y-2">
          <Label htmlFor="st-santiye">Şantiye deposu</Label>
          <NativeSelect id="st-santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
            {liste.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        </div>
      )}

      {/* Otomatik stok takip (örnek öneriler Kartal deposuna ait) */}
      {ornekDepo && <Card className="mb-4 border-celik/15 bg-celik-soft">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Boxes className="size-5 text-celik" />Otomatik stok takip</CardTitle>
          <CardDescription>Saha raporundaki imalat metrajdan bulunur, kullanılan malzeme hesaplanır. Onaylarsanız stoktan düşer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {oneriler.length === 0 && <p className="rounded-lg bg-card p-3 text-sm text-muted-foreground">Bekleyen öneri yok. Yeni rapor gelince burada görünecek.</p>}
          {oneriler.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{o.is} · {fmtSayi(o.metraj)} {o.birim}</div>
                <div className="text-xs text-muted-foreground">{tarihMetni(o.raporTarihi)} raporu · {o.sarfiyat.map((s) => `${fmtSayi(s.miktar)} ${stok.find((k) => k.id === s.stokId)?.birim ?? ""} ${stok.find((k) => k.id === s.stokId)?.ad.split(" ")[0].toLowerCase() ?? ""}`).join(", ")}</div>
              </div>
              <Button variant="koyu" onClick={() => setIncelenen(o)}>İncele ve düş</Button>
            </div>
          ))}
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Sparkles className="size-3.5 text-primary" />Prototip: örnek rapordan hesaplandı. Aşama 4’te AI rapor metninden işi ve katı kendisi bulacak; miktarlar yine sabit katsayılarla hesaplanır.</p>
        </CardContent>
      </Card>}

      <Card className="mb-4 border-turuncu-cizgi bg-turuncu-yuzey">
        <CardContent className="flex flex-wrap items-center gap-4">
          <ScanLine className="size-10 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-accent-foreground">İrsaliye fotoğrafından kayıt</div>
            <p className="text-sm text-accent-foreground/80">Fişi varsa fotoğrafını çekin; yoksa yukarıdaki “Malzeme girişi” ile elle ekleyin.</p>
          </div>
          <Button size="lg" variant="outline" onClick={tara}>{tarandi === "okunuyor" ? <Loader2 className="animate-spin" /> : <Camera />}İrsaliye çek</Button>
          {tarandi === "hazir" && stok.some((k) => k.id === "cimento") && (
            <div className="w-full rounded-lg border bg-card p-3 text-sm">
              <div className="font-semibold">Okunan: Çimento (50 kg torba) · 200 torba · İrsaliye no 004812</div>
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={() => { miktarDegistir("cimento", 200); hareketEkle({ yon: "giris", kalem: "Çimento (50 kg torba)", miktar: "200 torba", aciklama: "İrsaliye 004812", kaynak: "irsaliye" }); setTarandi("bos"); }}>Stoğa işle</Button>
                <Button size="sm" variant="outline" onClick={() => setTarandi("bos")}>Vazgeç</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader><CardTitle>Depodaki malzeme</CardTitle></CardHeader>
          <CardContent>
            {stok.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Bu şantiyenin deposunda kayıtlı malzeme yok. “Malzeme girişi” ile ekleyin.</p>}
            <ul className="divide-y">
              {stok.map((s) => {
                const az = s.miktar < s.min;
                return (
                  <li key={s.id} className="py-3">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="font-medium">{s.ad}</span>
                      <span className={cn("font-semibold tabular whitespace-nowrap", az && "text-destructive")}>{fmtSayi(s.miktar)} {s.birim}</span>
                    </div>
                    <Progress value={s.min ? (s.miktar / (s.min * 2)) * 100 : 100} className="mt-1.5 h-2" barClassName={az ? "bg-destructive" : "bg-success"} />
                    {az && (
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="size-3.5" />Kritik seviyenin altında ({fmtSayi(s.min)} {s.birim})</span>
                        <Button size="sm" variant="outline" onClick={() => talepAc(s)}><ShoppingCart />Satın alma talebi aç</Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Hareketler</CardTitle><CardDescription>Giriş, çıkış ve otomatik düşümler</CardDescription></CardHeader>
          <CardContent>
            <div className="mb-2 flex flex-wrap items-end gap-2">
              <TarihFiltresi deger={tarihF} onDegis={setTarihF} />
              <NativeSelect aria-label="Hareket yönü" value={yonF} onChange={(e) => setYonF(e.target.value as typeof yonF)} className="w-40">
                <option value="hepsi">Giriş ve çıkış</option><option value="giris">Yalnız giriş</option><option value="cikis">Yalnız çıkış</option>
              </NativeSelect>
              <span className="text-xs text-muted-foreground">{hareketler.length} / {santiyeHareketleri.length} hareket</span>
            </div>
            {hareketler.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{santiyeHareketleri.length ? "Süzgece uyan hareket yok." : "Bu depoda henüz hareket yok."}</p>}
            <ul className="divide-y text-sm">
              {hareketler.slice(0, 50).map((r) => (
                <li key={r.id} className="flex items-start gap-3 py-3">
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", r.yon === "giris" ? "bg-success/12 text-success" : "bg-accent text-primary")}>
                    {r.yon === "giris" ? <PackagePlus className="size-4" /> : <PackageMinus className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{r.yon === "giris" ? "+" : "−"}{r.miktar} · {r.kalem}</div>
                    <div className="text-xs text-muted-foreground">{r.aciklama} · {STOK_KAYNAK_ADI[r.kaynak]}</div>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">{r.tarih}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <OrnekVeriNotu className="mt-6" />

      <ManuelPencere
        key={pencereNo}
        yon={manuel}
        stok={stok}
        onKapat={() => setManuel(null)}
        onKaydet={({ id, yeni, miktar, aciklama }) => {
          let kalem = stok.find((s) => s.id === id);
          if (yeni) {
            kalem = { id: "m" + Date.now(), ad: yeni.ad, birim: yeni.birim, miktar: 0, min: 0, santiyeId };
            stokDeposu.ayarla((l) => [...l, { ...kalem!, miktar }]);
          } else if (kalem) {
            miktarDegistir(kalem.id, manuel === "cikis" ? -miktar : miktar);
          }
          if (kalem) hareketEkle({ yon: manuel ?? "giris", kalem: kalem.ad, miktar: `${fmtSayi(miktar)} ${kalem.birim}`, aciklama: aciklama || (manuel === "cikis" ? "Elle çıkış" : "Fişsiz giriş"), kaynak: "manuel" });
          setManuel(null);
        }}
      />
      {incelenen && (
        <OneriPenceresi
          oneri={incelenen}
          stok={stok}
          onKapat={() => setIncelenen(null)}
          onOnay={(miktarlar) => {
            incelenen.sarfiyat.forEach((s, i) => {
              const k = stok.find((x) => x.id === s.stokId);
              if (!k || !miktarlar[i]) return;
              miktarDegistir(k.id, -miktarlar[i]);
              hareketEkle({ yon: "cikis", kalem: k.ad, miktar: `${fmtSayi(miktarlar[i])} ${k.birim}`, aciklama: `${incelenen.is} (${fmtSayi(incelenen.metraj)} ${incelenen.birim})`, kaynak: "otomatik" });
            });
            setOneriler((l) => l.filter((o) => o.id !== incelenen.id));
            setIncelenen(null);
          }}
        />
      )}
    </>
  );
}

const BIRIMLER = ["adet", "torba", "kg", "ton", "m³", "m²", "mt", "plaka", "rulo", "paket"];

function ManuelPencere({
  yon, stok, onKapat, onKaydet,
}: {
  yon: "giris" | "cikis" | null;
  stok: StokKalemi[];
  onKapat: () => void;
  onKaydet: (v: { id: string; yeni?: { ad: string; birim: string }; miktar: number; aciklama: string }) => void;
}) {
  const [id, setId] = React.useState(stok[0]?.id ?? "");
  const [yeniAd, setYeniAd] = React.useState("");
  const [yeniBirim, setYeniBirim] = React.useState("adet");
  const [miktar, setMiktar] = React.useState("");
  const [aciklama, setAciklama] = React.useState("");
  const giris = yon === "giris";
  const yeni = giris && id === "__yeni";
  const kalem = stok.find((s) => s.id === id);
  const m = sayi(miktar);
  const fazla = !giris && kalem && m > kalem.miktar;
  const tamam = m > 0 && !fazla && (!yeni || yeniAd.trim().length > 1);

  return (
    <Dialog open={!!yon} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", giris ? "bg-accent text-primary" : "bg-celik-soft text-info-text")}>
            {giris ? <PackagePlus className="size-5" /> : <PackageMinus className="size-5" />}
          </span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">{giris ? "Malzeme girişi" : "Malzeme çıkışı"}</DialogTitle>
            <DialogDescription>{giris ? "Fişsiz gelen veya devreden malzemeyi ekleyin." : "Kullanılan, transfer edilen veya fire malzemeyi düşün."}</DialogDescription>
          </div>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="space-y-2">
            <Label htmlFor="mn-kalem">Malzeme</Label>
            <NativeSelect id="mn-kalem" value={id} onChange={(e) => setId(e.target.value)}>
              {stok.map((s) => <option key={s.id} value={s.id}>{s.ad} ({fmtSayi(s.miktar)} {s.birim})</option>)}
              {giris && <option value="__yeni">+ Listede yok, yeni malzeme</option>}
            </NativeSelect>
          </div>
          {yeni && (
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 rounded-xl border-2 border-dashed border-primary/40 bg-card p-3">
              <div className="space-y-2"><Label htmlFor="mn-ad">Malzeme adı</Label><Input id="mn-ad" value={yeniAd} onChange={(e) => setYeniAd(e.target.value)} placeholder="Örn: Hasır çelik Q188" /></div>
              <div className="space-y-2">
                <Label htmlFor="mn-birim">Birim</Label>
                <NativeSelect id="mn-birim" value={yeniBirim} onChange={(e) => setYeniBirim(e.target.value)}>{BIRIMLER.map((b) => <option key={b}>{b}</option>)}</NativeSelect>
              </div>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="mn-miktar">Miktar {kalem && !yeni ? `(${kalem.birim})` : yeni ? `(${yeniBirim})` : ""}</Label>
            <Input id="mn-miktar" inputMode="decimal" value={miktar} onChange={(e) => setMiktar(e.target.value)} placeholder="0" className="tabular" />
            {fazla && <p className="text-sm text-destructive">Depoda {fmtSayi(kalem!.miktar)} {kalem!.birim} var; daha fazlası düşülemez.</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="mn-not">Açıklama (isteğe bağlı)</Label>
            <Input id="mn-not" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder={giris ? "Örn: Bornova şantiyesinden devir" : "Örn: 2. kat sıva, kırılan tuğla"} />
          </div>
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-yuzey-border bg-card px-5 py-4">
          <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Vazgeç</Button>
          <Button type="button" size="xl" variant={giris ? "default" : "koyu"} disabled={!tamam}
            onClick={() => onKaydet({ id, yeni: yeni ? { ad: yeniAd.trim(), birim: yeniBirim } : undefined, miktar: m, aciklama: aciklama.trim() })}>
            <Check />{giris ? "Stoğa ekle" : "Stoktan düş"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function OneriPenceresi({ oneri, stok, onKapat, onOnay }: { oneri: StokOnerisi; stok: StokKalemi[]; onKapat: () => void; onOnay: (miktarlar: number[]) => void }) {
  const [miktarlar, setMiktarlar] = React.useState(oneri.sarfiyat.map((s) => String(s.miktar).replace(".", ",")));
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-celik-soft text-info-text"><Boxes className="size-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">Stoktan düşülsün mü?</DialogTitle>
            <DialogDescription>{oneri.is} · {fmtSayi(oneri.metraj)} {oneri.birim}</DialogDescription>
          </div>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-3 text-sm">
            <div className="font-semibold text-accent-foreground">{oneri.kaynak}</div>
            <ul className="mt-1.5 space-y-0.5 text-xs text-accent-foreground/85">
              {oneri.formul.map((f) => <li key={f}>• {f}</li>)}
            </ul>
          </div>
          <div className="space-y-2">
            <div className="text-sm font-semibold">Düşülecek miktarlar (gerekirse düzeltin)</div>
            {oneri.sarfiyat.map((s, i) => {
              const k = stok.find((x) => x.id === s.stokId);
              const m = sayi(miktarlar[i]);
              return (
                <div key={s.stokId} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{k?.ad}</div>
                    <div className="text-xs text-muted-foreground">Depoda {fmtSayi(k?.miktar ?? 0)} → {fmtSayi(Math.max(0, (k?.miktar ?? 0) - m))} {k?.birim}</div>
                  </div>
                  <Input inputMode="decimal" value={miktarlar[i]} onChange={(e) => setMiktarlar(miktarlar.map((x, j) => (j === i ? e.target.value : x)))} className="h-11 w-24 text-right tabular" aria-label={`${k?.ad} miktarı`} />
                  <span className="w-10 text-sm text-muted-foreground">{k?.birim}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-yuzey-border bg-card px-5 py-4">
          <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Şimdilik değil</Button>
          <Button type="button" size="xl" variant="koyu" onClick={() => onOnay(miktarlar.map(sayi))}><Check />Stoktan düş</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
