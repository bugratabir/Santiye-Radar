"use client";
/**
 * Makine, araç ve yakıt takibi. Rakiplerde (Procore Equipment, Tracktics, yerli filo takip yazılımları) temel özellik.
 * Şef akşam sayaçları toplu girer, dolumda litre ve sayacı yazar. Patron yakıt sapmasını, boşta bekleyen kiralık
 * makineyi, bakım ve muayene sürelerini tek ekranda görür; muhasebe kira dökümünü firmaya gönderir.
 */
import * as React from "react";
import {
  AlertTriangle, CarFront, Check, ChevronRight, Construction, Cog, Forklift, Fuel, Gauge, ImagePlus, Loader2, MessageCircle, Plus, Send,
  Tractor, Truck, Wrench, X, Zap,
} from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { kaydiGonder, urldenBlob } from "@/lib/cevrimdisi";
import { sayiOku, useDepo } from "@/lib/depo";
import { fmtKurus, fmtMilyon, fmtSayi } from "@/lib/hesap";
import {
  CALISMA_DURUM_ADI, KIRA_TIPI_ADI, MAKINE_TURU_ADI, ayBakimi, ayCalismasi, ayYakiti, bakimDeposu, bakimDurumu, belgeDurumlari, birimAdi, bostaGunSayisi,
  bugununKaydi, calismaDeposu, calismaKaydet, dolumOnizleme, girisBekleyenler, guncelSayac, kiraTahakkuku, makineDeposu, makineUyarilari, sonFiyat,
  tuketimAraliklari, tuketimBirimi, tuketimDurumu, yakitDeposu, type Calisma, type CalismaDurumu, type Makine, type MakineTuru, type MakineUyarisi, type YakitKaydi,
} from "@/lib/makine";
import { DEMO_SEF_ID, santiyeListesi, bugunISO, gunEkle, kullaniciBul, santiyeBul, type Gorev } from "@/lib/ornek-veri";
import { rolKullanici } from "@/lib/satin-alma";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { damgaliFotolar } from "./gorevler";
import { OrnekVeriNotu } from "./ortak";

type Sekme = "makineler" | "calisma" | "yakit";
const SEKMELER: { id: Sekme; ad: string }[] = [
  { id: "makineler", ad: "Makineler" },
  { id: "calisma", ad: "Çalışma kayıtları" },
  { id: "yakit", ad: "Yakıt" },
];
const TUR_IKON: Record<MakineTuru, React.ComponentType<{ className?: string }>> = {
  ekskavator: Tractor, loder: Tractor, vinc: Construction, kamyon: Truck, jenerator: Zap, forklift: Forklift, arac: CarFront, diger: Cog,
};
const DURUM_RENK: Record<CalismaDurumu, string> = { calisti: "bg-primary", bekledi: "bg-warning", arizali: "bg-destructive" };

const yeniId = (on: string) => on + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const virgul = (n: number, basamak = 1) => n.toFixed(basamak).replace(".", ",");
const kisaTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
};
const gunAdi = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
};
const ayAdi = (iso: string) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
};
const fark = (c: Calisma) => (c.bit !== undefined && c.bas !== undefined ? +(c.bit - c.bas).toFixed(1) : 0);
const ucretMetni = (m: Makine) => (m.kira ? `${KIRA_TIPI_ADI[m.kira.tip]} ${fmtKurus(m.kira.ucretKurus)} + KDV` : "");

function useMakineVerisi() {
  return {
    makineler: useDepo(makineDeposu),
    calismalar: useDepo(calismaDeposu),
    yakitlar: useDepo(yakitDeposu),
    bakimlar: useDepo(bakimDeposu),
  };
}

/** Panel için: şantiyenin makine uyarıları */
export function useMakineOzeti(santiyeId: string) {
  const bugun = useBugun();
  const { makineler, calismalar, yakitlar } = useMakineVerisi();
  const l = makineler.filter((m) => m.santiyeId === santiyeId);
  return { sayi: l.length, uyarilar: makineUyarilari(l, calismalar, yakitlar, bugun) };
}

