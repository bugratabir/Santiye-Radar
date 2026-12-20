"use client";
/**
 * Yeni puantaj: tek kişi için bir günün kaydı (durum, giriş-çıkış saati, mola, fazla mesai, not).
 * Yoklamada "Geldi/Yok" yetmeyen durumlar için: mesaiye kalan, izinli, raporlu, geç giren, geriye dönük düzeltme.
 * Puantaj listesindeki bir hücreye dokununca da aynı form açılır.
 */
import * as React from "react";
import { CalendarDays, Check, Clock, StickyNote, User, UsersRound } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { sayiOku, useDepo } from "@/lib/depo";
import { fmtTL } from "@/lib/hesap";
import { DEMO_SEF_ID, kullaniciBul } from "@/lib/ornek-veri";
import { personelDeposu, puantajListesi } from "@/lib/personel";
import { DURUM_ADI, DURUM_SIRASI, GUNLUK_SAAT, kayitBul, kayitTutari, puantajDeposu, puantajKaydet, saatHesapla, type PuantajDurumu } from "@/lib/puantaj";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";

const DURUM_RENK: Record<PuantajDurumu, string> = {
  geldi: "border-success bg-success text-white",
  yarim: "border-info-text bg-celik-soft text-info-text",
  gelmedi: "border-destructive bg-danger-surface text-destructive",
  izinli: "border-warning bg-warning-surface text-warning",
  hastalik: "border-warning bg-warning-surface text-warning",
  tatil: "border-border bg-secondary text-foreground",
};
const virgul = (n: number) => String(+n.toFixed(2)).replace(".", ",");

export function PuantajKayitEkrani() {
  return (
    <>
      <EkranBasligi
        baslik="Yeni puantaj"
        aciklama={<>Bir kişi için saat ve mesaiyle kayıt. <AppLink to="puantaj" className="font-semibold underline">Tüm ekibin yoklaması için buraya dokunun</AppLink></>}
      />
      <TekPuantajFormu />
    </>
  );
}

