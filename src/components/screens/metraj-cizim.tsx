"use client";
/**
 * Çizimden (DWG / DXF) metraj.
 *  1. Kullanıcı AutoCAD dosyasını olduğu gibi yükler (DWG'yi çevirmesi gerekmez).
 *  2. Sunucu çizimi okur, katman bazında KESİN ölçüleri çıkarır (/api/cizim/oku).
 *  3. Katmanlar kalemlere eşlenir: önce katman adından kural, istenirse AI önerisi
 *     (/api/ai/cizim; AI'ya yalnızca birkaç KB'lık özet gider).
 *  4. Miktar = ölçü × yükseklik/kalınlık × kat tekrarı; tutar = miktar × birim fiyat.
 *     İkisi de saf JS ile (lib/cizim/eslestirme.ts, lib/metraj.ts) hesaplanır.
 */
import * as React from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, FileUp, Layers, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtMilyon, fmtSayi } from "@/lib/hesap";
import { METRAJ_KALEMLERI, SERBEST_KALEM, girisMaliyeti, girisMiktari, metrajOzeti, type MetrajGirisi } from "@/lib/metraj";
import {
  BIRIMLER, OLCU_TURLERI, aiOzeti, birimMetre, birimTahmini, carpanEtiketi, eslesmeGirisi, kuralEslesmesi, olcuBirimi, sayiMetni, tabanDeger,
  type BirimKodu, type CizimAyari, type Eslesme, type OlcuTuru,
} from "@/lib/cizim/eslestirme";
import { CizimHatasi, aiEslestir, cizimOku, type AiEslestirmeCevabi } from "@/lib/cizim/istemci";
import type { CizimOzeti, KatmanOzeti } from "@/lib/cizim/tipler";
import { cn } from "@/lib/utils";

const GUVEN: Record<NonNullable<Eslesme["guven"]>, React.ReactNode> = {
  yuksek: <Badge variant="success">Yüksek güven</Badge>,
  orta: <Badge variant="warning">Kontrol et</Badge>,
  dusuk: <Badge variant="danger">Düşük güven</Badge>,
};

const m = (n: number, k = 2) => fmtSayi(Math.round(n * 10 ** k) / 10 ** k);

/** Katmanın dolu ölçülerini tek satırda özetler (metre cinsinden). */
function katmanBilgisi(k: KatmanOzeti, b: number): string[] {
  const p: string[] = [];
  if (k.uzunluk) p.push(`çizgi ${m(k.uzunluk * b)} m`);
  if (k.kapaliAdet) p.push(`${fmtSayi(k.kapaliAdet)} kapalı şekil, ${m(k.kapaliAlan * b * b)} m²`);
  if (k.taramaAlan) p.push(`tarama ${m(k.taramaAlan * b * b)} m²`);
  const dik = k.dikdortgenler.slice(0, 3).map((d) => `${m(d.a * b * 100, 1)}×${m(d.b * b * 100, 1)} cm ×${d.adet}`);
  if (dik.length) p.push(dik.join(", ") + (k.dikdortgenler.length > 3 ? " …" : ""));
  const blok = k.bloklar.slice(0, 3).map((x) => `${x.ad} ×${x.adet}`);
  if (blok.length) p.push("blok: " + blok.join(", ") + (k.bloklar.length > 3 ? " …" : ""));
  return p;
}