export function MakinelerEkrani() {
  const { rol } = useDurum();
  const bugun = useBugun();
  const { makineler, calismalar, yakitlar, bakimlar } = useMakineVerisi();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const finans = rol !== "sef";
  const girisYetkisi = rol !== "muhasebe";
  const [sekme, setSekme] = React.useState<Sekme>("makineler");
  const [santiye, setSantiye] = React.useState("hepsi");
  const [detay, setDetay] = React.useState<string | null>(null);
  const [calisma, setCalisma] = React.useState<{ makineId?: string } | null>(null);
  const [yakit, setYakit] = React.useState<{ makineId?: string } | null>(null);
  const [pencereNo, setPencereNo] = React.useState(0);

  const santiyeId = rol === "sef" ? sefSantiye : santiye === "hepsi" ? undefined : santiye;
  const kapsam = makineler.filter((m) => !santiyeId || m.santiyeId === santiyeId);
  const uyarilar = makineUyarilari(kapsam, calismalar, yakitlar, bugun);
  const bekleyen = girisBekleyenler(kapsam, calismalar, bugun);
  const ayGider = kapsam.reduce((t, m) => t + kiraTahakkuku(m, calismalar, bugun) + ayYakiti(m, yakitlar, bugun).tutarKurus + ayBakimi(m, bakimlar, bugun), 0);
  const ayLitre = kapsam.reduce((t, m) => t + ayYakiti(m, yakitlar, bugun).litre, 0);
  const bakimSayisi = uyarilar.filter((u) => u.kisa.startsWith("Bakım")).length;
  const belgeSayisi = uyarilar.filter((u) => u.kisa.endsWith("doldu") || u.kisa.endsWith("yaklaştı")).length;
  const detayMakine = makineler.find((m) => m.id === detay);

  const calismaAc = (makineId?: string) => { setPencereNo((n) => n + 1); setCalisma({ makineId }); };
  const yakitAc = (makineId?: string) => { setPencereNo((n) => n + 1); setYakit({ makineId }); };

  return (
    <>
      <EkranBasligi
        baslik="Makine ve araçlar"
        aciklama="Çalışma saati, yakıt, kira, bakım ve muayene takibi"
        sag={
          <div className="flex flex-wrap gap-2">
            {girisYetkisi && <Button size="lg" onClick={() => calismaAc()}><Gauge />Günlük sayaç gir</Button>}
            <Button size="lg" variant="outline" onClick={() => yakitAc()}><Fuel />Yakıt gir</Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Ozet etiket="Bugün sayacı girilen" deger={`${kapsam.length - bekleyen.length}/${kapsam.length}`} ton={bekleyen.length && girisYetkisi ? "dikkat" : undefined} onClick={() => (girisYetkisi && bekleyen.length ? calismaAc() : setSekme("calisma"))} />
        {finans
          ? <Ozet etiket={`${ayAdi(bugun).split(" ")[0]} makine gideri`} deger={fmtMilyon(ayGider / 100)} onClick={() => setSekme("makineler")} />
          : <Ozet etiket="Bu ay yakıt" deger={`${fmtSayi(ayLitre)} lt`} onClick={() => setSekme("yakit")} />}
        <Ozet etiket="Bakımı yaklaşan / geçen" deger={String(bakimSayisi)} ton={bakimSayisi ? "dikkat" : undefined} onClick={() => setSekme("makineler")} />
        <Ozet etiket="Muayene, sigorta, kontrol" deger={String(belgeSayisi)} ton={uyarilar.some((u) => u.kisa.endsWith("doldu")) ? "risk" : belgeSayisi ? "dikkat" : undefined} onClick={() => setSekme("makineler")} />
      </div>

      {uyarilar.length > 0 && <UyariKarti uyarilar={uyarilar} santiyeGoster={!santiyeId} onAc={setDetay} />}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-secondary p-1" role="tablist" aria-label="Görünüm">
          {SEKMELER.map((x) => (
            <button key={x.id} role="tab" aria-selected={sekme === x.id} onClick={() => setSekme(x.id)}
              className={cn("h-9 shrink-0 rounded-md px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground", sekme === x.id && "bg-card text-foreground shadow-sm")}>
              {x.ad}
            </button>
          ))}
        </div>
        {rol !== "sef" && (
          <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler</option>
            {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        )}
      </div>

      {sekme === "makineler" && (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {kapsam.length === 0 && <BosListe metin="Bu şantiyede kayıtlı makine yok." />}
          {kapsam.map((m) => (
            <MakineKarti key={m.id} m={m} santiyeGoster={!santiyeId} onAc={() => setDetay(m.id)} onCalisma={girisYetkisi ? () => calismaAc(m.id) : undefined} onYakit={() => yakitAc(m.id)} />
          ))}
        </div>
      )}
      {sekme === "calisma" && <CalismaListesi makineler={kapsam} onAc={setDetay} />}
      {sekme === "yakit" && <YakitListesi makineler={kapsam} onAc={setDetay} />}
      <OrnekVeriNotu className="mt-6" />

      {detayMakine && (
        <MakinePenceresi
          key={detayMakine.id}
          m={detayMakine}
          onKapat={() => setDetay(null)}
          onCalisma={girisYetkisi ? () => { setDetay(null); calismaAc(detayMakine.id); } : undefined}
          onYakit={() => { setDetay(null); yakitAc(detayMakine.id); }}
        />
      )}
      {calisma && (
        <CalismaPenceresi key={pencereNo} makineId={calisma.makineId} varsayilanSantiye={santiyeId ?? sefSantiye ?? "s1"} santiyeSabit={rol === "sef" ? sefSantiye : undefined} onKapat={() => setCalisma(null)} />
      )}
      {yakit && (
        <YakitPenceresi key={pencereNo} makineId={yakit.makineId} makineler={kapsam} onKapat={() => setYakit(null)} />
      )}
    </>
  );
}

function Ozet({ etiket, deger, ton, onClick }: { etiket: string; deger: string; ton?: "risk" | "dikkat"; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("rounded-xl border bg-card p-3 text-left sm:p-4", ton === "risk" && "border-destructive/50 bg-destructive/5", ton === "dikkat" && "border-warning/60 bg-warning/5")}>
      <div className="text-xs font-medium text-muted-foreground first-letter:uppercase sm:text-sm">{etiket}</div>
      <div className={cn("mt-1 font-display text-2xl font-bold tabular sm:text-3xl", ton === "risk" && "text-destructive")}>{deger}</div>
    </button>
  );
}

function BosListe({ metin }: { metin: string }) {
  return (
    <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground lg:col-span-2">
      <Tractor className="mx-auto size-8" />
      <p className="mt-2">{metin}</p>
    </div>
  );
}

function TurIkonu({ tur, className }: { tur: MakineTuru; className?: string }) {
  const I = TUR_IKON[tur];
  return <span className={cn("grid size-11 shrink-0 place-items-center rounded-lg bg-secondary text-foreground", className)}><I className="size-5" /></span>;
}

function UyariKarti({ uyarilar, santiyeGoster, onAc }: { uyarilar: MakineUyarisi[]; santiyeGoster: boolean; onAc: (id: string) => void }) {
  const [hepsi, setHepsi] = React.useState(false);
  const liste = hepsi ? uyarilar : uyarilar.slice(0, 4);
  return (
    <Card className="mt-4 border-warning/40">
      <CardContent>
        <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-5 text-warning" />Dikkat edilmesi gerekenler</h2>
        <ul className="mt-2 divide-y">
          {liste.map((u, i) => (
            <li key={u.makine.id + u.kisa + i}>
              <button type="button" onClick={() => onAc(u.makine.id)} className="flex w-full items-start gap-3 py-2.5 text-left">
                <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", u.seviye === "risk" ? "bg-destructive" : "bg-warning")} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{u.makine.ad}{santiyeGoster && <span className="font-normal text-muted-foreground"> · {santiyeBul(u.makine.santiyeId)?.ad}</span>}</span>
                  <span className="block text-sm text-muted-foreground">{u.metin}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 self-center text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
        {uyarilar.length > 4 && (
          <Button variant="link" className="h-auto p-0" onClick={() => setHepsi(!hepsi)}>{hepsi ? "Daha az göster" : `${uyarilar.length - 4} uyarı daha`}</Button>
        )}
      </CardContent>
    </Card>
  );
}

function MakineKarti({ m, santiyeGoster, onAc, onCalisma, onYakit }: { m: Makine; santiyeGoster: boolean; onAc: () => void; onCalisma?: () => void; onYakit: () => void }) {
  const { rol } = useDurum();
  const bugun = useBugun();
  const { calismalar, yakitlar } = useMakineVerisi();
  const finans = rol !== "sef";
  const sayac = guncelSayac(m, calismalar, yakitlar);
  const bugunku = bugununKaydi(m, calismalar, bugun);
  const t = tuketimDurumu(m, yakitlar);
  const b = bakimDurumu(m, sayac);
  const belgeler = belgeDurumlari(m, bugun).filter((d) => d.tur !== "gecerli");
  const bos = bostaGunSayisi(m, calismalar, bugun);
  const yakitBizde = m.yakit && (!m.kira || m.kira.yakitBizden);
  return (
    <Card className={cn((m.ariza || t?.fazla || b?.tur === "gecti" || belgeler.some((d) => d.tur === "doldu")) && "border-destructive/40")}>
      <CardContent>
        <div className="flex items-start gap-3">
          <TurIkonu tur={m.tur} />
          <div className="min-w-0 flex-1">
            <h2 className="leading-snug font-semibold">{m.ad}</h2>
            <div className="text-sm text-muted-foreground">{[m.plaka, santiyeGoster && santiyeBul(m.santiyeId)?.ad].filter(Boolean).join(" · ")}</div>
          </div>
          {m.sahiplik === "kiralik" ? <Badge variant="accent">Kiralık</Badge> : <Badge variant="secondary">Öz mal</Badge>}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {m.ariza && <Badge variant="danger"><Wrench />Arızalı</Badge>}
          {bugunku
            ? <Badge variant={bugunku.durum === "calisti" ? "success" : bugunku.durum === "bekledi" ? "warning" : "danger"}>
                Bugün: {bugunku.durum === "calisti" ? `${fmtSayi(fark(bugunku))} ${birimAdi(m)}` : CALISMA_DURUM_ADI[bugunku.durum].toLocaleLowerCase("tr-TR")}
              </Badge>
            : <Badge variant="outline">Bugün girilmedi</Badge>}
          {m.kira && bos >= 2 && <Badge variant="danger">{bos} gündür boşta</Badge>}
          {belgeler.map((d) => <Badge key={d.ad} variant={d.tur === "doldu" ? "danger" : "warning"}>{d.ad}: {d.tur === "doldu" ? "doldu" : `${d.gun} gün`}</Badge>)}
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted-foreground">Sayaç</dt>
          <dd className="text-right font-semibold tabular">{fmtSayi(sayac)} {birimAdi(m)}</dd>
          {m.yakit && m.normTuketim && (
            <>
              <dt className="text-muted-foreground">Yakıt tüketimi</dt>
              <dd className={cn("text-right font-semibold tabular", t?.fazla && "text-destructive")}>
                {t ? `${virgul(t.ort)} ${tuketimBirimi(m)}` : "–"}
                <span className="block text-xs font-normal text-muted-foreground">normal {fmtSayi(m.normTuketim)}{t?.fazla && `, %${Math.round((t.oran - 1) * 100)} fazla`}</span>
              </dd>
            </>
          )}
          {m.kira && finans && (
            <>
              <dt className="text-muted-foreground">{m.kira.firma}</dt>
              <dd className="text-right font-semibold">{ucretMetni(m)}</dd>
            </>
          )}
          {m.operator && (
            <>
              <dt className="text-muted-foreground">{m.tur === "arac" ? "Kullanan" : "Operatör"}</dt>
              <dd className="truncate text-right">{m.operator}</dd>
            </>
          )}
        </dl>

        {b && (
          <div className="mt-3">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Periyodik bakım</span>
              <span className={cn("font-semibold", b.tur === "gecti" && "text-destructive", b.tur === "yaklasti" && "text-warning")}>
                {b.tur === "gecti" ? `${fmtSayi(-b.kalan)} ${birimAdi(m)} geçti` : `${fmtSayi(b.kalan)} ${birimAdi(m)} kaldı`}
              </span>
            </div>
            <Progress value={b.oran * 100} className={cn("mt-1 h-2", b.tur === "gecti" && "[&>*]:bg-destructive", b.tur === "yaklasti" && "[&>*]:bg-warning")} />
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {onCalisma && <Button size="sm" variant={bugunku ? "outline" : "default"} onClick={onCalisma}><Gauge />{bugunku ? "Sayacı düzelt" : "Sayaç gir"}</Button>}
          {yakitBizde && <Button size="sm" variant="outline" onClick={onYakit}><Fuel />Yakıt</Button>}
          <Button size="sm" variant="ghost" onClick={onAc}>Ayrıntı<ChevronRight /></Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------- Listeler ----------------
function CalismaListesi({ makineler, onAc }: { makineler: Makine[]; onAc: (id: string) => void }) {
  const bugun = useBugun();
  const { calismalar } = useMakineVerisi();
  const [gunSayisi, setGunSayisi] = React.useState(7);
  const ids = new Set(makineler.map((m) => m.id));
  const l = calismalar.filter((c) => ids.has(c.makineId) && c.tarih <= bugun && c.tarih > gunEkle(bugun, -gunSayisi));
  const tarihler = [...new Set(l.map((c) => c.tarih))].sort((a, b) => b.localeCompare(a));
  if (!tarihler.length) return <div className="mt-4"><BosListe metin="Bu dönemde çalışma kaydı yok." /></div>;
  return (
    <div className="mt-4 space-y-4">
      {tarihler.map((t) => {
        const gun = l.filter((c) => c.tarih === t);
        return (
          <section key={t}>
            <h2 className="mb-2 text-sm font-semibold text-muted-foreground first-letter:uppercase">{t === bugun ? "Bugün" : gunAdi(t)}</h2>
            <Card className="py-0">
              <ul className="divide-y">
                {gun.map((c) => {
                  const m = makineler.find((x) => x.id === c.makineId)!;
                  return (
                    <li key={c.id}>
                      <button type="button" onClick={() => onAc(m.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/40">
                        <span className={cn("size-2.5 shrink-0 rounded-full", DURUM_RENK[c.durum])} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{m.ad}</span>
                          <span className="block truncate text-xs text-muted-foreground">{c.is ?? "–"}{c.operator && ` · ${c.operator}`}</span>
                        </span>
                        <span className="shrink-0 text-right text-sm font-semibold tabular">
                          {c.durum === "calisti" ? `${fmtSayi(fark(c))} ${birimAdi(m)}` : <span className={c.durum === "arizali" ? "text-destructive" : "text-warning"}>{CALISMA_DURUM_ADI[c.durum]}</span>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </section>
        );
      })}
      {gunSayisi < 28 && <Button variant="outline" className="w-full" onClick={() => setGunSayisi(gunSayisi + 7)}>Önceki haftayı göster</Button>}
    </div>
  );
}

function YakitListesi({ makineler, onAc }: { makineler: Makine[]; onAc: (id: string) => void }) {
  const { rol } = useDurum();
  const bugun = useBugun();
  const { yakitlar } = useMakineVerisi();
  const finans = rol !== "sef";
  const ids = new Set(makineler.map((m) => m.id));
  const l = yakitlar.filter((y) => ids.has(y.makineId)).sort((a, b) => b.tarih.localeCompare(a.tarih) || b.sayac - a.sayac).slice(0, 40);
  const ay = yakitlar.filter((y) => ids.has(y.makineId) && y.tarih.slice(0, 7) === bugun.slice(0, 7));
  const tuketimler = new Map<string, number>();
  makineler.forEach((m) => tuketimAraliklari(m, yakitlar).forEach((a) => tuketimler.set(a.kayit.id, a.deger)));
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl border bg-card p-3 text-sm">
        <span><span className="text-muted-foreground">{ayAdi(bugun)}: </span><span className="font-semibold tabular">{fmtSayi(ay.reduce((t, y) => t + y.litre, 0))} lt</span></span>
        {finans && <span><span className="text-muted-foreground">Tutar: </span><span className="font-semibold tabular">{fmtKurus(ay.reduce((t, y) => t + Math.round(y.litre * y.birimFiyatKurus), 0))}</span></span>}
        <span className="text-muted-foreground">{ay.length} dolum</span>
      </div>
      {!l.length && <BosListe metin="Yakıt kaydı yok." />}
      {l.length > 0 && (
        <Card className="py-0">
          <ul className="divide-y">
            {l.map((y) => {
              const m = makineler.find((x) => x.id === y.makineId)!;
              const deger = tuketimler.get(y.id);
              const fazla = deger !== undefined && m.normTuketim && deger > m.normTuketim * 1.2;
              return (
                <li key={y.id}>
                  <button type="button" onClick={() => onAc(m.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/40">
                    <Fuel className={cn("size-5 shrink-0", fazla ? "text-destructive" : "text-muted-foreground")} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{m.ad}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {kisaTarih(y.tarih)} · {fmtSayi(y.sayac)} {birimAdi(m)} · {y.kaynak === "tank" ? "şantiye tankı" : "istasyon"}{y.fotoUrl?.length ? " · fişli" : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-sm tabular">
                      <span className="block font-semibold">{fmtSayi(y.litre)} lt{finans && <span className="font-normal text-muted-foreground"> · {fmtKurus(Math.round(y.litre * y.birimFiyatKurus))}</span>}</span>
                      {deger !== undefined && <span className={cn("block text-xs", fazla ? "font-semibold text-destructive" : "text-muted-foreground")}>{virgul(deger)} {tuketimBirimi(m)}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">Tüketim, iki dolum arası sayaç farkından hesaplanır; her dolumda deponun doldurulduğu varsayılır. Normalin %20 üstü kırmızı görünür.</p>
    </div>
  );
}

// ---------------- Makine ayrıntısı ----------------
function MakinePenceresi({ m, onKapat, onCalisma, onYakit }: { m: Makine; onKapat: () => void; onCalisma?: () => void; onYakit: () => void }) {
  const { rol, gorevEkle } = useDurum();
  const bugun = useBugun();
  const { calismalar, yakitlar, bakimlar } = useMakineVerisi();
  const finans = rol !== "sef";
  const [form, setForm] = React.useState<"bakim" | "ariza" | "tasi" | null>(null);
  const [aciklama, setAciklama] = React.useState("");
  const [tutar, setTutar] = React.useState("");
  const [hedef, setHedef] = React.useState(santiyeListesi().find((s) => s.id !== m.santiyeId)?.id ?? "");
  const [belgeDuzenle, setBelgeDuzenle] = React.useState<string | null>(null);
  const [belgeTarih, setBelgeTarih] = React.useState("");

  const sayac = guncelSayac(m, calismalar, yakitlar);
  const ay = ayCalismasi(m, calismalar, bugun);
  const kira = kiraTahakkuku(m, calismalar, bugun);
  const yakit = ayYakiti(m, yakitlar, bugun);
  const bakimTutar = ayBakimi(m, bakimlar, bugun);
  const t = tuketimDurumu(m, yakitlar);
  const b = bakimDurumu(m, sayac);
  const belgeler = belgeDurumlari(m, bugun);
  const sonBakimlar = bakimlar.filter((x) => x.makineId === m.id).sort((a, c) => c.tarih.localeCompare(a.tarih)).slice(0, 3);
  const gunler = Array.from({ length: 14 }, (_, i) => gunEkle(bugun, i - 13));
  const kayitlar = new Map(calismalar.filter((c) => c.makineId === m.id).map((c) => [c.tarih, c]));
  const enCok = Math.max(1, ...gunler.map((g) => fark(kayitlar.get(g) ?? ({} as Calisma))));
  const sefAdi = kullaniciBul(santiyeListesi().find((s) => s.id === m.santiyeId)?.sefId)?.ad ?? "Şantiye şefi";

  const guncelle = (y: Partial<Makine>) => makineDeposu.ayarla((l) => l.map((x) => (x.id === m.id ? { ...x, ...y } : x)));
  const bakimKaydet = () => {
    bakimDeposu.ayarla((l) => [{ id: yeniId("b"), makineId: m.id, tarih: bugunISO(), sayac, aciklama: aciklama.trim() || "Periyodik bakım", tutarKurus: Math.round(sayiOku(tutar) * 100), yapan: rolKullanici(rol) }, ...l]);
    guncelle({ sonBakimSayac: sayac, sonBakimTarih: bugunISO() });
    setForm(null);
  };
  const arizaBildir = () => {
    const g: Gorev = {
      id: yeniId("g"), santiyeId: m.santiyeId, tur: "eksik", baslik: `Arıza: ${m.ad}`, yer: m.plaka ?? MAKINE_TURU_ADI[m.tur], sorumlu: m.kira ? m.kira.firma : sefAdi,
      sonTarih: gunEkle(bugunISO(), 1), durum: "acik", acil: true, olusturan: rolKullanici(rol), olusturma: bugunISO(), not: aciklama.trim(), fotoOnce: 0, fotoSonra: 0,
    };
    gorevEkle(g);
    guncelle({ ariza: { tarih: bugunISO(), aciklama: aciklama.trim(), gorevId: g.id } });
    setForm(null);
  };
  const kiraDokumu = () => {
    if (!m.kira) return "";
    const l = calismalar.filter((c) => c.makineId === m.id && c.tarih.slice(0, 7) === bugun.slice(0, 7) && c.tarih <= bugun).sort((a, c) => a.tarih.localeCompare(c.tarih));
    const satirlar = l.map((c) => `${kisaTarih(c.tarih)}: ${c.durum === "calisti" ? `${fmtSayi(fark(c))} saat` : CALISMA_DURUM_ADI[c.durum].toLocaleLowerCase("tr-TR")}`);
    const toplam = m.kira.tip === "saat" ? `${fmtSayi(ay.saat)} saat × ${fmtKurus(m.kira.ucretKurus)}`
      : m.kira.tip === "gun" ? `${ay.calisilanGun + ay.bostaGun} gün × ${fmtKurus(m.kira.ucretKurus)}`
      : `Aylık ${fmtKurus(m.kira.ucretKurus)}, ${Number(bugun.slice(8))}. güne kadar`;
    return [
      `${m.kira.firma}: ${m.ad}${m.plaka ? ` (${m.plaka})` : ""}`,
      `${ayAdi(bugun)} kira dökümü, ${santiyeBul(m.santiyeId)?.ad}`,
      ...satirlar,
      `Toplam: ${toplam} = ${fmtKurus(kira)} + KDV`,
      ay.arizaGun ? `Arızalı ${ay.arizaGun} gün hesaba katılmadı.` : "",
    ].filter(Boolean).join("\n");
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-start gap-3 pr-8">
          <TurIkonu tur={m.tur} />
          <div className="min-w-0">
            <DialogTitle className="leading-snug">{m.ad}</DialogTitle>
            <DialogDescription>{[MAKINE_TURU_ADI[m.tur], m.plaka, santiyeBul(m.santiyeId)?.ad].filter(Boolean).join(" · ")}</DialogDescription>
          </div>
        </div>

        {m.ariza && (
          <div className="mt-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <div className="font-semibold text-destructive">Arızalı, {kisaTarih(m.ariza.tarih)}</div>
            <p>{m.ariza.aciklama}</p>
            {rol !== "muhasebe" && <Button size="sm" variant="outline" className="mt-2" onClick={() => guncelle({ ariza: undefined })}><Check />Arıza giderildi</Button>}
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <Bilgi etiket="Sayaç" deger={`${fmtSayi(sayac)} ${birimAdi(m)}`} />
          <Bilgi etiket={`${ayAdi(bugun).split(" ")[0]} çalışma`} deger={`${fmtSayi(ay.saat)} ${birimAdi(m)} · ${ay.calisilanGun} gün`} alt={[ay.bostaGun && `${ay.bostaGun} gün boşta`, ay.arizaGun && `${ay.arizaGun} gün arızalı`].filter(Boolean).join(", ") || undefined} />
          {m.yakit && m.normTuketim && (
            <Bilgi etiket="Tüketim (son 2 dolum)" deger={t ? `${virgul(t.ort)} ${tuketimBirimi(m)}` : "–"} alt={`normal ${fmtSayi(m.normTuketim)}${t?.fazla ? `, %${Math.round((t.oran - 1) * 100)} fazla` : ""}`} uyari={t?.fazla} />
          )}
          {m.yakit && <Bilgi etiket="Bu ay yakıt" deger={`${fmtSayi(yakit.litre)} lt`} alt={finans ? fmtKurus(yakit.tutarKurus) : undefined} />}
        </div>

        <div className="mt-4">
          <h3 className="text-sm font-semibold">Son 14 gün</h3>
          <div className="mt-2 flex h-20 items-end gap-1" aria-label="Son 14 gün çalışma">
            {gunler.map((g) => {
              const c = kayitlar.get(g);
              const h = c ? (c.durum === "calisti" ? Math.max(8, (fark(c) / enCok) * 100) : 100) : 0;
              return (
                <div key={g} className="flex h-full flex-1 flex-col justify-end" title={`${kisaTarih(g)}: ${c ? (c.durum === "calisti" ? `${fmtSayi(fark(c))} ${birimAdi(m)}` : CALISMA_DURUM_ADI[c.durum]) : "kayıt yok"}`}>
                  {c ? <div className={cn("w-full rounded-sm", DURUM_RENK[c.durum], c.durum !== "calisti" && "opacity-40")} style={{ height: `${h}%` }} /> : <div className="h-1 w-full rounded-sm bg-secondary" />}
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>{kisaTarih(gunler[0])}</span><span>Bugün</span></div>
          <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-primary" />Çalıştı</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-warning opacity-60" />Boşta</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-sm bg-destructive opacity-60" />Arızalı</span>
          </div>
        </div>

        {m.kira && finans && (
          <div className="mt-4 rounded-xl border p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{m.kira.firma}</span>
              <span>{ucretMetni(m)}</span>
            </div>
            <div className="text-muted-foreground">{m.kira.operatorlu ? "Operatörlü" : "Operatörsüz"} · yakıt {m.kira.yakitBizden ? "bizden" : "kiralayan firmadan"} · {kisaTarih(m.kira.baslangic)}’den beri</div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span>{ayAdi(bugun)} tahakkuku</span>
              <span className="font-display text-lg font-bold tabular">{fmtKurus(kira)} <span className="text-xs font-normal text-muted-foreground">+ KDV</span></span>
            </div>
            <Button asChild size="sm" variant="outline" className="mt-2">
              <a href={`https://wa.me/?text=${encodeURIComponent(kiraDokumu())}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Kira dökümünü gönder</a>
            </Button>
          </div>
        )}
        {finans && (kira > 0 || yakit.tutarKurus > 0 || bakimTutar > 0) && (
          <p className="mt-2 text-sm text-muted-foreground">
            Bu ay toplam: <span className="font-semibold text-foreground">{fmtKurus(kira + yakit.tutarKurus + bakimTutar)}</span>
            {" "}({[kira && `kira ${fmtKurus(kira)}`, yakit.tutarKurus && `yakıt ${fmtKurus(yakit.tutarKurus)}`, bakimTutar && `bakım ${fmtKurus(bakimTutar)}`].filter(Boolean).join(", ")})
          </p>
        )}

        {(b || sonBakimlar.length > 0) && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Bakım</h3>
            {b && (
              <p className={cn("mt-1 text-sm", b.tur === "gecti" && "font-semibold text-destructive", b.tur === "yaklasti" && "font-semibold text-warning")}>
                Sonraki bakım {fmtSayi(b.sonraki)} {m.sayac === "km" ? "km’de" : "saatte"}: {b.kalan < 0 ? `${fmtSayi(-b.kalan)} ${birimAdi(m)} geçti` : `${fmtSayi(b.kalan)} ${birimAdi(m)} kaldı`}
              </p>
            )}
            <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
              {sonBakimlar.map((x) => <li key={x.id}>{kisaTarih(x.tarih)} · {fmtSayi(x.sayac)} {birimAdi(m)} · {x.aciklama}{finans && x.tutarKurus > 0 && ` · ${fmtKurus(x.tutarKurus)}`}</li>)}
            </ul>
          </div>
        )}

        {belgeler.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Muayene, sigorta ve kontroller</h3>
            <ul className="mt-1 divide-y rounded-xl border">
              {belgeler.map((d) => (
                <li key={d.ad} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1">{d.ad}</span>
                  {belgeDuzenle === d.ad ? (
                    <span className="flex items-center gap-1">
                      <Input type="date" value={belgeTarih} onChange={(e) => setBelgeTarih(e.target.value)} className="h-9 w-40" aria-label={`${d.ad} yeni bitiş tarihi`} />
                      <Button size="sm" disabled={!belgeTarih} onClick={() => { guncelle({ belgeler: m.belgeler.map((x) => (x.ad === d.ad ? { ...x, bitis: belgeTarih } : x)) }); setBelgeDuzenle(null); }}>Kaydet</Button>
                    </span>
                  ) : (
                    <>
                      <span className={cn("font-semibold", d.tur === "doldu" && "text-destructive", d.tur === "yaklasti" && "text-warning")}>
                        {kisaTarih(d.bitis)} {d.tur === "doldu" ? "(doldu)" : d.tur === "yaklasti" ? `(${d.gun} gün)` : ""}
                      </span>
                      {rol !== "sef" && <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => { setBelgeDuzenle(d.ad); setBelgeTarih(""); }}>Yenilendi</Button>}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {form === "bakim" && (
          <div className="mt-4 space-y-2 rounded-xl border p-3">
            <Label htmlFor="b-aciklama">Yapılan bakım ({fmtSayi(sayac)} {birimAdi(m)})</Label>
            <Input id="b-aciklama" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Örn: yağ ve filtre değişimi" />
            {finans && <Input inputMode="decimal" value={tutar} onChange={(e) => setTutar(e.target.value)} placeholder="Tutar (₺, isteğe bağlı)" aria-label="Bakım tutarı" />}
            <div className="flex gap-2"><Button size="sm" onClick={bakimKaydet}><Check />Kaydet</Button><Button size="sm" variant="ghost" onClick={() => setForm(null)}>Vazgeç</Button></div>
          </div>
        )}
        {form === "ariza" && (
          <div className="mt-4 space-y-2 rounded-xl border p-3">
            <Label htmlFor="a-aciklama">Arıza nedir?</Label>
            <Textarea id="a-aciklama" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Örn: hidrolik kaçak var, kova kalkmıyor" className="min-h-16" />
            <p className="text-xs text-muted-foreground">Acil görev açılır{m.kira ? `; kiralık makinede sorumlu ${m.kira.firma}` : ""}. Arızalı günler kira tahakkukuna girmez.</p>
            <div className="flex gap-2"><Button size="sm" variant="destructive" disabled={!aciklama.trim()} onClick={arizaBildir}><Wrench />Arıza bildir</Button><Button size="sm" variant="ghost" onClick={() => setForm(null)}>Vazgeç</Button></div>
          </div>
        )}
        {form === "tasi" && (
          <div className="mt-4 space-y-2 rounded-xl border p-3">
            <Label htmlFor="t-hedef">Hangi şantiyeye gidiyor?</Label>
            <NativeSelect id="t-hedef" value={hedef} onChange={(e) => setHedef(e.target.value)}>
              {santiyeListesi().filter((s) => s.id !== m.santiyeId).map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
            <div className="flex gap-2"><Button size="sm" onClick={() => { guncelle({ santiyeId: hedef }); setForm(null); }}><Send />Gönder</Button><Button size="sm" variant="ghost" onClick={() => setForm(null)}>Vazgeç</Button></div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          {onCalisma && <Button onClick={onCalisma}><Gauge />Sayaç gir</Button>}
          {m.yakit && (!m.kira || m.kira.yakitBizden) && <Button variant="outline" onClick={onYakit}><Fuel />Yakıt gir</Button>}
          {rol !== "muhasebe" && b && !form && <Button variant="outline" onClick={() => { setForm("bakim"); setAciklama(""); setTutar(""); }}><Wrench />Bakım yapıldı</Button>}
          {rol !== "muhasebe" && !m.ariza && !form && <Button variant="outline" onClick={() => { setForm("ariza"); setAciklama(""); }}><AlertTriangle />Arıza bildir</Button>}
          {rol === "patron" && !form && <Button variant="outline" onClick={() => setForm("tasi")}><Truck />Başka şantiyeye</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Bilgi({ etiket, deger, alt, uyari }: { etiket: string; deger: string; alt?: string; uyari?: boolean }) {
  return (
    <div className={cn("rounded-xl border p-2.5", uyari && "border-destructive/40 bg-destructive/5")}>
      <div className="text-xs text-muted-foreground first-letter:uppercase">{etiket}</div>
      <div className={cn("font-semibold tabular", uyari && "text-destructive")}>{deger}</div>
      {alt && <div className="text-xs text-muted-foreground">{alt}</div>}
    </div>
  );
}

// ---------------- Günlük sayaç girişi (toplu) ----------------
type Satir = { durum: CalismaDurumu; bas: string; bit: string; is: string };
const virgulle = (n: number) => String(n).replace(".", ",");

/** O gün için var olan kayıt ya da bir önceki günün akşam sayacıyla satırları doldurur */
function satirlariKur(liste: Makine[], calismalar: Calisma[], yakitlar: YakitKaydi[], t: string): Record<string, Satir> {
  return Object.fromEntries(liste.map((m) => {
    const varOlan = calismalar.find((c) => c.makineId === m.id && c.tarih === t);
    const onceki = calismalar.filter((c) => c.makineId === m.id && c.tarih < t && c.bit !== undefined).sort((a, b) => b.tarih.localeCompare(a.tarih))[0];
    const bas = varOlan?.bas ?? onceki?.bit ?? guncelSayac(m, calismalar.filter((c) => c.tarih < t), yakitlar.filter((y) => y.tarih < t));
    return [m.id, {
      durum: varOlan?.durum ?? (m.ariza ? "arizali" : "calisti"),
      bas: virgulle(bas),
      bit: varOlan?.bit !== undefined ? virgulle(varOlan.bit) : "",
      is: varOlan?.is ?? (m.ariza ? m.ariza.aciklama : ""),
    }];
  }));
}

function CalismaPenceresi({ makineId, varsayilanSantiye, santiyeSabit, onKapat }: { makineId?: string; varsayilanSantiye: string; santiyeSabit?: string; onKapat: () => void }) {
  const { rol } = useDurum();
  const { makineler, calismalar, yakitlar } = useMakineVerisi();
  const tek = makineler.find((m) => m.id === makineId);
  const [santiyeId, setSantiyeId] = React.useState(tek?.santiyeId ?? santiyeSabit ?? varsayilanSantiye);
  // Pencere yalnızca açıkken çizilir: gerçek bugünden başlar
  const [tarih, setTarih] = React.useState(() => bugunISO());
  const listeAl = (sid: string) => (tek ? [tek] : makineler.filter((m) => m.santiyeId === sid));
  const liste = listeAl(santiyeId);
  const [satirlar, setSatirlar] = React.useState<Record<string, Satir>>(() => satirlariKur(listeAl(santiyeId), calismalar, yakitlar, tarih));
  const [kaydedildi, setKaydedildi] = React.useState<number | null>(null);
  // Şantiye veya tarih değişince satırlar o günün kayıtlarıyla baştan kurulur
  const yenile = (t: string, sid: string) => {
    setTarih(t);
    setSantiyeId(sid);
    setSatirlar(satirlariKur(listeAl(sid), calismalar, yakitlar, t));
  };
  const degistir = (id: string, y: Partial<Satir>) => setSatirlar((s) => ({ ...s, [id]: { ...s[id], ...y } }));

  const hazir = liste.filter((m) => {
    const s = satirlar[m.id];
    if (!s) return false;
    if (s.durum !== "calisti") return true;
    return s.bit.trim() !== "" && sayiOku(s.bit) > sayiOku(s.bas);
  });
  const hatali = liste.filter((m) => {
    const s = satirlar[m.id];
    return s?.durum === "calisti" && s.bit.trim() !== "" && sayiOku(s.bit) <= sayiOku(s.bas);
  });

  const kaydet = () => {
    const yapan = rolKullanici(rol);
    const kayitlar: Calisma[] = hazir.map((m) => {
      const s = satirlar[m.id];
      const varOlan = calismalar.find((c) => c.makineId === m.id && c.tarih === tarih);
      return {
        id: varOlan?.id ?? yeniId("c"), makineId: m.id, santiyeId: m.santiyeId, tarih, durum: s.durum,
        ...(s.durum === "calisti" ? { bas: sayiOku(s.bas), bit: sayiOku(s.bit) } : {}),
        ...(s.is.trim() ? { is: s.is.trim() } : {}), ...(m.operator ? { operator: m.operator } : {}), yapan,
      };
    });
    kayitlar.forEach(calismaKaydet);
    void kaydiGonder({ tur: "calisma", ozet: `${santiyeBul(santiyeId)?.ad ?? ""} · ${kayitlar.length} makine`, veri: kayitlar });
    if (tek) onKapat();
    else setKaydedildi(kayitlar.length);
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>{tek ? `${tek.ad}: sayaç` : "Günlük sayaç girişi"}</DialogTitle>
        <DialogDescription>Akşam her makinenin sayacını yazın; çalışma süresi kendiliğinden hesaplanır.</DialogDescription>

        {kaydedildi !== null ? (
          <div className="mt-4 space-y-3 text-center">
            <Check className="mx-auto size-10 rounded-full bg-success/15 p-2 text-success" />
            <p className="font-semibold">{kaydedildi} makinenin kaydı alındı.</p>
            <Button className="w-full" onClick={onKapat}>Tamam</Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className={cn("grid gap-3", !santiyeSabit && !tek && "grid-cols-2")}>
              {!santiyeSabit && !tek && (
                <div className="space-y-2">
                  <Label htmlFor="c-santiye">Şantiye</Label>
                  <NativeSelect id="c-santiye" value={santiyeId} onChange={(e) => yenile(tarih, e.target.value)}>
                    {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                  </NativeSelect>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="c-tarih">Tarih</Label>
                <Input id="c-tarih" type="date" max={bugunISO()} value={tarih} onChange={(e) => e.target.value && yenile(e.target.value, santiyeId)} />
              </div>
            </div>

            {liste.length === 0 && <p className="text-sm text-muted-foreground">Bu şantiyede kayıtlı makine yok.</p>}
            <ul className="space-y-3">
              {liste.map((m) => {
                const s = satirlar[m.id];
                if (!s) return null;
                const sure = s.bit.trim() ? +(sayiOku(s.bit) - sayiOku(s.bas)).toFixed(1) : null;
                const cok = sure !== null && (m.sayac === "km" ? sure > 600 : sure > 14);
                return (
                  <li key={m.id} className="rounded-xl border p-3">
                    <div className="flex items-center gap-2">
                      <TurIkonu tur={m.tur} className="size-9" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{m.ad}</div>
                        <div className="truncate text-xs text-muted-foreground">{m.plaka ?? MAKINE_TURU_ADI[m.tur]}</div>
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-secondary p-1" role="radiogroup" aria-label={`${m.ad} durum`}>
                      {(["calisti", "bekledi", "arizali"] as const).map((d) => (
                        <button key={d} type="button" role="radio" aria-checked={s.durum === d} onClick={() => degistir(m.id, { durum: d })}
                          className={cn("h-9 rounded-md text-xs font-semibold text-muted-foreground", s.durum === d && "bg-card text-foreground shadow-sm", s.durum === d && d === "arizali" && "text-destructive")}>
                          {d === "calisti" ? "Çalıştı" : d === "bekledi" ? "Boşta" : "Arızalı"}
                        </button>
                      ))}
                    </div>
                    {s.durum === "calisti" ? (
                      <div className="mt-2 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        <div className="space-y-1">
                          <Label htmlFor={`bas-${m.id}`} className="text-xs text-muted-foreground">Sabah ({birimAdi(m)})</Label>
                          <Input id={`bas-${m.id}`} inputMode="decimal" value={s.bas} onChange={(e) => degistir(m.id, { bas: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor={`bit-${m.id}`} className="text-xs">Akşam ({birimAdi(m)})</Label>
                          <Input id={`bit-${m.id}`} inputMode="decimal" value={s.bit} onChange={(e) => degistir(m.id, { bit: e.target.value })} placeholder="Sayaçtaki değer" />
                        </div>
                        <div className={cn("h-11 min-w-16 pt-3 text-right text-sm font-semibold tabular", sure !== null && sure <= 0 && "text-destructive", cok && "text-warning")}>
                          {sure !== null ? `${fmtSayi(sure)} ${birimAdi(m)}` : "–"}
                        </div>
                      </div>
                    ) : (
                      <Input className="mt-2" value={s.is} onChange={(e) => degistir(m.id, { is: e.target.value })} placeholder={s.durum === "bekledi" ? "Neden boşta? (isteğe bağlı)" : "Arıza nedir?"} aria-label={`${m.ad} açıklama`} />
                    )}
                    {s.durum === "calisti" && <Input className="mt-2" value={s.is} onChange={(e) => degistir(m.id, { is: e.target.value })} placeholder="Ne iş yaptı? (isteğe bağlı)" aria-label={`${m.ad} yapılan iş`} />}
                    {sure !== null && sure <= 0 && <p className="mt-1 text-xs font-semibold text-destructive">Akşam değeri sabahtan büyük olmalı.</p>}
                    {cok && <p className="mt-1 text-xs font-semibold text-warning">Bir gün için yüksek; sayacı kontrol edin.</p>}
                    {s.durum === "bekledi" && m.kira && m.kira.tip !== "saat" && <p className="mt-1 text-xs text-warning">Kiralık makine boşta beklese de {m.kira.tip === "gun" ? "günlük" : "aylık"} kira yazar.</p>}
                  </li>
                );
              })}
            </ul>
            <Button size="xl" className="w-full" disabled={!hazir.length || hatali.length > 0} onClick={kaydet}>
              <Check />{hazir.length === liste.length || tek ? "Kaydet" : `${hazir.length} makineyi kaydet`}
            </Button>
            {!tek && hazir.length < liste.length && hazir.length > 0 && <p className="-mt-2 text-center text-xs text-muted-foreground">Akşam sayacı yazılmayanlar kaydedilmez; sonra girebilirsiniz.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Yakıt girişi ----------------
function YakitPenceresi({ makineId, makineler, onKapat }: { makineId?: string; makineler: Makine[]; onKapat: () => void }) {
  const { rol } = useDurum();
  const { calismalar, yakitlar } = useMakineVerisi();
  const finans = rol !== "sef";
  const uygun = makineler.filter((m) => m.yakit && (!m.kira || m.kira.yakitBizden));
  const [id, setId] = React.useState(makineId && uygun.some((m) => m.id === makineId) ? makineId : uygun[0]?.id ?? "");
  const m = uygun.find((x) => x.id === id);
  const [tarih, setTarih] = React.useState(() => bugunISO());
  const [litre, setLitre] = React.useState("");
  const [sayac, setSayac] = React.useState(() => (m ? String(guncelSayac(m, calismalar, yakitlar)).replace(".", ",") : ""));
  const [kaynak, setKaynak] = React.useState<"istasyon" | "tank">("istasyon");
  const [fiyat, setFiyat] = React.useState(() => String(sonFiyat(yakitlar) / 100).replace(".", ","));
  const [fisNo, setFisNo] = React.useState("");
  const [foto, setFoto] = React.useState<string[]>([]);
  const [fotoYukleniyor, setFotoYukleniyor] = React.useState(false);
  const fotoRef = React.useRef<HTMLInputElement>(null);
  const lt = sayiOku(litre);
  const sy = sayiOku(sayac);
  const onizleme = m && lt > 0 && sy > 0 ? dolumOnizleme(m, yakitlar, sy, lt) : null;
  const sonDolum = m ? yakitlar.filter((y) => y.makineId === m.id).sort((a, b) => b.sayac - a.sayac)[0] : undefined;
  const tamam = !!m && lt > 0 && sy > 0 && (!sonDolum || sy >= sonDolum.sayac);

  const makineSec = (yeni: string) => {
    setId(yeni);
    const x = uygun.find((k) => k.id === yeni);
    if (x) setSayac(String(guncelSayac(x, calismalar, yakitlar)).replace(".", ","));
  };
  const kaydet = () => {
    if (!m) return;
    const y: YakitKaydi = {
      id: yeniId("y"), makineId: m.id, santiyeId: m.santiyeId, tarih, litre: lt, sayac: sy, birimFiyatKurus: Math.round(sayiOku(fiyat) * 100) || sonFiyat(yakitlar),
      kaynak, ...(fisNo.trim() ? { fisNo: fisNo.trim() } : {}), ...(foto.length ? { fotoUrl: foto } : {}), yapan: rolKullanici(rol),
    };
    yakitDeposu.ayarla((l) => [y, ...l]);
    urldenBlob(foto).then((fotolar) => kaydiGonder({ tur: "yakit", ozet: `${m.ad} · ${fmtSayi(lt)} lt`, veri: { ...y, fotoUrl: [] }, fotolar }));
    onKapat();
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Yakıt dolumu</DialogTitle>
        <DialogDescription>Litreyi ve dolum anındaki sayacı yazın; tüketim kendiliğinden hesaplanır.</DialogDescription>
        {uygun.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Bu şantiyede yakıtı bizden olan makine yok.</p> : (
          <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (tamam) kaydet(); }}>
            <div className="space-y-2">
              <Label htmlFor="y-makine">Makine / araç</Label>
              <NativeSelect id="y-makine" value={id} onChange={(e) => makineSec(e.target.value)}>
                {uygun.map((x) => <option key={x.id} value={x.id}>{x.ad}{x.plaka ? ` (${x.plaka})` : ""}</option>)}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label htmlFor="y-litre">Litre</Label><Input id="y-litre" inputMode="decimal" value={litre} onChange={(e) => setLitre(e.target.value)} placeholder="0" required /></div>
              <div className="space-y-2"><Label htmlFor="y-sayac">Sayaç ({m ? birimAdi(m) : ""})</Label><Input id="y-sayac" inputMode="decimal" value={sayac} onChange={(e) => setSayac(e.target.value)} required /></div>
            </div>
            {m && sonDolum && sy > 0 && sy < sonDolum.sayac && <p className="-mt-2 text-xs font-semibold text-destructive">Son dolumda sayaç {fmtSayi(sonDolum.sayac)} idi; daha küçük olamaz.</p>}
            {onizleme && m && (
              <div className={cn("rounded-xl border p-3 text-sm", onizleme.fazla ? "border-destructive/40 bg-destructive/5" : "border-success/30 bg-success/5")}>
                <div className="font-semibold">
                  {onizleme.fazla ? <AlertTriangle className="mr-1 inline size-4 align-[-3px] text-destructive" /> : <Check className="mr-1 inline size-4 align-[-3px] text-success" />}
                  {virgul(onizleme.deger)} {tuketimBirimi(m)}{onizleme.fazla ? `: normalin %${Math.round((onizleme.oran - 1) * 100)} üstünde` : ": normal"}
                </div>
                <p className="text-muted-foreground">Son dolumdan ({kisaTarih(onizleme.onceki.tarih)}) beri {fmtSayi(+onizleme.fark.toFixed(1))} {birimAdi(m)}; normali {fmtSayi(m.normTuketim ?? 0)} {tuketimBirimi(m)}.</p>
                {onizleme.fazla && <p className="mt-1">Litreyi ve sayacı kontrol edin. Doğruysa kaydedin; patronun ekranında uyarı olarak görünür.</p>}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Nereden alındı">
              {(["istasyon", "tank"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kaynak === k} onClick={() => setKaynak(k)}
                  className={cn("h-10 rounded-lg text-sm font-semibold text-muted-foreground", kaynak === k && "bg-card text-foreground shadow-sm")}>
                  {k === "istasyon" ? "İstasyon" : "Şantiye tankı"}
                </button>
              ))}
            </div>
            <div className={cn("grid gap-3", finans && "grid-cols-2")}>
              <div className="space-y-2"><Label htmlFor="y-tarih">Tarih</Label><Input id="y-tarih" type="date" max={bugunISO()} value={tarih} onChange={(e) => setTarih(e.target.value)} required /></div>
              {finans && <div className="space-y-2"><Label htmlFor="y-fiyat">Litre fiyatı (₺)</Label><Input id="y-fiyat" inputMode="decimal" value={fiyat} onChange={(e) => setFiyat(e.target.value)} /></div>}
            </div>
            {kaynak === "istasyon" && (
              <div className="space-y-2"><Label htmlFor="y-fis">Fiş no (isteğe bağlı)</Label><Input id="y-fis" value={fisNo} onChange={(e) => setFisNo(e.target.value)} /></div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fotoRef} type="file" accept="image/*" capture="environment" hidden onChange={async (e) => {
                const l = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (!l.length || !m) return;
                setFotoYukleniyor(true);
                const url = await damgaliFotolar(l, santiyeBul(m.santiyeId)?.ad ?? "");
                setFoto((f) => [...f, ...url]);
                setFotoYukleniyor(false);
              }} />
              <Button type="button" size="sm" variant="outline" onClick={() => fotoRef.current?.click()}>
                {fotoYukleniyor ? <Loader2 className="animate-spin" /> : <ImagePlus />}{kaynak === "istasyon" ? "Fiş fotoğrafı" : "Sayaç fotoğrafı"}
              </Button>
              {foto.map((u) => (
                <span key={u} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="Eklenen fotoğraf" className="size-12 rounded-md border object-cover" />
                  <button type="button" onClick={() => setFoto(foto.filter((x) => x !== u))} className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-black/70 text-white" aria-label="Fotoğrafı sil"><X className="size-3" /></button>
                </span>
              ))}
            </div>
            {finans && lt > 0 && <p className="text-sm text-muted-foreground">Tutar: <span className="font-semibold text-foreground">{fmtKurus(Math.round(lt * sayiOku(fiyat) * 100))}</span></p>}
            <Button type="submit" size="xl" className="w-full" disabled={!tamam}><Plus />Dolumu kaydet</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
