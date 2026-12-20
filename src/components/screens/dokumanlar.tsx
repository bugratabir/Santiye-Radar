"use client";
/**
 * Doküman arşivi: pafta ve projeler (revizyon takibiyle), ruhsat, sözleşme, yapı denetim yazışmaları,
 * sigorta / teminat / muayene gibi süreli belgeler, İSG belgeleri ve faturalar.
 * Rakiplerde (Procore, Fieldwire, PlanRadar) temel özellik: sahada herkes paftanın son revizyonunu görür,
 * süresi dolan belge ve cevap bekleyen yazı kaçmaz. Şef sözleşme ve faturaları görmez.
 */
import * as React from "react";
import {
  AlertTriangle, Camera, Check, CheckCircle2, ChevronRight, Clock, ExternalLink, FileImage, FileSpreadsheet, FileText, FolderOpen, Layers,
  ListChecks, Loader2, MessageCircle, RefreshCw, Ruler, Search, Share2, Trash2, Upload, X,
} from "lucide-react";
import { TUM_TARIHLER, TarihFiltresi, tarihUygun, type TarihAraligi } from "@/components/tarih-filtresi";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { sayiOku, useDepo } from "@/lib/depo";
import {
  CIZIM_UZANTILARI, GORSEL_UZANTILARI, KATEGORI_ADI, SEF_KATEGORILERI, boyutYaz, cevapDurumu, dokumanDeposu, dokumanDosyasi, dokumanEkle, dosyaTuru,
  eskiRevizyon, metrajaGonder, sureDurumu, takipListesi, type Dokuman, type DokumanKategori,
} from "@/lib/dokuman";
import { fotoSikistir } from "@/lib/foto-sikistir";
import { DEMO_SEF_ID, santiyeListesi, bugunISO, gunEkle, kullaniciBul, santiyeBul, type Gorev } from "@/lib/ornek-veri";
import { rolKullanici } from "@/lib/satin-alma";
import { EKRAN_YETKI, useBugun, useDurum, useNav } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";

const KATEGORILER = Object.keys(KATEGORI_ADI) as DokumanKategori[];
const ENCOK_MB = 50;
const KABUL = ".pdf,.dwg,.dxf,.jpg,.jpeg,.png,.webp,.heic,.xlsx,.xls,.docx,.doc,.zip";

const yeniId = (on: string) => on + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const kisaTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
};
const adDosyadan = (ad: string) => ad.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
const trKucuk = (s: string) => s.toLocaleLowerCase("tr-TR");

function sureMetni(gun: number) {
  if (gun < 0) return `Süresi ${-gun} gün önce doldu`;
  if (gun === 0) return "Süresi bugün doluyor";
  return `Süresi ${gun} gün sonra doluyor`;
}
function cevapMetni(gun: number) {
  if (gun < 0) return `Cevap süresi ${-gun} gün geçti`;
  if (gun === 0) return "Cevap için son gün bugün";
  return `Cevap için ${gun} gün kaldı`;
}

/** Listede sıralama: paftalar grup grup (güncel üstte), süreli belgeler bitişe göre, yazışmalarda bekleyen önce */
function sirala(l: Dokuman[], k: DokumanKategori) {
  const c = [...l];
  if (k === "proje") return c.sort((a, b) => a.ad.localeCompare(b.ad, "tr") || (a.grup ?? "").localeCompare(b.grup ?? "") || (b.revizyon ?? 0) - (a.revizyon ?? 0));
  if (k === "sureli") return c.sort((a, b) => Number(!!a.yenilendi) - Number(!!b.yenilendi) || (a.bitis ?? "").localeCompare(b.bitis ?? ""));
  if (k === "yazisma") {
    const bekliyor = (d: Dokuman) => d.yon === "gelen" && !!d.cevapSonTarih && !d.cevaplandi;
    return c.sort((a, b) => Number(bekliyor(b)) - Number(bekliyor(a)) || b.tarih.localeCompare(a.tarih));
  }
  return c.sort((a, b) => b.tarih.localeCompare(a.tarih));
}

export type YuklemeAyari = {
  baslik?: string;
  kategori?: DokumanKategori;
  santiyeId?: string;
  ad?: string;
  grup?: string;
  yon?: "gelen" | "giden";
  /** Bu yükleme bir gelen yazıya cevapsa o yazının id'si */
  cevapVerilen?: string;
  /** Süreli belgenin yenisiyse eski belgenin id'si */
  yerine?: string;
};

