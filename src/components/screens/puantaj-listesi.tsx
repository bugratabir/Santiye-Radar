"use client";
/**
 * Puantaj listesi: aylık puantaj çizelgesi (kişi × gün), ay sonu gün, mesai ve ücret toplamı.
 * Yeni personel buradan eklenir. Hücreye dokununca o günün tek kişilik kaydı açılır.
 * Çizelgede ücret yoktur (telefon sahada elden ele geçebilir). Yevmiye ve tutarlar yalnızca
 * patron ve muhasebenin gördüğü "Ücretler" sekmesindedir. Şef yalnızca kendi şantiyesini görür.
 */
import * as React from "react";
import { ClipboardCheck, IdCard, PenLine, Search, UserPlus } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { useDepo } from "@/lib/depo";
import { fmtTL } from "@/lib/hesap";
import { DEMO_SEF_ID, kullaniciBul } from "@/lib/ornek-veri";
import { personelDeposu, personelEkle, puantajListesi, type Personel } from "@/lib/personel";
import { DURUM_ADI, DURUM_HARF, DURUM_SIRASI, ayinGunleri, gunDegeri, kayitTutari, puantajDeposu, type PuantajDurumu, type PuantajKaydi } from "@/lib/puantaj";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";
import { PersonelEklePenceresi } from "./personel";
import { TekPuantajFormu } from "./puantaj-kayit";

const HUCRE: Record<PuantajDurumu, string> = {
  geldi: "bg-success-surface text-success",
  yarim: "bg-celik-soft text-info-text",
  gelmedi: "bg-danger-surface text-destructive",
  izinli: "bg-warning-surface text-warning",
  hastalik: "bg-warning-surface text-warning",
  tatil: "bg-secondary text-muted-foreground",
};
const virgul = (n: number) => String(+n.toFixed(2)).replace(".", ",");
const ayAdi = (ay: string) => {
  const [y, m] = ay.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
};
const oncekiAy = (ay: string, n: number) => {
  const [y, m] = ay.split("-").map(Number);
  const d = new Date(y, m - 1 - n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const haftaGunu = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { weekday: "narrow" });
};

type Ozet = { gun: number; mesai: number; izin: number; tutar: number };
function kisiOzeti(p: Personel, kayitlar: PuantajKaydi[]): Ozet {
  return kayitlar.reduce<Ozet>((o, k) => ({
    gun: o.gun + gunDegeri(k.durum),
    mesai: o.mesai + k.mesai,
    izin: o.izin + (k.durum === "izinli" || k.durum === "hastalik" ? 1 : 0),
    tutar: o.tutar + kayitTutari(k, p),
  }), { gun: 0, mesai: 0, izin: 0, tutar: 0 });
}

