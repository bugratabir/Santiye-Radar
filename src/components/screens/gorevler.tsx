"use client";
/**
 * Görevler ve eksik-kusur (punch list) listesi.
 * Rakiplerde (Fieldwire, PlanRadar, ProjeKontrol) temel özellik: fotoğraflı kayıt, sorumlu taşeron,
 * son tarih ve durum takibi; kapanırken "sonrası" fotoğrafı. Taşerona WhatsApp ile tek tuşla gider.
 */
import * as React from "react";
import { AlertTriangle, Building2, CalendarDays, Camera, CheckCircle2, Circle, Clock3, HardHat, MoreHorizontal, RefreshCw, ImagePlus, ListChecks, Loader2, MapPin, MessageCircle, Plus, RotateCcw, Trash2 } from "lucide-react";
import { TUM_TARIHLER, TarihFiltresi, tarihUygun, type TarihAraligi } from "@/components/tarih-filtresi";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useBugun, useDurum } from "@/lib/uygulama";
import { damgaZamani, fotoSikistir } from "@/lib/foto-sikistir";
import { konumAl, konumMetni } from "@/lib/hava-durumu";
import {
  DEMO_SEF_ID, GOREV_DURUM_ADLARI, santiyeListesi, SORUMLULAR, bugunISO, gunEkle, gunFarki, goreliGun, kullaniciBul, santiyeBul,
  type Gorev, type GorevDurumu, type GorevTuru,
} from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";
import { kaydiGonder, urldenBlob } from "@/lib/cevrimdisi";

type Sekme = "acik" | "yapiliyor" | "kontrol" | "kapandi" | "hepsi" | "gecikmis";
const SEKMELER: { id: Sekme; ad: string; durumlar: GorevDurumu[] }[] = [
  { id: "hepsi", ad: "Tümü", durumlar: ["acik", "yapiliyor", "kontrol", "kapandi"] },
  { id: "acik", ad: "Açık", durumlar: ["acik"] },
  { id: "yapiliyor", ad: "Yapılıyor", durumlar: ["yapiliyor"] },
  { id: "kontrol", ad: "Kontrol bekliyor", durumlar: ["kontrol"] },
  { id: "kapandi", ad: "Tamamlandı", durumlar: ["kapandi"] },
  { id: "gecikmis", ad: "Gecikmiş", durumlar: ["acik", "yapiliyor", "kontrol"] },
];

export const gecikti = (g: Gorev, bugun: string) => g.durum !== "kapandi" && gunFarki(g.sonTarih, bugun) > 0;

/** Panel ve şantiye kartları için kısa özet */
export function useGorevOzeti(santiyeId?: string) {
  const { gorevler } = useDurum();
  const bugun = useBugun();
  const l = gorevler.filter((g) => !santiyeId || g.santiyeId === santiyeId);
  return {
    acikEksik: l.filter((g) => g.tur === "eksik" && g.durum !== "kapandi").length,
    gecikmis: l.filter((g) => gecikti(g, bugun)).length,
    kontrol: l.filter((g) => g.durum === "kontrol").length,
  };
}

export async function damgaliFotolar(dosyalar: File[], santiyeAdi: string) {
  const k = await konumAl(5000);
  const damga = [`${damgaZamani()} · ${santiyeAdi}`, k ? `Konum: ${konumMetni(k)}` : "Konum alınamadı"];
  const url: string[] = [];
  for (const d of dosyalar.slice(0, 4)) {
    try {
      url.push((await fotoSikistir(d, 1280, 0.7, damga)).url);
    } catch {
      /* desteklenmeyen dosyayı atla */
    }
  }
  return url;
}

function sonTarihMetni(g: Gorev, bugun: string) {
  const f = gunFarki(bugun, g.sonTarih); // pozitif: gelecekte
  if (g.durum === "kapandi") return `Son tarih ${goreliGun(g.sonTarih, bugun).toLocaleLowerCase("tr-TR")}`;
  if (f < 0) return `${-f} gün gecikti`;
  if (f === 0) return "Bugün bitmeli";
  if (f === 1) return "Yarın bitmeli";
  return `${f} gün kaldı`;
}

function whatsappMetni(g: Gorev, bugun: string) {
  const s = santiyeBul(g.santiyeId);
  return [
    `${s?.ad ?? "Şantiye"} · ${g.tur === "eksik" ? "Eksik-kusur" : "Görev"}${g.acil ? " (ACİL)" : ""}`,
    g.baslik,
    `Yer: ${g.yer}`,
    `Son tarih: ${goreliGun(g.sonTarih, bugun)}`,
    g.not ? `Not: ${g.not}` : "",
    "Bitince haber verin; varsa fotoğrafını paylaşın.",
  ].filter(Boolean).join("\n");
}