export function DokumanlarEkrani() {
  const { rol } = useDurum();
  const bugun = useBugun();
  const tum = useDepo(dokumanDeposu);
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const [kategori, setKategori] = React.useState<DokumanKategori | "hepsi">("hepsi");
  const [santiye, setSantiye] = React.useState("hepsi");
  const [ara, setAra] = React.useState("");
  const [eskiler, setEskiler] = React.useState(false);
  const [detay, setDetay] = React.useState<string | null>(null);
  const [yukleme, setYukleme] = React.useState<YuklemeAyari | null>(null);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [bildirim, setBildirim] = React.useState<string | null>(null);

  const [tarihF, setTarihF] = React.useState<TarihAraligi>(TUM_TARIHLER);
  const izinli = rol === "sef" ? SEF_KATEGORILERI : KATEGORILER;
  const santiyeId = rol === "sef" ? sefSantiye : santiye === "hepsi" ? undefined : santiye;
  const kapsam = tum.filter((d) => (!santiyeId || d.santiyeId === santiyeId) && izinli.includes(d.kategori));
  const takip = takipListesi(kapsam, bugun);
  const q = trKucuk(ara.trim());
  const eskiSayisi = kapsam.filter((d) => eskiRevizyon(d, tum)).length;
  const liste = kapsam.filter((d) =>
    (kategori === "hepsi" || d.kategori === kategori) &&
    tarihUygun(d.tarih, tarihF, bugun) &&
    (eskiler || !!q || !eskiRevizyon(d, tum)) &&
    (!q || [d.ad, d.dosyaAdi, d.sayi, d.not, d.yukleyen, santiyeBul(d.santiyeId)?.ad].some((x) => x && trKucuk(x).includes(q))),
  );
  const gruplar = izinli.map((k) => ({ k, l: sirala(liste.filter((d) => d.kategori === k), k) })).filter((g) => g.l.length);
  const say = (k: DokumanKategori) => kapsam.filter((d) => d.kategori === k && !eskiRevizyon(d, tum)).length;
  const doldu = takip.filter((t) => t.tur === "sure" && t.gun < 0).length;
  const yaklasan = takip.filter((t) => t.tur === "sure" && t.gun >= 0).length;
  const cevapBekleyen = takip.filter((t) => t.tur === "cevap");
  const detayDok = tum.find((d) => d.id === detay);

  const yukle = (a: YuklemeAyari) => {
    setPencereNo((n) => n + 1);
    setYukleme(a);
  };
  const kategoriSec = (k: DokumanKategori | "hepsi") => {
    setKategori(k);
    setAra("");
  };

  return (
    <>
      <EkranBasligi
        baslik="Doküman arşivi"
        aciklama="Paftalar, ruhsat, sözleşmeler, yapı denetim yazışmaları ve süreli belgeler tek yerde"
        sag={<Button size="lg" onClick={() => yukle({ ...(kategori !== "hepsi" ? { kategori } : {}), ...(santiyeId ? { santiyeId } : {}) })}><Upload />Belge yükle</Button>}
      />

      {bildirim && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 p-3 text-sm" role="status">
          <CheckCircle2 className="size-5 shrink-0 text-success" />
          <span className="flex-1">{bildirim}</span>
          <button className="text-muted-foreground" aria-label="Kapat" onClick={() => setBildirim(null)}><X className="size-4" /></button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Ozet etiket="Süresi dolan belge" deger={doldu} ton={doldu ? "risk" : undefined} onClick={() => kategoriSec("sureli")} />
        <Ozet etiket="30 gün içinde dolacak" deger={yaklasan} ton={yaklasan ? "dikkat" : undefined} onClick={() => kategoriSec("sureli")} />
        <Ozet etiket="Cevap bekleyen yazı" deger={cevapBekleyen.length} ton={cevapBekleyen.some((t) => t.gun < 0) ? "risk" : cevapBekleyen.length ? "dikkat" : undefined} onClick={() => kategoriSec("yazisma")} />
        <Ozet etiket="Güncel pafta ve proje" deger={say("proje")} onClick={() => kategoriSec("proje")} />
      </div>

      {takip.length > 0 && (
        <Card className="mt-4 border-warning/40">
          <CardContent>
            <h2 className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-5 text-warning" />Takip edilmesi gerekenler</h2>
            <ul className="mt-2 divide-y">
              {takip.map((t) => (
                <li key={t.d.id + t.tur}>
                  <button type="button" onClick={() => setDetay(t.d.id)} className="flex w-full items-start gap-3 py-2.5 text-left">
                    {t.tur === "sure" ? <Clock className={cn("mt-0.5 size-5 shrink-0", t.gun < 0 ? "text-destructive" : "text-warning")} /> : <MessageCircle className={cn("mt-0.5 size-5 shrink-0", t.gun < 0 ? "text-destructive" : "text-warning")} />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm leading-snug font-semibold">{t.d.ad}</span>
                      <span className={cn("block text-sm font-semibold", t.gun < 0 ? "text-destructive" : "text-warning")}>{t.tur === "sure" ? sureMetni(t.gun) : cevapMetni(t.gun)}</span>
                      <span className="block truncate text-xs text-muted-foreground">{!santiyeId && `${santiyeBul(t.d.santiyeId)?.ad} · `}{t.d.sayi ?? `Bitiş ${kisaTarih(t.d.bitis ?? t.d.tarih)}`}</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 self-center text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="-mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Kategori">
        {(["hepsi", ...izinli] as const).map((k) => {
          const n = k === "hepsi" ? kapsam.filter((d) => !eskiRevizyon(d, tum)).length : say(k);
          return (
            <button key={k} type="button" role="tab" aria-selected={kategori === k} onClick={() => kategoriSec(k)}
              className={cn("h-9 shrink-0 rounded-full border px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground", kategori === k && "border-primary bg-primary text-primary-foreground")}>
              {k === "hepsi" ? "Tümü" : KATEGORI_ADI[k]} <span className="tabular opacity-75">{n}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Belge adı, sayı, dosya adı…" aria-label="Belgelerde ara" className="pl-9" />
        </div>
        <TarihFiltresi deger={tarihF} onDegis={setTarihF} etiket="Yükleme tarihi" />
        {rol !== "sef" && (
          <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler</option>
            {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        )}
        {eskiSayisi > 0 && (kategori === "hepsi" || kategori === "proje") && (
          <label className="flex h-11 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-semibold">
            <Switch checked={eskiler} onCheckedChange={setEskiler} />Eski revizyonlar ({eskiSayisi})
          </label>
        )}
      </div>

      <div className="mt-4 space-y-4">
        {gruplar.length === 0 && (
          <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
            <FolderOpen className="mx-auto size-8" />
            <p className="mt-2">{q ? "Aramaya uyan belge yok." : "Bu bölümde belge yok."}</p>
          </div>
        )}
        {gruplar.map(({ k, l }) => (
          <section key={k} aria-label={KATEGORI_ADI[k]}>
            {kategori === "hepsi" && <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">{KATEGORI_ADI[k]}</h2>}
            <Card className="py-0">
              <ul className="divide-y">
                {l.map((d) => <li key={d.id}><DokumanSatiri d={d} tum={tum} bugun={bugun} santiyeGoster={!santiyeId} onAc={() => setDetay(d.id)} /></li>)}
              </ul>
            </Card>
          </section>
        ))}
      </div>
      {rol === "sef" && <p className="mt-4 text-xs text-muted-foreground">Sözleşmeler ve faturalar yalnızca patron ve muhasebede görünür.</p>}
      <OrnekVeriNotu className="mt-2" />

      {detayDok && (
        <DetayPenceresi
          key={detayDok.id}
          d={detayDok}
          onKapat={() => setDetay(null)}
          onSec={setDetay}
          onYukle={(a) => { setDetay(null); yukle(a); }}
        />
      )}
      {yukleme && (
        <YuklePenceresi
          key={pencereNo}
          ayar={yukleme}
          izinli={izinli}
          santiyeSabit={rol === "sef" ? sefSantiye : undefined}
          varsayilanSantiye={santiyeId ?? "s1"}
          onKapat={() => setYukleme(null)}
          onEklendi={(d) => {
            setYukleme(null);
            setKategori(d.kategori);
            setAra("");
            setBildirim(`“${d.ad}” arşive eklendi.${d.kategori === "proje" && (d.revizyon ?? 0) > 0 ? ` Şantiyede artık R${d.revizyon} görünüyor; eskisi “eski revizyon” olarak işaretlendi.` : ""}`);
          }}
        />
      )}
    </>
  );
}

function Ozet({ etiket, deger, ton, onClick }: { etiket: string; deger: number; ton?: "risk" | "dikkat"; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("rounded-xl border bg-card p-3 text-left sm:p-4", ton === "risk" && "border-destructive/50 bg-destructive/5", ton === "dikkat" && "border-warning/60 bg-warning/5")}>
      <div className="text-xs font-medium text-muted-foreground sm:text-sm">{etiket}</div>
      <div className={cn("mt-1 font-display text-2xl font-bold tabular sm:text-3xl", ton === "risk" && "text-destructive")}>{deger}</div>
    </button>
  );
}

function DosyaIkonu({ ad, className }: { ad: string; className?: string }) {
  const t = dosyaTuru(ad);
  const [I, renk] = CIZIM_UZANTILARI.includes(t) ? [Layers, "bg-chart-2/12 text-chart-2"]
    : GORSEL_UZANTILARI.includes(t) ? [FileImage, "bg-chart-4/15 text-chart-4"]
    : ["xlsx", "xls", "csv"].includes(t) ? [FileSpreadsheet, "bg-success/12 text-success"]
    : [FileText, "bg-destructive/10 text-destructive"];
  return (
    <span className={cn("relative grid size-11 shrink-0 place-items-center rounded-lg", renk, className)}>
      <I className="size-5" />
      <span className="absolute -bottom-1 rounded bg-card px-1 text-[9px] leading-tight font-bold uppercase shadow-sm">{t}</span>
    </span>
  );
}

function Rozetler({ d, tum, bugun }: { d: Dokuman; tum: Dokuman[]; bugun: string }) {
  const s = sureDurumu(d, bugun);
  const c = cevapDurumu(d, bugun);
  const eski = eskiRevizyon(d, tum);
  return (
    <>
      {d.revizyon !== undefined && (eski ? <Badge variant="secondary">R{d.revizyon} · Eski revizyon</Badge> : <Badge variant="success"><Check />R{d.revizyon} · Güncel</Badge>)}
      {d.yenilendi && <Badge variant="secondary">Yenisi yüklendi</Badge>}
      {s && (s.tur === "doldu" ? <Badge variant="danger">Süresi doldu</Badge> : s.tur === "yaklasti" ? <Badge variant="warning">{s.gun === 0 ? "Bugün doluyor" : `${s.gun} gün kaldı`}</Badge> : <Badge variant="secondary">Bitiş {kisaTarih(d.bitis!)}</Badge>)}
      {d.yon && <Badge variant="outline">{d.yon === "gelen" ? "Gelen" : "Giden"}{d.sayi && ` · ${d.sayi}`}</Badge>}
      {c !== null && <Badge variant={c < 0 ? "danger" : "warning"}>{c < 0 ? `Cevap ${-c} gün gecikti` : c === 0 ? "Cevap bugün" : `Cevaba ${c} gün`}</Badge>}
      {d.yon === "gelen" && d.cevaplandi && <Badge variant="success">Cevaplandı</Badge>}
    </>
  );
}

function DokumanSatiri({ d, tum, bugun, santiyeGoster, onAc }: { d: Dokuman; tum: Dokuman[]; bugun: string; santiyeGoster: boolean; onAc: () => void }) {
  const eski = eskiRevizyon(d, tum) || d.yenilendi;
  return (
    <button type="button" onClick={onAc} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40", eski && "opacity-65")}>
      <DosyaIkonu ad={d.dosyaAdi} />
      <span className="min-w-0 flex-1">
        <span className="block leading-snug font-semibold">{d.ad}</span>
        <span className="mt-1 flex flex-wrap gap-1.5"><Rozetler d={d} tum={tum} bugun={bugun} /></span>
        <span className="mt-1 block truncate text-xs text-muted-foreground">
          {santiyeGoster && `${santiyeBul(d.santiyeId)?.ad} · `}{kisaTarih(d.tarih)} · {d.yukleyen} · {boyutYaz(d.boyutKB)}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

// ---------------- Belge ayrıntısı ----------------
function DetayPenceresi({ d, onKapat, onSec, onYukle }: { d: Dokuman; onKapat: () => void; onSec: (id: string) => void; onYukle: (a: YuklemeAyari) => void }) {
  const { rol, gorevEkle } = useDurum();
  const { git } = useNav();
  const bugun = useBugun();
  const tum = useDepo(dokumanDeposu);
  const [silOnay, setSilOnay] = React.useState(false);
  const dosya = dokumanDosyasi(d.id);
  const tur = dosyaTuru(d.dosyaAdi);
  const cizim = CIZIM_UZANTILARI.includes(tur);
  const gorsel = GORSEL_UZANTILARI.includes(tur);
  const s = sureDurumu(d, bugun);
  const c = cevapDurumu(d, bugun);
  const santiye = santiyeBul(d.santiyeId);
  const revizyonlar = d.grup ? tum.filter((x) => x.grup === d.grup && x.santiyeId === d.santiyeId).sort((a, b) => (b.revizyon ?? 0) - (a.revizyon ?? 0)) : [];
  const metrajYetkisi = EKRAN_YETKI.metraj.includes(rol);
  const sefAdi = kullaniciBul(DEMO_SEF_ID)?.santiyeId === d.santiyeId ? kullaniciBul(DEMO_SEF_ID)!.ad : "Şantiye şefi";
  const paylasMetni = [d.ad, d.sayi && `Sayı: ${d.sayi}`, d.revizyon !== undefined && `Revizyon: R${d.revizyon}`, d.bitis && `Geçerlilik: ${kisaTarih(d.bitis)}`, `${santiye?.ad ?? ""} · ${d.dosyaAdi}`]
    .filter(Boolean).join("\n");

  const guncelle = (y: Partial<Dokuman>) => dokumanDeposu.ayarla((l) => l.map((x) => (x.id === d.id ? { ...x, ...y } : x)));
  const paylas = async () => {
    if (dosya && typeof navigator.canShare === "function" && navigator.canShare({ files: [dosya] })) {
      try {
        await navigator.share({ files: [dosya], title: d.ad, text: paylasMetni });
        return;
      } catch { /* kullanıcı vazgeçti veya desteklenmiyor: WhatsApp metnine düş */ }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(paylasMetni)}`, "_blank", "noopener,noreferrer");
  };
  const gorevAc = () => {
    const g: Gorev = {
      id: yeniId("g"), santiyeId: d.santiyeId, tur: "eksik", baslik: `Yapı denetim: ${d.ad}`, yer: d.sayi ?? "Yapı denetim yazısı", sorumlu: sefAdi,
      sonTarih: d.cevapSonTarih ?? gunEkle(bugunISO(), 7), durum: "acik", acil: (c ?? 1) <= 1, olusturan: rolKullanici(rol), olusturma: bugunISO(),
      not: [d.not, `${d.sayi ?? ""} sayılı yazıdan açıldı.`].filter(Boolean).join(" "), fotoOnce: 0, fotoSonra: 0,
    };
    gorevEkle(g);
    guncelle({ gorevId: g.id });
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle className="pr-8 leading-snug">{d.ad}</DialogTitle>
        <DialogDescription>{KATEGORI_ADI[d.kategori]} · {santiye?.ad}</DialogDescription>

        <div className="mt-3 flex flex-wrap gap-1.5"><Rozetler d={d} tum={tum} bugun={bugun} /></div>

        <div className="mt-3 rounded-xl border p-3">
          <div className="flex items-center gap-3">
            <DosyaIkonu ad={d.dosyaAdi} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{d.dosyaAdi}</div>
              <div className="text-xs text-muted-foreground">{boyutYaz(d.boyutKB)} · {d.yukleyen}, {kisaTarih(d.tarih)}</div>
            </div>
          </div>
          {d.url && gorsel && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.url} alt={d.ad} className="mt-3 max-h-64 w-full rounded-lg border object-contain" />
          )}
          {!d.url && <p className="mt-2 text-xs text-muted-foreground">Örnek belge; dosyası prototipte yok. Yüklediğiniz belgeler buradan açılır ve paylaşılır.</p>}
        </div>

        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {d.sayi && <><dt className="text-muted-foreground">Sayı</dt><dd className="font-semibold">{d.sayi} ({d.yon === "gelen" ? "gelen yazı" : "giden yazı"})</dd></>}
          {d.cevapSonTarih && d.yon === "gelen" && (
            <><dt className="text-muted-foreground">Cevap son tarihi</dt>
              <dd className={cn("font-semibold", c !== null && c < 0 && "text-destructive")}>{kisaTarih(d.cevapSonTarih)}{c !== null && ` · ${cevapMetni(c).toLocaleLowerCase("tr-TR")}`}{d.cevaplandi && " · cevaplandı"}</dd></>
          )}
          {d.bitis && (
            <><dt className="text-muted-foreground">Geçerlilik</dt>
              <dd className={cn("font-semibold", s?.tur === "doldu" && "text-destructive", s?.tur === "yaklasti" && "text-warning")}>{kisaTarih(d.bitis)}{s && ` · ${sureMetni(s.gun).toLocaleLowerCase("tr-TR")}`}{d.yenilendi && " · yenisi yüklendi"}</dd></>
          )}
          {d.not && <><dt className="text-muted-foreground">Not</dt><dd>{d.not}</dd></>}
        </dl>

        {revizyonlar.length > 1 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Revizyon geçmişi</h3>
            <ol className="mt-1.5 divide-y rounded-xl border">
              {revizyonlar.map((r, i) => (
                <li key={r.id}>
                  <button type="button" onClick={() => onSec(r.id)} disabled={r.id === d.id}
                    className={cn("flex w-full items-start gap-3 px-3 py-2 text-left text-sm", r.id === d.id ? "bg-muted/60" : "hover:bg-muted/40")}>
                    <span className={cn("w-9 shrink-0 font-bold tabular", i === 0 ? "text-success" : "text-muted-foreground")}>R{r.revizyon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block">{kisaTarih(r.tarih)} · {r.yukleyen}{i === 0 && <span className="font-semibold text-success"> · güncel</span>}</span>
                      {r.not && <span className="block text-xs text-muted-foreground">{r.not}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}

        {cizim && metrajYetkisi && !dosya && <p className="mt-3 rounded-lg bg-muted/60 p-2.5 text-xs text-muted-foreground">Gerçek bir DWG veya DXF yüklediğinizde buradan tek dokunuşla metraja gönderebilirsiniz.</p>}

        <div className="mt-4 grid grid-cols-2 gap-2">
          {d.url && (
            <Button asChild variant="outline"><a href={d.url} target="_blank" rel="noopener noreferrer" download={cizim ? d.dosyaAdi : undefined}><ExternalLink />{cizim ? "İndir" : "Aç"}</a></Button>
          )}
          <Button variant="outline" onClick={() => void paylas()}><Share2 />Paylaş</Button>
          {cizim && dosya && metrajYetkisi && (
            <Button variant="outline" onClick={() => { metrajaGonder(dosya); onKapat(); git("metraj"); }}><Ruler />Metraj çıkar</Button>
          )}
          {d.kategori === "proje" && !eskiRevizyon(d, tum) && rol !== "muhasebe" && (
            <Button variant="outline" onClick={() => onYukle({ baslik: `${d.ad}: yeni revizyon`, kategori: "proje", santiyeId: d.santiyeId, ad: d.ad, grup: d.grup })}><RefreshCw />Yeni revizyon</Button>
          )}
          {d.bitis && !d.yenilendi && (
            <Button variant={s?.tur === "gecerli" ? "outline" : "default"} onClick={() => onYukle({ baslik: `${d.ad}: yenisini yükle`, kategori: "sureli", santiyeId: d.santiyeId, ad: d.ad, yerine: d.id })}><RefreshCw />Yenisini yükle</Button>
          )}
          {d.yon === "gelen" && d.cevapSonTarih && !d.cevaplandi && (
            <>
              <Button onClick={() => onYukle({ baslik: `${d.sayi ?? d.ad}: cevap yazısı`, kategori: "yazisma", santiyeId: d.santiyeId, ad: `${d.sayi ?? ""} sayılı yazıya cevap`.trim(), yon: "giden", cevapVerilen: d.id })}><Upload />Cevabı yükle</Button>
              <Button variant="outline" onClick={() => guncelle({ cevaplandi: true })}><Check />Cevaplandı</Button>
            </>
          )}
          {d.yon === "gelen" && rol !== "muhasebe" && !d.cevaplandi && (
            d.gorevId
              ? <Button variant="outline" onClick={() => { onKapat(); git("gorevler"); }}><ListChecks />Göreve git</Button>
              : <Button variant="outline" onClick={gorevAc}><ListChecks />Görev aç</Button>
          )}
        </div>
        {d.gorevId && !d.cevaplandi && <p className="mt-2 text-xs text-muted-foreground">Görevlere eklendi, sorumlu {sefAdi}.</p>}

        {rol === "patron" && (
          <div className="mt-4 border-t pt-3">
            {silOnay ? (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="flex-1">Belge arşivden silinsin mi?</span>
                <Button size="sm" variant="ghost" onClick={() => setSilOnay(false)}>Vazgeç</Button>
                <Button size="sm" variant="destructive" onClick={() => { dokumanDeposu.ayarla((l) => l.filter((x) => x.id !== d.id)); onKapat(); }}><Trash2 />Sil</Button>
              </div>
            ) : (
              <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setSilOnay(true)}><Trash2 />Belgeyi sil</Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Yükleme ----------------
function YuklePenceresi({ ayar, izinli, santiyeSabit, varsayilanSantiye, onKapat, onEklendi }: {
  ayar: YuklemeAyari; izinli: DokumanKategori[]; santiyeSabit?: string; varsayilanSantiye: string; onKapat: () => void; onEklendi: (d: Dokuman) => void;
}) {
  const { rol } = useDurum();
  const tum = useDepo(dokumanDeposu);
  const bugun = useBugun();
  const [dosya, setDosya] = React.useState<File | null>(null);
  const [hata, setHata] = React.useState<string | null>(null);
  const [isleniyor, setIsleniyor] = React.useState(false);
  const [kategori, setKategori] = React.useState<DokumanKategori>(ayar.kategori ?? "proje");
  const [santiyeId, setSantiyeId] = React.useState(santiyeSabit ?? ayar.santiyeId ?? varsayilanSantiye);
  const [ad, setAd] = React.useState(ayar.ad ?? "");
  const [grup, setGrup] = React.useState(ayar.grup ?? "yeni");
  const [revizyon, setRevizyon] = React.useState(() => {
    const l = ayar.grup ? tum.filter((x) => x.grup === ayar.grup) : [];
    return l.length ? String(Math.max(...l.map((x) => x.revizyon ?? 0)) + 1) : "0";
  });
  const [bitis, setBitis] = React.useState("");
  const [yon, setYon] = React.useState<"gelen" | "giden">(ayar.yon ?? "gelen");
  const [sayi, setSayi] = React.useState("");
  const [cevapSon, setCevapSon] = React.useState("");
  const [not, setNot] = React.useState("");
  const kilitli = !!(ayar.grup || ayar.yerine || ayar.cevapVerilen);

  // Seçili şantiyedeki pafta grupları (en güncel revizyonuyla)
  const paftalar = Object.values(
    tum.filter((x) => x.kategori === "proje" && x.santiyeId === santiyeId && x.grup).reduce<Record<string, Dokuman>>((a, x) => {
      if (!a[x.grup!] || (x.revizyon ?? 0) > (a[x.grup!].revizyon ?? 0)) a[x.grup!] = x;
      return a;
    }, {}),
  ).sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  const mevcut = paftalar.find((p) => p.grup === grup);
  const tamam = !!dosya && !!ad.trim() && (kategori !== "sureli" || !!bitis) && !isleniyor;

  const grupSec = (g: string) => {
    setGrup(g);
    const p = paftalar.find((x) => x.grup === g);
    if (p) { setAd(p.ad); setRevizyon(String((p.revizyon ?? 0) + 1)); } else setRevizyon("0");
  };
  const dosyaSec = async (f: File | undefined, kamera: boolean) => {
    setHata(null);
    if (!f) return;
    if (f.size > ENCOK_MB * 1024 * 1024) { setHata(`Dosya ${ENCOK_MB} MB’tan büyük olamaz.`); return; }
    let son = f;
    if (kamera || (f.type.startsWith("image/") && f.size > 1.5 * 1024 * 1024)) {
      // Belge fotoğrafı: yazı okunacak kadar net kalsın, telefonda ve kotada yer kaplamasın
      setIsleniyor(true);
      try {
        const { blob } = await fotoSikistir(f, 2200, 0.82);
        son = new File([blob], kamera ? `Belge_${bugunISO()}.jpg` : f.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" });
      } catch { /* HEIC vb. okunamazsa olduğu gibi kalır */ }
      setIsleniyor(false);
    }
    setDosya(son);
    const t = dosyaTuru(son.name);
    if (!ad.trim() && !kamera) setAd(adDosyadan(son.name));
    if (!ayar.kategori && CIZIM_UZANTILARI.includes(t)) setKategori("proje");
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle className="pr-8 leading-snug">{ayar.baslik ?? "Belge yükle"}</DialogTitle>
        <DialogDescription>PDF, DWG/DXF, Excel, Word veya fotoğraf. En fazla {ENCOK_MB} MB.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (!tamam || !dosya) return;
          const d = dokumanEkle({
            santiyeId, kategori, ad: ad.trim(), yukleyen: rolKullanici(rol),
            ...(kategori === "proje" ? { ...(grup !== "yeni" ? { grup } : {}), revizyon: Math.max(0, Math.round(sayiOku(revizyon))) } : {}),
            ...(kategori === "sureli" ? { bitis } : {}),
            ...(kategori === "yazisma" ? { yon, ...(sayi.trim() ? { sayi: sayi.trim() } : {}), ...(yon === "gelen" && cevapSon ? { cevapSonTarih: cevapSon, cevaplandi: false } : {}) } : {}),
            ...(not.trim() ? { not: not.trim() } : {}),
          }, dosya, { ...(ayar.cevapVerilen ? { cevapVerilen: ayar.cevapVerilen } : {}), ...(ayar.yerine ? { yerine: ayar.yerine } : {}) });
          onEklendi(d);
        }}>
          {dosya ? (
            <div className="flex items-center gap-3 rounded-xl border p-3">
              <DosyaIkonu ad={dosya.name} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{dosya.name}</div>
                <div className="text-xs text-muted-foreground">{boyutYaz(Math.max(1, Math.round(dosya.size / 1024)))}</div>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={() => setDosya(null)}><X />Değiştir</Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
                {isleniyor ? <Loader2 className="size-6 animate-spin" /> : <Upload className="size-6" />}Dosya seç
                <input type="file" hidden accept={KABUL} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void dosyaSec(f, false); }} />
              </label>
              <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
                <Camera className="size-6" />Fotoğrafını çek
                <input type="file" hidden accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void dosyaSec(f, true); }} />
              </label>
            </div>
          )}
          {hata && <p className="text-sm font-semibold text-destructive">{hata}</p>}

          <div className={cn("grid gap-3", !santiyeSabit && "grid-cols-2")}>
            <div className="space-y-2">
              <Label htmlFor="d-kategori">Kategori</Label>
              <NativeSelect id="d-kategori" value={kategori} disabled={kilitli} onChange={(e) => setKategori(e.target.value as DokumanKategori)}>
                {izinli.map((k) => <option key={k} value={k}>{KATEGORI_ADI[k]}</option>)}
              </NativeSelect>
            </div>
            {!santiyeSabit && (
              <div className="space-y-2">
                <Label htmlFor="d-santiye">Şantiye</Label>
                <NativeSelect id="d-santiye" value={santiyeId} disabled={kilitli} onChange={(e) => { setSantiyeId(e.target.value); setGrup("yeni"); setRevizyon("0"); }}>
                  {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                </NativeSelect>
              </div>
            )}
          </div>

          {kategori === "proje" && (
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <div className="space-y-2">
                <Label htmlFor="d-grup">Hangi pafta?</Label>
                <NativeSelect id="d-grup" value={grup} disabled={!!ayar.grup} onChange={(e) => grupSec(e.target.value)}>
                  <option value="yeni">Yeni pafta / proje</option>
                  {paftalar.map((p) => <option key={p.grup} value={p.grup}>{p.ad} (şu an R{p.revizyon})</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="d-rev">Revizyon</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-semibold text-muted-foreground">R</span>
                  <Input id="d-rev" inputMode="numeric" value={revizyon} onChange={(e) => setRevizyon(e.target.value.replace(/\D/g, ""))} className="pl-7" />
                </div>
              </div>
            </div>
          )}
          {kategori === "proje" && mevcut && (
            <p className="rounded-lg bg-warning/10 p-2.5 text-sm">
              Yüklenince <span className="font-semibold">R{mevcut.revizyon}</span> “eski revizyon” olarak işaretlenir; sahada herkes <span className="font-semibold">R{revizyon || 0}</span> revizyonunu görür.
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="d-ad">Belge adı</Label>
            <Input id="d-ad" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn: Mimari kat planları" required />
          </div>

          {kategori === "sureli" && (
            <div className="space-y-2">
              <Label htmlFor="d-bitis">Geçerlilik bitiş tarihi</Label>
              <Input id="d-bitis" type="date" value={bitis} onChange={(e) => setBitis(e.target.value)} required />
              <p className="text-xs text-muted-foreground">Bitişe 30 gün kala ve süresi dolunca uyarı verilir.</p>
            </div>
          )}

          {kategori === "yazisma" && (
            <>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Yazının yönü">
                {(["gelen", "giden"] as const).map((y) => (
                  <button key={y} type="button" role="radio" aria-checked={yon === y} disabled={!!ayar.cevapVerilen} onClick={() => setYon(y)}
                    className={cn("h-10 rounded-lg text-sm font-semibold text-muted-foreground", yon === y && "bg-card text-foreground shadow-sm")}>
                    {y === "gelen" ? "Gelen yazı" : "Giden yazı"}
                  </button>
                ))}
              </div>
              <div className={cn("grid gap-3", yon === "gelen" && "grid-cols-2")}>
                <div className="space-y-2">
                  <Label htmlFor="d-sayi">Sayı</Label>
                  <Input id="d-sayi" value={sayi} onChange={(e) => setSayi(e.target.value)} placeholder="Örn: YD-2026/320" />
                </div>
                {yon === "gelen" && (
                  <div className="space-y-2">
                    <Label htmlFor="d-cevap">Cevap son tarihi</Label>
                    <Input id="d-cevap" type="date" min={bugun} value={cevapSon} onChange={(e) => setCevapSon(e.target.value)} />
                  </div>
                )}
              </div>
              {yon === "gelen" && <p className="-mt-2 text-xs text-muted-foreground">Cevap istenmiyorsa boş bırakın.</p>}
            </>
          )}

          <div className="space-y-2">
            <Label htmlFor="d-not">Not (isteğe bağlı)</Label>
            <Textarea id="d-not" value={not} onChange={(e) => setNot(e.target.value)} placeholder={kategori === "proje" ? "Örn: 6–12. katlarda daire bölmeleri değişti" : "Kısa açıklama"} className="min-h-16" />
          </div>
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}><Upload />Arşive ekle</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
