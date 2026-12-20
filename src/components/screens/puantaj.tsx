"use client";
import * as React from "react";
import { CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Info, QrCode, ScanLine, Smartphone, UserPlus, WifiOff, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { useDepo } from "@/lib/depo";
import { DEMO_SEF_ID, gunEkle, kullaniciBul } from "@/lib/ornek-veri";
import { GOREVLER, personelDeposu, personelEkle, puantajListesi, type Personel } from "@/lib/personel";
import { DURUM_ADI, GUNLUK_SAAT, eksikPuantajGunleri, gunDegeri, puantajDeposu, puantajKaydet, type PuantajDurumu } from "@/lib/puantaj";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";

type Yoklama = "tam" | "yarim" | "yok";

/** Örnek ilk durum: Kartal'da biri yarım gün, biri gelmedi */
const ILK_YOKLAMA: Record<string, Yoklama> = { "s1-i6": "yarim", "s1-i7": "yok" };

export function PuantajEkrani() {
  const { rol, santiyeler, fiyatlar } = useDurum();
  const bugun = useBugun();
  const yevmiye = fiyatlar.find((f) => f.id === "yevmiye")?.fiyat ?? 2400;
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const liste = rol === "sef" ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;
  const [santiyeId, setSantiyeId] = React.useState(rol === "sef" ? sefSantiye : "s1");
  React.useEffect(() => { if (rol === "sef") setSantiyeId(sefSantiye); }, [rol, sefSantiye]);

  // İşçiler Personel modülünden gelir; burada eklenen de oraya yazılır
  const personel = useDepo(personelDeposu);
  const kayitlar = useDepo(puantajDeposu);
  // Seçili gün: boşsa bugün. Geçmiş günler açılıp düzeltilebilir, ileri tarih seçilemez.
  const [tarihSecim, setTarihSecim] = React.useState<string | null>(null);
  const tarih = tarihSecim && tarihSecim <= bugun ? tarihSecim : bugun;
  const bugunMu = tarih === bugun;
  // Bu oturumda değiştirilen işaretler (gün + şantiye başına); kaydedince depoya yazılır
  const [degisen, setDegisen] = React.useState<Record<string, Yoklama>>({});
  const [ekleAcik, setEkleAcik] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [qrAcik, setQrAcik] = React.useState(false);
  const [kaydedildi, setKaydedildi] = React.useState(false);

  const ekip = puantajListesi(personel, santiyeId);
  const gunKayitlari = new Map(kayitlar.filter((k) => k.santiyeId === santiyeId && k.tarih === tarih).map((k) => [k.personelId, k]));
  const kayitliGun = gunKayitlari.size > 0;
  const kayittan = (d: PuantajDurumu): Yoklama => (d === "geldi" ? "tam" : d === "yarim" ? "yarim" : "yok");
  // Öncelik: bu oturumdaki değişiklik > kayıtlı durum > (bugün, kayıt yoksa) örnek ilk durum > geldi
  const durum = ekip.map((w) => degisen[w.id] ?? (gunKayitlari.has(w.id) ? kayittan(gunKayitlari.get(w.id)!.durum) : !kayitliGun && bugunMu ? ILK_YOKLAMA[w.id] : undefined) ?? "tam");
  const kaydedilmemis = Object.keys(degisen).length > 0 || (!kayitliGun && ekip.length > 0);
  const gunDegistir = (t: string) => {
    if (Object.keys(degisen).length && !window.confirm("Kaydedilmemiş değişiklikler var. Kaydetmeden başka güne geçilsin mi?")) return;
    setDegisen({}); setKaydedildi(false); setTarihSecim(t > bugun ? bugun : t);
  };
  const tarihYazi = new Date(tarih + "T12:00:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" });
  // Ay özeti gerçek kayıtlardan: seçili günün ayı
  const ay = tarih.slice(0, 7);
  const ayKayit = kayitlar.filter((k) => k.santiyeId === santiyeId && k.tarih.startsWith(ay));
  const ayAdamGun = ayKayit.reduce((a, k) => a + gunDegeri(k.durum), 0);
  const ayGunSayisi = new Set(ayKayit.filter((k) => k.durum !== "tatil").map((k) => k.tarih)).size;
  const ayGelmedi = ayKayit.filter((k) => k.durum === "gelmedi").length;
  const ilkGiris = ekip.reduce<string | undefined>((m, p) => (!m || p.iseGiris < m ? p.iseGiris : m), undefined);
  const eksikGunler = ekip.length ? eksikPuantajGunleri(santiyeId, bugun, kayitlar, ilkGiris).filter((t) => t.startsWith(ay)) : [];
  const ayAdi = new Date(tarih + "T12:00:00").toLocaleDateString("tr-TR", { month: "long" });
  const gelen = durum.filter((d) => d !== "yok").length;
  const adamGun = durum.reduce((a, d) => a + (d === "tam" ? 1 : d === "yarim" ? 0.5 : 0), 0);
  const isaretle = (i: number, d: Yoklama) => { setKaydedildi(false); setDegisen({ ...degisen, [ekip[i].id]: d }); };

  return (
    <>
      <EkranBasligi
        baslik="Yoklama al"
        aciklama={<>Seçili gün kim geldi, kim gelmedi. Geçmiş bir günü açıp düzeltebilirsiniz. Kaydedince <AppLink to="puantajlistesi" className="font-semibold underline">puantaj listesine</AppLink> işlenir.</>}
        sag={
          <div className="flex gap-2">
            <Button variant="koyu" size="lg" onClick={() => { setPencereNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />İşçi ekle</Button>
            <Button variant="outline" size="lg" onClick={() => setQrAcik(true)}><QrCode />QR ile yoklama</Button>
            <CsvButonu className="h-12" dosyaAdi={`puantaj-${santiyeId}-${tarih}`} basliklar={["İşçi", "Meslek", tarih]} satirlar={() => ekip.map((x, i) => [x.ad, x.gorev, durum[i] === "tam" ? "Tam gün" : durum[i] === "yarim" ? "Yarım gün" : "Gelmedi"])} />
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="w-full max-w-md space-y-2">
          <Label htmlFor="pt-santiye">Şantiye</Label>
          <NativeSelect id="pt-santiye" value={santiyeId} onChange={(e) => { if (Object.keys(degisen).length && !window.confirm("Kaydedilmemiş değişiklikler var. Başka şantiyeye geçilsin mi?")) return; setDegisen({}); setKaydedildi(false); setSantiyeId(e.target.value); }} disabled={rol === "sef"}>
            {liste.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pt-tarih">Gün</Label>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="size-11" aria-label="Önceki gün" onClick={() => gunDegistir(gunEkle(tarih, -1))}><ChevronLeft /></Button>
            <Input id="pt-tarih" type="date" max={bugun} value={tarih} onChange={(e) => e.target.value && gunDegistir(e.target.value)} className="h-11 w-44" />
            <Button variant="outline" size="icon" className="size-11" aria-label="Sonraki gün" disabled={bugunMu} onClick={() => gunDegistir(gunEkle(tarih, 1))}><ChevronRight /></Button>
            {!bugunMu && <Button variant="ghost" className="h-11" onClick={() => gunDegistir(bugun)}>Bugün</Button>}
          </div>
        </div>
      </div>

      <div className={cn("mb-4 flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm",
        kayitliGun && !Object.keys(degisen).length ? "border-success/30 bg-success-surface text-success" : "border-warning/30 bg-warning-surface text-warning")}>
        <CalendarDays className="size-4 shrink-0" />
        <span className="font-semibold">{tarihYazi}{bugunMu ? " (bugün)" : ""}</span>
        <span>
          {Object.keys(degisen).length ? `· ${Object.keys(degisen).length} kişide değişiklik var, kaydetmeyi unutmayın`
            : kayitliGun ? `· Bu günün puantajı kayıtlı${bugunMu ? "" : ", değiştirip yeniden kaydederek düzeltebilirsiniz"}`
            : "· Bu gün için henüz puantaj girilmedi"}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <Card className="border-border bg-card py-2">
          <CardContent className="px-0">
            {ekip.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="font-semibold">Bu şantiyede kayıtlı işçi yok</p>
                <Button className="mt-3" onClick={() => { setPencereNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />İlk işçiyi ekle</Button>
              </div>
            ) : (
              <ul className="divide-y divide-turuncu-cizgi">
                {ekip.map((w, i) => (
                  <li key={w.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{w.ad}</div>
                      <div className="text-xs text-muted-foreground">
                        {w.gorev}
                        {(() => { const k = gunKayitlari.get(w.id); return k && !degisen[w.id] && !["geldi", "yarim", "gelmedi"].includes(k.durum) ? <span className="ml-2 rounded bg-celik-soft px-1.5 py-0.5 font-semibold text-info-text">{DURUM_ADI[k.durum]}</span> : null; })()}
                        {(() => { const k = gunKayitlari.get(w.id); return k && k.mesai > 0 && !degisen[w.id] ? <span className="ml-2">+{k.mesai} sa mesai</span> : null; })()}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-card p-1">
                      {(["tam", "yarim", "yok"] as Yoklama[]).map((d) => (
                        <button key={d} onClick={() => isaretle(i, d)} aria-pressed={durum[i] === d}
                          className={cn("h-10 rounded-md px-3 text-xs font-semibold text-muted-foreground",
                            durum[i] === d && (d === "yok" ? "bg-danger-surface text-destructive" : d === "yarim" ? "bg-celik-soft text-info-text" : "bg-success-surface text-success"))}>
                          {d === "tam" ? "Geldi" : d === "yarim" ? "Yarım" : "Yok"}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card className="border-border bg-card">
            <CardContent className="grid grid-cols-2 gap-4">
              <div><div className="text-sm text-muted-foreground">Sahada</div><div className="font-display text-3xl font-bold">{gelen} / {ekip.length}</div></div>
              <div><div className="text-sm text-muted-foreground">{bugunMu ? "Bugün" : "O gün"} adam-gün</div><div className="font-display text-3xl font-bold tabular">{adamGun.toLocaleString("tr-TR")}</div></div>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardHeader><CardTitle className="capitalize">{ayAdi} özeti</CardTitle><CardDescription>Kayıtlı puantajdan hesaplanır. Kişi kişi döküm <AppLink to="puantajlistesi" className="underline">puantaj listesinde</AppLink>.</CardDescription></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Toplam adam-gün</span><span className="font-semibold tabular">{ayAdamGun.toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between"><span>Ortalama günlük işçi</span><span className="font-semibold tabular">{ayGunSayisi ? (ayAdamGun / ayGunSayisi).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) : "–"}</span></div>
              <div className="flex justify-between"><span>Gelmedi işaretli kişi-gün</span><span className="font-semibold tabular">{ayGelmedi}</span></div>
              {eksikGunler.length > 0 && (
                <div className="border-t border-border pt-2">
                  <div className="mb-1.5 font-semibold text-warning">Puantajı girilmemiş {eksikGunler.length} gün</div>
                  <div className="flex flex-wrap gap-1.5">
                    {eksikGunler.map((t) => (
                      <button key={t} onClick={() => gunDegistir(t)} className={cn("h-9 min-w-9 rounded-md border border-warning/40 px-2 text-xs font-semibold", t === tarih ? "bg-warning text-white" : "bg-warning-surface text-warning")}>
                        {Number(t.slice(8))}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          <Button size="xl" className="w-full" onClick={() => {
            // Yoklama seçili günün kaydı olarak yazılır. Kayıtlı olup değiştirilmeyen kişiler (izin, mesai, not) olduğu gibi kalır.
            puantajKaydet(ekip.flatMap((w, i) => {
              const eski = gunKayitlari.get(w.id);
              if (eski && !degisen[w.id]) return [];
              return [{
                personelId: w.id, santiyeId, tarih,
                durum: durum[i] === "tam" ? "geldi" as const : durum[i] === "yarim" ? "yarim" as const : "gelmedi" as const,
                saat: durum[i] === "tam" ? GUNLUK_SAAT : durum[i] === "yarim" ? GUNLUK_SAAT / 2 : 0,
                mesai: durum[i] === "tam" && eski?.durum === "geldi" ? eski.mesai : 0,
              }];
            }));
            setDegisen({});
            setKaydedildi(true);
          }} disabled={!ekip.length || (!kaydedilmemis && !kaydedildi)}><CheckCircle2 />{kaydedildi && !kaydedilmemis ? "Kaydedildi" : kayitliGun ? "Düzeltmeyi kaydet" : "Puantajı kaydet"}</Button>
          <div className="flex gap-2 rounded-xl border border-border bg-card p-3 text-xs text-muted-foreground">
            <Info className="size-4 shrink-0" />
            <span><b>QR ile yoklama:</b> Şantiye girişine asılan QR kodu işçi kendi telefonuyla okutur, geliş saati puantaja kendiliğinden işlenir. Şefin herkesi tek tek işaretlemesine gerek kalmaz.</span>
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><WifiOff className="size-4" />İnternet yoksa telefona kaydedilir, çekince gönderilir (Aşama 5).</p>
        </div>
      </div>
      <OrnekVeriNotu className="mt-6" />

      <IsciEklePenceresi
        key={pencereNo}
        acik={ekleAcik}
        santiyeler={liste}
        varsayilanSantiye={santiyeId}
        santiyeSabit={rol === "sef"}
        bugun={bugun}
        yevmiye={yevmiye}
        onKapat={() => setEkleAcik(false)}
        onEkle={(w) => {
          personelEkle(w);
          // Başka şantiyeye eklendiyse o şantiyenin listesine geç, eklenen kişi görünsün
          if (w.santiyeId) setSantiyeId(w.santiyeId);
          setEkleAcik(false);
        }}
      />
      <QrPenceresi acik={qrAcik} onKapat={() => setQrAcik(false)} />
    </>
  );
}

function IsciEklePenceresi({ acik, santiyeler, varsayilanSantiye, santiyeSabit, bugun, yevmiye, onKapat, onEkle }: {
  acik: boolean; bugun: string; yevmiye: number; santiyeler: { id: string; ad: string }[]; varsayilanSantiye: string; santiyeSabit: boolean; onKapat: () => void; onEkle: (w: Personel) => void;
}) {
  const [ad, setAd] = React.useState("");
  const [santiye, setSantiye] = React.useState(varsayilanSantiye);
  const [is, setIs] = React.useState("Düz işçi");
  const [telefon, setTelefon] = React.useState("");
  const tamam = ad.trim().split(/\s+/).length >= 2;
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary"><UserPlus className="size-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">Puantaja işçi ekle</DialogTitle>
            <DialogDescription>Personel listesine de kaydedilir. Ücret ve belgeleri Personel ekranından tamamlanır.</DialogDescription>
          </div>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="space-y-2">
            <Label htmlFor="w-santiye">Hangi şantiyede çalışacak?</Label>
            <NativeSelect id="w-santiye" value={santiye} onChange={(e) => setSantiye(e.target.value)} disabled={santiyeSabit}>
              {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="w-ad">Ad soyad</Label><Input id="w-ad" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn: Ahmet Kara" /></div>
          <div className="space-y-2">
            <Label htmlFor="w-is">Görevi</Label>
            <NativeSelect id="w-is" value={is} onChange={(e) => setIs(e.target.value)}>
              {GOREVLER.saha.map((m) => <option key={m}>{m}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="w-tel">Telefon (isteğe bağlı)</Label><Input id="w-tel" inputMode="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="05xx xxx xx xx" /></div>
          <p className="text-xs text-muted-foreground">Telefon girilirse işçiye QR yoklama bağlantısı SMS ile gider (Aşama 5).</p>
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-yuzey-border bg-card px-5 py-4">
          <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Vazgeç</Button>
          <Button type="button" size="xl" disabled={!tamam} onClick={() => onEkle({
            id: "p" + Date.now().toString(36), ad: ad.trim(), gorev: is, grup: "saha", santiyeId: santiye, telefon: telefon.trim() || undefined,
            ucretTipi: "gunluk", ucret: yevmiye, iseGiris: bugun, sgkGirisi: false, belgeler: [], aktif: true,
          })}><Check />Ekle</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function QrPenceresi({ acik, onKapat }: { acik: boolean; onKapat: () => void }) {
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey">
        <DialogTitle>QR ile yoklama nedir?</DialogTitle>
        <DialogDescription>Şefin sabah tek tek işaretleme yapmasına gerek kalmaz.</DialogDescription>
        <div className="mt-4 grid place-items-center rounded-xl border border-turuncu-cizgi bg-card p-5">
          <QrCode className="size-28 text-celik" strokeWidth={1.25} />
          <div className="mt-1 text-sm font-semibold">Kartal B Blok · giriş kapısı</div>
        </div>
        <ol className="mt-4 space-y-3 text-sm">
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground">1</span><span>Bu QR kod yazdırılıp şantiye girişine asılır.</span></li>
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground"><Smartphone className="size-4" /></span><span>İşçi sabah gelince telefon kamerasıyla okutur. Uygulama indirmesi gerekmez.</span></li>
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground"><ScanLine className="size-4" /></span><span>Geliş saati puantaja kendiliğinden “Geldi” olarak işlenir. Telefonu olmayan işçiyi şef kendi telefonundan işaretler.</span></li>
        </ol>
        <p className="mt-4 rounded-lg bg-accent p-3 text-xs text-accent-foreground">Faydası: Sabah yoklaması saniyeler sürer, “geldim ama yazılmamış” tartışması biter, geç gelenler saatiyle görünür. Prototipte kod çalışmaz, Aşama 5’te devreye girer.</p>
        <Button size="lg" className="mt-4 w-full" onClick={onKapat}>Anladım</Button>
      </DialogContent>
    </Dialog>
  );
}
