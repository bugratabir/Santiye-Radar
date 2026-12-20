"use client";
/**
 * Kalite ve güvenlik: sahadaki sorun, hasar, eksiklik ve tehlikeleri fotoğraflı bildirme ve takip.
 * Küçük firmaya göre sade: başlık, şantiye, konum, önem, açıklama, fotoğraf. Çözülünce "sonrası" fotoğrafıyla kapanır.
 */
import * as React from "react";
import {
  AlertTriangle, Building2, Camera, CheckCircle2, Circle, Clock3, HardHat, ImagePlus, ListChecks, Loader2, LocateFixed, MapPin,
  MessageCircle, Plus, RotateCcw, Search, ShieldAlert, Trash2, UserRound, X,
} from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { TarihFiltresi, TUM_TARIHLER, tarihUyar, type TarihFiltresiDegeri } from "@/components/tarih-filtresi";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useDepo } from "@/lib/depo";
import { kaydiGonder, urldenBlob } from "@/lib/cevrimdisi";
import { konumAl } from "@/lib/hava-durumu";
import { DEMO_SEF_ID, SANTIYELER, SORUMLULAR, bugunISO, gunEkle, goreliGun, kullaniciBul, santiyeBul, type Gorev } from "@/lib/ornek-veri";
import { rolKullanici } from "@/lib/satin-alma";
import {
  ONEM_SIRASI, SORUN_DURUM_ADI, SORUN_KATEGORI_ADI, SORUN_ONEM_ADI, acikGun, gecikmeGunu, sorunDeposu, sorunGuncelle,
  type Sorun, type SorunDurum, type SorunKategori, type SorunOnem,
} from "@/lib/sorun";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { damgaliFotolar } from "./gorevler";
import { OrnekVeriNotu } from "./ortak";

type Sekme = "acik" | "cozuldu" | "hepsi";
const SEKMELER: { id: Sekme; ad: string }[] = [
  { id: "acik", ad: "Açık" },
  { id: "cozuldu", ad: "Çözüldü" },
  { id: "hepsi", ad: "Tümü" },
];
const sekmeyeUyar = (s: Sorun, k: Sekme) => k === "hepsi" || (k === "cozuldu" ? s.durum === "cozuldu" : s.durum !== "cozuldu");

const ONEM_RENK: Record<SorunOnem, { serit: string; rozet: string }> = {
  acil: { serit: "bg-destructive", rozet: "bg-danger-surface text-destructive" },
  yuksek: { serit: "bg-warning", rozet: "bg-warning-surface text-warning" },
  orta: { serit: "bg-info-text/70", rozet: "bg-celik-soft text-info-text" },
  dusuk: { serit: "bg-muted-foreground/40", rozet: "bg-muted text-muted-foreground" },
};
const DURUM_RENK: Record<SorunDurum, string> = {
  acik: "bg-danger-surface text-destructive",
  ilgileniliyor: "bg-warning-surface text-warning",
  cozuldu: "bg-success-surface text-success",
};
const DURUM_IKON: Record<SorunDurum, React.ComponentType<{ className?: string }>> = { acik: Circle, ilgileniliyor: Clock3, cozuldu: CheckCircle2 };

/** Önem seçilince önerilen hedef tarih (gün) */
const ONEM_HEDEF_GUN: Record<SorunOnem, number> = { acil: 0, yuksek: 2, orta: 7, dusuk: 14 };

const yeniId = (on: string) => on + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const saatSimdi = () => new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

/** Panel ve şantiye kartı için kısa özet */
export function useSorunOzeti(santiyeId?: string) {
  const l = useDepo(sorunDeposu).filter((s) => (!santiyeId || s.santiyeId === santiyeId) && s.durum !== "cozuldu");
  return { acik: l.length, acil: l.filter((s) => s.onem === "acil" || s.onem === "yuksek").length };
}

function whatsappMetni(s: Sorun) {
  return [
    `${santiyeBul(s.santiyeId)?.ad ?? "Şantiye"} · ${SORUN_KATEGORI_ADI[s.kategori]} (${SORUN_ONEM_ADI[s.onem]})`,
    s.baslik,
    `Konum: ${s.konum}`,
    s.aciklama,
    s.hedefTarih ? `Çözülmesi gereken tarih: ${s.hedefTarih.split("-").reverse().join(".")}` : "",
    s.gps ? `Harita: https://maps.google.com/?q=${s.gps.lat},${s.gps.lon}` : "",
  ].filter(Boolean).join("\n");
}

