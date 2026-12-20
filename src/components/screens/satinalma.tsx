"use client";
/**
 * Satın alma: talep → teklif karşılaştırma → patron onayı → sipariş → teslim.
 * Rakiplerde (Procore, Buildertrend, yerli ERP'ler) temel özellik. Şef talebi sahadan açar, muhasebe teklifleri girer,
 * patron tek ekranda karşılaştırıp onaylar. Teslim alınan malzeme stoğa girer, ödemesi kesinleşen ödemelere düşer.
 */
import * as React from "react";
import { AlertTriangle, Ban, Check, CheckCircle2, ImagePlus, Loader2, MessageCircle, PackageCheck, Plus, RotateCcw, Send, ShoppingCart, Siren, Trash2, Truck, X } from "lucide-react";
import { TUM_TARIHLER, TarihFiltresi, tarihUygun, type TarihAraligi } from "@/components/tarih-filtresi";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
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
import { fmtKurus, fmtMilyon, fmtSayi, fmtTL, KDV_ORANI } from "@/lib/hesap";
import { useKesinOdemeler } from "@/lib/odemeler";
import { DEMO_SEF_ID, santiyeListesi, bugunISO, gunEkle, gunFarki, kullaniciBul, santiyeBul, tarihMetni } from "@/lib/ornek-veri";
import {
  ODEME_SEKLI_ADI, SATIN_ALMA_DURUM_ADI, odemeBilgisi, rolKullanici, satinAlmaDeposu, satinAlmaGuncelle, secilenTeklif, teklifOne, teklifTutari,
  teslimAl, teslimEdilen, yeniTalepOlustur, type OdemeSekli, type SatinAlma, type SatinAlmaDurumu, type Teklif,
} from "@/lib/satin-alma";
import { STOK_SANTIYE_ID, kalemSantiyesi, stokDeposu } from "@/lib/stok";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { damgaliFotolar } from "./gorevler";
import { OrnekVeriNotu } from "./ortak";

type Sekme = "acik" | "kapali" | "hepsi";
const SEKMELER: { id: Sekme; ad: string; durumlar: SatinAlmaDurumu[] }[] = [
  { id: "acik", ad: "Açık", durumlar: ["talep", "onay", "siparis"] },
  { id: "kapali", ad: "Tamamlanan", durumlar: ["teslim", "red"] },
  { id: "hepsi", ad: "Tümü", durumlar: ["talep", "onay", "siparis", "teslim", "red"] },
];
const SIRA: Record<SatinAlmaDurumu, number> = { onay: 0, talep: 1, siparis: 2, teslim: 3, red: 4 };
const ROZET: Record<SatinAlmaDurumu, "secondary" | "warning" | "accent" | "success" | "danger"> = { talep: "secondary", onay: "warning", siparis: "accent", teslim: "success", red: "danger" };
const ADIMLAR = ["Talep", "Teklif", "Onay", "Sipariş", "Teslim"];
/** Tamamlanan adım sayısı */
const ADIM: Record<SatinAlmaDurumu, number> = { talep: 1, onay: 2, siparis: 4, teslim: 5, red: 0 };

const yeniId = (on: string) => on + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const kisaTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
};
function gunMetni(iso: string, bugun: string) {
  const f = gunFarki(bugun, iso);
  if (f === 0) return "bugün";
  if (f === 1) return "yarın";
  if (f === -1) return "dün";
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
}

function ihtiyacDurumu(sa: SatinAlma, bugun: string): { metin: string; risk: boolean } | null {
  if (sa.durum === "red") return null;
  if (sa.durum === "teslim") return { metin: `Teslim alındı ${gunMetni(sa.teslimler.at(-1)?.tarih ?? bugun, bugun)}`, risk: false };
  if (sa.durum === "siparis" && sa.beklenenTeslim) {
    const gec = gunFarki(sa.ihtiyacTarihi, sa.beklenenTeslim);
    const gecikti = gunFarki(sa.beklenenTeslim, bugun) > 0;
    if (gecikti) return { metin: `Teslim ${gunFarki(sa.beklenenTeslim, bugun)} gün gecikti`, risk: true };
    return { metin: `Teslim ${gunMetni(sa.beklenenTeslim, bugun)}${gec > 0 ? `, ihtiyaçtan ${gec} gün geç` : ""}`, risk: gec > 0 };
  }
  const f = gunFarki(bugun, sa.ihtiyacTarihi);
  if (f < 0) return { metin: `İhtiyaç tarihi ${-f} gün geçti`, risk: true };
  if (f === 0) return { metin: "Bugün lazım", risk: true };
  return { metin: `${f} gün içinde lazım`, risk: f <= 2 };
}

