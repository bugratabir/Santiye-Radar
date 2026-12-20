"use client";
/**
 * İSG ve kalite kontrol listeleri.
 * Rakiplerde (Procore, SafetyCulture, Fieldwire, yerli İSG yazılımları) temel özellik: günlük denetim listesi,
 * uygunsuzluğun fotoğraflı göreve dönmesi, kaza / ramak kala kaydı, KKD zimmeti, beton döküm öncesi kontrol ve numune takibi.
 */
import * as React from "react";
import { AlertTriangle, Check, CheckCircle2, ClipboardCheck, Eraser, FileText, HardHat, ImagePlus, Loader2, Minus, Plus, Printer, ShieldCheck, Siren, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { sayiOku, useDepo } from "@/lib/depo";
import { fmtSayi } from "@/lib/hesap";
import {
  BETON_SINIFLARI, DOKUM_MADDELERI, ISG_CALISANLARI, ISG_MADDELERI, KKD_TURLERI, YARALANMA_ADI,
  dokumDeposu, isgKontrolDeposu, kirimDegerlendir, kontrolOzeti, olayDeposu, onerilenNumune, sgkSonGun, zimmetDeposu,
  type Dokum, type IsgCevap, type IsgKontrol, type IsgMaddeId, type KkdZimmet, type Olay, type Yaralanma,
} from "@/lib/isg";
import { DEMO_SEF_ID, santiyeListesi, sirketBilgisi, type Gorev, bugunISO, gunEkle, gunFarki, kullaniciBul, santiyeBul, tarihMetni } from "@/lib/ornek-veri";
import { rolKullanici } from "@/lib/satin-alma";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { damgaliFotolar } from "./gorevler";
import { OrnekVeriNotu } from "./ortak";
import { kaydiGonder, urldenBlob } from "@/lib/cevrimdisi";

type Sekme = "kontrol" | "olay" | "kkd" | "dokum";
const SEKMELER: { id: Sekme; ad: string }[] = [
  { id: "kontrol", ad: "Günlük İSG" },
  { id: "olay", ad: "Kaza ve ramak kala" },
  { id: "kkd", ad: "KKD zimmeti" },
  { id: "dokum", ad: "Beton döküm" },
];

const yeniId = (on: string) => on + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const saatSimdi = () => new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
const yazdir = () => {
  try {
    window.print();
  } catch {
    /* önizlemede kapalı */
  }
};
const gunAdi = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
};

/** Bugün İSG kontrolü yapılmamış şantiyeler (panel ve özet için) */
export function useIsgOzeti(santiyeId?: string) {
  const kontroller = useDepo(isgKontrolDeposu);
  const olaylar = useDepo(olayDeposu);
  const bugun = useBugun();
  const kapsam = (s: string) => !santiyeId || s === santiyeId;
  return {
    bugunYapildi: kontroller.some((k) => k.tarih === bugun && kapsam(k.santiyeId)),
    sgkBekleyen: olaylar.filter((o) => kapsam(o.santiyeId) && o.tur === "kaza" && !o.sgkBildirildi).length,
  };
}

export function IsgEkrani() {
  const { rol } = useDurum();
  const bugun = useBugun();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const [sekme, setSekme] = React.useState<Sekme>("kontrol");
  const [santiye, setSantiye] = React.useState("hepsi");
  const santiyeId = rol === "sef" ? sefSantiye : santiye === "hepsi" ? undefined : santiye;
  const kontroller = useDepo(isgKontrolDeposu);
  const olaylar = useDepo(olayDeposu);
  const dokumler = useDepo(dokumDeposu);
  const kapsam = <T extends { santiyeId: string }>(l: T[]) => l.filter((x) => !santiyeId || x.santiyeId === santiyeId);
  const santiyeler = santiyeListesi().filter((s) => !santiyeId || s.id === santiyeId);
  const bugunYapilmayan = santiyeler.filter((s) => !kontroller.some((k) => k.santiyeId === s.id && k.tarih === bugun)).length;
  const sgkBekleyen = kapsam(olaylar).filter((o) => o.tur === "kaza" && !o.sgkBildirildi).length;
  const son30 = kapsam(olaylar).filter((o) => gunFarki(o.tarih, bugun) <= 30);
  const bekleyenKirim = kapsam(dokumler).filter((d) => d.dokuldu && ((!d.kirim7 && gunFarki(gunEkle(d.tarih, 7), bugun) >= 0) || (!d.kirim28 && gunFarki(gunEkle(d.tarih, 28), bugun) >= 0))).length;

  return (
    <>
      <EkranBasligi baslik="İSG ve kalite" aciklama="Günlük İSG kontrolü, kaza kaydı, KKD zimmeti ve beton döküm kontrolü" />
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Ozet etiket="Bugünkü İSG kontrolü" deger={bugunYapilmayan ? `${bugunYapilmayan} eksik` : "Tamam"} vurgu={bugunYapilmayan > 0} onClick={() => setSekme("kontrol")} />
        <Ozet etiket="Son 30 gün kaza / ramak kala" deger={`${son30.filter((o) => o.tur === "kaza").length} / ${son30.filter((o) => o.tur === "ramak-kala").length}`} onClick={() => setSekme("olay")} />
        <Ozet etiket="SGK bildirimi bekleyen" deger={String(sgkBekleyen)} vurgu={sgkBekleyen > 0} onClick={() => setSekme("olay")} />
        <Ozet etiket="Bekleyen kırım sonucu" deger={String(bekleyenKirim)} vurgu={bekleyenKirim > 0} onClick={() => setSekme("dokum")} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="grid w-full grid-cols-2 gap-1 rounded-lg bg-secondary p-1 sm:flex sm:w-auto" role="tablist" aria-label="Bölüm">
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

      <div className="mt-4">
        {sekme === "kontrol" && <KontrolBolumu santiyeId={santiyeId} />}
        {sekme === "olay" && <OlayBolumu santiyeId={santiyeId} />}
        {sekme === "kkd" && <KkdBolumu santiyeId={santiyeId} />}
        {sekme === "dokum" && <DokumBolumu santiyeId={santiyeId} />}
      </div>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}

function Ozet({ etiket, deger, vurgu, onClick }: { etiket: string; deger: string; vurgu?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-xl border bg-card p-3 text-left sm:p-4", vurgu && "border-destructive/50 bg-destructive/5")}>
      <div className="text-xs font-medium text-muted-foreground sm:text-sm">{etiket}</div>
      <div className={cn("mt-1 font-display text-2xl font-bold tabular sm:text-3xl", vurgu && "text-destructive")}>{deger}</div>
    </button>
  );
}

function FotoSecici({ santiyeId, foto, setFoto, etiket }: { santiyeId: string; foto: string[]; setFoto: (f: string[]) => void; etiket: string }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [yukleniyor, setYukleniyor] = React.useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple hidden onChange={async (e) => {
        const l = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (!l.length) return;
        setYukleniyor(true);
        const url = await damgaliFotolar(l, santiyeBul(santiyeId)?.ad ?? "");
        setFoto([...foto, ...url]);
        setYukleniyor(false);
      }} />
      <Button type="button" size="sm" variant="outline" onClick={() => ref.current?.click()}>
        {yukleniyor ? <Loader2 className="animate-spin" /> : <ImagePlus />}{etiket}
      </Button>
      {foto.map((u) => (
        <span key={u} className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt="Eklenen fotoğraf" className="size-12 rounded-md border object-cover" />
          <button type="button" onClick={() => setFoto(foto.filter((x) => x !== u))} className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-black/70 text-white" aria-label="Fotoğrafı sil"><X className="size-3" /></button>
        </span>
      ))}
    </div>
  );
}

