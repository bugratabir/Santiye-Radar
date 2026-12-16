"use client";
/**
 * Görevler ve eksik-kusur (punch list) listesi.
 * Rakiplerde (Fieldwire, PlanRadar, ProjeKontrol) temel özellik: fotoğraflı kayıt, sorumlu taşeron,
 * son tarih ve durum takibi; kapanırken "sonrası" fotoğrafı. Taşerona WhatsApp ile tek tuşla gider.
 */
import * as React from "react";
import { AlertTriangle, Camera, CheckCircle2, HardHat, ImagePlus, ListChecks, Loader2, MapPin, MessageCircle, Plus, RotateCcw, Siren, Trash2 } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  DEMO_SEF_ID, GOREV_DURUM_ADLARI, SANTIYELER, SORUMLULAR, bugunISO, gunEkle, gunFarki, goreliGun, kullaniciBul, santiyeBul,
  type Gorev, type GorevDurumu, type GorevTuru,
} from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";
import { kaydiGonder, urldenBlob } from "@/lib/cevrimdisi";

type Sekme = "acik" | "kontrol" | "kapandi" | "hepsi";
const SEKMELER: { id: Sekme; ad: string; durumlar: GorevDurumu[] }[] = [
  { id: "acik", ad: "Açık", durumlar: ["acik", "yapiliyor"] },
  { id: "kontrol", ad: "Kontrol bekliyor", durumlar: ["kontrol"] },
  { id: "kapandi", ad: "Kapandı", durumlar: ["kapandi"] },
  { id: "hepsi", ad: "Tümü", durumlar: ["acik", "yapiliyor", "kontrol", "kapandi"] },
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
    "Bitince fotoğrafını atın.",
  ].filter(Boolean).join("\n");
}

