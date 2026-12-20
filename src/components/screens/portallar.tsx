"use client";
/**
 * Patronun yönettiği salt okunur paylaşım bağlantıları (işveren / arsa sahibi portalı).
 * Rakiplerde (Buildertrend, Procore, CoConstruct) "müşteri portalı" olarak geçer: müteahhit her gün telefonla
 * "ne durumda?" sorusuna cevap vermek yerine bağlantıyı bir kez gönderir; not ve fotoğrafla günceller.
 */
import * as React from "react";
import { Check, Copy, Eye, EyeOff, ImagePlus, Loader2, Lock, MessageCircle, Pencil, Plus, Share2, StickyNote, X } from "lucide-react";
import { PortalGorunumu } from "@/components/portal";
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
import { useDepo } from "@/lib/depo";
import { KATEGORI_ADI, type DokumanKategori } from "@/lib/dokuman";
import { santiyeListesi, bugunISO, goreliGun, santiyeBul } from "@/lib/ornek-veri";
import {
  BOLUMLER, DAIRE_PLANI, PAYLASILABILIR_KATEGORILER, PORTAL_ROL_ADI, baglantiGuncelle, daireBilgisi, portalAdresi, portalDeposu, yeniBaglanti,
  type PortalBaglantisi, type PortalBolum, type PortalRol,
} from "@/lib/portal";
import { useBugun, useNav } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { damgaliFotolar } from "./gorevler";
import { OrnekVeriNotu } from "./ortak";

const waNumara = (tel: string) => "90" + tel.replace(/\D/g, "").replace(/^0/, "");
const saatMetni = (iso: string) => iso.slice(11, 16);
/** "Bugün" ve "Dün" cümle içinde küçük harfle; ay adları büyük kalır */
const gunKucuk = (x: string) => (x === "Bugün" || x === "Dün" ? x.toLocaleLowerCase("tr-TR") : x);