export function PuantajListesiEkrani() {
  const { rol, santiyeler } = useDurum();
  const bugun = useBugun();
  const personel = useDepo(personelDeposu);
  const kayitlar = useDepo(puantajDeposu);
  const sef = rol === "sef";
  const finans = !sef;
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const liste = sef ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;
  const [secili, setSantiyeId] = React.useState("s1");
  const santiyeId = sef ? sefSantiye : secili;
  const buAy = bugun.slice(0, 7);
  const [aySecim, setAy] = React.useState<string | null>(null);
  const ay = aySecim ?? buAy;
  const [ara, setAra] = React.useState("");
  const [hucre, setHucre] = React.useState<{ personelId: string; tarih: string } | null>(null);
  const [ekleNo, setEkleNo] = React.useState(0);
  const [ekleAcik, setEkleAcik] = React.useState(false);
  const [sekmeSecim, setSekme] = React.useState<"cizelge" | "ucret">("cizelge");
  const sekme = finans ? sekmeSecim : "cizelge";

  const gunler = ayinGunleri(ay);
  const ekip = puantajListesi(personel, santiyeId)
    .filter((p) => !ara.trim() || p.ad.toLocaleLowerCase("tr-TR").includes(ara.trim().toLocaleLowerCase("tr-TR")))
    .sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  const ayKayitlari = kayitlar.filter((k) => k.santiyeId === santiyeId && k.tarih.startsWith(ay));
  const kisiKayit = (pid: string) => ayKayitlari.filter((k) => k.personelId === pid);
  const harita = new Map(ayKayitlari.map((k) => [k.personelId + "|" + k.tarih, k]));
  const ozetler = new Map(ekip.map((p) => [p.id, kisiOzeti(p, kisiKayit(p.id))]));
  const toplam = [...ozetler.values()].reduce((t, o) => ({ gun: t.gun + o.gun, mesai: t.mesai + o.mesai, izin: t.izin + o.izin, tutar: t.tutar + o.tutar }), { gun: 0, mesai: 0, izin: 0, tutar: 0 });
  const bugunEksik = ay === buAy ? ekip.filter((p) => !harita.has(p.id + "|" + bugun)).length : 0;
  const hucreKisi = personel.find((p) => p.id === hucre?.personelId);

  // Telefonda çizelge bugünün sütunu görünecek şekilde açılır
  const kaydirici = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const k = kaydirici.current;
    const th = k?.querySelector<HTMLElement>("[data-bugun]");
    if (k && th) k.scrollLeft = Math.max(0, th.offsetLeft + th.offsetWidth + 8 - k.clientWidth);
  }, [ay, santiyeId, bugun]);

  return (
    <>
      <EkranBasligi
        baslik="Puantaj listesi"
        aciklama="Aylık puantaj çizelgesi: kim kaç gün çalıştı, ne kadar mesai yaptı"
        sag={
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={() => { setEkleNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />Personel ekle</Button>
            <Button asChild variant="koyu" size="lg"><AppLink to="puantaj"><ClipboardCheck />Yoklama al</AppLink></Button>
            <Button asChild variant="outline" size="lg"><AppLink to="puantajkayit"><PenLine />Yeni puantaj</AppLink></Button>
            {sekme === "ucret" ? (
              <CsvButonu className="h-12" dosyaAdi={`ucretler-${santiyeId}-${ay}`}
                basliklar={["Ad soyad", "Görev", "Yevmiye (TL)", "Gün", "Mesai saati", "Tutar (TL)"]}
                satirlar={() => ekip.map((p) => { const o = ozetler.get(p.id)!; return [p.ad, p.gorev, p.ucretTipi === "gunluk" ? p.ucret : "", o.gun, o.mesai, Math.round(o.tutar)]; })} />
            ) : (
              <CsvButonu className="h-12" dosyaAdi={`puantaj-${santiyeId}-${ay}`}
                basliklar={["Ad soyad", "Görev", ...gunler.map((g) => String(Number(g.slice(8)))), "Gün", "Mesai saati", "İzin/rapor"]}
                satirlar={() => ekip.map((p) => {
                  const o = ozetler.get(p.id)!;
                  return [p.ad, p.gorev, ...gunler.map((g) => { const k = harita.get(p.id + "|" + g); return k ? DURUM_HARF[k.durum] : ""; }), o.gun, o.mesai, o.izin];
                })} />
            )}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 space-y-2 sm:max-w-sm">
          <Label htmlFor="pl-santiye">Şantiye</Label>
          <NativeSelect id="pl-santiye" value={santiyeId} disabled={sef} onChange={(e) => setSantiyeId(e.target.value)}>
            {liste.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pl-ay">Ay</Label>
          <NativeSelect id="pl-ay" value={ay} onChange={(e) => setAy(e.target.value)} className="w-48">
            {[0, 1, 2].map((n) => { const a = oncekiAy(buAy, n); return <option key={a} value={a}>{ayAdi(a)}</option>; })}
          </NativeSelect>
        </div>
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="İsim ara" className="h-11 pl-9" aria-label="İsim ara" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <OzetKart etiket="Toplam adam-gün" deger={virgul(toplam.gun)} />
        <OzetKart etiket="Fazla mesai" deger={`${virgul(toplam.mesai)} saat`} />
        <OzetKart etiket="İzinli / raporlu gün" deger={String(toplam.izin)} />
        {sekme === "ucret"
          ? <OzetKart etiket={`${ayAdi(ay).split(" ")[0]} işçilik tutarı`} deger={fmtTL(Math.round(toplam.tutar))} />
          : <OzetKart etiket="Bugün girilmemiş" deger={String(bugunEksik)} ton={bugunEksik ? "dikkat" : undefined} />}
      </div>

      {finans && (
        <div role="tablist" aria-label="Görünüm" className="mt-4 inline-grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1">
          {([["cizelge", "Puantaj çizelgesi"], ["ucret", "Ücretler"]] as const).map(([k, ad]) => (
            <button key={k} role="tab" aria-selected={sekme === k} onClick={() => setSekme(k)}
              className={cn("h-10 rounded-lg px-4 text-sm font-semibold text-muted-foreground", sekme === k && "bg-primary text-primary-foreground")}>
              {ad}
            </button>
          ))}
        </div>
      )}

      {bugunEksik > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-warning/30 bg-warning-surface px-4 py-3 text-sm">
          <span className="flex-1"><b>{bugunEksik} kişinin</b> bugünkü puantajı girilmedi.</span>
          <Button asChild size="sm" variant="outline"><AppLink to="puantaj">Yoklama al</AppLink></Button>
        </div>
      )}

      <Card className="mt-4 border-border bg-card py-0">
        <CardContent className="px-0">
          {ekip.length > 0 && sekme === "ucret" ? (
            <UcretTablosu ekip={ekip} ozetler={ozetler} toplam={toplam} />
          ) : ekip.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="font-semibold">{ara ? "Aramaya uyan kişi yok" : "Bu şantiyede kayıtlı usta veya işçi yok"}</p>
              {!ara && <Button className="mt-3" onClick={() => { setEkleNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />İlk personeli ekle</Button>}
            </div>
          ) : (
            <div className="overflow-x-auto" ref={kaydirici}>
              <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr className="text-xs text-muted-foreground">
                    <th className="sticky left-0 z-10 min-w-40 border-b border-border bg-card px-3 py-2 text-left font-semibold">Personel</th>
                    {gunler.map((g) => (
                      <th key={g} data-bugun={g === bugun ? "" : undefined} className={cn("w-8 border-b border-border px-0 py-1 text-center font-medium", g === bugun && "text-primary")}>
                        <div>{Number(g.slice(8))}</div><div className="text-[10px] opacity-70">{haftaGunu(g)}</div>
                      </th>
                    ))}
                    <th className="border-b border-l border-border px-3 py-2 text-right font-semibold">Gün</th>
                    <th className="border-b border-border px-3 py-2 text-right font-semibold">Mesai</th>
                  </tr>
                </thead>
                <tbody>
                  {ekip.map((p) => {
                    const o = ozetler.get(p.id)!;
                    return (
                      <tr key={p.id}>
                        <td className="sticky left-0 z-10 border-b border-turuncu-cizgi bg-card px-3 py-2">
                          <div className="font-medium whitespace-nowrap">{p.ad}</div>
                          <div className="text-xs whitespace-nowrap text-muted-foreground">{p.gorev}</div>
                        </td>
                        {gunler.map((g) => {
                          const k = harita.get(p.id + "|" + g);
                          const gelecek = g > bugun || g < p.iseGiris;
                          return (
                            <td key={g} className={cn("border-b border-turuncu-cizgi p-0.5", g === bugun && "bg-accent/40")}>
                              <button
                                disabled={gelecek}
                                onClick={() => setHucre({ personelId: p.id, tarih: g })}
                                title={k ? `${DURUM_ADI[k.durum]}${k.mesai ? ` · ${virgul(k.mesai)} saat mesai` : ""}${k.not ? ` · ${k.not}` : ""}` : gelecek ? undefined : "Kayıt yok, girmek için dokunun"}
                                aria-label={`${p.ad}, ${Number(g.slice(8))}. gün: ${k ? DURUM_ADI[k.durum] : "kayıt yok"}`}
                                className={cn("relative grid size-8 place-items-center rounded-md text-xs font-bold",
                                  k ? HUCRE[k.durum] : gelecek ? "" : "border border-dashed border-border text-muted-foreground hover:bg-secondary")}
                              >
                                {k ? DURUM_HARF[k.durum] : ""}
                                {k && k.mesai > 0 && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary" />}
                              </button>
                            </td>
                          );
                        })}
                        <td className="border-b border-l border-turuncu-cizgi px-3 py-2 text-right font-semibold tabular">{virgul(o.gun)}</td>
                        <td className="border-b border-turuncu-cizgi px-3 py-2 text-right tabular">{o.mesai ? virgul(o.mesai) + " sa" : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {sekme === "cizelge" && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {DURUM_SIRASI.map((d) => (
          <span key={d} className="flex items-center gap-1.5"><span className={cn("grid size-5 place-items-center rounded font-bold", HUCRE[d])}>{DURUM_HARF[d]}</span>{DURUM_ADI[d]}</span>
        ))}
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" />Fazla mesai var</span>
      </div>}
      <p className="mt-3 text-xs text-muted-foreground">
        <IdCard className="mr-1 inline size-4 align-text-bottom" />{sekme === "ucret"
          ? <>Bu sekmeyi yalnızca patron ve muhasebe görür. Tutar: yevmiye × gün + mesai saati × saat ücreti × 1,5. Yevmiyeler <AppLink to="personel" className="font-semibold text-foreground underline">Personel</AppLink> ekranından değişir.</>
          : <>Belge ve SGK bilgileri <AppLink to="personel" className="font-semibold text-foreground underline">Personel</AppLink> ekranında.{finans ? " Ücretler saha ekibine gösterilmez, yukarıdaki Ücretler sekmesinde." : ""}</>}
      </p>
      <OrnekVeriNotu className="mt-4" />

      {hucre && hucreKisi && (
        <Dialog open onOpenChange={(a) => !a && setHucre(null)}>
          <DialogContent className="max-w-md bg-yuzey" onOpenAutoFocus={(e) => e.preventDefault()}>
            <DialogTitle>{hucreKisi.ad}</DialogTitle>
            <DialogDescription>
              {new Date(hucre.tarih + "T12:00:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" })} · {hucreKisi.gorev}
            </DialogDescription>
            <div className="mt-2 max-h-[70vh] overflow-y-auto pr-1">
              <TekPuantajFormu key={hucre.personelId + hucre.tarih} sikistir varsayilan={{ ...hucre, santiyeId }} onBitti={() => setHucre(null)} />
            </div>
          </DialogContent>
        </Dialog>
      )}
      <PersonelEklePenceresi
        key={ekleNo}
        acik={ekleAcik}
        rol={rol}
        bugun={bugun}
        santiyeler={liste}
        varsayilanSantiye={santiyeId}
        sadeceSaha
        onKapat={() => setEkleAcik(false)}
        onEkle={(x) => { personelEkle(x); if (x.santiyeId) setSantiyeId(x.santiyeId); setEkleAcik(false); }}
      />
    </>
  );
}

function UcretTablosu({ ekip, ozetler, toplam }: { ekip: Personel[]; ozetler: Map<string, Ozet>; toplam: Ozet }) {
  const th = "border-b border-border px-3 py-2 font-semibold";
  const td = "border-b border-turuncu-cizgi px-3 py-2";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className={cn(th, "text-left")}>Personel</th>
            <th className={cn(th, "text-right")}>Yevmiye</th>
            <th className={cn(th, "text-right")}>Gün</th>
            <th className={cn(th, "text-right")}>Mesai</th>
            <th className={cn(th, "text-right")}>Tutar</th>
          </tr>
        </thead>
        <tbody>
          {ekip.map((p) => {
            const o = ozetler.get(p.id)!;
            return (
              <tr key={p.id}>
                <td className={td}><div className="font-medium">{p.ad}</div><div className="text-xs text-muted-foreground">{p.gorev}</div></td>
                <td className={cn(td, "text-right whitespace-nowrap tabular")}>{p.ucretTipi === "gunluk" ? fmtTL(p.ucret) : "Maaşlı"}</td>
                <td className={cn(td, "text-right tabular")}>{virgul(o.gun)}</td>
                <td className={cn(td, "text-right tabular")}>{o.mesai ? virgul(o.mesai) + " sa" : "–"}</td>
                <td className={cn(td, "text-right font-semibold whitespace-nowrap tabular")}>{fmtTL(Math.round(o.tutar))}</td>
              </tr>
            );
          })}
          <tr className="font-semibold">
            <td className="px-3 py-3">Toplam</td>
            <td />
            <td className="px-3 py-3 text-right tabular">{virgul(toplam.gun)}</td>
            <td className="px-3 py-3 text-right tabular">{toplam.mesai ? virgul(toplam.mesai) + " sa" : "–"}</td>
            <td className="px-3 py-3 text-right whitespace-nowrap tabular">{fmtTL(Math.round(toplam.tutar))}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function OzetKart({ etiket, deger, ton }: { etiket: string; deger: string; ton?: "dikkat" }) {
  return (
    <Card className="gap-1 border-border bg-card py-4">
      <CardContent className="px-4">
        <div className="text-sm text-muted-foreground">{etiket}</div>
        <div className={cn("font-display text-2xl font-bold tabular sm:text-3xl", ton === "dikkat" && "text-warning")}>{deger}</div>
      </CardContent>
    </Card>
  );
}
