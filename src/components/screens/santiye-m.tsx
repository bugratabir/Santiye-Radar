"use client";
/**
 * Şantiye-M (Bakanlığın elektronik şantiye defteri) ile uyum ekran parçaları:
 * durum rozeti, son 7 gün şeridi, "Şantiye-M’e geçir" penceresi ve aylık defter (PDF).
 * Kurallar ve gerekçe: src/lib/santiye-m.ts
 */
import * as React from "react";
import { Check, ClipboardCopy, Download, ExternalLink, FileText, ShieldCheck, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useBugun, useDurum } from "@/lib/uygulama";
import { HAVA_ADLARI, sirketBilgisi, kullaniciBul, santiyeBul, tarihMetni, type GunlukRapor } from "@/lib/ornek-veri";
import {
  SANTIYE_M_EN_COK_FOTO, eksikGunSayisi, santiyeMDurumu, santiyeMMetni, santiyemAdresi, santiyemYolu, uyumSeridi, type SeritGunu,
} from "@/lib/santiye-m";
import { cn } from "@/lib/utils";

export type AktarFoto = { blob: Blob; ad: string };

export function SantiyeMRozeti({ rapor, className }: { rapor: GunlukRapor; className?: string }) {
  const bugun = useBugun();
  const d = santiyeMDurumu(rapor, bugun);
  if (d.tur === "girildi") return <Badge variant="success" className={className}><Check />Şantiye-M’e girildi</Badge>;
  if (d.tur === "suresi-doldu") return <Badge variant="danger" className={className}>Şantiye-M süresi doldu</Badge>;
  if (d.tur === "ileri-tarih") return <Badge variant="secondary" className={className}>İleri tarihli</Badge>;
  return <Badge variant="warning" className={className}>Şantiye-M’e girilmedi · {d.kalanGun === 0 ? "bugün son gün" : `${d.kalanGun} gün kaldı`}</Badge>;
}

const GUN_RENK: Record<SeritGunu["durum"], string> = {
  girildi: "bg-success/12 text-success border-success/30",
  bekliyor: "bg-warning/15 text-warning border-warning/40",
  "rapor-yok": "bg-destructive/10 text-destructive border-destructive/30",
  calisilmadi: "bg-muted text-muted-foreground border-transparent",
  bugun: "bg-card text-muted-foreground border-dashed border-border",
};
const GUN_ACIKLAMA: Record<SeritGunu["durum"], string> = {
  girildi: "Şantiye-M’e girildi",
  bekliyor: "Rapor var, Şantiye-M’e girilmedi",
  "rapor-yok": "Rapor yok",
  calisilmadi: "Çalışılmadı",
  bugun: "Bugün, rapor bekleniyor",
};