export function GorevlerEkrani() {
  const { rol, gorevler, gorevGuncelle } = useDurum();
  const bugun = useBugun();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const [sekme, setSekme] = React.useState<Sekme>("acik");
  const [tur, setTur] = React.useState<GorevTuru | "hepsi">("hepsi");
  const [santiye, setSantiye] = React.useState(rol === "sef" ? sefSantiye ?? "hepsi" : "hepsi");
  const [yeniAcik, setYeniAcik] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [sonraHedef, setSonraHedef] = React.useState<string | null>(null);
  const [sonraYukleniyor, setSonraYukleniyor] = React.useState<string | null>(null);
  const sonraRef = React.useRef<HTMLInputElement>(null);

  const santiyeId = rol === "sef" ? sefSantiye : santiye === "hepsi" ? undefined : santiye;
  const kapsam = gorevler.filter((g) => !santiyeId || g.santiyeId === santiyeId);
  const sekmeTanimi = SEKMELER.find((x) => x.id === sekme)!;
  const liste = kapsam
    .filter((g) => sekmeTanimi.durumlar.includes(g.durum) && (tur === "hepsi" || g.tur === tur))
    .sort((a, b) => Number(b.acil) - Number(a.acil) || Number(gecikti(b, bugun)) - Number(gecikti(a, bugun)) || a.sonTarih.localeCompare(b.sonTarih));

  const acikSayisi = kapsam.filter((g) => g.durum === "acik" || g.durum === "yapiliyor").length;
  const gecikmis = kapsam.filter((g) => gecikti(g, bugun)).length;
  const kontrolde = kapsam.filter((g) => g.durum === "kontrol").length;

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
        aciklama="Fotoğraflı eksik-kusur listesi; sorumlusu ve son tarihiyle"
        sag={
          <div className="flex flex-wrap gap-2">
            <CsvButonu className="h-12" dosyaAdi="gorevler" basliklar={["Başlık", "Şantiye", "Yer", "Sorumlu", "Son tarih", "Durum", "Acil", "Oluşturan", "Not"]}
              satirlar={() => kapsam.map((g) => [g.baslik, santiyeBul(g.santiyeId)?.ad ?? "", g.yer, g.sorumlu, g.sonTarih, GOREV_DURUM_ADLARI[g.durum], g.acil, g.olusturan, g.not ?? ""])} />
            <Button size="lg" onClick={() => { setPencereNo((n) => n + 1); setYeniAcik(true); }}><Plus />Yeni kayıt</Button>
          </div>
        }
      />

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Ozet etiket="Açık" deger={acikSayisi} onClick={() => setSekme("acik")} secili={sekme === "acik"} />
        <Ozet etiket="Gecikmiş" deger={gecikmis} vurgu={gecikmis > 0} onClick={() => setSekme("acik")} />
        <Ozet etiket="Kontrol bekliyor" deger={kontrolde} onClick={() => setSekme("kontrol")} secili={sekme === "kontrol"} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-secondary p-1" role="tablist" aria-label="Durum">
          {SEKMELER.map((x) => (
            <button key={x.id} role="tab" aria-selected={sekme === x.id} onClick={() => setSekme(x.id)}
              className={cn("h-9 shrink-0 rounded-md px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground", sekme === x.id && "bg-card text-foreground shadow-sm")}>
              {x.ad}
            </button>
          ))}
        </div>
        <NativeSelect value={tur} onChange={(e) => setTur(e.target.value as GorevTuru | "hepsi")} aria-label="Tür" className="h-11 w-auto">
          <option value="hepsi">Eksik ve görev</option>
          <option value="eksik">Yalnızca eksik-kusur</option>
          <option value="gorev">Yalnızca görev</option>
        </NativeSelect>
        {rol !== "sef" && (
          <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler</option>
            {SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        )}
      </div>

      <input ref={sonraRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { sonraEkle(Array.from(e.target.files ?? [])); e.target.value = ""; }} />

      <div className="mt-4 space-y-3">
        {liste.length === 0 && (
          <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
            <ListChecks className="mx-auto size-8" />
            <p className="mt-2">Bu listede kayıt yok.</p>
          </div>
        )}
        {liste.map((g) => {
          const gec = gecikti(g, bugun);
          return (
            <Card key={g.id} className={cn(gec && "border-destructive/50")}>
              <CardContent>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={g.tur === "eksik" ? "accent" : "secondary"}>{g.tur === "eksik" ? "Eksik-kusur" : "Görev"}</Badge>
                  {g.acil && <Badge variant="danger"><Siren />Acil</Badge>}
                  <Badge variant={g.durum === "kapandi" ? "success" : g.durum === "kontrol" ? "warning" : "outline"}>{GOREV_DURUM_ADLARI[g.durum]}</Badge>
                  <span className={cn("ml-auto text-sm font-semibold", gec ? "text-destructive" : "text-muted-foreground")}>
                    {gec && <AlertTriangle className="mr-1 inline size-4 align-[-3px]" />}{sonTarihMetni(g, bugun)}
                  </span>
                </div>
                <h2 className="mt-2 text-lg leading-snug font-semibold">{g.baslik}</h2>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" />{g.yer}</span>
                  <span className="inline-flex items-center gap-1.5"><HardHat className="size-4" />{g.sorumlu}</span>
                  {!santiyeId && <span>{santiyeBul(g.santiyeId)?.ad}</span>}
                  <span className="inline-flex items-center gap-1.5"><Camera className="size-4" />Önce {g.fotoOnce} · Sonra {g.fotoSonra}</span>
                </div>
                {g.not && <p className="mt-2 text-sm">{g.not}</p>}
                {!!g.fotoUrl?.length && (
                  <ul className="mt-3 flex gap-2 overflow-x-auto">
                    {g.fotoUrl.map((u) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <li key={u} className="shrink-0"><img src={u} alt="Kayıt fotoğrafı" className="size-20 rounded-lg border object-cover" /></li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {g.durum === "acik" && <Button size="sm" variant="outline" onClick={() => gorevGuncelle(g.id, { durum: "yapiliyor" })}>Başladı</Button>}
                  {(g.durum === "acik" || g.durum === "yapiliyor") && (
                    <Button size="sm" onClick={() => { setSonraHedef(g.id); sonraRef.current?.click(); }} disabled={sonraYukleniyor === g.id}>
                      {sonraYukleniyor === g.id ? <Loader2 className="animate-spin" /> : <Camera />}Bitti, fotoğrafla
                    </Button>
                  )}
                  {(g.durum === "acik" || g.durum === "yapiliyor") && <Button size="sm" variant="ghost" onClick={() => gorevGuncelle(g.id, { durum: "kontrol" })}>Fotoğrafsız kontrole gönder</Button>}
                  {g.durum === "kontrol" && rol !== "muhasebe" && <Button size="sm" onClick={() => gorevGuncelle(g.id, { durum: "kapandi" })}><CheckCircle2 />Onayla ve kapat</Button>}
                  {(g.durum === "kontrol" || g.durum === "kapandi") && <Button size="sm" variant="outline" onClick={() => gorevGuncelle(g.id, { durum: "acik" })}><RotateCcw />Geri aç</Button>}
                  {g.durum !== "kapandi" && (
                    <Button asChild size="sm" variant="ghost">
                      <a href={`https://wa.me/?text=${encodeURIComponent(whatsappMetni(g, bugun))}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp’la gönder</a>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <OrnekVeriNotu className="mt-6" />

      {yeniAcik && <YeniKayitPenceresi key={pencereNo} acik={yeniAcik} onKapat={() => setYeniAcik(false)} varsayilanSantiye={santiyeId ?? sefSantiye ?? SANTIYELER[0].id} santiyeSabit={rol === "sef"} />}
    </>
  );
}

function Ozet({ etiket, deger, vurgu, secili, onClick }: { etiket: string; deger: number; vurgu?: boolean; secili?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-xl border bg-card p-3 text-left sm:p-4", secili && "border-primary", vurgu && "border-destructive/50 bg-destructive/5")}>
      <div className="text-xs font-medium text-muted-foreground sm:text-sm">{etiket}</div>
      <div className={cn("mt-1 font-display text-2xl font-bold tabular sm:text-3xl", vurgu && "text-destructive")}>{deger}</div>
    </button>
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
        <DialogDescription>Fotoğrafını çekin, sorumlusunu ve son tarihini yazın.</DialogDescription>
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
            {yukleniyor ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}{yukleniyor ? "Hazırlanıyor…" : "Fotoğraf çek (tarih ve konum damgalı)"}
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
                {SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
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
