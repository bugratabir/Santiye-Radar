"use client";
/**
 * Hakediş ve sözleşmeler: taşeronlara ödenecek ve işverenden alınacak hakedişler.
 * Rakiplerde (hakediş programları, Procore, Hakedis.net) temel özellik: sözleşme bazlı birim fiyat veya götürü
 * hakediş, önceki / bu dönem / kümülatif miktar, avans mahsubu, teminat, KDV tevkifatı, stopaj ve ek iş (keşif artışı).
 * Hesaplar lib/hakedis.ts içinde, kuruş cinsinden saf JavaScript ile yapılır.
 */
import * as React from "react";
import { Ban, CheckCircle2, ChevronDown, FileText, Handshake, MessageCircle, Plus, Printer, RotateCcw, Send, ShieldCheck, Trash2, X } from "lucide-react";
import { TUM_TARIHLER, TarihFiltresi, tarihUygun, type TarihAraligi } from "@/components/tarih-filtresi";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { csvTL } from "@/lib/csv";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { sayiOku, useDepo } from "@/lib/depo";
import { MERKEZ, cariDeposu, hareketEkle, hareketSil, kasaDeposu } from "@/lib/kasa";
import {
  DAMGA_ON_BINDE, EK_IS_DURUM_ADI, HAKEDIS_DURUM_ADI, HAZIR_KESINTILER, STOPAJ_ORANI, TEVKIFAT_ESIGI_TL, VARSAYILAN_KDV,
  acikHakedisler, bekleyenTeminatKurus, devirGerceklesme, donemAdi, ekIsDeposu, hakedisDeposu, hakedisHesapla, sonrakiDonem, sozlesmeBedeliKurus,
  sozlesmeDeposu, tevkifatNedeni, tevkifatUygulanir, toplamTeminatKurus,
  type EkIs, type Hakedis, type HakedisDurumu, type Sozlesme, type SozlesmeKalemi, type Taraf,
} from "@/lib/hakedis";
import { fmtKurus, fmtMilyon, fmtSayi, fmtTL } from "@/lib/hesap";
import { bugunISO, santiyeListesi, sirketBilgisi, santiyeBul } from "@/lib/ornek-veri";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";

type Sekme = Taraf | "ekis";
const SEKMELER: { id: Sekme; ad: string }[] = [
  { id: "taseron", ad: "Taşeronlar" },
  { id: "isveren", ad: "İşveren" },
  { id: "ekis", ad: "Ek işler" },
];

const DURUM_ROZETI: Record<HakedisDurumu, "secondary" | "warning" | "success"> = { taslak: "secondary", onay: "warning", odendi: "success" };

const hakedisleriGuncelle = (id: string, degisen: Partial<Hakedis>) =>
  hakedisDeposu.ayarla((l) => l.map((x) => (x.id === id ? { ...x, ...degisen } : x)));
const ekIsGuncelle = (id: string, degisen: Partial<EkIs>) => ekIsDeposu.ayarla((l) => l.map((x) => (x.id === id ? { ...x, ...degisen } : x)));
/** Olay işleyicilerinde kullanılır (çizim sırasında değil) */
const yeniId = (on: string) => on + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const yazdir = () => {
  try {
    window.print();
  } catch {
    /* önizlemede kapalı */
  }
};