export function KaliteEkrani() {
  const { rol, santiyeler, gorevEkle } = useDurum();
  const bugun = useBugun();
  const tum = useDepo(sorunDeposu);
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const [sekme, setSekme] = React.useState<Sekme>("acik");
  const [santiye, setSantiye] = React.useState("hepsi");
  const [onem, setOnem] = React.useState<SorunOnem | "hepsi">("hepsi");
  const [kategori, setKategori] = React.useState<SorunKategori | "hepsi">("hepsi");
  const [tarih, setTarih] = React.useState<TarihFiltresiDegeri>(TUM_TARIHLER);
  const [ara, setAra] = React.useState("");
  const [yeni, setYeni] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [kapat, setKapat] = React.useState<string | null>(null);

  const santiyeId = rol === "sef" ? sefSantiye : santiye === "hepsi" ? undefined : santiye;
  const kapsam = tum.filter((s) => !santiyeId || s.santiyeId === santiyeId);
  const aranan = ara.trim().toLocaleLowerCase("tr-TR");
  const filtreli = kapsam.filter((s) =>
    (onem === "hepsi" || s.onem === onem) &&
    (kategori === "hepsi" || s.kategori === kategori) &&
    tarihUyar(s.tarih, tarih, bugun) &&
    (!aranan || [s.baslik, s.konum, s.aciklama, s.sorumlu ?? ""].some((x) => x.toLocaleLowerCase("tr-TR").includes(aranan))),
  );
  const liste = filtreli
    .filter((s) => sekmeyeUyar(s, sekme))
    .sort((a, b) => Number(a.durum === "cozuldu") - Number(b.durum === "cozuldu") || (a.durum === "cozuldu" ? (b.cozumTarihi ?? "").localeCompare(a.cozumTarihi ?? "") : ONEM_SIRASI[a.onem] - ONEM_SIRASI[b.onem]) || b.tarih.localeCompare(a.tarih));
  const filtreVar = onem !== "hepsi" || kategori !== "hepsi" || tarih.secim !== "hepsi" || !!aranan;

  const acik = kapsam.filter((s) => s.durum !== "cozuldu");
  const ayBasi = bugun.slice(0, 8) + "01";
  const kapatilacak = tum.find((s) => s.id === kapat);

  const goreveCevir = (s: Sorun) => {
    const g: Gorev = {
      id: yeniId("g"), santiyeId: s.santiyeId, tur: "eksik", baslik: s.baslik, yer: s.konum, sorumlu: s.sorumlu || rolKullanici(rol),
      sonTarih: s.hedefTarih ?? gunEkle(bugun, ONEM_HEDEF_GUN[s.onem]), durum: "acik", acil: s.onem === "acil", olusturan: rolKullanici(rol), olusturma: bugun,
      not: `Kalite ve güvenlik bildiriminden açıldı. ${s.aciklama}`, fotoOnce: s.fotoUrl?.length ?? s.fotoSayisi ?? 0, fotoSonra: 0, fotoUrl: s.fotoUrl ?? [],
    };
    gorevEkle(g);
    urldenBlob(s.fotoUrl).then((fotolar) => kaydiGonder({ tur: "gorev", ozet: g.baslik, veri: { ...g, fotoUrl: [] }, fotolar }));
    sorunGuncelle(s.id, { gorevId: g.id, durum: s.durum === "acik" ? "ilgileniliyor" : s.durum, sorumlu: g.sorumlu });
  };

  return (
    <>
      <EkranBasligi
        baslik="Kalite ve güvenlik"
        aciklama="Sahada gördüğünüz sorunu, hasarı veya eksiği fotoğrafıyla bildirin; çözülene kadar takip edin."
        sag={
          <div className="flex flex-wrap gap-2">
            <CsvButonu className="h-12" dosyaAdi="kalite-guvenlik" basliklar={["Tarih", "Şantiye", "Başlık", "Tür", "Önem", "Konum", "Durum", "Bildiren", "Sorumlu", "Hedef tarih", "Çözüm tarihi", "Açıklama", "Çözüm notu"]}
              satirlar={() => filtreli.map((s) => [s.tarih, santiyeBul(s.santiyeId)?.ad ?? "", s.baslik, SORUN_KATEGORI_ADI[s.kategori], SORUN_ONEM_ADI[s.onem], s.konum, SORUN_DURUM_ADI[s.durum], s.bildiren, s.sorumlu ?? "", s.hedefTarih ?? "", s.cozumTarihi ?? "", s.aciklama, s.cozumNotu ?? ""])} />
            {rol !== "muhasebe" && <Button size="lg" onClick={() => { setPencereNo((n) => n + 1); setYeni(true); }}><Plus />Sorun bildir</Button>}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Ozet etiket="Açık sorun" deger={acik.length} onClick={() => { setSekme("acik"); setOnem("hepsi"); }} />
        <Ozet etiket="Acil ve yüksek önemli" deger={acik.filter((s) => s.onem === "acil" || s.onem === "yuksek").length} vurgu onClick={() => { setSekme("acik"); setOnem("acil"); }} />
        <Ozet etiket="Süresi geçen" deger={acik.filter((s) => gecikmeGunu(s, bugun) > 0).length} vurgu onClick={() => setSekme("acik")} />
        <Ozet etiket="Bu ay çözülen" deger={kapsam.filter((s) => s.durum === "cozuldu" && (s.cozumTarihi ?? "") >= ayBasi).length} onClick={() => { setSekme("cozuldu"); setTarih(TUM_TARIHLER); }} />
      </div>

      {/* Filtreler */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl border bg-card p-1" role="group" aria-label="Durum">
          {SEKMELER.map((x) => (
            <button key={x.id} type="button" aria-pressed={sekme === x.id} onClick={() => setSekme(x.id)}
              className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground hover:bg-muted", sekme === x.id && "bg-accent text-accent-foreground")}>
              {x.id === "cozuldu" && <CheckCircle2 className="size-4 text-success" />}
              {x.ad}<span className="rounded-full bg-popover/90 px-1.5 py-0.5 text-xs tabular">{filtreli.filter((s) => sekmeyeUyar(s, x.id)).length}</span>
            </button>
          ))}
        </div>
        <TarihFiltresi deger={tarih} onChange={setTarih} />
        <NativeSelect value={onem} onChange={(e) => setOnem(e.target.value as SorunOnem | "hepsi")} aria-label="Önem" className="h-11 w-auto">
          <option value="hepsi">Her önem</option>
          {(Object.keys(SORUN_ONEM_ADI) as SorunOnem[]).map((k) => <option key={k} value={k}>{SORUN_ONEM_ADI[k]}</option>)}
        </NativeSelect>
        <NativeSelect value={kategori} onChange={(e) => setKategori(e.target.value as SorunKategori | "hepsi")} aria-label="Tür" className="h-11 w-auto">
          <option value="hepsi">Her tür</option>
          {(Object.keys(SORUN_KATEGORI_ADI) as SorunKategori[]).map((k) => <option key={k} value={k}>{SORUN_KATEGORI_ADI[k]}</option>)}
        </NativeSelect>
        {rol !== "sef" && (
          <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler</option>
            {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        )}
        <div className="relative min-w-48 flex-1 sm:max-w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Ara: kolon, iskele…" aria-label="Ara" className="h-11 pl-9" />
        </div>
        {filtreVar && (
          <Button variant="ghost" size="sm" onClick={() => { setOnem("hepsi"); setKategori("hepsi"); setTarih(TUM_TARIHLER); setAra(""); }}><X />Filtreleri temizle</Button>
        )}
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border bg-card">
        {liste.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            <ShieldAlert className="mx-auto size-9 text-primary" />
            <p className="mt-2 text-sm">{sekme === "acik" && !filtreVar ? "Açık sorun yok. Sahada bir şey görürseniz “Sorun bildir” ile ekleyin." : "Bu filtrelere uyan kayıt yok."}</p>
          </div>
        )}
        <div className="divide-y">
          {liste.map((s) => {
            const gec = gecikmeGunu(s, bugun);
            const gun = acikGun(s, bugun);
            const DIkon = DURUM_IKON[s.durum];
            const foto = s.durum === "cozuldu" && s.cozumFotoUrl?.length ? s.cozumFotoUrl[0] : s.fotoUrl?.[0];
            const fotoSayisi = (s.fotoUrl?.length ?? s.fotoSayisi ?? 0) + (s.cozumFotoUrl?.length ?? 0);
            return (
              <details key={s.id} className="group">
                <summary className="relative flex list-none flex-wrap items-center gap-3 py-4 pr-4 pl-5 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring sm:flex-nowrap sm:gap-4 [&::-webkit-details-marker]:hidden">
                  <span className={cn("absolute inset-y-0 left-0 w-1", s.durum === "cozuldu" ? "bg-success/50" : ONEM_RENK[s.onem].serit)} aria-hidden />
                  {foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={foto} alt="" className="size-12 shrink-0 rounded-lg border object-cover sm:size-14" />
                  ) : (
                    <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground sm:size-14">
                      {fotoSayisi ? <span className="inline-flex items-center gap-1 text-xs font-semibold"><Camera className="size-4" />{fotoSayisi}</span> : <ShieldAlert className="size-5" />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold leading-snug">{s.baslik}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", ONEM_RENK[s.onem].rozet)}>{SORUN_ONEM_ADI[s.onem]}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:text-sm">
                      {!santiyeId && <><Building2 className="size-3.5 shrink-0" aria-hidden />{santiyeBul(s.santiyeId)?.ad}<span aria-hidden>·</span></>}
                      <MapPin className="size-3.5 shrink-0" aria-hidden />{s.konum}
                    </span>
                  </span>
                  <span className="flex w-full items-center justify-between gap-3 pl-[60px] sm:ml-auto sm:w-auto sm:justify-end sm:gap-4 sm:pl-0">
                    <span className="text-xs sm:text-right text-muted-foreground sm:text-sm">
                      <span className="block whitespace-nowrap">{goreliGun(s.tarih, bugun)}</span>
                      <span className={cn("block whitespace-nowrap", gec > 0 && "font-semibold text-destructive")}>
                        {s.durum === "cozuldu" ? (gun <= 0 ? "Aynı gün çözüldü" : `${gun} günde çözüldü`) : gec > 0 ? `Süresi ${gec} gün geçti` : gun <= 0 ? "Bugün açıldı" : `${gun} gündür açık`}
                      </span>
                    </span>
                    <span className={cn("inline-flex h-8 w-32 shrink-0 items-center justify-center gap-1.5 rounded-full text-xs font-bold sm:text-[13px]", DURUM_RENK[s.durum])}>
                      <DIkon className="size-3.5" />{SORUN_DURUM_ADI[s.durum]}
                    </span>
                  </span>
                </summary>

                <div className="border-t bg-popover/60 py-4 pr-4 pl-5 sm:pl-[92px]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                    <span>{SORUN_KATEGORI_ADI[s.kategori]}</span>
                    <span className="inline-flex items-center gap-1.5"><UserRound className="size-4" />Bildiren: {s.bildiren}, {s.tarih.split("-").reverse().join(".")} {s.saat}</span>
                    {s.sorumlu && <span className="inline-flex items-center gap-1.5"><HardHat className="size-4" />{s.sorumlu}</span>}
                    {s.hedefTarih && s.durum !== "cozuldu" && <span className={cn(gec > 0 && "font-semibold text-destructive")}>Hedef: {goreliGun(s.hedefTarih, bugun)}</span>}
                    {s.gps && <a className="inline-flex items-center gap-1.5 text-primary underline-offset-2 hover:underline" href={`https://maps.google.com/?q=${s.gps.lat},${s.gps.lon}`} target="_blank" rel="noopener noreferrer"><LocateFixed className="size-4" />Haritada aç</a>}
                    {s.gorevId && <span className="inline-flex items-center gap-1.5"><ListChecks className="size-4" />Göreve çevrildi</span>}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed">{s.aciklama}</p>
                  {!!s.fotoUrl?.length && <FotoSeridi url={s.fotoUrl} etiket="Bildirim fotoğrafı" />}
                  {!s.fotoUrl?.length && !!s.fotoSayisi && <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Camera className="size-3.5" />{s.fotoSayisi} fotoğraf (örnek kayıt)</p>}
                  {s.durum === "cozuldu" && (
                    <div className="mt-3 rounded-lg bg-success-surface/60 p-3 text-sm">
                      <div className="font-semibold text-success">Çözüldü · {s.cozumTarihi && goreliGun(s.cozumTarihi, bugun)}</div>
                      {s.cozumNotu && <p className="mt-1">{s.cozumNotu}</p>}
                      {!!s.cozumFotoUrl?.length && <FotoSeridi url={s.cozumFotoUrl} etiket="Çözüm sonrası fotoğraf" />}
                    </div>
                  )}
                  {rol !== "muhasebe" && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {s.durum === "acik" && <Button size="sm" variant="outline" onClick={() => sorunGuncelle(s.id, { durum: "ilgileniliyor" })}><Clock3 />İlgileniliyor</Button>}
                      {s.durum !== "cozuldu" && <Button size="sm" onClick={() => setKapat(s.id)}><CheckCircle2 />Çözüldü</Button>}
                      {s.durum !== "cozuldu" && !s.gorevId && <Button size="sm" variant="secondary" onClick={() => goreveCevir(s)}><ListChecks />Göreve çevir</Button>}
                      {s.durum === "cozuldu" && <Button size="sm" variant="outline" onClick={() => sorunGuncelle(s.id, { durum: "acik", cozumTarihi: undefined, cozumNotu: undefined, cozumFotoUrl: undefined })}><RotateCcw />Yeniden aç</Button>}
                      {s.durum !== "cozuldu" && (
                        <Button asChild size="sm" variant="ghost">
                          <a href={`https://wa.me/?text=${encodeURIComponent(whatsappMetni(s))}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp’la gönder</a>
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </div>
      <OrnekVeriNotu className="mt-6" />

      {yeni && <YeniSorunPenceresi key={pencereNo} onKapat={() => setYeni(false)} varsayilanSantiye={santiyeId ?? sefSantiye ?? SANTIYELER[0].id} santiyeSabit={rol === "sef"} />}
      {kapatilacak && <CozumPenceresi key={kapatilacak.id} sorun={kapatilacak} onKapat={() => setKapat(null)} />}
    </>
  );
}

function Ozet({ etiket, deger, vurgu, onClick }: { etiket: string; deger: number; vurgu?: boolean; onClick: () => void }) {
  const kirmizi = vurgu && deger > 0;
  return (
    <button type="button" onClick={onClick} className={cn("rounded-xl border bg-card p-3 text-left sm:p-4", kirmizi && "border-destructive/50 bg-destructive/5")}>
      <div className="text-xs font-medium text-muted-foreground sm:text-sm">{etiket}</div>
      <div className={cn("mt-1 font-display text-2xl font-bold tabular sm:text-3xl", kirmizi && "text-destructive")}>{deger}</div>
    </button>
  );
}

function FotoSeridi({ url, etiket }: { url: string[]; etiket: string }) {
  return (
    <ul className="mt-3 flex gap-2 overflow-x-auto">
      {url.map((u, i) => (
        <li key={i} className="shrink-0">
          <a href={u} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={`${etiket} ${i + 1}`} className="size-24 rounded-lg border object-cover" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Büyük fotoğraf ekleme alanı ve küçük önizlemeler */
function FotoAlani({ santiyeId, foto, setFoto, etiket }: { santiyeId: string; foto: string[]; setFoto: React.Dispatch<React.SetStateAction<string[]>>; etiket: string }) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [yukleniyor, setYukleniyor] = React.useState(false);
  return (
    <div className="space-y-2">
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple hidden onChange={async (e) => {
        const l = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (!l.length) return;
        setYukleniyor(true);
        const url = await damgaliFotolar(l, santiyeBul(santiyeId)?.ad ?? "");
        setFoto((f) => [...f, ...url].slice(0, 6));
        setYukleniyor(false);
      }} />
      <button type="button" onClick={() => ref.current?.click()} disabled={foto.length >= 6}
        className="flex h-20 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-card text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-50">
        {yukleniyor ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}{yukleniyor ? "Hazırlanıyor…" : etiket}
      </button>
      {foto.length > 0 && (
        <ul className="flex gap-2 overflow-x-auto">
          {foto.map((u) => (
            <li key={u} className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt="Eklenen fotoğraf" className="size-20 rounded-lg border object-cover" />
              <button type="button" onClick={() => setFoto((f) => f.filter((x) => x !== u))} className="absolute top-1 right-1 grid size-7 place-items-center rounded-md bg-black/60 text-white" aria-label="Fotoğrafı sil"><Trash2 className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SecimDugmeleri<T extends string>({ deger, setDeger, secenekler, etiket, renk }: { deger: T; setDeger: (v: T) => void; secenekler: Record<T, string>; etiket: string; renk?: (v: T) => string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={etiket}>
      {(Object.keys(secenekler) as T[]).map((k) => (
        <button key={k} type="button" role="radio" aria-checked={deger === k} onClick={() => setDeger(k)}
          className={cn("h-11 rounded-xl border px-3.5 text-sm font-semibold", deger === k ? (renk?.(k) ?? "border-primary bg-accent text-accent-foreground") + " border-current" : "bg-card text-muted-foreground")}>
          {secenekler[k]}
        </button>
      ))}
    </div>
  );
}

function YeniSorunPenceresi({ onKapat, varsayilanSantiye, santiyeSabit }: { onKapat: () => void; varsayilanSantiye: string; santiyeSabit: boolean }) {
  const { rol } = useDurum();
  const [santiyeId, setSantiyeId] = React.useState(varsayilanSantiye);
  const [baslik, setBaslik] = React.useState("");
  const [kategori, setKategori] = React.useState<SorunKategori>("guvenlik");
  const [onem, setOnem] = React.useState<SorunOnem>("orta");
  const [konum, setKonum] = React.useState("");
  const [gps, setGps] = React.useState<{ lat: number; lon: number } | null>(null);
  const [gpsDurum, setGpsDurum] = React.useState<"bos" | "aliniyor" | "yok">("bos");
  const [aciklama, setAciklama] = React.useState("");
  const [sorumlu, setSorumlu] = React.useState("");
  const [hedef, setHedef] = React.useState(() => gunEkle(bugunISO(), ONEM_HEDEF_GUN.orta));
  const [foto, setFoto] = React.useState<string[]>([]);
  const tamam = baslik.trim() && konum.trim();

  const onemSec = (o: SorunOnem) => {
    setOnem(o);
    setHedef(gunEkle(bugunISO(), ONEM_HEDEF_GUN[o]));
  };
  const gpsAl = async () => {
    setGpsDurum("aliniyor");
    const k = await konumAl(8000);
    if (k) {
      setGps({ lat: k.lat, lon: k.lon });
      setGpsDurum("bos");
    } else setGpsDurum("yok");
  };

  const kaydet = () => {
    const s: Sorun = {
      id: yeniId("sr"), santiyeId, baslik: baslik.trim(), kategori, onem, konum: konum.trim(), aciklama: aciklama.trim() || baslik.trim(),
      tarih: bugunISO(), saat: saatSimdi(), bildiren: rolKullanici(rol), durum: "acik", fotoUrl: foto,
      ...(gps ? { gps } : {}), ...(sorumlu.trim() ? { sorumlu: sorumlu.trim() } : {}), ...(hedef ? { hedefTarih: hedef } : {}),
    };
    sorunDeposu.ayarla((l) => [s, ...l]);
    urldenBlob(foto).then((fotolar) => kaydiGonder({ tur: "sorun", ozet: `${SORUN_ONEM_ADI[onem]} · ${s.baslik}`, veri: { ...s, fotoUrl: [] }, fotolar }));
    onKapat();
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Sorun bildir</DialogTitle>
        <DialogDescription>Ne gördüğünüzü, nerede olduğunu ve ne kadar acil olduğunu yazın. Fotoğraf eklemek çözümü hızlandırır.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (tamam) kaydet(); }}>
          <FotoAlani santiyeId={santiyeId} foto={foto} setFoto={setFoto} etiket="Fotoğraf çek veya seç" />

          <div className="space-y-2">
            <Label htmlFor="s-baslik">Sorun ne?</Label>
            <Input id="s-baslik" value={baslik} onChange={(e) => setBaslik(e.target.value)} placeholder="Örn: İskele korkuluğu kopmuş" required />
          </div>
          <div className="space-y-2">
            <Label>Türü</Label>
            <SecimDugmeleri deger={kategori} setDeger={setKategori} secenekler={SORUN_KATEGORI_ADI} etiket="Türü" />
          </div>
          <div className="space-y-2">
            <Label>Önem derecesi</Label>
            <SecimDugmeleri deger={onem} setDeger={onemSec} secenekler={SORUN_ONEM_ADI} etiket="Önem derecesi" renk={(o) => ONEM_RENK[o].rozet} />
          </div>
          {!santiyeSabit && (
            <div className="space-y-2">
              <Label htmlFor="s-santiye">Şantiye</Label>
              <NativeSelect id="s-santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
                {SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
              </NativeSelect>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="s-konum">Konum (blok, kat, mahal)</Label>
            <div className="flex gap-2">
              <Input id="s-konum" value={konum} onChange={(e) => setKonum(e.target.value)} placeholder="Örn: B Blok 5. kat merdiven" required />
              <Button type="button" variant={gps ? "secondary" : "outline"} className="h-12 shrink-0" onClick={gpsAl} disabled={gpsDurum === "aliniyor"} title="Telefonun konumunu ekle">
                {gpsDurum === "aliniyor" ? <Loader2 className="animate-spin" /> : gps ? <CheckCircle2 /> : <LocateFixed />}<span className="hidden sm:inline">{gps ? "Konum eklendi" : "GPS"}</span>
              </Button>
            </div>
            {gpsDurum === "yok" && <p className="text-xs text-warning">Konum alınamadı; yazdığınız konum yeterli.</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="s-aciklama">Açıklama</Label>
            <Textarea id="s-aciklama" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="Ne oldu, ne risk var, ne yapılmalı?" className="min-h-24" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="s-sorumlu">Kim ilgilensin? (isteğe bağlı)</Label>
              <Input id="s-sorumlu" list="s-sorumlular" value={sorumlu} onChange={(e) => setSorumlu(e.target.value)} placeholder="Taşeron veya kişi" />
              <datalist id="s-sorumlular">{SORUMLULAR.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
            <div className="space-y-2">
              <Label htmlFor="s-hedef">Ne zamana çözülmeli?</Label>
              <Input id="s-hedef" type="date" value={hedef} onChange={(e) => setHedef(e.target.value)} />
            </div>
          </div>
          {onem === "acil" && (
            <p className="flex items-start gap-2 rounded-lg bg-danger-surface p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />Acil bildirimler patrona ve şantiye şefine hemen bildirim olarak gider.
            </p>
          )}
          <Button type="submit" size="xl" className="w-full" disabled={!tamam}>Bildirimi kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CozumPenceresi({ sorun, onKapat }: { sorun: Sorun; onKapat: () => void }) {
  const [not, setNot] = React.useState("");
  const [foto, setFoto] = React.useState<string[]>([]);
  const kaydet = () => {
    sorunGuncelle(sorun.id, { durum: "cozuldu", cozumTarihi: bugunISO(), ...(not.trim() ? { cozumNotu: not.trim() } : {}), ...(foto.length ? { cozumFotoUrl: foto } : {}) });
    onKapat();
  };
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>Çözüldü olarak kapat</DialogTitle>
        <DialogDescription>{sorun.baslik}. Sonrasının fotoğrafını eklerseniz önce ve sonrası birlikte saklanır.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); kaydet(); }}>
          <FotoAlani santiyeId={sorun.santiyeId} foto={foto} setFoto={setFoto} etiket="Sonrası fotoğrafı (isteğe bağlı)" />
          <div className="space-y-2">
            <Label htmlFor="c-not">Ne yapıldı? (isteğe bağlı)</Label>
            <Textarea id="c-not" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Örn: Korkuluk takıldı, ekip bilgilendirildi" className="min-h-20" />
          </div>
          <Button type="submit" size="xl" className="w-full"><CheckCircle2 />Çözüldü olarak kaydet</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