export function GorevlerEkrani() {
  const { rol, gorevler, gorevGuncelle, santiyeler } = useDurum();
  const bugun = useBugun();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const [sekme, setSekme] = React.useState<Sekme>("hepsi");
  const [tur, setTur] = React.useState<GorevTuru | "hepsi">("hepsi");
  const [santiye, setSantiye] = React.useState(rol === "sef" ? sefSantiye ?? "hepsi" : "hepsi");
  const [yeniAcik, setYeniAcik] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [sonraHedef, setSonraHedef] = React.useState<string | null>(null);
  const [sonraYukleniyor, setSonraYukleniyor] = React.useState<string | null>(null);
  const sonraRef = React.useRef<HTMLInputElement>(null);

  const santiyeId = rol === "sef" ? sefSantiye : santiye === "hepsi" ? undefined : santiye;
  const kapsam = gorevler.filter((g) => !santiyeId || g.santiyeId === santiyeId);
  const [tarihF, setTarihF] = React.useState<TarihAraligi>(TUM_TARIHLER);
  const [tarihAlani, setTarihAlani] = React.useState<"olusturma" | "sonTarih">("olusturma");
  const turKapsami = kapsam.filter((g) => (tur === "hepsi" || g.tur === tur) && tarihUygun(g[tarihAlani], tarihF, bugun));
  const sekmeyeUyar = (g: Gorev, id: Sekme) =>
    SEKMELER.find((x) => x.id === id)!.durumlar.includes(g.durum) && (id !== "gecikmis" || gecikti(g, bugun));
  const liste = turKapsami
    .filter((g) => sekmeyeUyar(g, sekme))
    .sort((a, b) => Number(a.durum === "kapandi") - Number(b.durum === "kapandi") || Number(b.acil) - Number(a.acil) || Number(gecikti(b, bugun)) - Number(gecikti(a, bugun)) || a.sonTarih.localeCompare(b.sonTarih));

  const sonraEkle = async (dosyalar: File[]) => {
    const hedef = sonraHedef;
    if (!dosyalar.length || !hedef) return;
    const g = gorevler.find((x) => x.id === hedef);
    if (!g) return;
    setSonraYukleniyor(hedef);
    const url = await damgaliFotolar(dosyalar, santiyeBul(g.santiyeId)?.ad ?? "");
    gorevGuncelle(hedef, { fotoSonra: g.fotoSonra + url.length, fotoUrl: [...(g.fotoUrl ?? []), ...url], durum: g.durum === "kapandi" ? "kapandi" : "kontrol" });
    setSonraYukleniyor(null);
    setSonraHedef(null);
  };

  return (
    <>
      <EkranBasligi
        baslik="Görevler ve eksikler"
        aciklama="Görevlerinizi, eksikleri ve tamamlanan işleri takip edin."
        sag={
          <div className="flex flex-wrap gap-2">
            <CsvButonu className="h-12" dosyaAdi="gorevler" basliklar={["Başlık", "Şantiye", "Yer", "Sorumlu", "Son tarih", "Durum", "Acil", "Oluşturan", "Not"]}
              satirlar={() => kapsam.map((g) => [g.baslik, santiyeBul(g.santiyeId)?.ad ?? "", g.yer, g.sorumlu, g.sonTarih, GOREV_DURUM_ADLARI[g.durum], g.acil, g.olusturan, g.not ?? ""])} />
            <Button size="lg" onClick={() => { setPencereNo((n) => n + 1); setYeniAcik(true); }}><Plus />Yeni kayıt</Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl border bg-card p-1" role="group" aria-label="Görev durumu">
          {SEKMELER.map((x) => (
            <button key={x.id} type="button" aria-pressed={sekme === x.id} onClick={() => setSekme(x.id)}
              className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted", sekme === x.id && "bg-accent text-accent-foreground", x.id === "gecikmis" && sekme !== x.id && "text-destructive")}>
              {x.id === "kapandi" && <CheckCircle2 className="size-4 text-success" />}
              {x.id === "gecikmis" && <AlertTriangle className="size-4" />}
              {x.ad}<span className="rounded-full bg-popover/90 px-1.5 py-0.5 text-xs tabular">{turKapsami.filter((g) => sekmeyeUyar(g, x.id)).length}</span>
            </button>
          ))}
        </div>
        <NativeSelect value={tur} onChange={(e) => setTur(e.target.value as GorevTuru | "hepsi")} aria-label="Tür" className="h-11 w-auto">
          <option value="hepsi">Eksik ve görev</option>
          <option value="eksik">Yalnızca eksik-kusur</option>
          <option value="gorev">Yalnızca görev</option>
        </NativeSelect>
        <TarihFiltresi deger={tarihF} onDegis={setTarihF} etiket={tarihAlani === "olusturma" ? "Açılış tarihi" : "Son tarih"} />
        {tarihF.secim !== "hepsi" && (
          <NativeSelect value={tarihAlani} onChange={(e) => setTarihAlani(e.target.value as typeof tarihAlani)} aria-label="Hangi tarihe göre" className="h-10 w-auto text-sm">
            <option value="olusturma">Açılış tarihine göre</option>
            <option value="sonTarih">Son tarihe göre</option>
          </NativeSelect>
        )}
        {rol !== "sef" && (
          <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler</option>
            {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        )}
      </div>

      <input ref={sonraRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { sonraEkle(Array.from(e.target.files ?? [])); e.target.value = ""; }} />

      <div className="mt-5 overflow-hidden rounded-xl border bg-card">
        {liste.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            <ListChecks className="mx-auto size-9 text-primary" />
            <p className="mt-2 text-sm">Bu listede kayıt yok.</p>
          </div>
        )}
        <div className="divide-y">
          {liste.map((g) => {
            const gec = gecikti(g, bugun);
            const durum = g.durum;
            const Ikon = durum === "kapandi" ? CheckCircle2 : durum === "kontrol" ? Clock3 : gec || g.acil ? AlertTriangle : durum === "yapiliyor" ? RefreshCw : Circle;
            const ikonRenk = durum === "kapandi" ? "bg-[#E1F1E4] text-[#287442] dark:bg-success-surface dark:text-success" : durum === "kontrol" ? "bg-[#FFEDCA] text-[#945C09] dark:bg-warning-surface dark:text-warning" : gec || g.acil ? "bg-[#FBE4E6] text-[#AD3441] dark:bg-danger-surface dark:text-destructive" : durum === "yapiliyor" ? "bg-[#E1EDF9] text-[#245E95] dark:bg-celik-soft dark:text-info-text" : "bg-muted text-muted-foreground";
            const projeAdi = santiyeler.find((s) => s.id === g.santiyeId)?.ad ?? santiyeBul(g.santiyeId)?.ad ?? "Şantiye";
            const fotograf = durum === "kapandi" && g.fotoUrl?.length ? g.fotoUrl[g.fotoUrl.length - 1] : undefined;
            return (
              <details key={g.id} className="group">
                <summary className="flex list-none flex-wrap items-center gap-3 px-4 py-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring sm:flex-nowrap sm:gap-4 [&::-webkit-details-marker]:hidden">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", ikonRenk)}><Ikon className="size-5" strokeWidth={2.4} aria-hidden /></span>
                  {fotograf && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={fotograf} alt="Tamamlanan görevin fotoğrafı" className="size-12 shrink-0 rounded-lg border object-cover sm:size-14" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug text-foreground">{g.baslik}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:text-sm">
                      <Building2 className="size-3.5 shrink-0" aria-hidden />{projeAdi}
                      {g.acil && durum !== "kapandi" && <span className="font-semibold text-destructive">Acil</span>}
                    </span>
                  </span>
                  <span className="ml-auto flex items-center gap-3 sm:gap-5">
                    <span className={cn("inline-flex h-8 w-[132px] shrink-0 items-center justify-center rounded-full px-2 text-center text-xs font-bold whitespace-nowrap sm:w-36 sm:text-[13px]", durum === "kapandi" ? "bg-[#E1F1E4] text-[#287442] dark:bg-success-surface dark:text-success" : durum === "kontrol" ? "bg-[#FFEDCA] text-[#945C09] dark:bg-warning-surface dark:text-warning" : durum === "yapiliyor" ? "bg-[#E1EDF9] text-[#245E95] dark:bg-celik-soft dark:text-info-text" : "bg-[#FBE4E6] text-[#AD3441] dark:bg-danger-surface dark:text-destructive")}>{durum === "kapandi" ? "Tamamlandı" : GOREV_DURUM_ADLARI[durum]}</span>
                    <span className={cn("flex min-w-[72px] items-center gap-1.5 whitespace-nowrap text-xs font-medium sm:text-sm", gec ? "text-destructive" : "text-muted-foreground")} title={sonTarihMetni(g, bugun)}>
                      <CalendarDays className="size-4 shrink-0" aria-hidden />{goreliGun(g.sonTarih, bugun)}
                    </span>
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground group-open:bg-accent group-open:text-accent-foreground"><MoreHorizontal className="size-5" aria-hidden /><span className="sr-only">Ayrıntılar ve işlemler</span></span>
                  </span>
                </summary>
                <div className="border-t bg-popover/60 px-4 py-4 sm:pl-[72px]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{g.yer}</span>
                    <span className="inline-flex items-center gap-1.5"><HardHat className="size-4" />{g.sorumlu}</span>
                    <span>{g.tur === "eksik" ? "Eksik-kusur" : "Görev"}</span>
                    <span className={cn(gec && "font-semibold text-destructive")}>{sonTarihMetni(g, bugun)}</span>
                    {(g.fotoOnce > 0 || g.fotoSonra > 0) && <span className="inline-flex items-center gap-1.5"><Camera className="size-4" />Önce {g.fotoOnce} · Sonra {g.fotoSonra}</span>}
                  </div>
                  {g.not && <p className="mt-3 text-sm leading-relaxed">{g.not}</p>}
                  {!!g.fotoUrl?.length && (
                    <ul className="mt-3 flex gap-2 overflow-x-auto">
                      {g.fotoUrl.map((u, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <li key={i} className="shrink-0"><img src={u} alt={"Kayıt fotoğrafı " + (i + 1)} className="size-20 rounded-lg border object-cover" /></li>
                      ))}
                    </ul>
                  )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {g.durum === "acik" && <Button size="sm" variant="outline" onClick={() => gorevGuncelle(g.id, { durum: "yapiliyor" })}>Başladı</Button>}
                  {(g.durum === "acik" || g.durum === "yapiliyor") && (
                    <Button size="sm" onClick={() => { setSonraHedef(g.id); sonraRef.current?.click(); }} disabled={sonraYukleniyor === g.id}>
                      {sonraYukleniyor === g.id ? <Loader2 className="animate-spin" /> : <Camera />}Fotoğrafla tamamla
                    </Button>
                  )}
                  {(g.durum === "acik" || g.durum === "yapiliyor") && <Button size="sm" variant="secondary" onClick={() => gorevGuncelle(g.id, { durum: "kontrol" })}>Kontrole gönder</Button>}
                  {g.durum === "kontrol" && rol !== "muhasebe" && <Button size="sm" onClick={() => gorevGuncelle(g.id, { durum: "kapandi" })}><CheckCircle2 />Onayla ve kapat</Button>}
                  {(g.durum === "kontrol" || g.durum === "kapandi") && <Button size="sm" variant="outline" onClick={() => gorevGuncelle(g.id, { durum: "acik" })}><RotateCcw />Geri aç</Button>}
                  {g.durum !== "kapandi" && (
                    <Button asChild size="sm" variant="ghost">
                      <a href={`https://wa.me/?text=${encodeURIComponent(whatsappMetni(g, bugun))}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp’la gönder</a>
                    </Button>
                  )}
                </div>
                </div>
              </details>
            );
          })}
        </div>
      </div>
      <OrnekVeriNotu className="mt-6" />

      {yeniAcik && <YeniKayitPenceresi key={pencereNo} acik={yeniAcik} onKapat={() => setYeniAcik(false)} varsayilanSantiye={santiyeId ?? sefSantiye ?? santiyeListesi()[0].id} santiyeSabit={rol === "sef"} />}
    </>
  );
}

function YeniKayitPenceresi({ acik, onKapat, varsayilanSantiye, santiyeSabit }: { acik: boolean; onKapat: () => void; varsayilanSantiye: string; santiyeSabit: boolean }) {
  const { gorevEkle, rol } = useDurum();
  const bugun = useBugun();
  const [tur, setTur] = React.useState<GorevTuru>("eksik");
  const [santiyeId, setSantiyeId] = React.useState(varsayilanSantiye);
  const [baslik, setBaslik] = React.useState("");
  const [yer, setYer] = React.useState("");
  const [sorumlu, setSorumlu] = React.useState("");
  // Pencere yalnızca açıkken çizilir (tarayıcıda), bu yüzden gerçek bugünden başlar
  const [sonTarih, setSonTarih] = React.useState(() => gunEkle(bugunISO(), 3));
  const [acil, setAcil] = React.useState(false);
  const [not, setNot] = React.useState("");
  const [foto, setFoto] = React.useState<string[]>([]);
  const [yukleniyor, setYukleniyor] = React.useState(false);
  const fotoRef = React.useRef<HTMLInputElement>(null);
  const tamam = baslik.trim() && sorumlu.trim() && sonTarih;

  const kaydet = () => {
    const olusturan = rol === "sef" ? kullaniciBul(DEMO_SEF_ID)?.ad : kullaniciBul("u1")?.ad;
    const g: Gorev = {
      id: "g" + Date.now(),
      santiyeId,
      tur,
      baslik: baslik.trim(),
      yer: yer.trim() || "—",
      sorumlu: sorumlu.trim(),
      sonTarih,
      durum: "acik",
      acil,
      olusturan: olusturan ?? "",
      olusturma: bugun,
      ...(not.trim() ? { not: not.trim() } : {}),
      fotoOnce: foto.length,
      fotoSonra: 0,
      fotoUrl: foto,
    };
    gorevEkle(g);
    urldenBlob(foto).then((fotolar) => kaydiGonder({ tur: "gorev", ozet: g.baslik, veri: { ...g, fotoUrl: [] }, fotolar }));
    onKapat();
  };

  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Yeni kayıt</DialogTitle>
        <DialogDescription>Görevi, sorumlusunu ve son tarihini yazın. Fotoğraf isteğe bağlıdır.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (tamam) kaydet(); }}>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Kayıt türü">
            {([["eksik", "Eksik-kusur"], ["gorev", "Görev"]] as const).map(([d, ad]) => (
              <button key={d} type="button" role="radio" aria-checked={tur === d} onClick={() => setTur(d)}
                className={cn("h-12 rounded-xl border font-semibold", tur === d && "border-primary bg-accent text-accent-foreground")}>{ad}</button>
            ))}
          </div>

          <input ref={fotoRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={async (e) => {
            const l = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (l.length) {
              setYukleniyor(true);
              const url = await damgaliFotolar(l, santiyeBul(santiyeId)?.ad ?? "");
              setFoto((f) => [...f, ...url]);
              setYukleniyor(false);
            }
          }} />
          <button type="button" onClick={() => fotoRef.current?.click()} className="flex h-20 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-card text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
            {yukleniyor ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}{yukleniyor ? "Hazırlanıyor…" : "Fotoğraf ekle (isteğe bağlı)"}
          </button>
          {foto.length > 0 && (
            <ul className="flex gap-2 overflow-x-auto">
              {foto.map((u) => (
                <li key={u} className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="Eklenen fotoğraf" className="size-20 rounded-lg border object-cover" />
                  <button type="button" onClick={() => setFoto(foto.filter((x) => x !== u))} className="absolute top-1 right-1 grid size-7 place-items-center rounded-md bg-black/60 text-white" aria-label="Fotoğrafı sil"><Trash2 className="size-3.5" /></button>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <Label htmlFor="g-baslik">{tur === "eksik" ? "Eksik ne?" : "Ne yapılacak?"}</Label>
            <Input id="g-baslik" value={baslik} onChange={(e) => setBaslik(e.target.value)} placeholder={tur === "eksik" ? "Örn: Merdiven korkuluğu eksik" : "Örn: Tuğla siparişini ver"} required />
          </div>
          {!santiyeSabit && (
            <div className="space-y-2">
              <Label htmlFor="g-santiye">Şantiye</Label>
              <NativeSelect id="g-santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
                {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
              </NativeSelect>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="g-yer">Yer (kat, daire, aks)</Label>
              <Input id="g-yer" value={yer} onChange={(e) => setYer(e.target.value)} placeholder="Örn: 5. kat merdiven" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="g-sorumlu">Sorumlu</Label>
              <Input id="g-sorumlu" list="g-sorumlular" value={sorumlu} onChange={(e) => setSorumlu(e.target.value)} placeholder="Taşeron veya kişi" required />
              <datalist id="g-sorumlular">{SORUMLULAR.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="g-tarih">Son tarih</Label>
              <Input id="g-tarih" type="date" min={bugun} value={sonTarih} onChange={(e) => setSonTarih(e.target.value)} required />
            </div>
            <label className="flex h-12 items-center justify-between gap-2 rounded-xl border bg-card px-3 text-sm font-semibold">
              Acil
              <Switch checked={acil} onCheckedChange={setAcil} />
            </label>
          </div>
          <div className="space-y-2">
            <Label htmlFor="g-not">Not (isteğe bağlı)</Label>
            <Textarea id="g-not" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Örn: İSG riski var, bugün kapatılmalı" className="min-h-20" />
          </div>
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}>Kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