export function TekPuantajFormu({ varsayilan, onBitti, sikistir }: {
  varsayilan?: { personelId: string; santiyeId: string; tarih: string };
  onBitti?: () => void;
  /** Pencere içinde: kartsız, tek sütun */
  sikistir?: boolean;
}) {
  const { rol, santiyeler } = useDurum();
  const bugun = useBugun();
  const personel = useDepo(personelDeposu);
  const kayitlar = useDepo(puantajDeposu);
  const sef = rol === "sef";
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const liste = sef ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;

  const [santiyeId, setSantiyeId] = React.useState(varsayilan?.santiyeId ?? (sef ? sefSantiye : ""));
  const [personelId, setPersonelId] = React.useState(varsayilan?.personelId ?? "");
  // Boşsa bugün: ilk çizimde örnek tarih, tarayıcıda gerçek tarih
  const [tarihSecim, setTarih] = React.useState<string | null>(varsayilan?.tarih ?? null);
  const tarih = tarihSecim ?? bugun;
  // Pencereden açıldıysa o günün kaydı varsa forma dolar
  const [ilk] = React.useState(() => (varsayilan ? kayitBul(puantajDeposu.al(), varsayilan.personelId, varsayilan.tarih) : undefined));
  const [durum, setDurum] = React.useState<PuantajDurumu>(ilk?.durum ?? "geldi");
  const [baslangic, setBaslangic] = React.useState(ilk?.baslangic ?? "");
  const [bitis, setBitis] = React.useState(ilk?.bitis ?? "");
  const [mola, setMola] = React.useState(String(ilk?.mola ?? 60));
  const [saat, setSaat] = React.useState(String(ilk ? ilk.saat : GUNLUK_SAAT));
  const [mesai, setMesai] = React.useState(String(ilk?.mesai ?? 0));
  const [not, setNot] = React.useState(ilk?.not ?? "");
  const [kaydedildi, setKaydedildi] = React.useState(false);

  // Seçilen kişi + gün için kayıt varsa forma doldur
  const yukle = (pid: string, t: string) => {
    const k = kayitBul(kayitlar, pid, t);
    setDurum(k?.durum ?? "geldi");
    setBaslangic(k?.baslangic ?? "");
    setBitis(k?.bitis ?? "");
    setMola(String(k?.mola ?? 60));
    setSaat(String(k ? k.saat : GUNLUK_SAAT));
    setMesai(String(k?.mesai ?? 0));
    setNot(k?.not ?? "");
    setKaydedildi(false);
  };

  const kisiler = santiyeId ? puantajListesi(personel, santiyeId) : [];
  const kisi = personel.find((p) => p.id === personelId);
  const mevcut = personelId ? kayitBul(kayitlar, personelId, tarih) : undefined;
  const calisiyor = durum === "geldi" || durum === "yarim";

  const saatGuncelle = (b: string, e: string, m: string) => {
    if (!b || !e) return;
    const h = saatHesapla(b, e, sayiOku(m));
    setSaat(String(h.saat));
    setMesai(String(h.mesai));
  };
  const durumSec = (d: PuantajDurumu) => {
    setDurum(d);
    setKaydedildi(false);
    if (d === "yarim") { setSaat("4"); setMesai("0"); }
    else if (d === "geldi") { setSaat(String(GUNLUK_SAAT)); saatGuncelle(baslangic, bitis, mola); }
    else { setSaat("0"); setMesai("0"); }
  };

  const taslak = { personelId, santiyeId, tarih, durum, saat: calisiyor ? sayiOku(saat) : 0, mesai: calisiyor ? sayiOku(mesai) : 0 };
  const tutar = kisi ? kayitTutari({ id: "", ...taslak }, kisi) : 0;
  const tamam = !!santiyeId && !!personelId && !!tarih && tarih <= bugun;

  const kaydet = () => {
    puantajKaydet([{
      ...taslak,
      baslangic: calisiyor && baslangic ? baslangic : undefined,
      bitis: calisiyor && bitis ? bitis : undefined,
      mola: calisiyor ? sayiOku(mola) : undefined,
      not: not.trim() || undefined,
    }]);
    setKaydedildi(true);
    onBitti?.();
  };

  const Bolum = ({ ikon: Ikon, baslik, children }: { ikon: React.ComponentType<{ className?: string }>; baslik: string; children: React.ReactNode }) =>
    sikistir ? (
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Ikon className="size-4 text-primary" />{baslik}</h3>
        {children}
      </section>
    ) : (
      <Card className="border-border bg-card">
        <CardHeader className="border-b border-border pb-3"><CardTitle className="flex items-center gap-2 text-base"><Ikon className="size-5 text-primary" />{baslik}</CardTitle></CardHeader>
        <CardContent className="space-y-3">{children}</CardContent>
      </Card>
    );

  return (
    <div className={cn("space-y-4", !sikistir && "max-w-3xl")}>
      {Bolum({
        ikon: User, baslik: "Temel bilgiler", children: (
          <>
            {!varsayilan && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="tp-santiye">Şantiye *</Label>
                  <NativeSelect id="tp-santiye" value={santiyeId} disabled={sef} onChange={(e) => { setSantiyeId(e.target.value); setPersonelId(""); setKaydedildi(false); }}>
                    {!sef && <option value="">Seçiniz…</option>}
                    {liste.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                  </NativeSelect>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tp-kisi">Personel *</Label>
                  <NativeSelect id="tp-kisi" value={personelId} disabled={!santiyeId} onChange={(e) => { setPersonelId(e.target.value); yukle(e.target.value, tarih); }}>
                    <option value="">{santiyeId ? "Seçiniz…" : "Önce şantiye seçin"}</option>
                    {kisiler.map((p) => <option key={p.id} value={p.id}>{p.ad} · {p.gorev}</option>)}
                  </NativeSelect>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="tp-tarih">Tarih *</Label>
              <Input id="tp-tarih" type="date" max={bugun} value={tarih} disabled={!!varsayilan} onChange={(e) => { setTarih(e.target.value); if (personelId) yukle(personelId, e.target.value); }} />
              {mevcut && !kaydedildi && <p className="text-xs text-warning">Bu gün için kayıt var; kaydedince üzerine yazılır.</p>}
            </div>
          </>
        ),
      })}

      {Bolum({
        ikon: CalendarDays, baslik: "Puantaj durumu", children: (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="radiogroup" aria-label="Durum">
            {DURUM_SIRASI.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={durum === d} onClick={() => durumSec(d)}
                className={cn("h-12 rounded-lg border-2 border-border bg-card px-2 text-sm font-semibold", durum === d && DURUM_RENK[d])}>
                {DURUM_ADI[d]}
              </button>
            ))}
          </div>
        ),
      })}

      {calisiyor && Bolum({
        ikon: Clock, baslik: "Çalışma saatleri", children: (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label htmlFor="tp-bas">Başlangıç saati</Label><Input id="tp-bas" type="time" value={baslangic} onChange={(e) => { setBaslangic(e.target.value); saatGuncelle(e.target.value, bitis, mola); }} /></div>
              <div className="space-y-2"><Label htmlFor="tp-bit">Bitiş saati</Label><Input id="tp-bit" type="time" value={bitis} onChange={(e) => { setBitis(e.target.value); saatGuncelle(baslangic, e.target.value, mola); }} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2"><Label htmlFor="tp-mola">Mola (dk)</Label><Input id="tp-mola" inputMode="numeric" value={mola} onChange={(e) => { setMola(e.target.value); saatGuncelle(baslangic, bitis, e.target.value); }} /></div>
              <div className="space-y-2"><Label htmlFor="tp-saat">Çalışma saati</Label><Input id="tp-saat" inputMode="decimal" value={saat} onChange={(e) => setSaat(e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="tp-mesai">Fazla mesai</Label><Input id="tp-mesai" inputMode="decimal" value={mesai} onChange={(e) => setMesai(e.target.value)} /></div>
            </div>
            <p className="text-xs text-muted-foreground">Saatleri girince çalışma ve mesai kendiliğinden hesaplanır: {GUNLUK_SAAT} saati aşan kısım fazla mesaidir, %50 zamlı ödenir.</p>
          </>
        ),
      })}

      {Bolum({
        ikon: StickyNote, baslik: "Notlar", children: (
          <Textarea id="tp-not" aria-label="Açıklama" rows={sikistir ? 2 : 3} value={not} onChange={(e) => setNot(e.target.value)}
            placeholder={durum === "hastalik" ? "Örn: 3 günlük rapor getirdi" : durum === "izinli" ? "Örn: Yıllık izin, cenaze izni…" : "Örn: Beton dökümü nedeniyle mesaiye kaldı"} />
        ),
      })}

      <div className={cn("flex flex-wrap items-center gap-3", !sikistir && "rounded-xl border border-border bg-card p-4")}>
        {kisi && rol !== "sef" && kisi.ucretTipi === "gunluk" && (
          <div className="flex-1 text-sm">
            <span className="text-muted-foreground">Bu günün ücreti: </span>
            <b className="tabular">{fmtTL(Math.round(tutar))}</b>
            {taslak.mesai > 0 && <span className="text-muted-foreground"> (mesai {virgul(taslak.mesai)} saat dahil)</span>}
          </div>
        )}
        <Button size="xl" className={cn(sikistir ? "w-full" : "min-w-56 flex-1 sm:flex-none")} disabled={!tamam} onClick={kaydet}>
          <Check />{kaydedildi ? "Kaydedildi" : "Puantajı kaydet"}
        </Button>
        {!sikistir && kaydedildi && (
          <Button asChild variant="outline" size="xl"><AppLink to="puantajlistesi"><UsersRound />Puantaj listesine git</AppLink></Button>
        )}
      </div>
    </div>
  );
}