/** Son 7 gün. Raporlu güne basınca aktarma penceresi açılır, raporsuz güne basınca "çalışılmadı" işaretlenir. */
export function SantiyeMSeridi({ santiyeId, onRaporSec, kucuk }: { santiyeId: string; onRaporSec?: (r: GunlukRapor) => void; kucuk?: boolean }) {
  const { raporlar, calisilmayan, calisilmayanDegistir, rol } = useDurum();
  const bugun = useBugun();
  const serit = uyumSeridi(santiyeId, raporlar, calisilmayan[santiyeId] ?? [], bugun);
  const degistirebilir = rol !== "muhasebe";
  return (
    <ol className={cn("grid grid-cols-7", kucuk ? "gap-1" : "gap-1.5")} aria-label="Son 7 günün Şantiye-M durumu">
      {serit.map((g) => {
        const [y, m, d] = g.tarih.split("-").map(Number);
        const tarih = new Date(y, m - 1, d);
        const etiket = `${tarih.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" })}: ${GUN_ACIKLAMA[g.durum]}`;
        const icerik = (
          <>
            {!kucuk && <span className="text-[10px] font-medium uppercase opacity-80">{tarih.toLocaleDateString("tr-TR", { weekday: "short" })}</span>}
            <span className={cn("font-semibold tabular", kucuk ? "text-[11px]" : "text-sm")}>{d}</span>
          </>
        );
        const sinif = cn("flex flex-col items-center justify-center rounded-lg border", kucuk ? "h-7" : "h-12", GUN_RENK[g.durum]);
        const tiklanir = !kucuk && (g.rapor ? !!onRaporSec : degistirebilir && g.durum !== "bugun");
        return (
          <li key={g.tarih}>
            {tiklanir ? (
              <button
                type="button"
                title={g.rapor ? etiket : `${etiket}. Basınca "çalışılmadı" olarak işaretlenir.`}
                aria-label={etiket}
                className={cn(sinif, "w-full hover:ring-2 hover:ring-primary/40")}
                onClick={() => (g.rapor ? onRaporSec?.(g.rapor) : calisilmayanDegistir(santiyeId, g.tarih))}
              >
                {icerik}
              </button>
            ) : (
              <div title={etiket} aria-label={etiket} className={sinif}>{icerik}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function SeritAciklamasi() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {(["girildi", "bekliyor", "rapor-yok", "calisilmadi"] as const).map((d) => (
        <li key={d} className="inline-flex items-center gap-1.5"><span className={cn("size-3 rounded-sm border", GUN_RENK[d])} />{GUN_ACIKLAMA[d]}</li>
      ))}
    </ul>
  );
}

export function useEksikGun(santiyeId: string) {
  const { raporlar, calisilmayan } = useDurum();
  const bugun = useBugun();
  return eksikGunSayisi(uyumSeridi(santiyeId, raporlar, calisilmayan[santiyeId] ?? [], bugun));
}

async function panoyaKopyala(metin: string, yedek: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(metin);
    return true;
  } catch {
    // Bazı tarayıcılar ve gömülü önizlemeler panoya yazmayı engeller: metni seçili bırak, şef elle kopyalasın
    yedek?.focus();
    yedek?.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

async function fotolariKaydet(fotolar: AktarFoto[]): Promise<"paylasildi" | "indirildi" | "olmadi"> {
  try {
    const dosyalar = fotolar.map((f) => new File([f.blob], f.ad, { type: "image/jpeg" }));
    // Telefonda paylaşım menüsü açılır: "Görüntüyü kaydet" / "Fotoğraflara kaydet" ile galeriye iner
    if (navigator.canShare?.({ files: dosyalar })) {
      await navigator.share({ files: dosyalar });
      return "paylasildi";
    }
    for (const d of dosyalar) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(d);
      a.download = d.name;
      a.click();
    }
    return "indirildi";
  } catch {
    return "olmadi";
  }
}

/** Raporu Şantiye-M’e girmeyi 20 saniyeye indiren pencere. Gönderim şefin elinde kalır. */
export function SantiyeMAktarPenceresi({ rapor, fotolar, acik, onKapat }: { rapor: GunlukRapor | null; fotolar?: AktarFoto[]; acik: boolean; onKapat: () => void }) {
  const { raporGuncelle, raporlar } = useDurum();
  const bugun = useBugun();
  const [kopyalandi, setKopyalandi] = React.useState<boolean | null>(null);
  const [fotoSonuc, setFotoSonuc] = React.useState<string | null>(null);
  const [adres, setAdres] = React.useState(santiyemAdresi(""));
  const metinRef = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => setAdres(santiyemAdresi(navigator.userAgent)), []);
  React.useEffect(() => { if (acik) { setKopyalandi(null); setFotoSonuc(null); } }, [acik]);

  // Pencere açıkken "girdim" işaretlenince güncel hali göster
  const r = rapor ? raporlar.find((x) => x.id === rapor.id) ?? rapor : null;
  if (!r) return null;
  const s = santiyeBul(r.santiyeId);
  const metin = santiyeMMetni(r);
  const durum = santiyeMDurumu(r, bugun);
  const aktarilacak = (fotolar ?? []).slice(0, SANTIYE_M_EN_COK_FOTO);

  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Şantiye-M’e geçir</DialogTitle>
        <DialogDescription>{s?.ad} · {tarihMetni(r.tarih)}</DialogDescription>

        {durum.tur === "suresi-doldu" && (
          <p className="mt-3 flex gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />Şantiye-M 7 günden eski kayıt kabul etmiyor. Bu gün ŞantiyeRadar arşivinde kanıt olarak duruyor.
          </p>
        )}

        <ol className="mt-4 space-y-4">
          <li>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">1. Açıklamayı kopyalayın</span>
              <Button size="sm" variant={kopyalandi ? "outline" : "default"} onClick={async () => setKopyalandi(await panoyaKopyala(metin, metinRef.current))}>
                {kopyalandi ? <Check /> : <ClipboardCopy />}{kopyalandi ? "Kopyalandı" : "Kopyala"}
              </Button>
            </div>
            <textarea ref={metinRef} readOnly value={metin} rows={5} className="w-full resize-none rounded-lg border bg-muted/50 p-2.5 text-sm" aria-label="Şantiye-M açıklama metni" />
            {kopyalandi === false && <p className="mt-1 text-xs text-muted-foreground">Bu ekranda otomatik kopyalanamadı. Metin seçili, uzun basıp “Kopyala” deyin.</p>}
            <p className="mt-1 text-xs text-muted-foreground">Hava ({HAVA_ADLARI[r.hava]}{r.sicaklik !== undefined ? `, ${r.sicaklik} °C` : ""}) ve sıcaklığı Şantiye-M Meteoroloji’den kendisi doldurur; farklıysa düzeltin.</p>
          </li>

          <li>
            <div className="text-sm font-semibold">2. Fotoğraflar (Şantiye-M 1-5 fotoğraf ister)</div>
            {aktarilacak.length > 0 ? (
              <>
                <Button size="lg" variant="outline" className="mt-1.5 w-full" onClick={async () => {
                  const sonuc = await fotolariKaydet(aktarilacak);
                  setFotoSonuc(sonuc === "olmadi" ? "Bu ekranda kaydedilemedi. Şantiye-M’de fotoğrafı kamerayla çekin." : sonuc === "indirildi" ? "Fotoğraflar indirildi." : "Paylaşım menüsünden galeriye kaydedin.");
                }}>
                  <Download />{aktarilacak.length} fotoğrafı telefona kaydet
                </Button>
                {fotoSonuc && <p className="mt-1 text-xs text-muted-foreground">{fotoSonuc}</p>}
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">Bu raporun fotoğrafları bu telefonda değil. Şantiye-M’de kamerayla çekin.</p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">Şantiye-M fotoğraf yüklerken telefonun konumunu alır. Şantiyedeyken gönderin.</p>
          </li>

          <li>
            <div className="text-sm font-semibold">3. Şantiyem’i açıp yapıştırın</div>
            <p className="mt-1 text-sm text-muted-foreground">{santiyemYolu(s)}</p>
            <Button asChild size="lg" variant="outline" className="mt-1.5 w-full">
              <a href={adres} target="_blank" rel="noopener noreferrer"><ExternalLink />Şantiyem’i aç</a>
            </Button>
          </li>
        </ol>

        <div className="mt-5 border-t pt-4">
          {r.santiyeM?.girildi ? (
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-success"><ShieldCheck className="size-5" />Şantiye-M’e girildi{r.santiyeM.zaman ? ` (${r.santiyeM.zaman})` : ""}</span>
              <Button variant="ghost" size="sm" onClick={() => raporGuncelle(r.id, { santiyeM: { girildi: false } })}>Geri al</Button>
            </div>
          ) : (
            <Button size="xl" className="w-full" disabled={durum.tur === "suresi-doldu"} onClick={() => {
              raporGuncelle(r.id, { santiyeM: { girildi: true, zaman: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) } });
              onKapat();
            }}>
              <Check />Şantiye-M’e girdim
            </Button>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Bakanlığın açık bir bağlantısı (API) olmadığı için rapor otomatik gönderilmez. Kaydı şef kendi e-Devlet girişiyle yapar.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Aylık şantiye defteri: şirketin kendi arşivi ve uyuşmazlıkta kanıt için. Bakanlık defterinin yerine geçmez. */
export function AylikDefterPenceresi({ santiyeId, acik, onKapat }: { santiyeId: string; acik: boolean; onKapat: () => void }) {
  const { raporlar } = useDurum();
  const bugun = useBugun();
  const ay = bugun.slice(0, 7);
  const s = santiyeBul(santiyeId);
  const liste = raporlar.filter((r) => r.santiyeId === santiyeId && r.tarih.startsWith(ay)).sort((a, b) => a.tarih.localeCompare(b.tarih));
  const [y, m] = ay.split("-").map(Number);
  const ayAdi = new Date(y, m - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" });
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-3xl">
        <DialogTitle>Aylık şantiye defteri</DialogTitle>
        <DialogDescription>Şirket arşivi ve kanıt içindir; Bakanlığın Şantiye-M defterinin yerine geçmez.</DialogDescription>
        <div data-yazdir className="mt-4 rounded-xl border bg-white p-5 text-[13px] text-neutral-900">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
            <div>
              <div className="text-base font-bold">{sirketBilgisi().ad}</div>
              <div>{s?.ad} · {s?.konum}</div>
              <div>Yapı ruhsatı: {s?.ruhsatNo ?? "—"} · Şantiye şefi: {kullaniciBul(s?.sefId)?.ad}</div>
            </div>
            <div className="text-right font-semibold capitalize">{ayAdi}</div>
          </div>
          {liste.length === 0 && <p className="py-4 text-neutral-500">Bu ay rapor yok.</p>}
          <ul className="divide-y">
            {liste.map((r) => (
              <li key={r.id} className="py-2.5">
                <div className="flex flex-wrap justify-between gap-x-3 font-semibold">
                  <span>{tarihMetni(r.tarih)} · {r.saat}</span>
                  <span>{HAVA_ADLARI[r.hava]}{r.sicaklik !== undefined ? `, ${r.sicaklik} °C` : ""} · {r.isci} kişi · {r.fotoSayisi} fotoğraf</span>
                </div>
                <p className="mt-1 whitespace-pre-line">{santiyeMMetni(r)}</p>
                <div className="mt-1 text-[11px] text-neutral-500">
                  {r.santiyeM?.girildi ? `Şantiye-M’e girildi${r.santiyeM.zaman ? ` (${r.santiyeM.zaman})` : ""}` : "Şantiye-M’e girilmedi"}
                  {r.konum ? ` · Konum: ${r.konum.lat.toFixed(5)}, ${r.konum.lon.toFixed(5)}` : ""}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid grid-cols-2 gap-6 pt-6 text-center text-[12px]">
            <div className="border-t pt-1">Şantiye şefi</div>
            <div className="border-t pt-1">Yapı müteahhidi</div>
          </div>
        </div>
        <Button size="lg" className="mt-4 w-full" onClick={() => { try { window.print(); } catch { /* önizlemede kapalı */ } }}><FileText />Yazdır / PDF kaydet</Button>
      </DialogContent>
    </Dialog>
  );
}