function teklifIsteMetni(sa: SatinAlma) {
  const s = santiyeBul(sa.santiyeId);
  return `Merhaba, ${s?.konum ?? ""} şantiyemize ${fmtSayi(sa.miktar)} ${sa.birim} ${sa.malzeme} için birim fiyat (KDV hariç), teslim süresi ve ödeme vadesi alabilir miyim? İhtiyaç tarihi: ${tarihMetni(sa.ihtiyacTarihi)}.`;
}
function siparisMetni(sa: SatinAlma) {
  const t = secilenTeklif(sa);
  const s = santiyeBul(sa.santiyeId);
  return [
    `Sipariş ${sa.no}`,
    `${fmtSayi(sa.miktar)} ${sa.birim} ${sa.malzeme}`,
    t ? `Birim fiyat: ${fmtTL(t.birimFiyat)} + KDV · ${t.vadeGun ? `${t.vadeGun} gün vadeli` : "peşin"} ${ODEME_SEKLI_ADI[t.odemeSekli].toLocaleLowerCase("tr-TR")}` : "",
    sa.beklenenTeslim ? `Teslim: ${tarihMetni(sa.beklenenTeslim)}` : "",
    `Teslim yeri: ${s?.ad} (${s?.konum})`,
    "İrsaliyeyi şantiye şefine teslim ediniz.",
  ].filter(Boolean).join("\n");
}