// ---------------- Günlük İSG kontrolü ----------------
function KontrolBolumu({ santiyeId }: { santiyeId?: string }) {
  const { rol } = useDurum();
  const bugun = useBugun();
  const kontroller = useDepo(isgKontrolDeposu);
  const [acik, setAcik] = React.useState<string | null>(null);
  const santiyeler = santiyeListesi().filter((s) => !santiyeId || s.id === santiyeId);
  const gecmis = kontroller.filter((k) => !santiyeId || k.santiyeId === santiyeId).sort((a, b) => b.tarih.localeCompare(a.tarih) || b.saat.localeCompare(a.saat));

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {santiyeler.map((s) => {
          const k = kontroller.find((x) => x.santiyeId === s.id && x.tarih === bugun);
          const o = k && kontrolOzeti(k);
          return (
            <Card key={s.id} className={cn(!k && "border-warning/60")}>
              <CardContent className="flex flex-wrap items-center gap-3">
                <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", k ? "bg-success/12 text-success" : "bg-warning/15 text-warning")}>
                  {k ? <ShieldCheck className="size-5" /> : <AlertTriangle className="size-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{s.ad}</div>
                  <div className="text-sm text-muted-foreground">
                    {k && o ? <>Bugün {k.saat} · {k.yapan} · {o.uygunsuz ? <span className="font-semibold text-destructive">{o.uygunsuz} uygunsuz</span> : "hepsi uygun"}</> : "Bugün kontrol yapılmadı"}
                  </div>
                </div>
                {!k && rol !== "muhasebe" && <Button onClick={() => setAcik(s.id)}><ClipboardCheck />Kontrolü başlat</Button>}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader><CardTitle>Geçmiş kontroller</CardTitle><CardDescription>Uygunsuz maddeler fotoğraflı göreve dönüşür</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y">
            {gecmis.slice(0, 12).map((k) => {
              const o = kontrolOzeti(k);
              const uygunsuzlar = ISG_MADDELERI.filter((m) => k.cevaplar[m.id]?.durum === "uygunsuz");
              return (
                <li key={k.id} className="py-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold">{tarihMetni(k.tarih)} · {k.saat}</span>
                    {o.uygunsuz ? <Badge variant="danger">{o.uygunsuz} uygunsuz</Badge> : <Badge variant="success">Hepsi uygun</Badge>}
                  </div>
                  <div className="text-muted-foreground">{!santiyeId && `${santiyeBul(k.santiyeId)?.ad} · `}{k.yapan}</div>
                  {uygunsuzlar.map((m) => (
                    <div key={m.id} className="mt-1.5 rounded-lg bg-destructive/5 p-2">
                      <div className="font-medium text-destructive">{m.ad}</div>
                      {k.cevaplar[m.id]?.not && <div>{k.cevaplar[m.id]?.not}</div>}
                      {k.cevaplar[m.id]?.gorevId && <div className="text-xs text-muted-foreground">Görev açıldı</div>}
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
      {acik && <KontrolPenceresi key={acik} santiyeId={acik} onKapat={() => setAcik(null)} />}
    </div>
  );
}

function KontrolPenceresi({ santiyeId, onKapat }: { santiyeId: string; onKapat: () => void }) {
  const { rol, gorevEkle } = useDurum();
  const [cevaplar, setCevaplar] = React.useState<Partial<Record<IsgMaddeId, IsgCevap>>>({});
  const [sorumlu, setSorumlu] = React.useState("");
  const yanitli = ISG_MADDELERI.filter((m) => cevaplar[m.id]).length;
  const uygunsuz = ISG_MADDELERI.filter((m) => cevaplar[m.id]?.durum === "uygunsuz");
  const tamam = yanitli === ISG_MADDELERI.length && uygunsuz.every((m) => cevaplar[m.id]?.not?.trim());
  const degistir = (id: IsgMaddeId, c: Partial<IsgCevap>) => setCevaplar((x) => ({ ...x, [id]: { ...(x[id] ?? { durum: "uygun" }), ...c } }));

  const kaydet = () => {
    const bugun = bugunISO();
    const yapan = rolKullanici(rol);
    const son: Partial<Record<IsgMaddeId, IsgCevap>> = { ...cevaplar };
    uygunsuz.forEach((m) => {
      const c = cevaplar[m.id]!;
      const gorevId = yeniId("g");
      const g: Gorev = {
        id: gorevId, santiyeId, tur: "eksik", baslik: `İSG: ${c.not!.trim()}`, yer: m.ad, sorumlu: sorumlu.trim() || yapan, sonTarih: bugun, durum: "acik", acil: true,
        olusturan: yapan, olusturma: bugun, not: "Günlük İSG kontrolünden açıldı; düzelene kadar o bölgede çalışılmamalı.",
        fotoOnce: c.fotoUrl?.length ?? 0, fotoSonra: 0, fotoUrl: c.fotoUrl ?? [],
      };
      gorevEkle(g);
      urldenBlob(c.fotoUrl).then((fotolar) => kaydiGonder({ tur: "gorev", ozet: g.baslik, veri: { ...g, fotoUrl: [] }, fotolar }));
      son[m.id] = { ...c, gorevId };
    });
    const kontrol: IsgKontrol = { id: yeniId("ik"), santiyeId, tarih: bugun, saat: saatSimdi(), yapan, cevaplar: son };
    isgKontrolDeposu.ayarla((l) => [kontrol, ...l]);
    void kaydiGonder({ tur: "isg", ozet: `${santiyeBul(santiyeId)?.ad ?? ""} · ${uygunsuz.length ? `${uygunsuz.length} uygunsuz` : "hepsi uygun"}`, veri: kontrol });
    onKapat();
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Günlük İSG kontrolü</DialogTitle>
        <DialogDescription>{santiyeBul(santiyeId)?.ad} · {yanitli}/{ISG_MADDELERI.length} madde. Uygunsuz madde acil göreve döner.</DialogDescription>
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setCevaplar((x) => Object.fromEntries(ISG_MADDELERI.map((m) => [m.id, x[m.id] ?? { durum: "uygun" }])))}>
          <Check />Kalanların hepsi uygun
        </Button>
        <ul className="mt-3 divide-y">
          {ISG_MADDELERI.map((m) => {
            const c = cevaplar[m.id];
            return (
              <li key={m.id} className="py-3">
                <div className="text-[15px] font-medium">{m.ad}</div>
                <div className="mt-2 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={m.ad}>
                  {([["uygun", "Uygun", Check], ["uygunsuz", "Uygunsuz", X], ["yok", "Yok", Minus]] as const).map(([d, ad, Ikon]) => (
                    <button key={d} type="button" role="radio" aria-checked={c?.durum === d} onClick={() => degistir(m.id, { durum: d })}
                      className={cn("flex h-11 items-center justify-center gap-1.5 rounded-lg border text-sm font-semibold",
                        c?.durum === d && d === "uygun" && "border-success bg-success/12 text-success",
                        c?.durum === d && d === "uygunsuz" && "border-destructive bg-destructive/10 text-destructive",
                        c?.durum === d && d === "yok" && "border-foreground/30 bg-muted")}>
                      <Ikon className="size-4" />{ad}
                    </button>
                  ))}
                </div>
                {c?.durum === "uygunsuz" && (
                  <div className="mt-2 space-y-2 rounded-lg bg-destructive/5 p-2.5">
                    <Input aria-label="Uygunsuzluk açıklaması" value={c.not ?? ""} onChange={(e) => degistir(m.id, { not: e.target.value })} placeholder="Ne gördünüz? Örn: 5. kat boşluğunda korkuluk yok" />
                    <FotoSecici santiyeId={santiyeId} foto={c.fotoUrl ?? []} setFoto={(f) => degistir(m.id, { fotoUrl: f })} etiket="Fotoğraf" />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {uygunsuz.length > 0 && (
          <div className="mt-2 space-y-2">
            <Label htmlFor="isg-sorumlu">Düzeltecek kişi veya taşeron</Label>
            <Input id="isg-sorumlu" value={sorumlu} onChange={(e) => setSorumlu(e.target.value)} placeholder="Boş kalırsa kontrolü yapan" />
          </div>
        )}
        <Button size="xl" className="mt-4 w-full" disabled={!tamam} onClick={kaydet}>
          <ShieldCheck />{uygunsuz.length ? `Kaydet ve ${uygunsuz.length} acil görev aç` : "Kontrolü kaydet"}
        </Button>
        {!tamam && yanitli === ISG_MADDELERI.length && <p className="mt-2 text-center text-sm text-muted-foreground">Uygunsuz maddeler için kısa açıklama yazın.</p>}
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Kaza ve ramak kala ----------------
function OlayBolumu({ santiyeId }: { santiyeId?: string }) {
  const { rol } = useDurum();
  const bugun = useBugun();
  const olaylar = useDepo(olayDeposu);
  const [yeni, setYeni] = React.useState(false);
  const [tutanak, setTutanak] = React.useState<Olay | null>(null);
  const liste = olaylar.filter((o) => !santiyeId || o.santiyeId === santiyeId).sort((a, b) => b.tarih.localeCompare(a.tarih));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent p-3 text-sm text-accent-foreground">
        <span>İş kazası kolluğa hemen, SGK’ya kazadan sonraki 3 iş günü içinde bildirilir. Ramak kalaları da yazın: kazayı önlemenin en ucuz yolu.</span>
        {rol !== "muhasebe" && <Button onClick={() => setYeni(true)}><Siren />Olay bildir</Button>}
      </div>
      {liste.length === 0 && <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">Kayıtlı olay yok.</div>}
      {liste.map((o) => {
        const sonGun = sgkSonGun(o.tarih);
        const kalan = gunFarki(bugun, sonGun);
        return (
          <Card key={o.id} className={cn(o.tur === "kaza" && !o.sgkBildirildi && "border-destructive/50")}>
            <CardContent>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={o.tur === "kaza" ? "danger" : "warning"}>{o.tur === "kaza" ? "İş kazası" : "Ramak kala"}</Badge>
                <Badge variant="outline">{YARALANMA_ADI[o.yaralanma]}</Badge>
                <span className="ml-auto text-sm text-muted-foreground">{tarihMetni(o.tarih)} · {o.saat}</span>
              </div>
              <h2 className="mt-2 text-lg leading-snug font-semibold">{o.yer}{o.kisi ? ` · ${o.kisi}` : ""}</h2>
              {!santiyeId && <div className="text-sm text-muted-foreground">{santiyeBul(o.santiyeId)?.ad}</div>}
              <p className="mt-1.5 text-sm">{o.aciklama}</p>
              <p className="mt-1.5 text-sm"><span className="font-semibold">Alınan önlem:</span> {o.onlem}</p>
              {o.tur === "kaza" && (
                o.sgkBildirildi ? (
                  <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-success"><CheckCircle2 className="size-4" />SGK’ya bildirildi: {tarihMetni(o.sgkBildirildi)}</p>
                ) : (
                  <div className="mt-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">
                    <div className="font-semibold text-destructive">
                      {kalan < 0 ? `SGK bildirim süresi ${-kalan} gün önce doldu` : `SGK bildirimi için son gün: ${gunAdi(sonGun)}${kalan === 0 ? " (bugün)" : ""}`}
                    </div>
                    <div className="mt-0.5 text-muted-foreground">e-Sigorta’daki iş kazası bildirimi ekranından yapılır. Arada resmi tatil varsa süre uzar; muhasebe ve İSG uzmanıyla teyit edin.</div>
                    {rol !== "sef" ? (
                      <Button size="sm" className="mt-2" onClick={() => olayDeposu.ayarla((l) => l.map((x) => (x.id === o.id ? { ...x, sgkBildirildi: bugunISO() } : x)))}><Check />Bildirildi olarak işaretle</Button>
                    ) : (
                      <div className="mt-1 font-medium">Bildirimi muhasebe veya patron yapar; kayıt onlara bildirim olarak gitti.</div>
                    )}
                  </div>
                )
              )}
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setTutanak(o)}><FileText />Tutanağı aç</Button>
            </CardContent>
          </Card>
        );
      })}
      {yeni && <OlayPenceresi varsayilanSantiye={santiyeId ?? santiyeListesi()[0].id} santiyeSabit={rol === "sef"} onKapat={() => setYeni(false)} />}
      {tutanak && <TutanakPenceresi olay={tutanak} onKapat={() => setTutanak(null)} />}
    </div>
  );
}

function OlayPenceresi({ varsayilanSantiye, santiyeSabit, onKapat }: { varsayilanSantiye: string; santiyeSabit: boolean; onKapat: () => void }) {
  const { rol } = useDurum();
  const [tur, setTur] = React.useState<Olay["tur"]>("ramak-kala");
  const [santiyeId, setSantiyeId] = React.useState(varsayilanSantiye);
  const [tarih, setTarih] = React.useState(() => bugunISO());
  const [saat, setSaat] = React.useState(() => saatSimdi());
  const [yer, setYer] = React.useState("");
  const [kisi, setKisi] = React.useState("");
  const [aciklama, setAciklama] = React.useState("");
  const [yaralanma, setYaralanma] = React.useState<Yaralanma>("yok");
  const [onlem, setOnlem] = React.useState("");
  const [tanik, setTanik] = React.useState("");
  const [foto, setFoto] = React.useState<string[]>([]);
  const tamam = yer.trim() && aciklama.trim() && onlem.trim() && (tur === "ramak-kala" || kisi.trim());
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Olay bildir</DialogTitle>
        <DialogDescription>Kaza olduysa önce yaralıya müdahale edin ve 112’yi arayın. Kaydı sonra tamamlayabilirsiniz.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (!tamam) return;
          const olay: Olay = {
            id: yeniId("o"), santiyeId, tur, tarih, saat, yer: yer.trim(), ...(kisi.trim() ? { kisi: kisi.trim() } : {}), aciklama: aciklama.trim(),
            yaralanma: tur === "ramak-kala" ? "yok" : yaralanma, onlem: onlem.trim(), ...(tanik.trim() ? { tanik: tanik.trim() } : {}), kaydeden: rolKullanici(rol), fotoUrl: foto,
          };
          olayDeposu.ayarla((l) => [olay, ...l]);
          urldenBlob(foto).then((fotolar) => kaydiGonder({ tur: "olay", ozet: `${tur === "kaza" ? "İş kazası" : "Ramak kala"} · ${olay.yer}`, veri: { ...olay, fotoUrl: [] }, fotolar }));
          onKapat();
        }}>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Olay türü">
            {([["ramak-kala", "Ramak kala", "Kimse yaralanmadı"], ["kaza", "İş kazası", "Yaralanan var"]] as const).map(([d, ad, alt]) => (
              <button key={d} type="button" role="radio" aria-checked={tur === d} onClick={() => setTur(d)}
                className={cn("rounded-xl border p-2.5 text-left", tur === d && (d === "kaza" ? "border-destructive bg-destructive/10 text-destructive" : "border-primary bg-accent text-accent-foreground"))}>
                <div className="font-semibold">{ad}</div><div className="text-xs opacity-80">{alt}</div>
              </button>
            ))}
          </div>
          {!santiyeSabit && (
            <NativeSelect aria-label="Şantiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
              {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="ol-tarih">Tarih</Label><Input id="ol-tarih" type="date" max={bugunISO()} value={tarih} onChange={(e) => setTarih(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="ol-saat">Saat</Label><Input id="ol-saat" type="time" value={saat} onChange={(e) => setSaat(e.target.value)} /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="ol-yer">Yer</Label><Input id="ol-yer" value={yer} onChange={(e) => setYer(e.target.value)} placeholder="Örn: 3. kat sıva iskelesi" /></div>
          {tur === "kaza" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="ol-kisi">Kazazede</Label><Input id="ol-kisi" value={kisi} onChange={(e) => setKisi(e.target.value)} placeholder="Ad soyad (firma)" /></div>
              <div className="space-y-2">
                <Label htmlFor="ol-yara">Yaralanma</Label>
                <NativeSelect id="ol-yara" value={yaralanma} onChange={(e) => setYaralanma(e.target.value as Yaralanma)}>
                  {(Object.keys(YARALANMA_ADI) as Yaralanma[]).map((y) => <option key={y} value={y}>{YARALANMA_ADI[y]}</option>)}
                </NativeSelect>
              </div>
            </div>
          )}
          <div className="space-y-2"><Label htmlFor="ol-ac">Ne oldu?</Label><Textarea id="ol-ac" value={aciklama} onChange={(e) => setAciklama(e.target.value)} className="min-h-20" /></div>
          <div className="space-y-2"><Label htmlFor="ol-onlem">Alınan / alınacak önlem</Label><Textarea id="ol-onlem" value={onlem} onChange={(e) => setOnlem(e.target.value)} className="min-h-16" /></div>
          <div className="space-y-2"><Label htmlFor="ol-tanik">Tanık (varsa)</Label><Input id="ol-tanik" value={tanik} onChange={(e) => setTanik(e.target.value)} /></div>
          <FotoSecici santiyeId={santiyeId} foto={foto} setFoto={setFoto} etiket="Olay yeri fotoğrafı" />
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}>Kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TutanakPenceresi({ olay: o, onKapat }: { olay: Olay; onKapat: () => void }) {
  const s = santiyeBul(o.santiyeId);
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>{o.tur === "kaza" ? "İş kazası tespit tutanağı" : "Ramak kala olay bildirimi"}</DialogTitle>
        <DialogDescription>İmzalı çıktısını İSG dosyasında saklayın.</DialogDescription>
        <div data-yazdir className="mt-4 rounded-xl border bg-white p-5 text-[13px] text-neutral-900">
          <div className="border-b pb-3">
            <div className="text-base font-bold">{o.tur === "kaza" ? "İŞ KAZASI TESPİT TUTANAĞI" : "RAMAK KALA OLAY BİLDİRİMİ"}</div>
            <div>{sirketBilgisi().ad}</div>
            <div>{s?.ad} · {s?.konum}</div>
          </div>
          <dl className="mt-3 grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-1.5">
            <dt className="font-semibold">Tarih / saat</dt><dd>{tarihMetni(o.tarih)} · {o.saat}</dd>
            <dt className="font-semibold">Olay yeri</dt><dd>{o.yer}</dd>
            {o.kisi && <><dt className="font-semibold">Kazazede</dt><dd>{o.kisi}</dd></>}
            <dt className="font-semibold">Yaralanma</dt><dd>{YARALANMA_ADI[o.yaralanma]}</dd>
            <dt className="font-semibold">Olayın oluşu</dt><dd>{o.aciklama}</dd>
            <dt className="font-semibold">Alınan önlem</dt><dd>{o.onlem}</dd>
            {o.tanik && <><dt className="font-semibold">Tanık</dt><dd>{o.tanik}</dd></>}
            <dt className="font-semibold">Kaydeden</dt><dd>{o.kaydeden}</dd>
            {o.tur === "kaza" && <><dt className="font-semibold">SGK bildirimi</dt><dd>{o.sgkBildirildi ? tarihMetni(o.sgkBildirildi) : `Yapılmadı (son gün ${tarihMetni(sgkSonGun(o.tarih))})`}</dd></>}
          </dl>
          <div className="mt-8 grid grid-cols-3 gap-4 text-center text-[12px]">
            {["Şantiye şefi", o.tur === "kaza" ? "Kazazede" : "Bildiren", "Tanık / İSG uzmanı"].map((x) => (
              <div key={x}><div className="h-12 border-b border-neutral-400" /><div className="mt-1">{x}</div></div>
            ))}
          </div>
        </div>
        <Button size="lg" className="mt-4 w-full" onClick={yazdir}><Printer />Yazdır / PDF kaydet</Button>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- KKD zimmeti ----------------
function KkdBolumu({ santiyeId }: { santiyeId?: string }) {
  const { rol } = useDurum();
  const zimmetler = useDepo(zimmetDeposu);
  const [yeni, setYeni] = React.useState<{ santiyeId: string; calisan?: string; gorevi?: string } | null>(null);
  const [tutanak, setTutanak] = React.useState<KkdZimmet | null>(null);
  const liste = zimmetler.filter((z) => !santiyeId || z.santiyeId === santiyeId).sort((a, b) => b.tarih.localeCompare(a.tarih));
  const eksik = Object.entries(ISG_CALISANLARI)
    .filter(([s]) => !santiyeId || s === santiyeId)
    .flatMap(([s, l]) => l.filter((c) => !zimmetler.some((z) => z.santiyeId === s && z.calisan === c.ad)).map((c) => ({ ...c, santiyeId: s })));
  const varsayilan = santiyeId ?? santiyeListesi()[0].id;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Verilen kişisel koruyucu donanımı çalışanın imzasıyla kayda alın.</p>
        {rol !== "muhasebe" && <Button onClick={() => setYeni({ santiyeId: varsayilan })}><HardHat />Zimmet ver</Button>}
      </div>
      {eksik.length > 0 && (
        <Card className="border-warning/60">
          <CardContent>
            <div className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-5 text-warning" />Zimmet kaydı olmayan {eksik.length} çalışan</div>
            <ul className="mt-2 flex flex-wrap gap-2">
              {eksik.map((c) => (
                <li key={c.santiyeId + c.ad}>
                  <Button size="sm" variant="outline" onClick={() => setYeni({ santiyeId: c.santiyeId, calisan: c.ad, gorevi: c.gorevi })} disabled={rol === "muhasebe"}>
                    <Plus />{c.ad}
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {liste.map((z) => (
          <Card key={z.id}>
            <CardContent>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{z.calisan}</div>
                  <div className="text-sm text-muted-foreground">{z.gorevi}{!santiyeId && ` · ${santiyeBul(z.santiyeId)?.ad}`}</div>
                </div>
                <Badge variant={z.imza ? "success" : "secondary"}>{z.imza ? "İmzalı" : "İmza kâğıtta"}</Badge>
              </div>
              <ul className="mt-2 flex flex-wrap gap-1.5">{z.malzemeler.map((m) => <li key={m}><Badge variant="outline">{m}</Badge></li>)}</ul>
              <div className="mt-2 flex items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>{tarihMetni(z.tarih)} · Veren: {z.veren}</span>
                <Button size="sm" variant="ghost" onClick={() => setTutanak(z)}><Printer />Tutanak</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {yeni && <ZimmetPenceresi key={yeni.santiyeId + (yeni.calisan ?? "")} bilgi={yeni} santiyeSabit={rol === "sef"} onKapat={() => setYeni(null)} />}
      {tutanak && (
        <Dialog open onOpenChange={(a) => !a && setTutanak(null)}>
          <DialogContent className="max-w-xl">
            <DialogTitle>KKD zimmet tutanağı</DialogTitle>
            <DialogDescription>{tutanak.calisan} · {tarihMetni(tutanak.tarih)}</DialogDescription>
            <div data-yazdir className="mt-4 rounded-xl border bg-white p-5 text-[13px] text-neutral-900">
              <div className="border-b pb-3">
                <div className="text-base font-bold">KİŞİSEL KORUYUCU DONANIM ZİMMET TUTANAĞI</div>
                <div>{sirketBilgisi().ad} · {santiyeBul(tutanak.santiyeId)?.ad}</div>
              </div>
              <p className="mt-3">Aşağıda listelenen kişisel koruyucu donanımları sağlam ve eksiksiz teslim aldım. Kullanımı konusunda bilgilendirildim; çalışırken kullanacağımı, kaybolur veya hasar görürse bildireceğimi kabul ederim.</p>
              <dl className="mt-3 grid grid-cols-[8rem_minmax(0,1fr)] gap-x-3 gap-y-1">
                <dt className="font-semibold">Çalışan</dt><dd>{tutanak.calisan} ({tutanak.gorevi})</dd>
                <dt className="font-semibold">Teslim tarihi</dt><dd>{tarihMetni(tutanak.tarih)}</dd>
                <dt className="font-semibold">Teslim eden</dt><dd>{tutanak.veren}</dd>
              </dl>
              <ol className="mt-3 list-decimal pl-5">{tutanak.malzemeler.map((m) => <li key={m}>{m}</li>)}</ol>
              <div className="mt-6 grid grid-cols-2 gap-6 text-center text-[12px]">
                <div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {tutanak.imza ? <img src={tutanak.imza} alt="Çalışan imzası" className="mx-auto h-14" /> : <div className="h-14" />}
                  <div className="border-t border-neutral-400 pt-1">Teslim alan</div>
                </div>
                <div><div className="h-14" /><div className="border-t border-neutral-400 pt-1">Teslim eden</div></div>
              </div>
            </div>
            <Button size="lg" className="mt-4 w-full" onClick={yazdir}><Printer />Yazdır / PDF kaydet</Button>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function ZimmetPenceresi({ bilgi, santiyeSabit, onKapat }: { bilgi: { santiyeId: string; calisan?: string; gorevi?: string }; santiyeSabit: boolean; onKapat: () => void }) {
  const { rol } = useDurum();
  const [santiyeId, setSantiyeId] = React.useState(bilgi.santiyeId);
  const [calisan, setCalisan] = React.useState(bilgi.calisan ?? "");
  const [gorevi, setGorevi] = React.useState(bilgi.gorevi ?? "");
  const [malzemeler, setMalzemeler] = React.useState<string[]>(["Baret", "İş ayakkabısı", "Reflektörlü yelek"]);
  const [imza, setImza] = React.useState<string | null>(null);
  const calisanlar = ISG_CALISANLARI[santiyeId] ?? [];
  const tamam = calisan.trim() && malzemeler.length;
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>KKD zimmeti</DialogTitle>
        <DialogDescription>Verilenleri işaretleyin, çalışan ekrana imzasını atsın.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (!tamam) return;
          const z: KkdZimmet = { id: yeniId("z"), santiyeId, calisan: calisan.trim(), gorevi: gorevi.trim() || "—", malzemeler, tarih: bugunISO(), veren: rolKullanici(rol), ...(imza ? { imza } : {}) };
          zimmetDeposu.ayarla((l) => [z, ...l]);
          void kaydiGonder({ tur: "zimmet", ozet: `${z.calisan} · ${z.malzemeler.length} donanım`, veri: z });
          onKapat();
        }}>
          {!santiyeSabit && (
            <NativeSelect aria-label="Şantiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
              {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="z-ad">Çalışan</Label>
              <Input id="z-ad" list="z-calisanlar" value={calisan} onChange={(e) => { setCalisan(e.target.value); const c = calisanlar.find((x) => x.ad === e.target.value); if (c) setGorevi(c.gorevi); }} />
              <datalist id="z-calisanlar">{calisanlar.map((c) => <option key={c.ad} value={c.ad} />)}</datalist>
            </div>
            <div className="space-y-2"><Label htmlFor="z-gorev">Görevi</Label><Input id="z-gorev" value={gorevi} onChange={(e) => setGorevi(e.target.value)} /></div>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Verilen donanım</legend>
            <div className="flex flex-wrap gap-2">
              {KKD_TURLERI.map((m) => {
                const secili = malzemeler.includes(m);
                return (
                  <button key={m} type="button" aria-pressed={secili} onClick={() => setMalzemeler(secili ? malzemeler.filter((x) => x !== m) : [...malzemeler, m])}
                    className={cn("inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold", secili ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground")}>
                    {secili && <Check className="size-4" />}{m}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <ImzaAlani onDegis={setImza} />
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}>Zimmeti kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Parmakla imza: dokunmatik ekranda çizilir, PNG olarak saklanır */
function ImzaAlani({ onDegis }: { onDegis: (png: string | null) => void }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const ciziyor = React.useRef(false);
  const [bos, setBos] = React.useState(true);
  const nokta = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold">Çalışan imzası</span>
        {!bos && (
          <Button type="button" size="sm" variant="ghost" onClick={() => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setBos(true); onDegis(null); }}>
            <Eraser />Temizle
          </Button>
        )}
      </div>
      <canvas ref={ref} width={600} height={180} aria-label="İmza alanı" className="h-28 w-full touch-none rounded-xl border-2 border-dashed bg-white"
        onPointerDown={(e) => {
          const ctx = ref.current!.getContext("2d")!;
          const p = nokta(e);
          ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = "#111";
          ctx.beginPath(); ctx.moveTo(p.x, p.y);
          ciziyor.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!ciziyor.current) return;
          const ctx = ref.current!.getContext("2d")!;
          const p = nokta(e);
          ctx.lineTo(p.x, p.y); ctx.stroke();
        }}
        onPointerUp={() => {
          if (!ciziyor.current) return;
          ciziyor.current = false;
          setBos(false);
          onDegis(ref.current!.toDataURL("image/png"));
        }}
      />
      {bos && <p className="mt-1 text-xs text-muted-foreground">İmza atılmazsa kâğıt tutanağa imza alınır.</p>}
    </div>
  );
}

// ---------------- Beton döküm ve numune ----------------
function DokumBolumu({ santiyeId }: { santiyeId?: string }) {
  const { rol } = useDurum();
  const bugun = useBugun();
  const dokumler = useDepo(dokumDeposu);
  const [yeni, setYeni] = React.useState(false);
  const [sonuc, setSonuc] = React.useState<{ d: Dokum; gun: 7 | 28 } | null>(null);
  const kapsam = dokumler.filter((d) => !santiyeId || d.santiyeId === santiyeId);
  const planli = kapsam.filter((d) => !d.dokuldu).sort((a, b) => a.tarih.localeCompare(b.tarih));
  const dokulen = kapsam.filter((d) => d.dokuldu).sort((a, b) => b.tarih.localeCompare(a.tarih));
  const guncelle = (id: string, degisen: Partial<Dokum>) => dokumDeposu.ayarla((l) => l.map((x) => (x.id === id ? { ...x, ...degisen } : x)));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Döküm öncesi kontrol listesi tamamlanmadan döküm onaylanmaz; numune kırım tarihleri kendiliğinden takip edilir.</p>
        {rol !== "muhasebe" && <Button onClick={() => setYeni(true)}><Plus />Döküm planla</Button>}
      </div>

      {planli.map((d) => {
        const isaretli = DOKUM_MADDELERI.filter((m) => d.kontrol[m.id]).length;
        const hazir = isaretli === DOKUM_MADDELERI.length;
        const n = onerilenNumune(d.hacimM3);
        const kalan = gunFarki(bugun, d.tarih);
        return (
          <Card key={d.id} className={cn(!hazir && kalan <= 1 && "border-warning/60")}>
            <CardContent>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={hazir ? "success" : "warning"}>{hazir ? "Döküme hazır" : `${DOKUM_MADDELERI.length - isaretli} madde eksik`}</Badge>
                <span className="ml-auto text-sm font-semibold text-muted-foreground">{gunAdi(d.tarih)}{kalan === 0 ? " (bugün)" : kalan === 1 ? " (yarın)" : ""}</span>
              </div>
              <h2 className="mt-2 text-lg leading-snug font-semibold">{d.mahal}</h2>
              <div className="text-sm text-muted-foreground">{d.sinif} · {fmtSayi(d.hacimM3)} m³ · {d.tedarikci}{!santiyeId && ` · ${santiyeBul(d.santiyeId)?.ad}`}</div>
              <Progress value={(isaretli / DOKUM_MADDELERI.length) * 100} className="mt-3 h-2" barClassName={hazir ? "bg-success" : undefined} />
              <ul className="mt-3 space-y-1">
                {DOKUM_MADDELERI.map((m) => (
                  <li key={m.id}>
                    <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm hover:bg-muted">
                      <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={!!d.kontrol[m.id]} disabled={rol === "muhasebe"}
                        onChange={(e) => guncelle(d.id, { kontrol: { ...d.kontrol, [m.id]: e.target.checked } })} />
                      <span className={cn(d.kontrol[m.id] && "text-muted-foreground line-through")}>{m.ad}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-2 rounded-lg bg-muted p-2.5 text-sm">
                Önerilen numune: <span className="font-semibold">{n.toplam} adet</span> ({n.yedi}’si 7, {n.yirmiSekiz}’sı 28 günde kırılır) · {n.not}. Laboratuvar ve yapı denetimle teyit edin.
              </p>
              {rol !== "muhasebe" && (
                <Button className="mt-3" disabled={!hazir} onClick={() => guncelle(d.id, { dokuldu: true, numuneSayisi: n.toplam })}><CheckCircle2 />Döküldü, numuneler alındı</Button>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Card>
        <CardHeader><CardTitle>Numune ve kırım takibi</CardTitle><CardDescription>7 ve 28 günlük basınç dayanımı (küp, MPa)</CardDescription></CardHeader>
        <CardContent>
          <ul className="divide-y">
            {dokulen.map((d) => {
              const fck = BETON_SINIFLARI[d.sinif] ?? 30;
              const deg = kirimDegerlendir(d.kirim28, fck);
              const yedi = kirimDegerlendir(d.kirim7, fck);
              return (
                <li key={d.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{d.mahal}</div>
                      <div className="text-muted-foreground">{tarihMetni(d.tarih)} · {d.sinif} · {fmtSayi(d.hacimM3)} m³ · {d.numuneSayisi ?? "?"} numune{!santiyeId && ` · ${santiyeBul(d.santiyeId)?.ad}`}</div>
                    </div>
                    {deg && <Badge variant={deg.uygun ? "success" : "danger"}>{deg.uygun ? "28 gün uygun" : "28 gün düşük"}</Badge>}
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {([[7, d.kirim7, yedi], [28, d.kirim28, deg]] as const).map(([gun, l, ozet]) => {
                      const tarih = gunEkle(d.tarih, gun);
                      const geldi = gunFarki(tarih, bugun) >= 0;
                      return (
                        <div key={gun} className={cn("rounded-lg border p-2.5", !l && geldi && "border-warning/60 bg-warning/5")}>
                          <div className="text-xs text-muted-foreground">{gun} gün · {tarihMetni(tarih).split(" ").slice(0, 2).join(" ")}</div>
                          {l && ozet ? (
                            <div className="font-semibold tabular">Ort. {fmtSayi(Math.round(ozet.ort * 10) / 10)} MPa{gun === 7 && <span className="font-normal text-muted-foreground"> · sınıf dayanımının %{Math.round((ozet.ort / fck) * 100)}’i</span>}</div>
                          ) : geldi ? (
                            rol !== "muhasebe" ? <Button size="sm" variant="outline" className="mt-1" onClick={() => setSonuc({ d, gun })}>Sonucu gir</Button> : <div className="font-semibold text-warning">Sonuç bekleniyor</div>
                          ) : (
                            <div className="text-muted-foreground">{gunFarki(bugun, tarih)} gün sonra</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {deg && !deg.uygun && <p className="mt-2 text-destructive">Ortalama {fmtSayi(fck + 4)} MPa’nın altında ya da tek sonuç {fmtSayi(fck - 4)} MPa’dan düşük. Yapı denetim ve laboratuvarla karot kararını konuşun.</p>}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Uygunluk kontrolü basitleştirilmiştir (ortalama ≥ fck+4, her sonuç ≥ fck−4). Resmi değerlendirmeyi laboratuvar ve yapı denetim yapar.</p>
        </CardContent>
      </Card>

      {yeni && <DokumPenceresi varsayilanSantiye={santiyeId ?? santiyeListesi()[0].id} santiyeSabit={rol === "sef"} onKapat={() => setYeni(false)} />}
      {sonuc && <SonucPenceresi dokum={sonuc.d} gun={sonuc.gun} onKapat={() => setSonuc(null)} onKaydet={(l) => { guncelle(sonuc.d.id, sonuc.gun === 7 ? { kirim7: l } : { kirim28: l }); setSonuc(null); }} />}
    </div>
  );
}

function DokumPenceresi({ varsayilanSantiye, santiyeSabit, onKapat }: { varsayilanSantiye: string; santiyeSabit: boolean; onKapat: () => void }) {
  const [santiyeId, setSantiyeId] = React.useState(varsayilanSantiye);
  const [tarih, setTarih] = React.useState(() => gunEkle(bugunISO(), 2));
  const [mahal, setMahal] = React.useState("");
  const [sinif, setSinif] = React.useState("C30/37");
  const [hacim, setHacim] = React.useState("");
  const [tedarikci, setTedarikci] = React.useState("");
  const tamam = mahal.trim() && sayiOku(hacim) > 0;
  const n = onerilenNumune(sayiOku(hacim));
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Döküm planla</DialogTitle>
        <DialogDescription>Laboratuvara en az 1 gün önce haber verin.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          if (!tamam) return;
          dokumDeposu.ayarla((l) => [...l, { id: yeniId("d"), santiyeId, tarih, mahal: mahal.trim(), sinif, hacimM3: sayiOku(hacim), tedarikci: tedarikci.trim() || "—", kontrol: {}, dokuldu: false }]);
          onKapat();
        }}>
          {!santiyeSabit && (
            <NativeSelect aria-label="Şantiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
              {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          )}
          <div className="space-y-2"><Label htmlFor="d-mahal">Ne dökülecek?</Label><Input id="d-mahal" value={mahal} onChange={(e) => setMahal(e.target.value)} placeholder="Örn: 7. kat döşeme ve kirişler" /></div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2"><Label htmlFor="d-tarih">Tarih</Label><Input id="d-tarih" type="date" min={bugunISO()} value={tarih} onChange={(e) => setTarih(e.target.value)} /></div>
            <div className="space-y-2">
              <Label htmlFor="d-sinif">Sınıf</Label>
              <NativeSelect id="d-sinif" value={sinif} onChange={(e) => setSinif(e.target.value)} className="pr-8">{Object.keys(BETON_SINIFLARI).map((s) => <option key={s}>{s}</option>)}</NativeSelect>
            </div>
            <div className="space-y-2"><Label htmlFor="d-hacim">Hacim (m³)</Label><Input id="d-hacim" inputMode="decimal" value={hacim} onChange={(e) => setHacim(e.target.value)} placeholder="0" /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="d-ted">Beton firması</Label><Input id="d-ted" value={tedarikci} onChange={(e) => setTedarikci(e.target.value)} placeholder="Örn: Marmara Hazır Beton" /></div>
          {sayiOku(hacim) > 0 && <p className="rounded-lg bg-muted p-2.5 text-sm">Önerilen numune: {n.toplam} adet ({n.yedi} + {n.yirmiSekiz}). {n.not}.</p>}
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}>Planla</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SonucPenceresi({ dokum, gun, onKapat, onKaydet }: { dokum: Dokum; gun: 7 | 28; onKapat: () => void; onKaydet: (l: number[]) => void }) {
  const [metin, setMetin] = React.useState("");
  const l = metin.split(/[\s;/]+/).map((x) => sayiOku(x)).filter((x) => x > 0);
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>{gun} günlük kırım sonucu</DialogTitle>
        <DialogDescription>{dokum.mahal} · {dokum.sinif}</DialogDescription>
        <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); if (l.length) onKaydet(l); }}>
          <Label htmlFor="kirim">Laboratuvar raporundaki sonuçlar (MPa), boşlukla ayırın</Label>
          <Input id="kirim" inputMode="decimal" value={metin} onChange={(e) => setMetin(e.target.value)} placeholder="Örn: 41,8 43,2 40,9" />
          {l.length > 0 && <p className="text-sm text-muted-foreground">{l.length} sonuç · ortalama {fmtSayi(Math.round((l.reduce((a, x) => a + x, 0) / l.length) * 10) / 10)} MPa</p>}
          <Button type="submit" size="lg" className="w-full" disabled={!l.length}>Kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