export function CizimMetraj({ onOnayla, ilkDosya }: { onOnayla: (l: MetrajGirisi[]) => void; ilkDosya?: File | null }) {
  const { fiyatlar } = useDurum();
  const [ozet, setOzet] = React.useState<CizimOzeti | null>(null);
  const [durum, setDurum] = React.useState<{ asama: "bos" | "yukleniyor" | "okunuyor" | "hazir"; oran: number; ad?: string }>({ asama: "bos", oran: 0 });
  const [hata, setHata] = React.useState<string | null>(null);
  const [ayar, setAyar] = React.useState<CizimAyari>({ birim: "cm", katYuksekligi: "2,90", katTekrari: "1" });
  const [birimNedeni, setBirimNedeni] = React.useState("");
  const [eslesmeler, setEslesmeler] = React.useState<Record<string, Eslesme>>({});
  const [ai, setAi] = React.useState<AiEslestirmeCevabi | null>(null);
  const [aiDurum, setAiDurum] = React.useState<"bos" | "calisiyor">("bos");
  const [aiHata, setAiHata] = React.useState<string | null>(null);
  const [aiNot, setAiNot] = React.useState("");
  const [digerleri, setDigerleri] = React.useState(false);
  const iptal = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => iptal.current?.abort(), []);

  const yukle = React.useCallback(async (dosya: File) => {
    iptal.current?.abort();
    const ctrl = new AbortController();
    iptal.current = ctrl;
    setHata(null); setAi(null); setAiHata(null); setOzet(null); setEslesmeler({});
    if (/\.(pdf|png|jpe?g)$/i.test(dosya.name)) { setHata("Bu bölüm AutoCAD çizimi (DWG veya DXF) okur. PDF ve fotoğrafları \"Proje bilgisi / PDF\" bölümünden yükleyin."); return; }
    if (!/\.(dwg|dxf)$/i.test(dosya.name)) { setHata("Lütfen .dwg veya .dxf uzantılı bir AutoCAD dosyası seçin."); return; }
    setDurum({ asama: "yukleniyor", oran: 0, ad: dosya.name });
    try {
      const o = await cizimOku(dosya, (oran) => setDurum((d) => ({ ...d, oran })), () => setDurum((d) => ({ ...d, asama: "okunuyor", oran: 1 })), ctrl.signal);
      if (ctrl.signal.aborted) return;
      const t = birimTahmini(o);
      const yeniAyar = { ...ayar, birim: t.kod };
      setAyar(yeniAyar);
      setBirimNedeni(t.neden);
      setOzet(o);
      setEslesmeler(Object.fromEntries(o.katmanlar.map((k) => [k.ad, kuralEslesmesi(k, yeniAyar)])));
      setDurum({ asama: "hazir", oran: 1, ad: dosya.name });
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setHata(e instanceof CizimHatasi ? e.message : "Beklenmeyen bir hata oluştu. Tekrar deneyin.");
      setDurum({ asama: "bos", oran: 0 });
    }
  }, [ayar]);

  // AI metraj sekmesindeki dosya seçiciden DWG/DXF gelirse doğrudan oku
  const ilkOkundu = React.useRef<File | null>(null);
  React.useEffect(() => {
    if (ilkDosya && ilkOkundu.current !== ilkDosya) { ilkOkundu.current = ilkDosya; void yukle(ilkDosya); }
  }, [ilkDosya, yukle]);

  const katmanHaritasi = React.useMemo(() => new Map((ozet?.katmanlar ?? []).map((k) => [k.ad, k])), [ozet]);
  const b = birimMetre(ayar.birim);

  const girisler: MetrajGirisi[] = React.useMemo(() => {
    if (!ozet) return [];
    const sira = (id: string) => METRAJ_KALEMLERI.findIndex((k) => k.id === id);
    return Object.values(eslesmeler)
      .filter((e) => e.kalemId)
      .sort((x, y) => sira(x.kalemId) - sira(y.kalemId))
      .map((e) => { const k = katmanHaritasi.get(e.katman); return k ? eslesmeGirisi(e, k, ayar) : null; })
      .filter((g): g is MetrajGirisi => !!g && girisMiktari(g) > 0);
  }, [eslesmeler, katmanHaritasi, ayar, ozet]);
  const toplam = metrajOzeti(girisler, fiyatlar);

  const eslesmeGuncelle = (katman: string, d: Partial<Eslesme>) =>
    setEslesmeler((x) => ({ ...x, [katman]: { ...x[katman], ...d, kaynak: "kullanici" } }));

  const katYuksekligiDegis = (v: string) => {
    // Kat yüksekliğini kullanan (kolon, perde, duvar) satırları da güncelle
    setEslesmeler((x) => Object.fromEntries(Object.entries(x).map(([k, e]) => [k, e.kalemId && e.carpan === ayar.katYuksekligi ? { ...e, carpan: v } : e])));
    setAyar((a) => ({ ...a, katYuksekligi: v }));
  };

  const aiCalistir = async () => {
    if (!ozet) return;
    iptal.current?.abort();
    const ctrl = new AbortController();
    iptal.current = ctrl;
    setAiDurum("calisiyor"); setAiHata(null);
    try {
      const c = await aiEslestir(aiOzeti(ozet, ayar), aiNot, ctrl.signal);
      if (ctrl.signal.aborted) return;
      const gelen = new Map(c.eslesmeler.map((e) => [e.katman, e]));
      setEslesmeler((x) => Object.fromEntries(Object.entries(x).map(([ad, e]) => {
        const a = gelen.get(ad);
        if (!a) return [ad, { ...e, kalemId: "", kaynak: "ai" as const, gerekce: undefined, guven: undefined }];
        return [ad, {
          katman: ad, kalemId: a.kalemId, olcu: a.olcu, carpan: a.carpan > 0 ? sayiMetni(a.carpan, 3) : "", ciftCizgi: a.ciftCizgi,
          yer: a.yer, kaynak: "ai" as const, gerekce: a.gerekce, guven: a.guven,
          ...(a.kalemId === SERBEST_KALEM ? { ozelAd: a.ozelAd, ozelBirim: a.birim } : {}),
        }];
      })));
      setAi(c);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setAiHata(e instanceof CizimHatasi ? e.message : "Beklenmeyen bir hata oluştu. Tekrar deneyin.");
    } finally {
      if (!ctrl.signal.aborted) setAiDurum("bos");
    }
  };

  const kurallaraDon = () => {
    if (!ozet) return;
    setEslesmeler(Object.fromEntries(ozet.katmanlar.map((k) => [k.ad, kuralEslesmesi(k, ayar)])));
    setAi(null);
  };

  const sifirla = () => { iptal.current?.abort(); setOzet(null); setDurum({ asama: "bos", oran: 0 }); setAi(null); setEslesmeler({}); setHata(null); };

  // ---------------- Yükleme ekranı ----------------
  if (!ozet) {
    const calisiyor = durum.asama === "yukleniyor" || durum.asama === "okunuyor";
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>AutoCAD çizimini yükleyin</CardTitle>
            <CardDescription>DWG dosyasını olduğu gibi yükleyin, çevirmenize gerek yok. Kolon, duvar, döşeme gibi katmanların ölçüleri kesin olarak hesaplanır.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className={cn("flex h-40 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-center text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary", calisiyor && "pointer-events-none opacity-60")}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) void yukle(f); }}>
              <FileUp className="size-9" />
              DWG veya DXF dosyası seçin
              <span className="px-4 text-xs font-normal">AutoCAD 2000 – 2025 sürümleri · en fazla 150 MB · sürükleyip bırakabilirsiniz</span>
              <input type="file" hidden accept=".dwg,.dxf" onChange={(e) => { const f = e.target.files?.[0]; if (f) void yukle(f); e.target.value = ""; }} />
            </label>
            {calisiyor && (
              <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
                <div className="flex items-center gap-2 font-medium"><Loader2 className="size-4 animate-spin text-primary" />
                  {durum.asama === "yukleniyor" ? `${durum.ad} yükleniyor… %${Math.round(durum.oran * 100)}` : "Çizim okunuyor, katmanlar ölçülüyor…"}
                </div>
                <Progress value={durum.asama === "yukleniyor" ? durum.oran * 90 : 95} />
              </div>
            )}
            {hata && (
              <div role="alert" className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" /><span>{hata}</span>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Nasıl çalışır?</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p><span className="font-semibold text-foreground">1. Ölçüler kesin hesaplanır:</span> Çizim sunucumuzda okunur; her katmandaki çizgi uzunlukları, kapalı alanlar, kolon ölçüleri ve blok (kapı, pencere) sayıları kodla çıkarılır.</p>
            <p><span className="font-semibold text-foreground">2. Katmanlar kalemlerle eşlenir:</span> KOLON, DUVAR, DÖŞEME gibi katmanlar otomatik tanınır. İsterseniz AI tüm katman listesine bakıp eşleştirmeyi önerir. Çizimin kendisi AI’ya gönderilmez, yalnızca kısa bir katman listesi gider.</p>
            <p><span className="font-semibold text-foreground">3. Siz onaylarsınız:</span> Yükseklik ve kalınlıkları kontrol edin, kalemler ölçü satırlarıyla metraj listesine geçer. Tutar birim fiyat kartınızdan hesaplanır.</p>
            <p className="rounded-lg bg-muted p-2.5 text-xs">İpucu: En iyi sonuç için kat planını tek başına içeren, katmanları düzenli (KOLON, DUVAR, DÖŞEME…) bir çizim yükleyin. Dış referanslı (xref) çizimlerde önce AutoCAD’de XREF &gt; Bind yapın.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ---------------- Eşleştirme ekranı ----------------
  const boyut = ozet.kapsam ? `${m(ozet.kapsam.genislik * b, 1)} m × ${m(ozet.kapsam.yukseklik * b, 1)} m` : "bilinmiyor";
  const enBuyuk = ozet.kapsam ? Math.max(ozet.kapsam.genislik, ozet.kapsam.yukseklik) * b : 0;
  const boyutSupheli = !!ozet.kapsam && (enBuyuk < 3 || enBuyuk > 2000);
  const sirali = [...ozet.katmanlar].sort((x, y) => {
    const ex = eslesmeler[x.ad]?.kalemId ? 0 : 1, ey = eslesmeler[y.ad]?.kalemId ? 0 : 1;
    return ex - ey || y.varlik - x.varlik;
  });
  const esli = sirali.filter((k) => eslesmeler[k.ad]?.kalemId);
  const bos = sirali.filter((k) => !eslesmeler[k.ad]?.kalemId);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Layers className="size-5 text-primary" /><span className="min-w-0 truncate">{ozet.dosyaAdi}</span></CardTitle>
            <CardDescription>{ozet.tur.toUpperCase()} · {fmtSayi(ozet.varlikSayisi)} nesne · {ozet.katmanlar.length} katman · {ozet.sureMs < 1000 ? "1 sn’den kısa sürede okundu" : `${fmtSayi(Math.round(ozet.sureMs / 100) / 10)} sn’de okundu`}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="cz-birim">Çizim birimi</Label>
              <NativeSelect id="cz-birim" value={ayar.birim} onChange={(e) => setAyar((a) => ({ ...a, birim: e.target.value as BirimKodu }))}>
                {BIRIMLER.map((x) => <option key={x.kod} value={x.kod}>{x.ad}</option>)}
              </NativeSelect>
              <p className="text-xs text-muted-foreground">{birimNedeni}</p>
            </div>
            <div className={cn("rounded-lg p-3 text-sm", boyutSupheli ? "bg-warning/12 text-warning" : "bg-muted")}>
              <div>Çizimin kapladığı alan: <span className="font-semibold tabular">{boyut}</span></div>
              <div className="text-xs">{boyutSupheli ? "Bu ölçü bir bina için olağan değil. Çizim birimini kontrol edin." : "Gerçek bina ölçüsüyle uyuşuyorsa birim doğrudur."}</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="cz-kat-y">Kat yüksekliği</Label>
                <div className="relative"><Input id="cz-kat-y" inputMode="decimal" value={ayar.katYuksekligi} onChange={(e) => katYuksekligiDegis(e.target.value)} className="pr-8" /><span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">m</span></div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cz-kat-t">Bu plan kaç katta var?</Label>
                <div className="relative"><Input id="cz-kat-t" inputMode="numeric" value={ayar.katTekrari} onChange={(e) => setAyar((a) => ({ ...a, katTekrari: e.target.value }))} className="pr-10" /><span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">kat</span></div>
              </div>
            </div>
            {ozet.notlar.length > 0 && (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {ozet.notlar.map((n) => <li key={n} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />{n}</li>)}
              </ul>
            )}
            <Button variant="outline" className="w-full" onClick={sifirla}><X />Başka çizim yükle</Button>
          </CardContent>
        </Card>

        <Card className="lg:sticky lg:top-4">
          <CardHeader>
            <CardTitle>Çizimden çıkan metraj</CardTitle>
            <CardDescription>{girisler.length} kalem satırı · birim fiyat kartınızla (KDV hariç, fire dahil)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {ai && (ai.ozet || ai.uyarilar.length > 0) && (
              <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
                {ai.ozet && <p>{ai.ozet}</p>}
                {ai.uyarilar.map((u) => <p key={u} className="flex gap-2 text-muted-foreground"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />{u}</p>)}
              </div>
            )}
            {toplam.kalemler.length === 0 ? (
              <p className="text-sm text-muted-foreground">Henüz metraja giren katman yok. Sağdaki listeden katmanları kalemlerle eşleyin veya AI ile eşleştirin.</p>
            ) : (
              <ul className="divide-y text-sm">
                {toplam.kalemler.map((k) => (
                  <li key={k.anahtar} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0"><div className="truncate font-medium">{k.ad}</div><div className="text-xs text-muted-foreground tabular">{fmtSayi(k.miktar)} {k.birim}</div></div>
                    <span className="font-semibold tabular whitespace-nowrap">{k.kurus ? fmtKurus(k.kurus) : "—"}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-end justify-between rounded-lg bg-muted p-3">
              <span className="text-sm font-semibold">Toplam tutar</span>
              <span className="font-display text-2xl font-bold text-primary tabular">{fmtKurus(toplam.toplamKurus)}</span>
            </div>
            <Button size="xl" className="w-full" disabled={!girisler.length} onClick={() => onOnayla(girisler)}><CheckCircle2 className="size-5" />Onayla ve metraj listesine ekle</Button>
            <p className="text-xs text-muted-foreground">Kalemler ölçü satırlarıyla eklenir; listede açıp tek tek düzeltebilirsiniz. Kapı ve pencere boşluklarını duvar metrajından ayrıca düşmeyi unutmayın.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Katmanları eşleştir</CardTitle>
          <CardDescription>Her katmanın hangi kaleme ve hangi ölçüyle gireceğini seçin. Miktar anında hesaplanır.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2 rounded-xl border border-accent/40 bg-accent/8 p-3">
            <Label htmlFor="cz-not" className="text-sm">AI için not (isteğe bağlı)</Label>
            <Input id="cz-not" value={aiNot} onChange={(e) => setAiNot(e.target.value)} placeholder="Örn: Bu 3. kat statik planı, döşeme 15 cm, kirişler 30/60" />
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <Button size="lg" onClick={aiCalistir} disabled={aiDurum === "calisiyor"}>
                {aiDurum === "calisiyor" ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {aiDurum === "calisiyor" ? "AI katmanlara bakıyor…" : ai ? "AI ile yeniden eşleştir" : "AI ile eşleştir"}
              </Button>
              <Button size="lg" variant="outline" onClick={kurallaraDon}><RotateCcw />Otomatiğe dön</Button>
            </div>
            {aiHata && <p role="alert" className="flex gap-2 text-sm text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{aiHata}</p>}
            {ai && <p className="text-xs text-muted-foreground">Eşleştirmeyi {ai.model} önerdi. Miktarları AI değil, uygulama hesapladı.</p>}
          </div>

          {esli.length === 0 && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">Katman adlarından otomatik eşleşme bulunamadı. AI ile eşleştirin veya aşağıdan katman seçin.</p>}
          <ul className="space-y-2">
            {esli.map((k) => <KatmanSatiri key={k.ad} k={k} e={eslesmeler[k.ad]} ayar={ayar} onDegis={(d) => eslesmeGuncelle(k.ad, d)} />)}
          </ul>

          {bos.length > 0 && (
            <div>
              <Button variant="ghost" className="w-full justify-between" onClick={() => setDigerleri((v) => !v)}>
                <span>Metraja girmeyen {bos.length} katman</span><ChevronDown className={cn("transition-transform", digerleri && "rotate-180")} />
              </Button>
              {digerleri && (
                <ul className="mt-2 space-y-2">
                  {bos.map((k) => <KatmanSatiri key={k.ad} k={k} e={eslesmeler[k.ad]} ayar={ayar} onDegis={(d) => eslesmeGuncelle(k.ad, d)} />)}
                </ul>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function KatmanSatiri({ k, e, ayar, onDegis }: { k: KatmanOzeti; e: Eslesme; ayar: CizimAyari; onDegis: (d: Partial<Eslesme>) => void }) {
  const { fiyatlar } = useDurum();
  const b = birimMetre(ayar.birim);
  const bilgi = katmanBilgisi(k, b);
  const aktif = !!e.kalemId;
  const giris = aktif ? eslesmeGirisi(e, k, ayar) : null;
  const miktar = giris ? girisMiktari(giris) : 0;
  const maliyet = giris ? girisMaliyeti(giris, fiyatlar) : null;
  const birim = e.kalemId === SERBEST_KALEM ? e.ozelBirim || olcuBirimi(e.olcu) : METRAJ_KALEMLERI.find((x) => x.id === e.kalemId)?.birim ?? "";
  const carpanAdi = aktif ? carpanEtiketi(e) : null;
  const taban = tabanDeger(k, e.olcu, b);
  const gruplar = Array.from(new Set(METRAJ_KALEMLERI.map((x) => x.grup)));
  const dolu = (o: OlcuTuru) => tabanDeger(k, o, b) > 0;

  return (
    <li className={cn("rounded-xl border p-3", aktif ? "border-l-4 border-l-primary bg-card" : "bg-muted/40")}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold break-all">{k.ad}</span>
        {k.gizli && <Badge variant="secondary">AutoCAD’de kapalı</Badge>}
        {aktif && e.kaynak === "ai" && e.guven && GUVEN[e.guven]}
        {aktif && e.kaynak === "kural" && <Badge variant="secondary">Adından tanındı</Badge>}
      </div>
      <div className="mt-0.5 text-xs text-muted-foreground">{fmtSayi(k.varlik)} nesne{bilgi.length ? " · " + bilgi.join(" · ") : ""}</div>
      {k.yazilar.length > 0 && <div className="mt-0.5 truncate text-xs text-muted-foreground">Yazılar: {k.yazilar.slice(0, 5).join(" | ")}</div>}
      {aktif && e.gerekce && <div className="mt-1 text-xs">{e.kaynak === "ai" && <Sparkles className="mr-1 inline size-3 text-accent" />}{e.gerekce}</div>}

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <NativeSelect aria-label={`${k.ad} kalemi`} value={e.kalemId} onChange={(ev) => onDegis({ kalemId: ev.target.value, ...(ev.target.value && !dolu(e.olcu) ? { olcu: (["alan", "uzunluk", "tarama", "cevre", "adet"] as OlcuTuru[]).find(dolu) ?? e.olcu } : {}) })}>
          <option value="">— Metraja girmesin —</option>
          {gruplar.map((gr) => (
            <optgroup key={gr} label={gr}>
              {METRAJ_KALEMLERI.filter((x) => x.grup === gr).map((x) => <option key={x.id} value={x.id}>{x.ad}{x.birim ? ` (${x.birim})` : ""}</option>)}
            </optgroup>
          ))}
        </NativeSelect>
        {aktif && (
          <NativeSelect aria-label={`${k.ad} ölçüsü`} value={e.olcu} onChange={(ev) => onDegis({ olcu: ev.target.value as OlcuTuru })}>
            {OLCU_TURLERI.map((o) => <option key={o.kod} value={o.kod} disabled={!dolu(o.kod)}>{o.ad}{dolu(o.kod) ? "" : " (yok)"}</option>)}
          </NativeSelect>
        )}
      </div>

      {aktif && (
        <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
          {e.kalemId === SERBEST_KALEM && (
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-2 sm:col-span-2">
              <Input aria-label="Kalem adı" value={e.ozelAd ?? ""} onChange={(ev) => onDegis({ ozelAd: ev.target.value })} placeholder="Kalem adı" />
              <Input aria-label="Birim" value={e.ozelBirim ?? ""} onChange={(ev) => onDegis({ ozelBirim: ev.target.value })} placeholder={olcuBirimi(e.olcu)} />
            </div>
          )}
          <div className="flex flex-wrap items-end gap-2">
            {carpanAdi && (
              <label className="min-w-36 flex-1 space-y-1">
                <span className="block text-[11px] font-medium text-muted-foreground">{carpanAdi}</span>
                <Input inputMode="decimal" value={e.carpan} onChange={(ev) => onDegis({ carpan: ev.target.value })} placeholder="1" className="h-10" />
              </label>
            )}
            {(e.olcu === "uzunluk" || e.olcu === "cevre") && (
              <label className="flex h-10 items-center gap-2 text-sm">
                <input type="checkbox" checked={e.ciftCizgi} onChange={(ev) => onDegis({ ciftCizgi: ev.target.checked })} className="size-5 accent-[var(--primary)]" />
                Çift çizgi (÷2)
              </label>
            )}
          </div>
          <Input aria-label="Yer" value={e.yer} onChange={(ev) => onDegis({ yer: ev.target.value })} placeholder="Yer (ör. Kolonlar)" className="h-10" />
        </div>
      )}

      {aktif && (
        <div className="mt-2 flex flex-wrap items-end justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
          <span className="text-xs text-muted-foreground tabular">
            {m(taban, 3)} {olcuBirimi(e.olcu)}{e.ciftCizgi && (e.olcu === "uzunluk" || e.olcu === "cevre") ? " ÷ 2" : ""}{carpanAdi && e.carpan.trim() ? ` × ${e.carpan}` : ""}{Number(ayar.katTekrari) > 1 ? ` × ${ayar.katTekrari} kat` : ""}
          </span>
          <span className="font-display text-lg font-bold tabular">= {fmtSayi(miktar)} {birim}
            {maliyet && !maliyet.eksikFiyat && <span className="ml-2 text-sm font-semibold text-primary">{fmtMilyon(maliyet.ozet.genelToplamKurus / 100)}</span>}
          </span>
        </div>
      )}
    </li>
  );
}