export function HakedisEkrani() {
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  const bugun = useBugun();
  const [sekme, setSekme] = React.useState<Sekme>("taseron");
  const [santiye, setSantiye] = React.useState("hepsi");
  const [acikHakedis, setAcikHakedis] = React.useState<string | null>(null);
  const [yeni, setYeni] = React.useState<null | "sozlesme" | "ekis">(null);
  const [pencereNo, setPencereNo] = React.useState(0);

  const acik = acikHakedisler(sozlesmeler, hakedisler, ekIsler);
  const odenecek = acik.filter((x) => x.s.taraf === "taseron");
  const alinacak = acik.filter((x) => x.s.taraf === "isveren");
  const teminat = sozlesmeler.filter((s) => s.taraf === "taseron").reduce((a, s) => a + bekleyenTeminatKurus(s, hakedisler, ekIsler), 0);
  const bekleyenEk = ekIsler.filter((e) => e.durum === "teklif").length;
  const [durumF, setDurumF] = React.useState<"hepsi" | "acik" | "kapali">("hepsi");
  const [donemF, setDonemF] = React.useState<TarihAraligi>(TUM_TARIHLER);
  const liste = sozlesmeler.filter((s) => {
    if (s.taraf !== sekme || (santiye !== "hepsi" && s.santiyeId !== santiye)) return false;
    const hk = hakedisler.filter((h) => h.sozlesmeId === s.id);
    if (donemF.secim !== "hepsi" && !hk.some((h) => tarihUygun(h.donem.length === 7 ? h.donem + "-15" : h.donem, donemF, bugun))) return false;
    if (durumF === "acik") return hk.some((h) => h.durum !== "odendi");
    if (durumF === "kapali") return hk.length > 0 && hk.every((h) => h.durum === "odendi");
    return true;
  });

  const yeniHakedis = (s: Sozlesme) => {
    const l = hakedisler.filter((h) => h.sozlesmeId === s.id).sort((a, b) => a.no - b.no);
    const son = l.at(-1);
    const buAy = bugun.slice(0, 7);
    const id = yeniId("h");
    hakedisDeposu.ayarla((eski) => [
      ...eski,
      {
        id, sozlesmeId: s.id, no: son ? son.no + 1 : (s.devir?.hakedisSayisi ?? 0) + 1,
        donem: son && son.donem >= buAy ? sonrakiDonem(son.donem) : buAy,
        miktarlar: {}, ekIsMiktarlari: {}, digerKesintiler: [], durum: "taslak",
      },
    ]);
    setAcikHakedis(id);
  };
  const ac = (t: "sozlesme" | "ekis") => { setPencereNo((n) => n + 1); setYeni(t); };

  return (
    <>
      <EkranBasligi
        baslik="Hakediş ve sözleşmeler"
        aciklama="Taşeron hakedişi, işveren hakedişi, kesintiler ve ek işler"
        sag={
          <div className="flex gap-2">
            <Button size="lg" onClick={() => ac("sozlesme")}><Plus />Yeni sözleşme</Button>
            <Button size="lg" variant="outline" onClick={() => ac("ekis")}><Plus />Ek iş</Button>
            <CsvButonu className="h-12" dosyaAdi="hakedisler" basliklar={["Firma", "Taraf", "Şantiye", "Hakediş no", "Dönem", "Durum", "Net (TL)", "Kümülatif (TL)", "Gerçekleşme %"]}
              satirlar={() => hakedisler.flatMap((h) => { const sz = sozlesmeler.find((x) => x.id === h.sozlesmeId); if (!sz) return []; const r = hakedisHesapla(sz, h, hakedisler, ekIsler); return [[sz.firma, sz.taraf === "taseron" ? "Taşeron" : "İşveren", santiyeBul(sz.santiyeId)?.ad ?? "", h.no, h.donem, HAKEDIS_DURUM_ADI[sz.taraf][h.durum], csvTL(r.net), csvTL(r.kumulatif), r.gerceklesme]]; })} />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Ozet etiket="Taşeronlara ödenecek" deger={fmtMilyon(odenecek.reduce((a, x) => a + x.sonuc.net, 0) / 100)} alt={`${odenecek.length} açık hakediş`} secili={sekme === "taseron"} onClick={() => setSekme("taseron")} />
        <Ozet etiket="İşverenden alınacak" deger={fmtMilyon(alinacak.reduce((a, x) => a + x.sonuc.net, 0) / 100)} alt={`${alinacak.length} açık hakediş`} secili={sekme === "isveren"} onClick={() => setSekme("isveren")} />
        <Ozet etiket="Taşerondan tutulan teminat" deger={fmtMilyon(teminat / 100)} alt="İş bitince iade edilir" onClick={() => setSekme("taseron")} />
        <Ozet etiket="Onay bekleyen ek iş" deger={String(bekleyenEk)} alt="Sözleşme dışı işler" vurgu={bekleyenEk > 0} secili={sekme === "ekis"} onClick={() => setSekme("ekis")} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-secondary p-1" role="tablist" aria-label="Hakediş türü">
          {SEKMELER.map((x) => (
            <button key={x.id} role="tab" aria-selected={sekme === x.id} onClick={() => setSekme(x.id)}
              className={cn("h-9 shrink-0 rounded-md px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground", sekme === x.id && "bg-card text-foreground shadow-sm")}>
              {x.ad}
            </button>
          ))}
        </div>
        <NativeSelect value={durumF} onChange={(e) => setDurumF(e.target.value as typeof durumF)} aria-label="Hakediş durumu" className="h-11 w-auto">
          <option value="hepsi">Tüm sözleşmeler</option>
          <option value="acik">Açık hakedişi olan</option>
          <option value="kapali">Hakedişlerinin tamamı kapanmış</option>
        </NativeSelect>
        <TarihFiltresi deger={donemF} onDegis={setDonemF} etiket="Hakediş dönemi" secenekler={["hepsi", "buay", "gecenay", "ozel"]} />
        <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
          <option value="hepsi">Tüm şantiyeler</option>
          {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
        </NativeSelect>
      </div>

      {sekme === "ekis" ? (
        <EkIsListesi santiye={santiye} />
      ) : (
        <div className="mt-4 grid items-start gap-3 lg:grid-cols-2">
          {liste.length === 0 && (
            <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground lg:col-span-2">
              <Handshake className="mx-auto size-8" />
              <p className="mt-2">Bu şantiyede {sekme === "taseron" ? "taşeron" : "işveren"} sözleşmesi yok.</p>
            </div>
          )}
          {liste.map((s) => (
            <SozlesmeKarti key={s.id} s={s} hakedisler={hakedisler} ekIsler={ekIsler} santiyeGoster={santiye === "hepsi"} onAc={setAcikHakedis} onYeni={yeniHakedis} />
          ))}
        </div>
      )}
      <OrnekVeriNotu className="mt-6" />

      {acikHakedis && <HakedisPenceresi hakedisId={acikHakedis} onSec={setAcikHakedis} onKapat={() => setAcikHakedis(null)} />}
      {yeni === "sozlesme" && <YeniSozlesmePenceresi key={pencereNo} varsayilanTaraf={sekme === "isveren" ? "isveren" : "taseron"} varsayilanSantiye={santiye === "hepsi" ? santiyeListesi()[0].id : santiye} onKapat={(t) => { setYeni(null); if (t) setSekme(t); }} />}
      {yeni === "ekis" && <YeniEkIsPenceresi key={pencereNo} santiye={santiye} onKapat={(eklendi) => { setYeni(null); if (eklendi) setSekme("ekis"); }} />}
    </>
  );
}

function Ozet({ etiket, deger, alt, vurgu, secili, onClick }: { etiket: string; deger: string; alt: string; vurgu?: boolean; secili?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-xl border bg-card p-3 text-left sm:p-4", secili && "border-primary", vurgu && "border-warning/60 bg-warning/5")}>
      <div className="text-xs font-medium text-muted-foreground sm:text-sm">{etiket}</div>
      <div className="mt-1 font-display text-2xl font-bold tabular sm:text-3xl">{deger}</div>
      <div className="text-xs text-muted-foreground">{alt}</div>
    </button>
  );
}

function SozlesmeKarti({ s, hakedisler, ekIsler, santiyeGoster, onAc, onYeni }: {
  s: Sozlesme; hakedisler: Hakedis[]; ekIsler: EkIs[]; santiyeGoster: boolean; onAc: (id: string) => void; onYeni: (s: Sozlesme) => void;
}) {
  const [detay, setDetay] = React.useState(false);
  const l = hakedisler.filter((h) => h.sozlesmeId === s.id).sort((a, b) => a.no - b.no);
  const son = l.at(-1);
  const sonuc = son ? hakedisHesapla(s, son, hakedisler, ekIsler) : null;
  const ger = sonuc ?? devirGerceklesme(s, ekIsler);
  const bedel = sozlesmeBedeliKurus(s, ekIsler);
  const isveren = s.taraf === "isveren";
  const bekleyenEk = ekIsler.filter((e) => e.sozlesmeId === s.id && e.durum === "teklif").length;
  const teminatIadesiBekliyor = ger.gerceklesme >= 99.5 && !s.teminatIadeTarihi && toplamTeminatKurus(s, hakedisler, ekIsler) > 0;
  // Ödenmiş/tahsil edilmiş hakedişte sıradaki iş yeni dönemi açmak; diğer durumlarda mevcut icmal
  const anaEylemYeni = !son || son.durum === "odendi";
  const detayId = "detay-" + s.id;
  return (
    <Card>
      <CardContent>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg leading-snug font-semibold">{s.firma}</h2>
            <div className="truncate text-sm text-muted-foreground">{santiyeGoster ? santiyeBul(s.santiyeId)?.ad : s.isTanimi}</div>
          </div>
          {son && <Badge variant={DURUM_ROZETI[son.durum]} className="shrink-0">{HAKEDIS_DURUM_ADI[s.taraf][son.durum]}</Badge>}
        </div>
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold tabular">%{fmtSayi(Math.round(ger.gerceklesme))} tamamlandı</span>
            <span className="text-muted-foreground tabular">{fmtMilyon(ger.kumulatif / 100)} / {fmtMilyon(bedel.toplam / 100)}</span>
          </div>
          <Progress value={ger.gerceklesme} className="mt-1.5" />
        </div>
        {son && sonuc ? (
          <div className="mt-3 flex items-end justify-between gap-3 rounded-xl bg-muted/60 p-3">
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground">Hakediş #{son.no} · {donemAdi(son.donem)}</div>
              <div className="text-sm font-medium">{son.durum === "odendi" ? (isveren ? "Tahsil edildi" : "Ödendi") : isveren ? "Tahsil edilecek" : "Ödenecek"}</div>
            </div>
            <div className="text-xl font-bold text-primary tabular">{fmtKurus(sonuc.net)}</div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Henüz hakediş yok.</p>
        )}
        {(bekleyenEk > 0 || teminatIadesiBekliyor) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {bekleyenEk > 0 && <Badge variant="warning">{bekleyenEk} ek iş onay bekliyor</Badge>}
            {teminatIadesiBekliyor && <Badge variant="warning">Teminat iadesi bekliyor</Badge>}
          </div>
        )}
        <div className="mt-3 flex items-center gap-2">
          {anaEylemYeni
            ? <Button size="sm" onClick={() => onYeni(s)}><Plus />{son ? "Sonraki hakediş" : "İlk hakedişi başlat"}</Button>
            : <Button size="sm" onClick={() => onAc(son.id)}><FileText />İcmali aç</Button>}
          <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" aria-expanded={detay} aria-controls={detayId} onClick={() => setDetay((d) => !d)}>
            Detaylar<ChevronDown className={cn("transition-transform", detay && "rotate-180")} />
          </Button>
        </div>
        {detay && (
          <div id={detayId} className="mt-3 space-y-3 border-t pt-3 text-sm">
            <div>
              <div className="text-muted-foreground">{s.isTanimi}{santiyeGoster ? "" : ` · ${santiyeBul(s.santiyeId)?.ad}`}</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant="secondary">{s.tur === "goturu" ? "Götürü bedel" : "Birim fiyat"}</Badge>
                {isveren && s.belirlenmisAlici && <Badge variant="accent">Kamu</Badge>}
                {tevkifatUygulanir(s, ekIsler) && <Badge variant="outline">Tevkifat 4/10</Badge>}
                {s.stopaj && <Badge variant="outline">Stopaj %{STOPAJ_ORANI}</Badge>}
                {s.teminatOrani > 0 && <Badge variant="outline">Teminat %{s.teminatOrani}</Badge>}
                {s.damgaVergisi && <Badge variant="outline">Damga ‰{fmtSayi(DAMGA_ON_BINDE / 10)}</Badge>}
                {s.fiyatFarki && <Badge variant="outline">Fiyat farkı</Badge>}
              </div>
              {bedel.ek > 0 && <div className="mt-1.5 text-xs text-muted-foreground">Sözleşme bedeline onaylı ek işler dahil (+{fmtMilyon(bedel.ek / 100)})</div>}
            </div>
            {son && sonuc && (
              <dl className="grid grid-cols-3 gap-x-3">
                <Tutar etiket="Bu dönem imalat" deger={fmtKurus(sonuc.brut)} />
                <Tutar etiket={`KDV %${s.kdvOrani}`} deger={`+${fmtKurus(sonuc.kdv)}`} />
                <Tutar etiket="Kesintiler" deger={`−${fmtKurus(sonuc.kesintiler)}`} />
              </dl>
            )}
            {sonuc && s.avansTL > 0 && <div className="text-xs text-muted-foreground">Kalan avans {fmtKurus(sonuc.kalanAvans)} (toplam {fmtTL(s.avansTL)})</div>}
            <TeminatDurumu s={s} hakedisler={hakedisler} ekIsler={ekIsler} gerceklesme={ger.gerceklesme} />
            {son && (anaEylemYeni
              ? <Button size="sm" variant="outline" onClick={() => onAc(son.id)}><FileText />Son icmali aç</Button>
              : son.durum !== "taslak" && <Button size="sm" variant="outline" onClick={() => onYeni(s)}><Plus />Sonraki hakediş</Button>)}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Kesilen teminatın toplamı ve iadesi (iş bitip kabul yapılınca) */
function TeminatDurumu({ s, hakedisler, ekIsler, gerceklesme }: { s: Sozlesme; hakedisler: Hakedis[]; ekIsler: EkIs[]; gerceklesme: number }) {
  const toplam = toplamTeminatKurus(s, hakedisler, ekIsler);
  if (toplam <= 0) return null;
  const isveren = s.taraf === "isveren";
  const kaynakId = "teminat-" + s.id;
  const iadeEt = () => {
    sozlesmeDeposu.ayarla((l) => l.map((x) => (x.id === s.id ? { ...x, teminatIadeTarihi: bugunISO() } : x)));
    if (!kasaDeposu.al().hareketler.some((x) => x.kaynakId === kaynakId)) hareketEkle({
      tarih: bugunISO(), yon: isveren ? "giris" : "cikis", hesap: MERKEZ, arac: "havale", kategori: isveren ? "Hakediş tahsilatı" : "Taşeron",
      aciklama: `${s.firma} teminat iadesi`, tutarKurus: toplam, santiyeId: s.santiyeId, kaynakId,
      cariId: cariDeposu.al().find((c) => c.ad === s.firma)?.id,
    });
  };
  const geriAl = () => {
    sozlesmeDeposu.ayarla((l) => l.map((x) => (x.id === s.id ? { ...x, teminatIadeTarihi: undefined } : x)));
    kasaDeposu.al().hareketler.filter((x) => x.kaynakId === kaynakId).forEach((x) => hareketSil(x.id));
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed p-2.5 text-sm">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="size-4 text-muted-foreground" />Teminat {fmtKurus(toplam)}</div>
        <div className="text-xs text-muted-foreground">
          {s.teminatIadeTarihi
            ? `${isveren ? "İşverenden geri alındı" : "Taşerona iade edildi"} (${new Date(s.teminatIadeTarihi).toLocaleDateString("tr-TR")})`
            : isveren ? "İşverende tutuluyor; kesin kabulden sonra geri alınır" : "Taşeron adına tutuluyor; kesin kabulden sonra iade edilir"}
        </div>
      </div>
      {s.teminatIadeTarihi ? (
        <Button size="sm" variant="ghost" onClick={geriAl}><RotateCcw />Geri al</Button>
      ) : (
        <Button size="sm" variant={gerceklesme >= 99.5 ? "default" : "outline"} onClick={iadeEt}>{isveren ? "Teminatı geri aldık" : "Teminatı iade et"}</Button>
      )}
    </div>
  );
}

function Tutar({ etiket, deger, vurgu }: { etiket: string; deger: string; vurgu?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{etiket}</dt>
      <dd className={cn("font-semibold tabular", vurgu && "text-primary")}>{deger}</dd>
    </div>
  );
}

function MiktarGirisi({ deger, birim, etiket, onDegis }: { deger: number; birim: string; etiket: string; onDegis: (n: number) => void }) {
  const [metin, setMetin] = React.useState(deger ? fmtSayi(deger) : "");
  return (
    <label className="flex items-center justify-end gap-1.5">
      <span className="sr-only">{etiket}</span>
      <Input inputMode="decimal" value={metin} placeholder="0" className="h-10 w-24 text-right tabular"
        onChange={(e) => { setMetin(e.target.value); onDegis(sayiOku(e.target.value)); }} />
      <span className="w-9 text-sm text-muted-foreground">{birim}</span>
    </label>
  );
}

function hakedisMetni(s: Sozlesme, h: Hakedis, sonuc: ReturnType<typeof hakedisHesapla>) {
  return [
    `${santiyeBul(s.santiyeId)?.ad ?? ""} · ${s.firma}`,
    `Hakediş #${h.no} · ${donemAdi(h.donem)}`,
    ...sonuc.satirlar.filter((x) => x.buDonem).map((x) => `${x.ekIs ? "Ek iş: " : ""}${x.ad}: ${fmtSayi(x.buDonem)} ${x.birim} × ${fmtTL(x.birimFiyat)} = ${fmtKurus(x.buDonemKurus)}`),
    `Bu dönem imalat: ${fmtKurus(sonuc.brut)}`,
    sonuc.fiyatFarki ? `Fiyat farkı: ${fmtKurus(sonuc.fiyatFarki)}` : "",
    `KDV: +${fmtKurus(sonuc.kdv)}`,
    sonuc.kesintiler ? `Kesintiler: −${fmtKurus(sonuc.kesintiler)} (tevkifat, stopaj, teminat, damga, avans, diğer)` : "",
    `Kümülatif imalat: ${fmtKurus(sonuc.kumulatif)} (%${fmtSayi(Math.round(sonuc.gerceklesme))})`,
    `${s.taraf === "isveren" ? "Tahsil edilecek" : "Ödenecek"}: ${fmtKurus(sonuc.net)}`,
  ].filter(Boolean).join("\n");
}

function HakedisPenceresi({ hakedisId, onSec, onKapat }: { hakedisId: string; onSec: (id: string) => void; onKapat: () => void }) {
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  const [kesintiAd, setKesintiAd] = React.useState("");
  const [kesintiTutar, setKesintiTutar] = React.useState("");
  const h = hakedisler.find((x) => x.id === hakedisId);
  const s = h && sozlesmeler.find((x) => x.id === h.sozlesmeId);
  if (!h || !s) return null;

  const sonuc = hakedisHesapla(s, h, hakedisler, ekIsler);
  const kardesler = hakedisler.filter((x) => x.sozlesmeId === s.id).sort((a, b) => a.no - b.no);
  const sonuncu = kardesler.at(-1)?.id === h.id;
  const taslak = h.durum === "taslak";
  const isveren = s.taraf === "isveren";
  const santiyeAdi = santiyeBul(s.santiyeId)?.ad;
  const guncelle = (d: Partial<Hakedis>) => hakedisleriGuncelle(h.id, d);
  const kesintiEkle = () => {
    const t = sayiOku(kesintiTutar);
    if (!kesintiAd.trim() || t <= 0) return;
    guncelle({ digerKesintiler: [...h.digerKesintiler, { ad: kesintiAd.trim(), tutarTL: t }] });
    setKesintiAd("");
    setKesintiTutar("");
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-3xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>{s.firma} · Hakediş #{h.no}</DialogTitle>
        <DialogDescription>{donemAdi(h.donem)} · {santiyeAdi} · {HAKEDIS_DURUM_ADI[s.taraf][h.durum]}</DialogDescription>

        {kardesler.length > 1 && (
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" aria-label="Diğer hakedişler">
            {kardesler.map((x) => (
              <button key={x.id} type="button" onClick={() => onSec(x.id)} aria-current={x.id === h.id}
                className={cn("h-9 shrink-0 rounded-lg border px-3 text-sm font-semibold", x.id === h.id ? "border-primary bg-accent text-accent-foreground" : "bg-card text-muted-foreground")}>
                #{x.no} · {donemAdi(x.donem).split(" ")[0]}
              </button>
            ))}
          </div>
        )}

        <div data-yazdir className="mt-4 rounded-xl border bg-white p-4 text-[14px] text-neutral-900">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3 text-[13px]">
            <div>
              <div className="text-base font-bold">{isveren ? "Hakediş raporu (işverene)" : "Taşeron hakediş icmali"}</div>
              <div>{isveren ? `Yüklenici: ${sirketBilgisi().ad}` : `İşveren: ${sirketBilgisi().ad}`}</div>
              <div>{isveren ? `İdare / işveren: ${s.firma}` : `Taşeron: ${s.firma}`}</div>
              <div>{santiyeAdi} · {s.isTanimi}</div>
            </div>
            <div className="text-right font-semibold">Hakediş #{h.no}<br />{donemAdi(h.donem)}</div>
          </div>

          {taslak && <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-[13px] text-amber-900">Bu dönem yapılan miktarları yazın; tutarlar anında hesaplanır.</p>}
          <ul className="divide-y">
            {sonuc.satirlar.map((x) => {
              const kalan = x.sozlesmeMiktari - x.onceki - x.buDonem;
              return (
                <li key={x.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="font-semibold">{x.ekIs && <span className="mr-1.5 rounded bg-orange-100 px-1.5 py-0.5 text-[11px] text-orange-800">Ek iş</span>}{x.ad}</div>
                    <div className="text-[12px] text-neutral-500">
                      Sözleşme {fmtSayi(x.sozlesmeMiktari)} {x.birim} · Önceki {fmtSayi(x.onceki)} · Kümülatif {fmtSayi(x.onceki + x.buDonem)} · Kalan {fmtSayi(kalan)} · {fmtTL(x.birimFiyat)}/{x.birim}
                    </div>
                    {kalan < 0 && <div className="text-[12px] font-semibold text-red-700">Sözleşme miktarı {fmtSayi(-kalan)} {x.birim} aşıldı. Fazlası için ek iş açın.</div>}
                  </div>
                  <div className="shrink-0 text-right">
                    {taslak ? (
                      <MiktarGirisi key={h.id + x.id} deger={x.buDonem} birim={x.birim} etiket={`${x.ad} bu dönem miktarı`}
                        onDegis={(n) => guncelle(x.ekIs ? { ekIsMiktarlari: { ...h.ekIsMiktarlari, [x.id]: n } } : { miktarlar: { ...h.miktarlar, [x.id]: n } })} />
                    ) : (
                      <div className="font-semibold tabular">{fmtSayi(x.buDonem)} {x.birim}</div>
                    )}
                    <div className="mt-1 text-sm font-semibold tabular">{fmtKurus(x.buDonemKurus)}</div>
                  </div>
                </li>
              );
            })}
          </ul>

          <dl className="mt-1 border-t-2 border-neutral-900 text-[14px]">
            <IcmalSatiri ad="A. Kümülatif imalat (bu hakediş dahil)" tutar={sonuc.kumulatif} />
            <IcmalSatiri ad="B. Önceki hakedişler toplamı" not={s.devir ? `Uygulama öncesi ${s.devir.hakedisSayisi} hakediş dahil` : undefined} tutar={sonuc.oncekiTutar} />
            <IcmalSatiri ad="C. Bu dönem imalat (A − B, KDV hariç)" tutar={sonuc.brut} kalin />
            {s.fiyatFarki && (
              <IcmalSatiri ad="D. Fiyat farkı"
                not={h.guncelEndeks
                  ? `${fmtKurus(sonuc.brut)} × ${fmtSayi(s.fiyatFarki.katsayi)} × (${fmtSayi(h.guncelEndeks)} / ${fmtSayi(s.fiyatFarki.temelEndeks)} − 1) · artış %${fmtSayi(Math.round(sonuc.endeksArtisi * 1000) / 10)}`
                  : "Bu ayın endeksi girilmedi"}
                tutar={sonuc.fiyatFarki} arti />
            )}
            {s.fiyatFarki && <IcmalSatiri ad="Toplam (C + D)" tutar={sonuc.matrah} kalin />}
            <IcmalSatiri ad={`KDV %${s.kdvOrani}`} tutar={sonuc.kdv} arti />
            {sonuc.tevkifat > 0 && <IcmalSatiri ad="KDV tevkifatı (4/10)" not={tevkifatNedeni(s, ekIsler)} tutar={-sonuc.tevkifat} />}
            {sonuc.stopaj > 0 && <IcmalSatiri ad={`Stopaj %${STOPAJ_ORANI}`} not="Yıllara yaygın inşaat (GVK 94/3)" tutar={-sonuc.stopaj} />}
            {sonuc.teminat > 0 && <IcmalSatiri ad={`Teminat kesintisi %${s.teminatOrani}`} not="İş bitip kabul yapılınca iade edilir" tutar={-sonuc.teminat} />}
            {sonuc.damga > 0 && <IcmalSatiri ad={`Damga vergisi ‰${fmtSayi(DAMGA_ON_BINDE / 10)}`} tutar={-sonuc.damga} />}
            {s.avansTL > 0 && <IcmalSatiri ad={`Avans mahsubu %${s.avansMahsupOrani}`} not={`Bu hakedişten sonra kalan avans ${fmtKurus(sonuc.kalanAvans)}`} tutar={-sonuc.avansMahsup} />}
            {h.digerKesintiler.map((d, i) => (
              <IcmalSatiri key={i} ad={d.ad} tutar={-Math.round(d.tutarTL * 100)}
                sil={taslak ? () => guncelle({ digerKesintiler: h.digerKesintiler.filter((_, j) => j !== i) }) : undefined} />
            ))}
            <div className="flex items-baseline justify-between gap-3 border-t-2 border-neutral-900 pt-2.5 text-base font-bold">
              <dt>{isveren ? "Tahsil edilecek tutar" : "Ödenecek tutar"}</dt>
              <dd className="tabular">{fmtKurus(sonuc.net)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[12px] text-neutral-500">
            Kümülatif imalat {fmtKurus(sonuc.kumulatif)} / sözleşme {fmtKurus(sonuc.bedel)} (%{fmtSayi(Math.round(sonuc.gerceklesme))}).{" "}
            {isveren
              ? "Tevkifat ve stopajı işveren kesip vergi dairesine yatırır; stopaj yıl sonunda vergimizden mahsup edilir."
              : sonuc.tevkifat + sonuc.stopaj > 0
                ? `Kesilen tevkifat ve stopajı (${fmtKurus(sonuc.tevkifat + sonuc.stopaj)}) taşeron adına vergi dairesine siz yatırırsınız.`
                : ""}{" "}
            Oranlar 2026 mevzuatına göredir; muhasebecinizle teyit edin.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center text-[12px]">
            {(isveren ? ["Düzenleyen (yüklenici)", "Kontrol (kontrol mühendisi)", "Onaylayan (idare / işveren)"] : ["Düzenleyen (şantiye şefi)", "Kontrol eden", `Kabul eden (${s.firma})`]).map((x) => (
              <div key={x}><div className="h-12 border-b border-neutral-400" /><div className="mt-1 text-neutral-600">{x}</div></div>
            ))}
          </div>
        </div>

        {taslak && s.fiyatFarki && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="w-48 space-y-1.5">
              <Label htmlFor="h-endeks">Bu ayın endeksi (Yİ-ÜFE)</Label>
              <Input id="h-endeks" key={h.id} inputMode="decimal" defaultValue={h.guncelEndeks ? fmtSayi(h.guncelEndeks) : ""} placeholder="Örn: 4.958,70" className="text-right"
                onChange={(e) => guncelle({ guncelEndeks: sayiOku(e.target.value) || undefined })} />
            </div>
            <p className="pb-2 text-xs text-muted-foreground">Temel endeks {fmtSayi(s.fiyatFarki.temelEndeks)} · katsayı {fmtSayi(s.fiyatFarki.katsayi)}. TÜİK her ayın 3’ünde açıklar.</p>
          </div>
        )}
        {taslak && (
          <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Hazır kesintiler">
            {HAZIR_KESINTILER.map((x) => (
              <button key={x} type="button" onClick={() => setKesintiAd(x)}
                className={cn("h-8 rounded-full border px-3 text-xs font-semibold text-muted-foreground", kesintiAd === x && "border-primary text-foreground")}>{x}</button>
            ))}
          </div>
        )}
        {taslak && (
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); kesintiEkle(); }}>
            <div className="min-w-40 flex-1 space-y-1.5">
              <Label htmlFor="k-ad">Diğer kesinti</Label>
              <Input id="k-ad" value={kesintiAd} onChange={(e) => setKesintiAd(e.target.value)} placeholder="Örn: İSG cezası, verilen malzeme" />
            </div>
            <div className="w-32 space-y-1.5">
              <Label htmlFor="k-tutar">Tutar (TL)</Label>
              <Input id="k-tutar" inputMode="decimal" value={kesintiTutar} onChange={(e) => setKesintiTutar(e.target.value)} placeholder="0" className="text-right" />
            </div>
            <Button type="submit" variant="outline" disabled={!kesintiAd.trim() || sayiOku(kesintiTutar) <= 0}><Plus />Ekle</Button>
          </form>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {h.durum === "taslak" && (
            <Button onClick={() => guncelle({ durum: "onay" })} disabled={sonuc.brut <= 0}><Send />{isveren ? "İşverene gönderildi" : "Ödeme onayına gönder"}</Button>
          )}
          {h.durum === "onay" && <Button onClick={() => {
            guncelle({ durum: "odendi" });
            // Kasaya da işlenir: taşerona ödeme merkez kasadan çıkar, işverenden tahsilat girer
            if (!kasaDeposu.al().hareketler.some((x) => x.kaynakId === h.id)) hareketEkle({
              tarih: bugunISO(), yon: isveren ? "giris" : "cikis", hesap: MERKEZ, arac: "havale", kategori: isveren ? "Hakediş tahsilatı" : "Taşeron",
              aciklama: `${s.firma} hakediş #${h.no}`, tutarKurus: sonuc.net, santiyeId: s.santiyeId, kaynakId: h.id,
              cariId: cariDeposu.al().find((c) => c.ad === s.firma)?.id,
            });
          }}><CheckCircle2 />{isveren ? "Tahsil edildi" : "Ödendi olarak işaretle"}</Button>}
          {h.durum !== "taslak" && <Button variant="outline" onClick={() => {
            if (h.durum === "odendi") kasaDeposu.al().hareketler.filter((x) => x.kaynakId === h.id).forEach((x) => hareketSil(x.id));
            guncelle({ durum: h.durum === "odendi" ? "onay" : "taslak" });
          }}><RotateCcw />Geri al</Button>}
          <Button variant="outline" onClick={yazdir}><Printer />Yazdır / PDF</Button>
          {!isveren && sonuc.brut > 0 && (
            <Button asChild variant="ghost">
              <a href={`https://wa.me/?text=${encodeURIComponent(hakedisMetni(s, h, sonuc))}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Taşerona gönder</a>
            </Button>
          )}
          {taslak && sonuncu && (
            <Button variant="ghost" className="text-destructive" onClick={() => { hakedisDeposu.ayarla((l) => l.filter((x) => x.id !== h.id)); onKapat(); }}><Trash2 />Taslağı sil</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function IcmalSatiri({ ad, not, tutar, arti, sil, kalin }: { ad: string; not?: string; tutar: number; arti?: boolean; sil?: () => void; kalin?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 border-b border-neutral-200 py-2", kalin && "font-bold")}>
      <dt className="min-w-0">
        {ad}
        {not && <div className="text-[12px] text-neutral-500">{not}</div>}
      </dt>
      <dd className="flex shrink-0 items-center gap-1 font-semibold tabular">
        {tutar < 0 ? `−${fmtKurus(-tutar)}` : `${arti ? "+" : ""}${fmtKurus(tutar)}`}
        {sil && <button type="button" onClick={sil} className="grid size-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100" aria-label={`${ad} kesintisini sil`}><X className="size-4" /></button>}
      </dd>
    </div>
  );
}

// ---------------- Ek işler ----------------
function EkIsListesi({ santiye }: { santiye: string }) {
  const { rol } = useDurum();
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  const sira: Record<EkIs["durum"], number> = { teklif: 0, onaylandi: 1, reddedildi: 2 };
  const liste = ekIsler
    .map((e) => ({ e, s: sozlesmeler.find((s) => s.id === e.sozlesmeId) }))
    .filter((x): x is { e: EkIs; s: Sozlesme } => !!x.s && (santiye === "hepsi" || x.s.santiyeId === santiye))
    .sort((a, b) => sira[a.e.durum] - sira[b.e.durum] || b.e.tarih.localeCompare(a.e.tarih));

  return (
    <div className="mt-4 space-y-3">
      <p className="rounded-xl bg-accent p-3 text-sm text-accent-foreground">
        Sözleşmede olmayan işi yazılı onay almadan yaptırmayın. Onaylanan ek iş sözleşme bedeline eklenir ve hakediş icmalinde ayrı satır olarak çıkar.
      </p>
      {liste.length === 0 && <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">Ek iş kaydı yok.</div>}
      {liste.map(({ e, s }) => {
        const isveren = s.taraf === "isveren";
        const kullanildi = hakedisler.some((h) => (h.ekIsMiktarlari[e.id] ?? 0) > 0);
        return (
          <Card key={e.id}>
            <CardContent>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={isveren ? "accent" : "secondary"}>{isveren ? "İşverenden keşif artışı" : "Taşeron ek işi"}</Badge>
                <Badge variant={e.durum === "onaylandi" ? "success" : e.durum === "teklif" ? "warning" : "danger"}>
                  {e.durum === "teklif" ? (isveren ? "İşveren onayı bekliyor" : "Patron onayı bekliyor") : EK_IS_DURUM_ADI[e.durum]}
                </Badge>
              </div>
              <h2 className="mt-2 text-lg leading-snug font-semibold">{e.aciklama}</h2>
              <div className="text-sm text-muted-foreground">{s.firma} · {santiyeBul(s.santiyeId)?.ad}</div>
              <p className="mt-1.5 text-sm">{e.gerekce}</p>
              <div className="mt-2 font-semibold tabular">
                {fmtSayi(e.miktar)} {e.birim} × {fmtTL(e.birimFiyat)} = {fmtTL(Math.round(e.miktar * e.birimFiyat * 100) / 100)}
                <span className="ml-1 text-sm font-normal text-muted-foreground">+ KDV</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {e.durum === "teklif" && (isveren || rol === "patron") && (
                  <>
                    <Button size="sm" onClick={() => ekIsGuncelle(e.id, { durum: "onaylandi" })}><CheckCircle2 />{isveren ? "İşveren onayladı" : "Onayla"}</Button>
                    <Button size="sm" variant="outline" onClick={() => ekIsGuncelle(e.id, { durum: "reddedildi" })}><Ban />{isveren ? "İşveren reddetti" : "Reddet"}</Button>
                  </>
                )}
                {e.durum === "teklif" && !isveren && rol !== "patron" && <span className="text-sm text-muted-foreground">Onayı patron verir.</span>}
                {e.durum !== "teklif" && !kullanildi && <Button size="sm" variant="ghost" onClick={() => ekIsGuncelle(e.id, { durum: "teklif" })}><RotateCcw />Geri al</Button>}
                {kullanildi && <span className="text-sm text-muted-foreground">Hakedişe girdi.</span>}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function YeniEkIsPenceresi({ santiye, onKapat }: { santiye: string; onKapat: (eklendi: boolean) => void }) {
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const bugun = useBugun();
  const uygun = sozlesmeler.filter((s) => santiye === "hepsi" || s.santiyeId === santiye);
  const [sozlesmeId, setSozlesmeId] = React.useState(uygun[0]?.id ?? "");
  const [aciklama, setAciklama] = React.useState("");
  const [gerekce, setGerekce] = React.useState("");
  const [birim, setBirim] = React.useState("m²");
  const [miktar, setMiktar] = React.useState("");
  const [fiyat, setFiyat] = React.useState("");
  const tutar = sayiOku(miktar) * sayiOku(fiyat);
  const tamam = sozlesmeId && aciklama.trim() && tutar > 0;
  const kaydet = () => {
    ekIsDeposu.ayarla((l) => [
      { id: yeniId("e"), sozlesmeId, aciklama: aciklama.trim(), gerekce: gerekce.trim() || "—", birim: birim.trim() || "adet", miktar: sayiOku(miktar), birimFiyat: sayiOku(fiyat), durum: "teklif", tarih: bugun },
      ...l,
    ]);
    onKapat(true);
  };
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat(false)}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Yeni ek iş</DialogTitle>
        <DialogDescription>Sözleşmede olmayan iş. Onaylanınca hakedişe ayrı satır olarak girer.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (tamam) kaydet(); }}>
          <div className="space-y-2">
            <Label htmlFor="e-soz">Sözleşme</Label>
            <NativeSelect id="e-soz" value={sozlesmeId} onChange={(e) => setSozlesmeId(e.target.value)}>
              <optgroup label="Taşeron (biz öderiz)">
                {uygun.filter((s) => s.taraf === "taseron").map((s) => <option key={s.id} value={s.id}>{s.firma} · {santiyeBul(s.santiyeId)?.ad}</option>)}
              </optgroup>
              <optgroup label="İşveren (keşif artışı, biz alırız)">
                {uygun.filter((s) => s.taraf === "isveren").map((s) => <option key={s.id} value={s.id}>{s.firma} · {santiyeBul(s.santiyeId)?.ad}</option>)}
              </optgroup>
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-ac">Yapılacak iş</Label>
            <Input id="e-ac" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Örn: Asansör kuyusu ek perde kalıbı" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="e-ger">Gerekçe</Label>
            <Textarea id="e-ger" value={gerekce} onChange={(e) => setGerekce(e.target.value)} placeholder="Örn: Statik revizyon, işveren yazısı, proje değişikliği" className="min-h-16" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-2"><Label htmlFor="e-bir">Birim</Label><Input id="e-bir" value={birim} onChange={(e) => setBirim(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="e-mik">Miktar</Label><Input id="e-mik" inputMode="decimal" value={miktar} onChange={(e) => setMiktar(e.target.value)} placeholder="0" /></div>
            <div className="space-y-2"><Label htmlFor="e-fiy">Birim fiyat (TL)</Label><Input id="e-fiy" inputMode="decimal" value={fiyat} onChange={(e) => setFiyat(e.target.value)} placeholder="0" /></div>
          </div>
          <div className="flex justify-between rounded-xl bg-muted p-3 font-semibold"><span>Tutar (KDV hariç)</span><span className="tabular">{fmtTL(Math.round(tutar * 100) / 100)}</span></div>
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}>Onaya gönder</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Yeni sözleşme ----------------
type KalemTaslak = { id: string; ad: string; birim: string; miktar: string; fiyat: string };

function YeniSozlesmePenceresi({ varsayilanTaraf, varsayilanSantiye, onKapat }: { varsayilanTaraf: Taraf; varsayilanSantiye: string; onKapat: (t?: Taraf) => void }) {
  const bugun = useBugun();
  const ekIsler = useDepo(ekIsDeposu);
  const [taraf, setTaraf] = React.useState<Taraf>(varsayilanTaraf);
  const [santiyeId, setSantiyeId] = React.useState(varsayilanSantiye);
  const [firma, setFirma] = React.useState("");
  const [isTanimi, setIsTanimi] = React.useState("");
  const [tur, setTur] = React.useState<Sozlesme["tur"]>("birim-fiyat");
  const [kalemler, setKalemler] = React.useState<KalemTaslak[]>([{ id: "k1", ad: "", birim: "m²", miktar: "", fiyat: "" }]);
  const [goturu, setGoturu] = React.useState("");
  const [avans, setAvans] = React.useState("");
  const [mahsup, setMahsup] = React.useState("10");
  const [teminat, setTeminat] = React.useState("5");
  const [kdv, setKdv] = React.useState(String(VARSAYILAN_KDV));
  const [stopaj, setStopaj] = React.useState(true);
  const [kamu, setKamu] = React.useState(false);
  const [damga, setDamga] = React.useState(false);
  const [ffAcik, setFfAcik] = React.useState(false);
  const [temelEndeks, setTemelEndeks] = React.useState("");
  const [ffKatsayi, setFfKatsayi] = React.useState("0,90");

  const idOn = "c" + bugun.replace(/-/g, "");
  const kalemListesi: SozlesmeKalemi[] =
    tur === "goturu"
      ? [{ id: idOn + "k1", ad: isTanimi.trim() || "Götürü iş", birim: "%", miktar: 100, birimFiyat: sayiOku(goturu) / 100 }]
      : kalemler.filter((x) => x.ad.trim() && sayiOku(x.miktar) > 0).map((x, i) => ({ id: `${idOn}k${i + 1}`, ad: x.ad.trim(), birim: x.birim.trim() || "adet", miktar: sayiOku(x.miktar), birimFiyat: sayiOku(x.fiyat) }));
  const taslak: Sozlesme = {
    id: idOn, santiyeId, taraf, firma: firma.trim(), isTanimi: isTanimi.trim(), tur, kalemler: kalemListesi,
    avansTL: sayiOku(avans), avansMahsupOrani: sayiOku(mahsup), teminatOrani: sayiOku(teminat), kdvOrani: sayiOku(kdv),
    stopaj, belirlenmisAlici: kamu, baslangic: bugun, damgaVergisi: damga || undefined,
    fiyatFarki: ffAcik && sayiOku(temelEndeks) > 0 ? { temelEndeks: sayiOku(temelEndeks), katsayi: sayiOku(ffKatsayi) || 1 } : undefined,
  };
  const bedel = sozlesmeBedeliKurus(taslak, []);
  const tamam = firma.trim() && isTanimi.trim() && bedel.ana > 0;
  const kalemDegistir = (id: string, d: Partial<KalemTaslak>) => setKalemler((l) => l.map((x) => (x.id === id ? { ...x, ...d } : x)));

  const kaydet = () => {
    const id = yeniId(taraf[0]);
    sozlesmeDeposu.ayarla((l) => [...l, { ...taslak, id, kalemler: kalemListesi.map((x, i) => ({ ...x, id: `${id}k${i + 1}` })) }]);
    onKapat(taraf);
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Yeni sözleşme</DialogTitle>
        <DialogDescription>Hakedişler bu sözleşmenin kalemleri ve kesinti oranlarıyla hesaplanır.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (tamam) kaydet(); }}>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sözleşme tarafı">
            {([["taseron", "Taşeronla", "Biz ödeyeceğiz"], ["isveren", "İşverenle", "Biz alacağız"]] as const).map(([d, ad, alt]) => (
              <button key={d} type="button" role="radio" aria-checked={taraf === d} onClick={() => setTaraf(d)}
                className={cn("rounded-xl border p-2.5 text-left", taraf === d && "border-primary bg-accent text-accent-foreground")}>
                <div className="font-semibold">{ad}</div><div className="text-xs opacity-80">{alt}</div>
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="s-firma">{taraf === "taseron" ? "Taşeron firma" : "İşveren / idare"}</Label>
              <Input id="s-firma" value={firma} onChange={(e) => setFirma(e.target.value)} placeholder={taraf === "taseron" ? "Örn: Kaya Kalıp İnşaat" : "Örn: Arsa sahibi, kamu idaresi"} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="s-santiye">Şantiye</Label>
              <NativeSelect id="s-santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
                {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-is">İşin tanımı</Label>
            <Input id="s-is" value={isTanimi} onChange={(e) => setIsTanimi(e.target.value)} placeholder="Örn: Kalıp işçiliği (perde, kolon, döşeme)" required />
          </div>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Sözleşme türü">
            {([["birim-fiyat", "Birim fiyat"], ["goturu", "Götürü bedel"]] as const).map(([d, ad]) => (
              <button key={d} type="button" role="radio" aria-checked={tur === d} onClick={() => setTur(d)}
                className={cn("h-11 rounded-xl border font-semibold", tur === d && "border-primary bg-accent text-accent-foreground")}>{ad}</button>
            ))}
          </div>

          {tur === "goturu" ? (
            <div className="space-y-2">
              <Label htmlFor="s-goturu">Sözleşme bedeli (TL, KDV hariç)</Label>
              <Input id="s-goturu" inputMode="decimal" value={goturu} onChange={(e) => setGoturu(e.target.value)} placeholder="Örn: 2.400.000" />
              <p className="text-xs text-muted-foreground">Hakedişte her ay yapılan işin yüzdesini yazarsınız.</p>
            </div>
          ) : (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Kalemler (KDV hariç birim fiyat)</legend>
              {kalemler.map((x, i) => (
                <div key={x.id} className="rounded-xl border p-2.5">
                  <div className="flex gap-2">
                    <Input aria-label={`${i + 1}. kalem adı`} value={x.ad} onChange={(e) => kalemDegistir(x.id, { ad: e.target.value })} placeholder="Kalem adı, örn: Kalıp işçiliği" className="h-10" />
                    {kalemler.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={`${i + 1}. kalemi sil`} onClick={() => setKalemler((l) => l.filter((k) => k.id !== x.id))}><Trash2 /></Button>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-semibold text-muted-foreground">
                    <label className="space-y-1">Birim<Input value={x.birim} onChange={(e) => kalemDegistir(x.id, { birim: e.target.value })} className="h-10" /></label>
                    <label className="space-y-1">Miktar<Input inputMode="decimal" value={x.miktar} onChange={(e) => kalemDegistir(x.id, { miktar: e.target.value })} placeholder="0" className="h-10" /></label>
                    <label className="space-y-1">Birim fiyat (TL)<Input inputMode="decimal" value={x.fiyat} onChange={(e) => kalemDegistir(x.id, { fiyat: e.target.value })} placeholder="0" className="h-10" /></label>
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setKalemler((l) => [...l, { id: yeniId("k"), ad: "", birim: "m²", miktar: "", fiyat: "" }])}><Plus />Kalem ekle</Button>
            </fieldset>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2 space-y-2"><Label htmlFor="s-avans">Avans (TL)</Label><Input id="s-avans" inputMode="decimal" value={avans} onChange={(e) => setAvans(e.target.value)} placeholder="Yoksa boş bırakın" /></div>
            <div className="space-y-2"><Label htmlFor="s-mahsup">Avans mahsubu %</Label><Input id="s-mahsup" inputMode="decimal" value={mahsup} onChange={(e) => setMahsup(e.target.value)} disabled={!sayiOku(avans)} /></div>
            <div className="space-y-2"><Label htmlFor="s-teminat">Teminat %</Label><Input id="s-teminat" inputMode="decimal" value={teminat} onChange={(e) => setTeminat(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="s-kdv">KDV oranı</Label>
              <NativeSelect id="s-kdv" value={kdv} onChange={(e) => setKdv(e.target.value)}>
                <option value="20">%20 (genel)</option>
                <option value="10">%10</option>
                <option value="1">%1 (bazı konut teslimleri)</option>
              </NativeSelect>
            </div>
            <label className="flex h-12 items-center justify-between gap-2 self-end rounded-xl border bg-card px-3 text-sm font-semibold">
              Stopaj %{STOPAJ_ORANI}
              <Switch checked={stopaj} onCheckedChange={setStopaj} aria-label="Yıllara yaygın inşaat stopajı" />
            </label>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3 text-sm">
            <span>
              <span className="font-semibold">{taraf === "isveren" ? "İşveren kamu idaresi" : "Ana iş kamu işi"}</span>
              <span className="block text-xs text-muted-foreground">Tevkifat tutar şartı olmadan uygulanır</span>
            </span>
            <Switch checked={kamu} onCheckedChange={(v) => { setKamu(v); if (v) setDamga(true); }} aria-label="Kamu işi" />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3 text-sm">
            <span>
              <span className="font-semibold">Damga vergisi ‰{fmtSayi(DAMGA_ON_BINDE / 10)}</span>
              <span className="block text-xs text-muted-foreground">Kamu işlerinde her hakedişten kesilir</span>
            </span>
            <Switch checked={damga} onCheckedChange={setDamga} aria-label="Damga vergisi" />
          </label>
          <div className="rounded-xl border bg-card p-3 text-sm">
            <label className="flex items-center justify-between gap-3">
              <span>
                <span className="font-semibold">Fiyat farkı verilecek</span>
                <span className="block text-xs text-muted-foreground">Enflasyona karşı endeks (Yİ-ÜFE) farkı her hakedişe eklenir</span>
              </span>
              <Switch checked={ffAcik} onCheckedChange={setFfAcik} aria-label="Fiyat farkı" />
            </label>
            {ffAcik && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="s-endeks">Temel endeks (sözleşme ayı)</Label><Input id="s-endeks" inputMode="decimal" value={temelEndeks} onChange={(e) => setTemelEndeks(e.target.value)} placeholder="Örn: 4.012,38" /></div>
                <div className="space-y-1.5"><Label htmlFor="s-katsayi">Katsayı</Label><Input id="s-katsayi" inputMode="decimal" value={ffKatsayi} onChange={(e) => setFfKatsayi(e.target.value)} /></div>
              </div>
            )}
          </div>

          <div className="rounded-xl bg-muted p-3 text-sm">
            <div className="flex justify-between font-semibold"><span>Sözleşme bedeli (KDV hariç)</span><span className="tabular">{fmtKurus(bedel.ana)}</span></div>
            <div className="mt-1 flex justify-between text-muted-foreground"><span>KDV dahil</span><span className="tabular">{fmtKurus(bedel.kdvDahil)}</span></div>
            <div className="mt-2">
              KDV tevkifatı: <span className="font-semibold">{tevkifatUygulanir(taslak, ekIsler) ? "4/10 uygulanır" : "uygulanmaz"}</span>
              <span className="block text-xs text-muted-foreground">{tevkifatNedeni(taslak, ekIsler)}. Eşik: KDV dahil {fmtTL(TEVKIFAT_ESIGI_TL)}.</span>
            </div>
          </div>
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}>Sözleşmeyi kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
