"use client";
import * as React from "react";
import { Check, HardHat, Package, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtTL, satirHesapla, type BirimFiyat, type Kategori, type PlanSatiri } from "@/lib/hesap";

const yeniId = () => "x" + Math.random().toString(36).slice(2, 8);
const sayi = (v: string) => Number(v.replace(/\./g, "").replace(",", ".")) || 0;
const BIRIMLER = ["m³", "m²", "mt", "ton", "kg", "adet", "torba", "takım", "götürü"];

/** Ekranın ortasında açılan pencere: telefonda da alttan değil, ortadan gelir. */
const ORTA_PENCERE =
  "inset-x-3 top-1/2 bottom-auto max-h-[88dvh] -translate-y-1/2 rounded-2xl bg-yuzey p-0 data-[state=open]:slide-in-from-bottom-0 data-[state=open]:zoom-in-95 sm:inset-x-auto sm:max-w-lg";

type YeniKalem = { ad: string; birim: string; fiyat: string; fire: string; kategori: Kategori };

function Pencere({
  acik,
  onKapat,
  ikon,
  baslik,
  aciklama,
  onay,
  onayEtiketi,
  ozet,
  children,
}: {
  acik: boolean;
  onKapat: () => void;
  ikon: React.ReactNode;
  baslik: string;
  aciklama: string;
  onay: (() => void) | null;
  onayEtiketi: string;
  ozet: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className={ORTA_PENCERE} onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary">{ikon}</span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">{baslik}</DialogTitle>
            <DialogDescription>{aciklama}</DialogDescription>
          </div>
        </div>
        <div className="space-y-4 px-5 py-4">{children}</div>
        <div className="sticky bottom-0 space-y-3 border-t border-yuzey-border bg-card px-5 py-4">
          {ozet}
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Vazgeç</Button>
            <Button type="button" size="xl" disabled={!onay} onClick={() => onay?.()}><Check />{onayEtiketi}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function OzetSatiri({ metin, tutar }: { metin: string; tutar: number | null }) {
  return (
    <div className="flex items-baseline justify-between gap-3 rounded-xl bg-accent px-4 py-3">
      <span className="min-w-0 text-sm text-accent-foreground">{metin}</span>
      <span className="font-display text-xl font-bold whitespace-nowrap text-primary tabular">{tutar === null ? "—" : fmtKurus(tutar)}</span>
    </div>
  );
}

function YeniKalemAlanlari({ k, setK, yevmiye }: { k: YeniKalem; setK: (k: YeniKalem) => void; yevmiye?: boolean }) {
  return (
    <div className="space-y-3 rounded-xl border-2 border-dashed border-primary/40 bg-card p-4">
      <div className="text-sm font-semibold text-accent-foreground">Yeni {yevmiye ? "yevmiye türü" : "kalem"}: “{k.ad}”</div>
      {!yevmiye && (
        <div className="grid grid-cols-2 gap-2">
          {(["malzeme", "iscilik"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setK({ ...k, kategori: t })}
              className={cn(
                "h-12 rounded-lg border-2 text-sm font-semibold",
                k.kategori === t ? "border-primary bg-accent text-accent-foreground" : "border-input bg-card text-muted-foreground"
              )}
            >
              {t === "malzeme" ? "Malzeme" : "Taşeron işçilik"}
            </button>
          ))}
        </div>
      )}
      <div className={cn("grid gap-3", yevmiye ? "grid-cols-1" : "grid-cols-2")}>
        {!yevmiye && (
          <div className="space-y-1.5">
            <Label htmlFor="ybirim">Birim</Label>
            <NativeSelect id="ybirim" value={k.birim} onChange={(e) => setK({ ...k, birim: e.target.value })}>
              {BIRIMLER.map((b) => <option key={b}>{b}</option>)}
            </NativeSelect>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="yfiyat">{yevmiye ? "Günlük yevmiye (₺)" : `Birim fiyat (₺/${k.birim})`}</Label>
          <Input id="yfiyat" inputMode="decimal" placeholder="0" value={k.fiyat} onChange={(e) => setK({ ...k, fiyat: e.target.value })} className="text-right tabular" />
        </div>
      </div>
      {!yevmiye && (
        <div className="space-y-1.5">
          <Label htmlFor="yfire">Fire payı (%)</Label>
          <Input id="yfire" inputMode="decimal" placeholder="0" value={k.fire} onChange={(e) => setK({ ...k, fire: e.target.value })} className="text-right tabular" />
        </div>
      )}
      <p className="text-xs text-muted-foreground">Bu {yevmiye ? "yevmiye" : "kalem"} birim fiyat kartınıza da kaydedilir, sonraki planlarda listede çıkar.</p>
    </div>
  );
}

function birimFiyatYap(k: YeniKalem, birim: string): BirimFiyat {
  return {
    id: "ozel-" + yeniId(),
    ad: k.ad,
    kategori: k.kategori,
    birim,
    fiyat: sayi(k.fiyat),
    fireOrani: sayi(k.fire),
    guncelleme: new Date().toISOString().slice(0, 10),
  };
}

const bosKalem = (ad: string, kategori: Kategori, birim = "m³"): YeniKalem => ({ ad, birim, fiyat: "", fire: "", kategori });

export function KalemEklePenceresi({ acik, onKapat, onEkle }: { acik: boolean; onKapat: () => void; onEkle: (s: PlanSatiri) => void }) {
  const { fiyatlar, setFiyatlar } = useDurum();
  const liste = fiyatlar.filter((f) => f.birim !== "gün");
  const [kalemId, setKalemId] = React.useState<string | null>(null);
  const [yeni, setYeni] = React.useState<YeniKalem | null>(null);
  const [miktar, setMiktar] = React.useState("");

  const secili = liste.find((f) => f.id === kalemId);
  const birim = yeni ? yeni.birim : secili?.birim ?? "";
  const m = sayi(miktar);
  const gecerli = m > 0 && (secili || (yeni && sayi(yeni.fiyat) > 0));

  const geciciFiyat = yeni ? { ...birimFiyatYap(yeni, yeni.birim), id: "gecici" } : null;
  const sonuc = gecerli
    ? satirHesapla({ id: "o", tip: "metraj", kalemId: geciciFiyat?.id ?? kalemId!, miktar: m }, geciciFiyat ? [geciciFiyat] : fiyatlar)
    : null;

  const onayla = () => {
    let id = kalemId!;
    if (yeni) {
      const bf = birimFiyatYap(yeni, yeni.birim);
      setFiyatlar([...fiyatlar, bf]);
      id = bf.id;
    }
    onEkle({ id: yeniId(), tip: "metraj", kalemId: id, miktar: m });
    onKapat();
  };

  return (
    <Pencere
      acik={acik}
      onKapat={onKapat}
      ikon={<Package className="size-6" />}
      baslik="Malzeme / metraj ekle"
      aciklama="Kalemi seçin, miktarı girin, kontrol edip ekleyin."
      onay={gecerli ? onayla : null}
      onayEtiketi="Ekle"
      ozet={<OzetSatiri metin={sonuc ? `${sonuc.miktarMetni} × ${fmtTL(sonuc.birimFiyat)}${sonuc.fireOrani ? ` + %${sonuc.fireOrani} fire` : ""}` : "Kalem ve miktar girince tutar burada"} tutar={sonuc?.toplamKurus ?? null} />}
    >
      <div className="space-y-1.5">
        <Label htmlFor="kalem-ara">Kalem</Label>
        <Combobox
          id="kalem-ara"
          secenekler={liste.map((f) => ({ id: f.id, ad: f.ad, ek: `${fmtTL(f.fiyat)}/${f.birim}` }))}
          deger={yeni ? null : kalemId}
          yeniMetin={yeni?.ad}
          onSec={(id) => { setKalemId(id); setYeni(null); }}
          onYeni={(ad) => { setYeni(bosKalem(ad, "malzeme")); setKalemId(null); }}
          placeholder="Örn: beton, demir, tuğla…"
        />
      </div>
      {yeni && <YeniKalemAlanlari k={yeni} setK={setYeni} />}
      <div className="space-y-1.5">
        <Label htmlFor="kalem-miktar">Miktar{birim && ` (${birim})`}</Label>
        <Input id="kalem-miktar" inputMode="decimal" placeholder="0" value={miktar} onChange={(e) => setMiktar(e.target.value)} className="h-14 text-right text-lg font-semibold tabular" />
      </div>
    </Pencere>
  );
}

export function IscilikEklePenceresi({ acik, onKapat, onEkle }: { acik: boolean; onKapat: () => void; onEkle: (s: PlanSatiri) => void }) {
  const { fiyatlar, setFiyatlar } = useDurum();
  const liste = fiyatlar.filter((f) => f.birim === "gün");
  const [kalemId, setKalemId] = React.useState<string | null>(liste[0]?.id ?? null);
  const [yeni, setYeni] = React.useState<YeniKalem | null>(null);
  const [isci, setIsci] = React.useState("10");
  const [gun, setGun] = React.useState("22");

  const secili = liste.find((f) => f.id === kalemId);
  const i = Math.round(sayi(isci));
  const g = Math.round(sayi(gun));
  const gecerli = i > 0 && g > 0 && (secili || (yeni && sayi(yeni.fiyat) > 0));

  const geciciFiyat = yeni ? { ...birimFiyatYap(yeni, "gün"), id: "gecici" } : null;
  const sonuc = gecerli
    ? satirHesapla({ id: "o", tip: "iscilik", isci: i, gun: g, yevmiyeKalemId: geciciFiyat?.id ?? kalemId! }, geciciFiyat ? [geciciFiyat] : fiyatlar)
    : null;

  const onayla = () => {
    let id = kalemId!;
    if (yeni) {
      const bf = birimFiyatYap(yeni, "gün");
      setFiyatlar([...fiyatlar, bf]);
      id = bf.id;
    }
    onEkle({ id: yeniId(), tip: "iscilik", isci: i, gun: g, yevmiyeKalemId: id });
    onKapat();
  };

  return (
    <Pencere
      acik={acik}
      onKapat={onKapat}
      ikon={<HardHat className="size-6" />}
      baslik="İşçilik ekle"
      aciklama="Yevmiye türü, işçi sayısı ve gün girin, kontrol edip ekleyin."
      onay={gecerli ? onayla : null}
      onayEtiketi="Ekle"
      ozet={<OzetSatiri metin={sonuc ? `${sonuc.miktarMetni} × ${fmtTL(sonuc.birimFiyat)}` : "İşçi ve gün girince tutar burada"} tutar={sonuc?.toplamKurus ?? null} />}
    >
      <div className="space-y-1.5">
        <Label htmlFor="yevmiye-ara">Yevmiye türü</Label>
        <Combobox
          id="yevmiye-ara"
          secenekler={liste.map((f) => ({ id: f.id, ad: f.ad, ek: `${fmtTL(f.fiyat)}/gün` }))}
          deger={yeni ? null : kalemId}
          yeniMetin={yeni?.ad}
          onSec={(id) => { setKalemId(id); setYeni(null); }}
          onYeni={(ad) => { setYeni(bosKalem(ad, "iscilik", "gün")); setKalemId(null); }}
          placeholder="Örn: usta, kalfa, düz işçi…"
        />
      </div>
      {yeni && <YeniKalemAlanlari k={yeni} setK={setYeni} yevmiye />}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="isci-sayi">İşçi sayısı</Label>
          <Input id="isci-sayi" inputMode="numeric" value={isci} onChange={(e) => setIsci(e.target.value.replace(/\D/g, ""))} className="h-14 text-right text-lg font-semibold tabular" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="isci-gun">Çalışma günü</Label>
          <Input id="isci-gun" inputMode="numeric" value={gun} onChange={(e) => setGun(e.target.value.replace(/\D/g, ""))} className="h-14 text-right text-lg font-semibold tabular" />
        </div>
      </div>
    </Pencere>
  );
}