export function PortallarEkrani() {
  const tum = useDepo(portalDeposu);
  const [santiye, setSantiye] = React.useState("hepsi");
  const [onizle, setOnizle] = React.useState<string | null>(null);
  const [duzenle, setDuzenle] = React.useState<{ id?: string } | null>(null);
  const [notId, setNotId] = React.useState<string | null>(null);
  const [pencereNo, setPencereNo] = React.useState(0);
  const liste = tum.filter((b) => santiye === "hepsi" || b.santiyeId === santiye).sort((a, b) => Number(!!a.iptal) - Number(!!b.iptal));
  const onizlenen = tum.find((b) => b.id === onizle);
  const notBaglanti = tum.find((b) => b.id === notId);

  return (
    <>
      <EkranBasligi
        baslik="İşveren ve arsa sahibi portalı"
        aciklama="Projenin durumunu salt okunur bir bağlantıyla paylaşın; maliyet ve iç kayıtlar görünmez."
        sag={<Button size="lg" onClick={() => { setPencereNo((n) => n + 1); setDuzenle({}); }}><Plus />Yeni bağlantı</Button>}
      />

      <Card>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-success"><Eye className="size-4" />Görür</div>
            <p className="mt-1 text-muted-foreground">İlerleme ve teslim tarihi, iş programındaki işler (maliyetsiz), sahada çalışan kişi sayısı, sizin eklediğiniz not ve fotoğraflar, kendi hakedişleri veya daireleri, seçtiğiniz belgeler.</p>
          </div>
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-destructive"><EyeOff className="size-4" />Görmez</div>
            <p className="mt-1 text-muted-foreground">Maliyet ve bütçe, kasa, taşeron sözleşme ve fiyatları, stok, satın alma, iç uyarılar, rapor notları, sözleşme ve faturalar.</p>
          </div>
        </CardContent>
      </Card>

      <div className="mt-4">
        <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
          <option value="hepsi">Tüm şantiyeler</option>
          {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
        </NativeSelect>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {!liste.length && (
          <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground lg:col-span-2">
            <Share2 className="mx-auto size-8" />
            <p className="mt-2">Bu şantiye için paylaşım bağlantısı yok.</p>
          </div>
        )}
        {liste.map((b) => (
          <BaglantiKarti key={b.id} b={b} onOnizle={() => setOnizle(b.id)} onDuzenle={() => { setPencereNo((n) => n + 1); setDuzenle({ id: b.id }); }} onNot={() => { setPencereNo((n) => n + 1); setNotId(b.id); }} />
        ))}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Prototipte bağlantı aynı tarayıcıdaki örnek veriyi gösterir. Aşama 2’de bağlantı kodu sunucuda doğrulanacak ve yalnızca paylaşılan alanlar okunacak.</p>
      <OrnekVeriNotu className="mt-1" />

      {onizlenen && (
        <Dialog open onOpenChange={(a) => !a && setOnizle(null)}>
          <DialogContent className="max-w-2xl overflow-hidden p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
            <DialogTitle className="sr-only">Portal önizlemesi</DialogTitle>
            <DialogDescription className="border-b bg-warning/10 px-4 py-2.5 pr-14 text-sm text-foreground">
              <span className="font-semibold">Önizleme:</span> {onizlenen.kisi} bu sayfayı böyle görüyor.
            </DialogDescription>
            <PortalGorunumu b={onizlenen} onizleme />
          </DialogContent>
        </Dialog>
      )}
      {duzenle && <BaglantiPenceresi key={pencereNo} b={tum.find((x) => x.id === duzenle.id)} varsayilanSantiye={santiye === "hepsi" ? "s1" : santiye} onKapat={() => setDuzenle(null)} />}
      {notBaglanti && <NotPenceresi key={pencereNo} b={notBaglanti} onKapat={() => setNotId(null)} />}
    </>
  );
}

function BaglantiKarti({ b, onOnizle, onDuzenle, onNot }: { b: PortalBaglantisi; onOnizle: () => void; onDuzenle: () => void; onNot: () => void }) {
  const bugun = useBugun();
  const { mod } = useNav();
  const [kopyalandi, setKopyalandi] = React.useState(false);
  const [fotoYukleniyor, setFotoYukleniyor] = React.useState(false);
  const fotoRef = React.useRef<HTMLInputElement>(null);
  const s = santiyeBul(b.santiyeId);
  const son = b.goruntulemeler[0];
  const adres = portalAdresi(b.kod, mod);
  const mesaj = `Merhaba, ${s?.ad} projesinin güncel durumunu bu bağlantıdan görebilirsiniz: ${adres}`;
  const kopyala = async () => {
    try {
      await navigator.clipboard.writeText(adres);
    } catch {
      window.prompt("Bağlantıyı kopyalayın", adres);
    }
    setKopyalandi(true);
    window.setTimeout(() => setKopyalandi(false), 2000);
  };
  return (
    <Card className={cn(b.iptal && "opacity-70")}>
      <CardContent>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={b.rol === "isveren" ? "accent" : "secondary"}>{PORTAL_ROL_ADI[b.rol]}</Badge>
          {b.iptal && <Badge variant="danger"><Lock />Erişim kapalı</Badge>}
          <span className="ml-auto text-xs text-muted-foreground">
            {son ? `Son açılış ${gunKucuk(goreliGun(son.slice(0, 10), bugun))} ${saatMetni(son)} · ${b.goruntulemeler.length} kez` : "Henüz açılmadı"}
          </span>
        </div>
        <h2 className="mt-2 text-lg leading-snug font-semibold">{b.kisi}</h2>
        <div className="text-sm text-muted-foreground">{s?.ad}{b.daireler?.length ? ` · ${b.daireler.length} daire` : ""}</div>
        <div className="mt-2 flex flex-wrap gap-1">
          {BOLUMLER.filter((x) => b.bolumler.includes(x.id)).map((x) => <span key={x.id} className="rounded-md bg-secondary px-1.5 py-0.5 text-xs font-medium">{x.ad}</span>)}
        </div>
        {b.not && (
          <button type="button" onClick={onNot} className="mt-3 block w-full rounded-lg border bg-muted/40 p-2.5 text-left text-sm">
            <span className="text-xs font-semibold text-muted-foreground">Not{b.notTarihi && `, ${gunKucuk(goreliGun(b.notTarihi, bugun))}`}</span>
            <span className="line-clamp-2">{b.not}</span>
          </button>
        )}
        {b.bolumler.includes("fotograf") && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input ref={fotoRef} type="file" accept="image/*" multiple hidden onChange={async (e) => {
              const l = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (!l.length) return;
              setFotoYukleniyor(true);
              const url = await damgaliFotolar(l, s?.ad ?? "");
              baglantiGuncelle(b.id, { fotolar: [...url.map((u) => ({ url: u, tarih: bugunISO() })), ...b.fotolar] });
              setFotoYukleniyor(false);
            }} />
            {b.fotolar.map((f) => (
              <span key={f.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt="Paylaşılan fotoğraf" className="size-12 rounded-md border object-cover" />
                <button type="button" onClick={() => baglantiGuncelle(b.id, { fotolar: b.fotolar.filter((x) => x.url !== f.url) })} className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-black/70 text-white" aria-label="Fotoğrafı kaldır"><X className="size-3" /></button>
              </span>
            ))}
            <Button size="sm" variant="outline" disabled={b.iptal} onClick={() => fotoRef.current?.click()}>
              {fotoYukleniyor ? <Loader2 className="animate-spin" /> : <ImagePlus />}Fotoğraf paylaş
            </Button>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={onOnizle}><Eye />Önizle</Button>
          {!b.iptal && (
            <>
              <Button asChild size="sm" variant="outline">
                <a href={`https://wa.me/${b.telefon ? waNumara(b.telefon) : ""}?text=${encodeURIComponent(mesaj)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />Gönder</a>
              </Button>
              <Button size="sm" variant="outline" onClick={() => void kopyala()}>{kopyalandi ? <Check /> : <Copy />}{kopyalandi ? "Kopyalandı" : "Kopyala"}</Button>
              <Button size="sm" variant="outline" onClick={onNot}><StickyNote />Not yaz</Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={onDuzenle}><Pencil />Düzenle</Button>
          <Button size="sm" variant="ghost" className={cn(!b.iptal && "text-destructive")} onClick={() => baglantiGuncelle(b.id, { iptal: !b.iptal })}>
            <Lock />{b.iptal ? "Yeniden aç" : "Erişimi kapat"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function NotPenceresi({ b, onKapat }: { b: PortalBaglantisi; onKapat: () => void }) {
  const { mod } = useNav();
  const [not, setNot] = React.useState(b.not ?? "");
  const s = santiyeBul(b.santiyeId);
  const kaydet = () => baglantiGuncelle(b.id, { not: not.trim() || undefined, notTarihi: not.trim() ? bugunISO() : undefined });
  const haber = `Merhaba, ${s?.ad} sayfasında yeni bir not var: ${portalAdresi(b.kod, mod)}`;
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>{b.kisi} için not</DialogTitle>
        <DialogDescription>Sayfanın en üstünde görünür. Haftada bir kısa bir özet “ne durumda?” telefonlarını azaltır.</DialogDescription>
        <Textarea className="mt-4 min-h-32" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Örn: 5. kat betonu döküldü, bu hafta 6. kat kolonlarına başladık." aria-label="Not" />
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button onClick={() => { kaydet(); onKapat(); }}><Check />Kaydet</Button>
          {b.telefon && (
            <Button asChild variant="outline">
              <a href={`https://wa.me/${waNumara(b.telefon)}?text=${encodeURIComponent(haber)}`} target="_blank" rel="noopener noreferrer" onClick={() => { kaydet(); onKapat(); }}><MessageCircle />Kaydet ve haber ver</a>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BaglantiPenceresi({ b, varsayilanSantiye, onKapat }: { b?: PortalBaglantisi; varsayilanSantiye: string; onKapat: () => void }) {
  const [santiyeId, setSantiyeId] = React.useState(b?.santiyeId ?? varsayilanSantiye);
  const [kisi, setKisi] = React.useState(b?.kisi ?? "");
  const [telefon, setTelefon] = React.useState(b?.telefon ?? "");
  const [rol, setRol] = React.useState<PortalRol>(b?.rol ?? "isveren");
  const [bolumler, setBolumler] = React.useState<PortalBolum[]>(b?.bolumler ?? ["ilerleme", "program", "saha", "fotograf", "hakedis", "belgeler"]);
  const [kategoriler, setKategoriler] = React.useState<DokumanKategori[]>(b?.belgeKategorileri ?? ["ruhsat"]);
  const [daireler, setDaireler] = React.useState<number[]>(b?.daireler ?? []);
  const plan = DAIRE_PLANI[santiyeId];
  const uygun = BOLUMLER.filter((x) => (!x.rol || x.rol === rol) && (x.id !== "daireler" || !!plan));
  const tamam = kisi.trim() && bolumler.some((x) => uygun.some((u) => u.id === x));
  const degistir = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  // Role özel bölüm yer değiştirir: işverende hakediş, arsa sahibinde daireler
  const rolSec = (r: PortalRol) => {
    setRol(r);
    setBolumler((l) => {
      const ortak = l.filter((x) => x !== "hakedis" && x !== "daireler");
      return [...ortak, r === "isveren" ? "hakedis" : "daireler"];
    });
  };

  const kaydet = () => {
    const v = {
      santiyeId, kisi: kisi.trim(), ...(telefon.trim() ? { telefon: telefon.trim() } : { telefon: undefined }), rol,
      bolumler: bolumler.filter((x) => uygun.some((u) => u.id === x)), belgeKategorileri: kategoriler,
      daireler: rol === "arsa" && plan ? [...daireler].sort((a, c) => a - c) : undefined,
    };
    if (b) baglantiGuncelle(b.id, v);
    else yeniBaglanti(v);
    onKapat();
  };

  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>{b ? "Bağlantıyı düzenle" : "Yeni paylaşım bağlantısı"}</DialogTitle>
        <DialogDescription>Kime, hangi şantiyeyi, hangi bölümlerle göstereceğinizi seçin.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (tamam) kaydet(); }}>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Kim">
            {(["isveren", "arsa"] as const).map((r) => (
              <button key={r} type="button" role="radio" aria-checked={rol === r} onClick={() => rolSec(r)}
                className={cn("h-10 rounded-lg text-sm font-semibold text-muted-foreground", rol === r && "bg-card text-foreground shadow-sm")}>
                {PORTAL_ROL_ADI[r]}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-santiye">Şantiye</Label>
            <NativeSelect id="p-santiye" value={santiyeId} disabled={!!b} onChange={(e) => { setSantiyeId(e.target.value); setDaireler([]); }}>
              {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="p-kisi">Kişi veya firma</Label><Input id="p-kisi" value={kisi} onChange={(e) => setKisi(e.target.value)} placeholder="Örn: Kaya ailesi" required /></div>
            <div className="space-y-2"><Label htmlFor="p-tel">Telefon</Label><Input id="p-tel" type="tel" inputMode="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="05xx xxx xx xx" /></div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Neleri görsün?</legend>
            <ul className="divide-y rounded-xl border">
              {uygun.map((x) => (
                <li key={x.id}>
                  <label className="flex items-center gap-3 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{x.ad}</span>
                      <span className="block text-xs text-muted-foreground">{x.aciklama}</span>
                    </span>
                    <Switch checked={bolumler.includes(x.id)} onCheckedChange={() => setBolumler((l) => degistir(l, x.id))} aria-label={x.ad} />
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          {bolumler.includes("belgeler") && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Hangi belgeler?</legend>
              <div className="flex flex-wrap gap-1.5">
                {PAYLASILABILIR_KATEGORILER.map((k) => (
                  <button key={k} type="button" aria-pressed={kategoriler.includes(k)} onClick={() => setKategoriler((l) => degistir(l, k))}
                    className={cn("h-9 rounded-full border px-3 text-sm font-semibold text-muted-foreground", kategoriler.includes(k) && "border-primary bg-primary text-primary-foreground")}>
                    {KATEGORI_ADI[k]}
                  </button>
                ))}
              </div>
              {kategoriler.includes("yazisma") && <p className="text-xs text-warning">Yapı denetimin uygunsuzluk yazıları da görünür.</p>}
            </fieldset>
          )}

          {rol === "arsa" && plan && bolumler.includes("daireler") && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Arsa sahibine düşen daireler ({daireler.length})</legend>
              <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border p-2">
                {Array.from({ length: plan.kat }, (_, i) => plan.kat - i).map((kat) => (
                  <div key={kat} className="flex items-center gap-1.5">
                    <span className="w-12 shrink-0 text-xs text-muted-foreground">{kat}. kat</span>
                    {Array.from({ length: plan.katBasi }, (_, j) => (kat - 1) * plan.katBasi + j + 1).map((no) => {
                      const d = daireBilgisi(santiyeId, no);
                      return (
                        <button key={no} type="button" aria-pressed={daireler.includes(no)} onClick={() => setDaireler((l) => degistir(l, no))} title={d ? `${d.tip}, ${d.m2} m²` : undefined}
                          className={cn("h-8 flex-1 rounded-md border text-xs font-semibold tabular", daireler.includes(no) ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground")}>
                          {no}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </fieldset>
          )}

          <Button type="submit" size="xl" className="w-full" disabled={!tamam}><Check />{b ? "Kaydet" : "Bağlantıyı oluştur"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