export function SatinAlmaEkrani() {
  const { rol } = useDurum();
  const bugun = useBugun();
  const tum = useDepo(satinAlmaDeposu);
  const odemeler = useKesinOdemeler();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const finans = rol !== "sef";
  const [sekme, setSekme] = React.useState<Sekme>("acik");
  const [santiye, setSantiye] = React.useState("hepsi");
  const [detay, setDetay] = React.useState<string | null>(null);
  const [teslim, setTeslim] = React.useState<string | null>(null);
  const [yeni, setYeni] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0);

  const santiyeId = rol === "sef" ? sefSantiye : santiye === "hepsi" ? undefined : santiye;
  const kapsam = tum.filter((x) => (!santiyeId || x.santiyeId === santiyeId));
  const sekmeTanimi = SEKMELER.find((x) => x.id === sekme)!;
  const [tarihF, setTarihF] = React.useState<TarihAraligi>(TUM_TARIHLER);
  const liste = kapsam
    .filter((x) => sekmeTanimi.durumlar.includes(x.durum) && tarihUygun(x.talepTarihi, tarihF, bugun))
    .sort((a, b) => SIRA[a.durum] - SIRA[b.durum] || Number(b.acil) - Number(a.acil) || a.ihtiyacTarihi.localeCompare(b.ihtiyacTarihi));
  const say = (d: SatinAlmaDurumu) => kapsam.filter((x) => x.durum === d).length;
  const otuzGun = odemeler.filter((o) => o.kaynak === "satinalma" && (!santiyeId || o.santiyeId === santiyeId) && gunFarki(bugun, o.tarih) <= 30).reduce((a, o) => a + o.tutarKurus, 0);
  const detaySa = tum.find((x) => x.id === detay);
  const teslimSa = tum.find((x) => x.id === teslim);

  return (
    <>
      <EkranBasligi
        baslik="Satın alma"
        aciklama="Talep, teklif karşılaştırma, onay, sipariş ve teslim"
        sag={
          <div className="flex flex-wrap gap-2">
            <CsvButonu className="h-12" dosyaAdi="satin-alma" basliklar={["No", "Şantiye", "Malzeme", "Miktar", "Birim", "Talep eden", "Talep tarihi", "İhtiyaç tarihi", "Durum", "Tedarikçi", "Birim fiyat (TL)", "Vade (gün)"]}
              satirlar={() => kapsam.map((x) => { const t = x.teklifler.find((y) => y.id === x.secilenTeklifId); return [x.no, santiyeBul(x.santiyeId)?.ad ?? "", x.malzeme, x.miktar, x.birim, x.talepEden, x.talepTarihi, x.ihtiyacTarihi, SATIN_ALMA_DURUM_ADI[x.durum], t?.tedarikci ?? "", t?.birimFiyat ?? "", t?.vadeGun ?? ""]; })} />
            <Button size="lg" onClick={() => { setPencereNo((n) => n + 1); setYeni(true); }}><Plus />Yeni talep</Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Ozet etiket="Teklif bekleyen" deger={String(say("talep"))} onClick={() => setSekme("acik")} />
        <Ozet etiket="Onay bekleyen" deger={String(say("onay"))} vurgu={rol === "patron" && say("onay") > 0} onClick={() => setSekme("acik")} />
        <Ozet etiket="Yolda (sipariş verildi)" deger={String(say("siparis"))} onClick={() => setSekme("acik")} />
        {finans
          ? <Ozet etiket="30 gün içinde ödenecek" deger={fmtMilyon(otuzGun / 100)} onClick={() => setSekme("acik")} />
          : <Ozet etiket="Teslim alınan" deger={String(say("teslim"))} onClick={() => setSekme("kapali")} />}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-secondary p-1" role="tablist" aria-label="Durum">
          {SEKMELER.map((x) => (
            <button key={x.id} role="tab" aria-selected={sekme === x.id} onClick={() => setSekme(x.id)}
              className={cn("h-9 shrink-0 rounded-md px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground", sekme === x.id && "bg-accent text-accent-foreground")}>
              {x.ad}
            </button>
          ))}
        </div>
        <TarihFiltresi deger={tarihF} onDegis={setTarihF} etiket="Talep tarihi" />
        {rol !== "sef" && (
          <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler</option>
            {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        )}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {liste.length === 0 && (
          <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground lg:col-span-2">
            <ShoppingCart className="mx-auto size-8" />
            <p className="mt-2">Bu listede talep yok.</p>
          </div>
        )}
        {liste.map((sa) => {
          const ihtiyac = ihtiyacDurumu(sa, bugun);
          const one = teklifOne(sa);
          const enUcuz = sa.teklifler.find((t) => t.id === one.enUcuz);
          const secilen = secilenTeklif(sa);
          const odeme = odemeBilgisi(sa);
          const gelen = teslimEdilen(sa);
          return (
            <Card key={sa.id} className={cn(ihtiyac?.risk && sa.durum !== "teslim" && "border-destructive/40")}>
              <CardContent>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-muted-foreground">{sa.no}</span>
                  <Badge variant={ROZET[sa.durum]}>{SATIN_ALMA_DURUM_ADI[sa.durum]}</Badge>
                  {sa.acil && sa.durum !== "teslim" && <Badge variant="danger"><Siren />Acil</Badge>}
                  {ihtiyac && (
                    <span className={cn("ml-auto text-sm font-semibold", ihtiyac.risk ? "text-destructive" : "text-muted-foreground")}>
                      {ihtiyac.risk && <AlertTriangle className="mr-1 inline size-4 align-[-3px]" />}{ihtiyac.metin}
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-lg leading-snug font-semibold">{fmtSayi(sa.miktar)} {sa.birim} · {sa.malzeme}</h2>
                <div className="text-sm text-muted-foreground">
                  {!santiyeId && `${santiyeBul(sa.santiyeId)?.ad} · `}Talep: {sa.talepEden}, {gunMetni(sa.talepTarihi, bugun)}
                </div>
                <Adimlar durum={sa.durum} />

                <div className="mt-3 text-sm">
                  {sa.durum === "talep" && (sa.teklifler.length ? `${sa.teklifler.length} teklif girildi.` : "Henüz teklif yok.")}
                  {sa.durum === "onay" && enUcuz && (
                    finans
                      ? <>{sa.teklifler.length} teklif · en ucuz <span className="font-semibold">{fmtTL(enUcuz.birimFiyat)}/{sa.birim}</span> ({enUcuz.tedarikci})</>
                      : `${sa.teklifler.length} teklif alındı, patron onayında.`
                  )}
                  {(sa.durum === "siparis" || sa.durum === "teslim") && secilen && (
                    <>
                      <div><span className="font-semibold">{secilen.tedarikci}</span>{finans && odeme && <> · {fmtKurus(odeme.tutarKurus)} KDV dahil</>}</div>
                      {finans && odeme && <div className="text-muted-foreground">Ödeme {kisaTarih(odeme.tarih)} · {secilen.vadeGun ? `${secilen.vadeGun} gün vadeli ` : "peşin "}{ODEME_SEKLI_ADI[secilen.odemeSekli].toLocaleLowerCase("tr-TR")}</div>}
                      {sa.durum === "siparis" && gelen > 0 && (
                        <div className="mt-2">
                          <div className="flex justify-between text-xs text-muted-foreground"><span>Teslim alınan</span><span>{fmtSayi(gelen)} / {fmtSayi(sa.miktar)} {sa.birim}</span></div>
                          <Progress value={(gelen / sa.miktar) * 100} className="mt-1 h-2" />
                        </div>
                      )}
                    </>
                  )}
                  {sa.durum === "red" && <span className="text-muted-foreground">Neden: {sa.redNedeni}</span>}
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {sa.durum === "onay" && rol === "patron" && <Button size="sm" onClick={() => setDetay(sa.id)}><CheckCircle2 />Karşılaştır ve onayla</Button>}
                  {sa.durum === "talep" && finans && <Button size="sm" onClick={() => setDetay(sa.id)}><Plus />Teklif gir</Button>}
                  {sa.durum === "siparis" && rol !== "muhasebe" && <Button size="sm" onClick={() => setTeslim(sa.id)}><PackageCheck />Teslim aldım</Button>}
                  <Button size="sm" variant="outline" onClick={() => setDetay(sa.id)}>{sa.teklifler.length > 1 && finans ? "Teklifleri gör" : "Ayrıntı"}</Button>
                  {sa.durum === "siparis" && finans && secilen && (
                    <Button asChild size="sm" variant="ghost">
                      <a href={`https://wa.me/?text=${encodeURIComponent(siparisMetni(sa))}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Siparişi gönder</a>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <OrnekVeriNotu className="mt-6" />

      {detaySa && <DetayPenceresi sa={detaySa} onKapat={() => setDetay(null)} onTeslim={() => { setDetay(null); setTeslim(detaySa.id); }} />}
      {teslimSa && <TeslimPenceresi key={teslimSa.id} sa={teslimSa} onKapat={() => setTeslim(null)} />}
      {yeni && <YeniTalepPenceresi key={pencereNo} santiyeSabit={rol === "sef" ? sefSantiye : undefined} varsayilanSantiye={santiyeId ?? STOK_SANTIYE_ID} onKapat={() => setYeni(false)} />}
    </>
  );
}

function Ozet({ etiket, deger, vurgu, onClick }: { etiket: string; deger: string; vurgu?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-xl border bg-card p-3 text-left sm:p-4", vurgu && "border-warning/60 bg-warning/5")}>
      <div className="text-xs font-medium text-muted-foreground sm:text-sm">{etiket}</div>
      <div className="mt-1 font-display text-2xl font-bold tabular sm:text-3xl">{deger}</div>
    </button>
  );
}

function Adimlar({ durum }: { durum: SatinAlmaDurumu }) {
  if (durum === "red") return null;
  const tamam = ADIM[durum];
  return (
    <ol className="mt-3 flex items-center gap-1" aria-label="Satın alma adımları">
      {ADIMLAR.map((a, i) => (
        <li key={a} className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={cn("h-1.5 rounded-full", i < tamam ? "bg-primary" : i === tamam ? "bg-primary/35" : "bg-secondary")} />
          <span className={cn("truncate text-[11px] font-semibold", i < tamam ? "text-foreground" : "text-muted-foreground")}>{a}</span>
        </li>
      ))}
    </ol>
  );
}

// ---------------- Ayrıntı: teklif karşılaştırma, onay, sipariş ----------------
function DetayPenceresi({ sa, onKapat, onTeslim }: { sa: SatinAlma; onKapat: () => void; onTeslim: () => void }) {
  const { rol, fiyatlar, setFiyatlar } = useDurum();
  const bugun = useBugun();
  const tum = useDepo(satinAlmaDeposu);
  const finans = rol !== "sef";
  const duzenlenebilir = sa.durum === "talep" || sa.durum === "onay";
  const [redAcik, setRedAcik] = React.useState(false);
  const [redNedeni, setRedNedeni] = React.useState("");
  const [formAcik, setFormAcik] = React.useState(sa.durum === "talep" && finans);
  const one = teklifOne(sa);
  const kart = fiyatlar.find((f) => f.id === sa.fiyatKartiId);
  const secilen = secilenTeklif(sa);
  const odeme = odemeBilgisi(sa);
  const tedarikciler = Array.from(new Set(tum.flatMap((x) => x.teklifler.map((t) => t.tedarikci))));
  const kartFarki = (t: Teklif) => (kart ? ((t.birimFiyat - kart.fiyat) / kart.fiyat) * 100 : null);
  const secilenFark = secilen ? kartFarki(secilen) : null;

  const onayla = (t: Teklif) =>
    satinAlmaGuncelle(sa.id, { secilenTeklifId: t.id, onayTarihi: bugun, beklenenTeslim: gunEkle(bugun, t.teslimGun), durum: "siparis" });

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-2xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>{sa.no} · {sa.malzeme}</DialogTitle>
        <DialogDescription>
          {fmtSayi(sa.miktar)} {sa.birim} · {santiyeBul(sa.santiyeId)?.ad} · İhtiyaç {tarihMetni(sa.ihtiyacTarihi)}
        </DialogDescription>
        <Adimlar durum={sa.durum} />
        <div className="mt-3 rounded-xl bg-muted/60 p-3 text-sm">
          <div><span className="text-muted-foreground">Talep eden:</span> {sa.talepEden} · {tarihMetni(sa.talepTarihi)}</div>
          {sa.not && <div className="mt-1">{sa.not}</div>}
          {sa.durum === "red" && <div className="mt-1 font-semibold text-destructive">Reddedildi: {sa.redNedeni}</div>}
        </div>

        {/* Teklifler */}
        <section className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Teklifler ({sa.teklifler.length})</h3>
            {duzenlenebilir && finans && (
              <Button asChild size="sm" variant="ghost">
                <a href={`https://wa.me/?text=${encodeURIComponent(teklifIsteMetni(sa))}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp’la teklif iste</a>
              </Button>
            )}
          </div>
          {sa.teklifler.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Henüz teklif girilmedi.</p>}
          <ul className="mt-2 space-y-2">
            {sa.teklifler.map((t) => {
              const tutar = teklifTutari(t, sa.miktar);
              const fark = kartFarki(t);
              const secili = t.id === sa.secilenTeklifId;
              return (
                <li key={t.id} className={cn("rounded-xl border p-3", secili && "border-success bg-success/5", !secili && one.enUcuz === t.id && duzenlenebilir && "border-primary")}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold">{t.tedarikci}</span>
                    {secili && <Badge variant="success"><Check />Seçilen</Badge>}
                    {sa.teklifler.length > 1 && one.enUcuz === t.id && <Badge variant="accent">En ucuz</Badge>}
                    {sa.teklifler.length > 1 && one.enHizli === t.id && <Badge variant="outline">En hızlı teslim</Badge>}
                    {sa.teklifler.length > 1 && one.enUzunVade === t.id && t.vadeGun > 0 && <Badge variant="outline">En uzun vade</Badge>}
                    {duzenlenebilir && finans && (
                      <button type="button" onClick={() => satinAlmaGuncelle(sa.id, { teklifler: sa.teklifler.filter((x) => x.id !== t.id) })}
                        className="ml-auto grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted" aria-label={`${t.tedarikci} teklifini sil`}><X className="size-4" /></button>
                    )}
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm sm:grid-cols-4">
                    {finans && <Bilgi etiket="Birim fiyat" deger={`${fmtTL(t.birimFiyat)}/${sa.birim}`} />}
                    {finans && <Bilgi etiket={`Toplam (KDV %${t.kdvOrani} dahil)`} deger={fmtKurus(tutar.dahil)} vurgu />}
                    <Bilgi etiket="Teslim" deger={t.teslimGun ? `${t.teslimGun} gün` : "Aynı gün"} />
                    {finans && <Bilgi etiket="Ödeme" deger={`${t.vadeGun ? `${t.vadeGun} gün vade` : "Peşin"}, ${ODEME_SEKLI_ADI[t.odemeSekli].toLocaleLowerCase("tr-TR")}`} />}
                  </dl>
                  {(t.not || !t.nakliyeDahil) && <p className="mt-1.5 text-xs text-muted-foreground">{!t.nakliyeDahil && "Nakliye hariç. "}{t.not}</p>}
                  {finans && fark !== null && Math.abs(fark) >= 0.5 && (
                    <p className={cn("mt-1.5 text-xs font-semibold", fark > 0 ? "text-destructive" : "text-success")}>
                      Fiyat kartınızdan %{fmtSayi(Math.abs(Math.round(fark * 10) / 10))} {fark > 0 ? "pahalı" : "ucuz"} ({fmtTL(kart!.fiyat)}/{kart!.birim})
                    </p>
                  )}
                  {duzenlenebilir && rol === "patron" && (
                    <Button size="sm" className="mt-2.5" onClick={() => onayla(t)}><CheckCircle2 />Bunu onayla, sipariş ver</Button>
                  )}
                </li>
              );
            })}
          </ul>
          {duzenlenebilir && finans && (formAcik
            ? <TeklifFormu tedarikciler={tedarikciler} onEkle={(t) => { satinAlmaGuncelle(sa.id, { teklifler: [...sa.teklifler, t] }); setFormAcik(false); }} onVazgec={() => setFormAcik(false)} />
            : <Button size="sm" variant="outline" className="mt-2" onClick={() => setFormAcik(true)}><Plus />Teklif ekle</Button>)}
        </section>

        {/* Onay akışı */}
        {duzenlenebilir && (
          <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
            {sa.durum === "talep" && finans && rol !== "patron" && (
              <Button onClick={() => satinAlmaGuncelle(sa.id, { durum: "onay" })} disabled={!sa.teklifler.length}><Send />Patron onayına gönder</Button>
            )}
            {sa.durum === "onay" && rol !== "patron" && <p className="text-sm text-muted-foreground">Teklifler patronun onayında. Patron bir teklifi seçince sipariş verilmiş olur.</p>}
            {rol === "patron" && !redAcik && <Button variant="outline" onClick={() => setRedAcik(true)}><Ban />Talebi reddet</Button>}
            {rol === "patron" && redAcik && (
              <form className="flex w-full flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (redNedeni.trim()) { satinAlmaGuncelle(sa.id, { durum: "red", redNedeni: redNedeni.trim() }); onKapat(); } }}>
                <div className="min-w-48 flex-1 space-y-1.5">
                  <Label htmlFor="red">Red nedeni</Label>
                  <Input id="red" value={redNedeni} onChange={(e) => setRedNedeni(e.target.value)} placeholder="Örn: Depoda var, transfer edilecek" />
                </div>
                <Button type="submit" variant="destructive" disabled={!redNedeni.trim()}>Reddet</Button>
              </form>
            )}
          </div>
        )}

        {/* Sipariş ve teslim */}
        {(sa.durum === "siparis" || sa.durum === "teslim") && secilen && (
          <section className="mt-4 border-t pt-4">
            <h3 className="font-semibold">Sipariş</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              <Bilgi etiket="Tedarikçi" deger={secilen.tedarikci} />
              <Bilgi etiket="Onay" deger={sa.onayTarihi ? tarihMetni(sa.onayTarihi) : "—"} />
              <Bilgi etiket="Beklenen teslim" deger={sa.beklenenTeslim ? tarihMetni(sa.beklenenTeslim) : "—"} />
              {finans && odeme && <Bilgi etiket="Ödeme" deger={`${fmtKurus(odeme.tutarKurus)} · ${kisaTarih(odeme.tarih)}`} vurgu />}
            </dl>
            {finans && <p className="mt-2 text-xs text-muted-foreground">Ödeme, kasadaki yaklaşan ödemelere ve paneldeki kesinleşen ödemelere eklendi.</p>}
            {rol === "patron" && kart && secilenFark !== null && Math.abs(secilenFark) >= 1 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-3 text-sm text-accent-foreground">
                <span>Fiyat kartınızda {kart.ad}: {fmtTL(kart.fiyat)}/{kart.birim}. Gelecek ay tahmini {fmtTL(secilen.birimFiyat)} ile yapılsın mı?</span>
                <Button size="sm" variant="outline" onClick={() => setFiyatlar(fiyatlar.map((f) => (f.id === kart.id ? { ...f, fiyat: secilen.birimFiyat, guncelleme: bugun } : f)))}>Fiyat kartını güncelle</Button>
              </div>
            )}
            <h4 className="mt-4 text-sm font-semibold">Teslimler ({fmtSayi(teslimEdilen(sa))} / {fmtSayi(sa.miktar)} {sa.birim})</h4>
            {sa.teslimler.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Henüz teslim yok.</p>}
            <ul className="mt-1 divide-y text-sm">
              {sa.teslimler.map((t) => (
                <li key={t.id} className="py-2">
                  <div className="flex justify-between gap-2"><span className="font-medium">{tarihMetni(t.tarih)}</span><span className="font-semibold tabular">+{fmtSayi(t.miktar)} {sa.birim}</span></div>
                  <div className="text-xs text-muted-foreground">{t.alan}{t.irsaliyeNo ? ` · İrsaliye ${t.irsaliyeNo}` : ""}{sa.stokId && stokDeposu.al().some((k) => k.id === sa.stokId && kalemSantiyesi(k) === sa.santiyeId) ? " · Stoğa girdi" : ""}</div>
                  {!!t.fotoUrl?.length && (
                    <ul className="mt-1.5 flex gap-2 overflow-x-auto">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {t.fotoUrl.map((u) => <li key={u} className="shrink-0"><img src={u} alt="İrsaliye fotoğrafı" className="size-16 rounded-lg border object-cover" /></li>)}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {sa.durum === "siparis" && rol !== "muhasebe" && <Button onClick={onTeslim}><PackageCheck />Teslim aldım</Button>}
              {sa.durum === "siparis" && finans && (
                <Button asChild variant="outline">
                  <a href={`https://wa.me/?text=${encodeURIComponent(siparisMetni(sa))}`} target="_blank" rel="noopener noreferrer"><Truck />Siparişi tedarikçiye gönder</a>
                </Button>
              )}
              {sa.durum === "siparis" && rol === "patron" && !sa.teslimler.length && (
                <Button variant="ghost" onClick={() => satinAlmaGuncelle(sa.id, { durum: "onay", secilenTeklifId: undefined, onayTarihi: undefined, beklenenTeslim: undefined })}><RotateCcw />Onayı geri al</Button>
              )}
            </div>
          </section>
        )}
        {sa.durum === "red" && rol === "patron" && (
          <Button variant="outline" className="mt-4" onClick={() => satinAlmaGuncelle(sa.id, { durum: sa.teklifler.length ? "onay" : "talep", redNedeni: undefined })}><RotateCcw />Yeniden aç</Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Bilgi({ etiket, deger, vurgu }: { etiket: string; deger: string; vurgu?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{etiket}</dt>
      <dd className={cn("font-semibold", vurgu && "text-primary")}>{deger}</dd>
    </div>
  );
}

function TeklifFormu({ tedarikciler, onEkle, onVazgec }: { tedarikciler: string[]; onEkle: (t: Teklif) => void; onVazgec: () => void }) {
  const [tedarikci, setTedarikci] = React.useState("");
  const [fiyat, setFiyat] = React.useState("");
  const [kdv, setKdv] = React.useState(String(KDV_ORANI));
  const [teslim, setTeslim] = React.useState("2");
  const [vade, setVade] = React.useState("30");
  const [odeme, setOdeme] = React.useState<OdemeSekli>("cek");
  const [nakliye, setNakliye] = React.useState(true);
  const [not, setNot] = React.useState("");
  const tamam = tedarikci.trim() && sayiOku(fiyat) > 0;
  return (
    <form className="mt-3 space-y-3 rounded-xl border-2 border-dashed border-turuncu-cizgi p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!tamam) return;
        onEkle({ id: yeniId("t"), tedarikci: tedarikci.trim(), birimFiyat: sayiOku(fiyat), kdvOrani: sayiOku(kdv), teslimGun: Math.round(sayiOku(teslim)), vadeGun: Math.round(sayiOku(vade)), odemeSekli: odeme, nakliyeDahil: nakliye, ...(not.trim() ? { not: not.trim() } : {}) });
      }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="t-ted">Tedarikçi</Label>
          <Input id="t-ted" list="t-tedarikciler" value={tedarikci} onChange={(e) => setTedarikci(e.target.value)} placeholder="Firma adı" />
          <datalist id="t-tedarikciler">{tedarikciler.map((x) => <option key={x} value={x} />)}</datalist>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
          <div className="space-y-1.5"><Label htmlFor="t-fiyat">Birim fiyat (TL, KDV hariç)</Label><Input id="t-fiyat" inputMode="decimal" value={fiyat} onChange={(e) => setFiyat(e.target.value)} placeholder="0" /></div>
          <div className="space-y-1.5">
            <Label htmlFor="t-kdv">KDV</Label>
            <NativeSelect id="t-kdv" value={kdv} onChange={(e) => setKdv(e.target.value)} className="pr-8"><option value="20">%20</option><option value="10">%10</option><option value="1">%1</option></NativeSelect>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1.5"><Label htmlFor="t-teslim">Teslim (gün)</Label><Input id="t-teslim" inputMode="numeric" value={teslim} onChange={(e) => setTeslim(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="t-vade">Vade (gün)</Label><Input id="t-vade" inputMode="numeric" value={vade} onChange={(e) => setVade(e.target.value)} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="t-odeme">Ödeme</Label>
          <NativeSelect id="t-odeme" value={odeme} onChange={(e) => setOdeme(e.target.value as OdemeSekli)} className="pr-8">
            {(Object.keys(ODEME_SEKLI_ADI) as OdemeSekli[]).map((o) => <option key={o} value={o}>{ODEME_SEKLI_ADI[o]}</option>)}
          </NativeSelect>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Input aria-label="Not" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Not (isteğe bağlı), örn: pompa dahil" />
        <label className="flex h-12 items-center justify-between gap-3 rounded-lg border bg-card px-3 text-sm font-semibold">Nakliye dahil<Switch checked={nakliye} onCheckedChange={setNakliye} /></label>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={!tamam}><Plus />Teklifi ekle</Button>
        <Button type="button" variant="ghost" onClick={onVazgec}>Vazgeç</Button>
      </div>
    </form>
  );
}

// ---------------- Teslim ----------------
function TeslimPenceresi({ sa, onKapat }: { sa: SatinAlma; onKapat: () => void }) {
  const { rol } = useDurum();
  const bugun = useBugun();
  const stok = useDepo(stokDeposu);
  const kalan = Math.max(0, sa.miktar - teslimEdilen(sa));
  const [miktar, setMiktar] = React.useState(fmtSayi(kalan));
  const [irsaliye, setIrsaliye] = React.useState("");
  const [foto, setFoto] = React.useState<string[]>([]);
  const [yukleniyor, setYukleniyor] = React.useState(false);
  const fotoRef = React.useRef<HTMLInputElement>(null);
  const m = sayiOku(miktar);
  const stokKalemi = stok.find((s) => s.id === sa.stokId && kalemSantiyesi(s) === sa.santiyeId);
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Teslim aldım</DialogTitle>
        <DialogDescription>{sa.no} · {sa.malzeme} · {secilenTeklif(sa)?.tedarikci}</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (m <= 0) return;
          teslimAl(sa, { tarih: bugun, miktar: m, ...(irsaliye.trim() ? { irsaliyeNo: irsaliye.trim() } : {}), fotoUrl: foto, alan: rolKullanici(rol) });
          onKapat();
        }}>
          <div className="space-y-2">
            <Label htmlFor="ts-miktar">Gelen miktar ({sa.birim})</Label>
            <Input id="ts-miktar" inputMode="decimal" value={miktar} onChange={(e) => setMiktar(e.target.value)} className="tabular" />
            <p className="text-xs text-muted-foreground">Siparişten kalan {fmtSayi(kalan)} {sa.birim}. Eksik geldiyse geleni yazın; kalanı açık kalır.</p>
            {m > kalan && kalan > 0 && <p className="text-sm font-semibold text-warning">Siparişten {fmtSayi(m - kalan)} {sa.birim} fazla. İrsaliyeyi kontrol edin.</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="ts-irs">İrsaliye no (varsa)</Label>
            <Input id="ts-irs" value={irsaliye} onChange={(e) => setIrsaliye(e.target.value)} placeholder="Örn: A-55120" />
          </div>
          <input ref={fotoRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={async (e) => {
            const l = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!l.length) return;
            setYukleniyor(true);
            const url = await damgaliFotolar(l, santiyeBul(sa.santiyeId)?.ad ?? "");
            setFoto((f) => [...f, ...url]);
            setYukleniyor(false);
          }} />
          <button type="button" onClick={() => fotoRef.current?.click()} className="flex h-16 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-card text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
            {yukleniyor ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}{yukleniyor ? "Hazırlanıyor…" : "İrsaliye ve malzeme fotoğrafı"}
          </button>
          {foto.length > 0 && (
            <ul className="flex gap-2 overflow-x-auto">
              {foto.map((u) => (
                <li key={u} className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="Teslim fotoğrafı" className="size-16 rounded-lg border object-cover" />
                  <button type="button" onClick={() => setFoto(foto.filter((x) => x !== u))} className="absolute top-1 right-1 grid size-6 place-items-center rounded-md bg-black/60 text-white" aria-label="Fotoğrafı sil"><Trash2 className="size-3" /></button>
                </li>
              ))}
            </ul>
          )}
          {stokKalemi && m > 0 && (
            <p className="rounded-xl bg-success/10 p-3 text-sm text-success">
              Depoya girecek: {stokKalemi.ad} {fmtSayi(stokKalemi.miktar)} → {fmtSayi(Number((stokKalemi.miktar + m).toFixed(2)))} {stokKalemi.birim}
            </p>
          )}
          <Button type="submit" size="xl" className="w-full" disabled={m <= 0}><PackageCheck />Teslimi kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Yeni talep ----------------
function YeniTalepPenceresi({ santiyeSabit, varsayilanSantiye, onKapat }: { santiyeSabit?: string; varsayilanSantiye: string; onKapat: () => void }) {
  const { rol, fiyatlar } = useDurum();
  const bugun = useBugun();
  const stok = useDepo(stokDeposu);
  const [santiyeId, setSantiyeId] = React.useState(santiyeSabit ?? varsayilanSantiye);
  const [malzeme, setMalzeme] = React.useState("");
  const [miktar, setMiktar] = React.useState("");
  const [birim, setBirim] = React.useState("adet");
  // Pencere yalnızca açıkken çizilir: gerçek bugünden başlar
  const [ihtiyac, setIhtiyac] = React.useState(() => gunEkle(bugunISO(), 3));
  const [acil, setAcil] = React.useState(false);
  const [not, setNot] = React.useState("");
  const malzemeler = fiyatlar.filter((f) => f.kategori === "malzeme");
  const ad = malzeme.trim().toLocaleLowerCase("tr-TR");
  const stokEsi = stok.find((s) => kalemSantiyesi(s) === santiyeId && s.ad.toLocaleLowerCase("tr-TR") === ad);
  const kartEsi = malzemeler.find((f) => f.ad.toLocaleLowerCase("tr-TR") === ad);
  const tamam = malzeme.trim() && sayiOku(miktar) > 0;

  const malzemeSec = (v: string) => {
    setMalzeme(v);
    const k = v.trim().toLocaleLowerCase("tr-TR");
    const es = stok.find((s) => s.ad.toLocaleLowerCase("tr-TR") === k) ?? malzemeler.find((f) => f.ad.toLocaleLowerCase("tr-TR") === k);
    if (es) setBirim(es.birim);
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Yeni satın alma talebi</DialogTitle>
        <DialogDescription>Ne lazım, ne kadar, ne zaman? Teklifleri muhasebe toplar, patron onaylar.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (!tamam) return;
          yeniTalepOlustur({
            santiyeId, malzeme: malzeme.trim(), miktar: sayiOku(miktar), birim: birim.trim() || "adet", ihtiyacTarihi: ihtiyac, acil, rol,
            ...(stokEsi ? { stokId: stokEsi.id } : {}), ...(kartEsi ? { fiyatKartiId: kartEsi.id } : {}), ...(not.trim() ? { not: not.trim() } : {}),
          });
          onKapat();
        }}>
          {!santiyeSabit && (
            <div className="space-y-2">
              <Label htmlFor="y-santiye">Şantiye</Label>
              <NativeSelect id="y-santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
                {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
              </NativeSelect>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="y-malzeme">Malzeme</Label>
            <Input id="y-malzeme" list="y-malzemeler" value={malzeme} onChange={(e) => malzemeSec(e.target.value)} placeholder="Örn: Ø12 nervürlü demir" required />
            <datalist id="y-malzemeler">
              {stok.filter((s) => kalemSantiyesi(s) === santiyeId).map((s) => <option key={s.id} value={s.ad} />)}
              {malzemeler.filter((f) => !stok.some((s) => s.ad === f.ad)).map((f) => <option key={f.id} value={f.ad} />)}
            </datalist>
            {stokEsi && <p className="text-xs text-muted-foreground">Depoda {fmtSayi(stokEsi.miktar)} {stokEsi.birim} var. Teslim alınca stoğa eklenir.</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="y-miktar">Miktar</Label><Input id="y-miktar" inputMode="decimal" value={miktar} onChange={(e) => setMiktar(e.target.value)} placeholder="0" required /></div>
            <div className="space-y-2"><Label htmlFor="y-birim">Birim</Label><Input id="y-birim" value={birim} onChange={(e) => setBirim(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="y-ihtiyac">Ne zaman lazım?</Label>
              <Input id="y-ihtiyac" type="date" min={bugun} value={ihtiyac} onChange={(e) => setIhtiyac(e.target.value)} required />
            </div>
            <label className="flex h-12 items-center justify-between gap-2 rounded-xl border bg-card px-3 text-sm font-semibold">Acil<Switch checked={acil} onCheckedChange={setAcil} /></label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="y-not">Not (isteğe bağlı)</Label>
            <Textarea id="y-not" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Örn: 6. kat döşeme için, pompa gerekli" className="min-h-16" />
          </div>
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}><Send />Talebi gönder</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
