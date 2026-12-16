"use client";
/**
 * Metraj ekranı: iki sekme.
 *  1. Manuel metraj: kalem kalem miktar veya ölçü (adet × en × boy × yükseklik) girişi,
 *     CSV/Excel/PDF dosya yükleme, birim fiyat kartıyla tutar.
 *  2. AI metraj: serbest metin, yapı bilgisi veya proje dosyasıyla Gemini önerisi
 *     (sunucuda, /api/ai/metraj); kullanıcı düzeltip onaylar.
 * Tüm hesaplar lib/metraj.ts içinde saf JavaScript ile yapılır.
 */
import * as React from "react";
import {
  AlertTriangle, ArrowRight, CheckCircle2, Download, FileSpreadsheet, FileUp, Layers, Loader2, PencilLine, Plus, Ruler, Sparkles, Trash2, X,
} from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppLink, useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtMilyon, fmtSayi, fmtTL } from "@/lib/hesap";
import {
  METRAJ_KALEMLERI, SABLON_BASLIK, SERBEST_KALEM, csvOku, csvOlustur, dosyaIndir, girisAdi, girisBirimi, girisMaliyeti, girisMiktari,
  kalemBul, metrajOzeti, olcuMiktari, sablonCsv, sayiOku, type AiOnerisi, type MetrajGirisi, type OlcuSatiri, type YapiBilgisi,
} from "@/lib/metraj";
import { MetrajAiHatasi, metrajOnerisiIste, prototipOnerisi, type MetrajAiCevabi } from "@/lib/ai/metraj-ai";
import { metrajCizimiAl } from "@/lib/dokuman";
import { DEMO_SEF_ID, kullaniciBul } from "@/lib/ornek-veri";
import { CizimMetraj } from "@/components/screens/metraj-cizim";
import { cn } from "@/lib/utils";

let sayac = 0;
const yeniId = () => `m${Date.now().toString(36)}${(sayac++).toString(36)}`;
const bosOlcu = (): OlcuSatiri => ({ id: yeniId(), aciklama: "", adet: "1", en: "", boy: "", yukseklik: "" });

/** Kartal B Blok için başlangıç örneği (ölçülü satırlar gerçek bir beton metrajı tablosu biçiminde). */
const ORNEK: Record<string, MetrajGirisi[]> = {
  s1: [
    {
      id: "o1", kalemId: "beton-c30", yer: "5. kat perdeler", mod: "olcu", miktar: "", kaynak: "manuel",
      olculer: [
        { id: "o1a", aciklama: "P118 (30/471)", adet: "1", en: "0,30", boy: "4,71", yukseklik: "2,76" },
        { id: "o1b", aciklama: "P120 (30/471)", adet: "1", en: "0,30", boy: "4,71", yukseklik: "2,76" },
        { id: "o1c", aciklama: "P119 (30/210)", adet: "2", en: "0,30", boy: "2,10", yukseklik: "2,76" },
      ],
    },
    { id: "o2", kalemId: "beton-c30", yer: "5. kat döşeme (d=12 cm)", mod: "olcu", miktar: "", kaynak: "manuel", olculer: [{ id: "o2a", aciklama: "Brüt döşeme alanı", adet: "1", en: "", boy: "412", yukseklik: "0,12" }] },
    { id: "o3", kalemId: "demir", yer: "5. kat", mod: "miktar", miktar: "14,2", olculer: [], kaynak: "manuel" },
    { id: "o4", kalemId: "duvar", yer: "3. kat iç duvarlar", mod: "miktar", miktar: "420", olculer: [], kaynak: "manuel" },
  ],
};

const SAKLAMA = "sr-metraj";

export function MetrajEkrani() {
  const { rol, santiyeler } = useDurum();
  const sefSantiyesi = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const [santiyeId, setSantiyeId] = React.useState("s1");
  const [sekme, setSekme] = React.useState<"manuel" | "ai">("manuel");
  const [tum, setTum] = React.useState<Record<string, MetrajGirisi[]>>(ORNEK);
  const [bildirim, setBildirim] = React.useState<string | null>(null);
  // Doküman arşivinden "Metraj çıkar" ile gelen DWG/DXF
  const [arsivCizimi, setArsivCizimi] = React.useState<File[] | null>(null);

  React.useEffect(() => {
    const c = metrajCizimiAl();
    if (c) { setArsivCizimi(c); setSekme("ai"); }
    try {
      const k = window.localStorage.getItem(SAKLAMA);
      if (k) setTum(JSON.parse(k));
      if (window.sessionStorage.getItem("sr-metraj-sekme") === "ai") { setSekme("ai"); window.sessionStorage.removeItem("sr-metraj-sekme"); }
    } catch { /* yoksay */ }
  }, []);
  React.useEffect(() => { if (rol === "sef") setSantiyeId(sefSantiyesi); }, [rol, sefSantiyesi]);

  const girisler = tum[santiyeId] ?? [];
  const setGirisler = (f: (l: MetrajGirisi[]) => MetrajGirisi[]) =>
    setTum((t) => {
      const y = { ...t, [santiyeId]: f(t[santiyeId] ?? []) };
      try { window.localStorage.setItem(SAKLAMA, JSON.stringify(y)); } catch { /* yoksay */ }
      return y;
    });

  const aiOnayla = (yeni: MetrajGirisi[]) => {
    setGirisler((l) => [...l, ...yeni]);
    setBildirim(`AI önerisinden ${yeni.length} kalem listeye eklendi. Kontrol edip gerekirse düzeltin.`);
    setSekme("manuel");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      <EkranBasligi
        baslik="Metraj"
        aciklama="Kalem kalem metraj çıkarın. Tutar, birim fiyat kartınızla otomatik hesaplanır."
        sag={
          <div className="w-full sm:w-72">
            <NativeSelect aria-label="Şantiye" value={santiyeId} disabled={rol === "sef"} onChange={(e) => setSantiyeId(e.target.value)}>
              {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          </div>
        }
      />
      <Tabs value={sekme} onValueChange={(v) => setSekme(v as "manuel" | "ai")}>
        <TabsList>
          <TabsTrigger value="manuel"><Ruler />Manuel metraj</TabsTrigger>
          <TabsTrigger value="ai"><Sparkles />AI metraj</TabsTrigger>
        </TabsList>
        <TabsContent value="manuel">
          {bildirim && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 p-3 text-sm">
              <CheckCircle2 className="size-5 shrink-0 text-success" />
              <span className="flex-1">{bildirim}</span>
              <button className="text-muted-foreground" aria-label="Kapat" onClick={() => setBildirim(null)}><X className="size-4" /></button>
            </div>
          )}
          <ManuelMetraj girisler={girisler} setGirisler={setGirisler} />
        </TabsContent>
        <TabsContent value="ai">
          <AiMetraj onOnayla={aiOnayla} ilkCizim={arsivCizimi} />
        </TabsContent>
      </Tabs>
    </>
  );
}

// =====================================================================
// MANUEL METRAJ
// =====================================================================
function ManuelMetraj({ girisler, setGirisler }: { girisler: MetrajGirisi[]; setGirisler: (f: (l: MetrajGirisi[]) => MetrajGirisi[]) => void }) {
  const { fiyatlar } = useDurum();
  const [duzenlenen, setDuzenlenen] = React.useState<MetrajGirisi | null>(null);
  const [pencere, setPencere] = React.useState(false);
  const ozet = metrajOzeti(girisler, fiyatlar);

  const kaydet = (g: MetrajGirisi) => {
    setGirisler((l) => (l.some((x) => x.id === g.id) ? l.map((x) => (x.id === g.id ? g : x)) : [...l, g]));
    setPencere(false);
  };
  const ac = (g: MetrajGirisi | null) => { setDuzenlenen(g); setPencere(true); };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-3">
        {girisler.length === 0 && (
          <div className="grid place-items-center gap-2 rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
            <Ruler className="size-8" />
            Bu şantiye için henüz metraj yok. Kalem ekleyin, dosya yükleyin veya AI’dan öneri alın.
          </div>
        )}
        {girisler.map((g) => (
          <GirisKarti key={g.id} g={g} onDuzenle={() => ac(g)} onSil={() => setGirisler((l) => l.filter((x) => x.id !== g.id))} />
        ))}
        <Button size="xl" className="w-full" onClick={() => ac(null)}><Plus className="size-5" />Kalem ekle</Button>
      </div>

      <div className="space-y-4">
        <OzetKarti ozet={ozet} girisler={girisler} />
        <DosyaYukle onEkle={(l) => setGirisler((x) => [...x, ...l])} />
      </div>

      {/* Mobilde sabit toplam çubuğu */}
      {girisler.length > 0 && (
        <div className="sticky bottom-20 z-10 flex items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-lg lg:hidden">
          <div className="text-sm text-muted-foreground">{girisler.length} satır · toplam</div>
          <div className="font-display text-xl font-bold tabular">{fmtKurus(ozet.toplamKurus)}</div>
        </div>
      )}

      <KalemPenceresi key={duzenlenen?.id ?? "yeni" + String(pencere)} acik={pencere} onKapat={() => setPencere(false)} ilk={duzenlenen} onKaydet={kaydet} />
    </div>
  );
}

const KAYNAK_ROZET: Record<MetrajGirisi["kaynak"], React.ReactNode> = {
  manuel: null,
  ai: <Badge variant="accent"><Sparkles />AI önerisi</Badge>,
  dosya: <Badge variant="secondary"><FileSpreadsheet />Dosyadan</Badge>,
};

function GirisKarti({ g, onDuzenle, onSil }: { g: MetrajGirisi; onDuzenle: () => void; onSil: () => void }) {
  const { fiyatlar } = useDurum();
  const m = girisMaliyeti(g, fiyatlar);
  const birim = girisBirimi(g);
  return (
    <Card className="gap-3 border-l-2 border-l-turuncu-cizgi py-4">
      <CardContent className="space-y-2 px-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{girisAdi(g)}</span>
              {KAYNAK_ROZET[g.kaynak]}
            </div>
            <div className="text-sm text-muted-foreground">{g.yer || "Yer belirtilmedi"}{g.mod === "olcu" && ` · ${g.olculer.length} ölçü satırı`}</div>
          </div>
          <Button size="icon" variant="ghost" aria-label="Düzenle" onClick={onDuzenle}><PencilLine className="size-5" /></Button>
          <Button size="icon" variant="ghost" aria-label="Sil" onClick={onSil}><Trash2 className="size-5 text-destructive" /></Button>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="font-display text-2xl font-bold tabular">{fmtSayi(m.miktar)} <span className="text-base font-semibold text-muted-foreground">{birim}</span></div>
          <div className="text-right">
            {m.eksikFiyat
              ? <Badge variant="warning">Birim fiyat yok</Badge>
              : <div className="font-semibold text-primary tabular">{fmtKurus(m.ozet.genelToplamKurus)}</div>}
          </div>
        </div>
        {g.mod === "olcu" && g.olculer.length > 0 && (
          <details className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <summary className="cursor-pointer font-medium">Ölçüleri göster</summary>
            <ul className="mt-2 divide-y">
              {g.olculer.map((o) => (
                <li key={o.id} className="flex justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate">{o.aciklama || "—"} <span className="text-muted-foreground">({[o.adet, o.en, o.boy, o.yukseklik].filter((x) => x.trim()).join(" × ")})</span></span>
                  <span className="font-medium tabular whitespace-nowrap">{fmtSayi(olcuMiktari(o))} {birim}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

function OzetKarti({ ozet, girisler }: { ozet: ReturnType<typeof metrajOzeti>; girisler: MetrajGirisi[] }) {
  const excelAl = () => {
    const satirlar: (string | number)[][] = [[...SABLON_BASLIK]];
    girisler.forEach((g) => satirlar.push([girisAdi(g), g.yer, girisMiktari(g), girisBirimi(g)]));
    dosyaIndir("metraj.csv", csvOlustur(satirlar));
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Metraj özeti</CardTitle>
        <CardDescription>Kalem toplamları × birim fiyat kartı (KDV hariç, fire dahil)</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {ozet.kalemler.length === 0 ? <p className="text-sm text-muted-foreground">Kalem eklenince toplamlar burada görünür.</p> : (
          <ul className="divide-y text-sm">
            {ozet.kalemler.map((k) => (
              <li key={k.anahtar} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0"><div className="truncate font-medium">{k.ad}</div><div className="text-xs text-muted-foreground tabular">{fmtSayi(k.miktar)} {k.birim}</div></div>
                <span className="font-semibold tabular whitespace-nowrap">{k.kurus ? fmtKurus(k.kurus) : "—"}</span>
              </li>
            ))}
          </ul>
        )}
        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted p-3 text-sm">
          <div><dt className="text-xs text-muted-foreground">Malzeme</dt><dd className="font-semibold tabular">{fmtMilyon(ozet.malzemeKurus / 100)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">İşçilik</dt><dd className="font-semibold tabular">{fmtMilyon(ozet.iscilikKurus / 100)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Fire payı</dt><dd className="font-semibold tabular">{fmtMilyon(ozet.fireKurus / 100)}</dd></div>
        </dl>
        <div className="flex items-end justify-between">
          <span className="text-sm font-semibold">Toplam tutar</span>
          <span className="font-display text-2xl font-bold text-primary tabular">{fmtKurus(ozet.toplamKurus)}</span>
        </div>
        {ozet.eksikFiyatSayisi > 0 && (
          <p className="rounded-lg bg-warning/12 p-2.5 text-xs text-warning">{ozet.eksikFiyatSayisi} satırın birim fiyatı yok, toplama girmedi. <AppLink to="ayarlar" className="font-semibold underline">Fiyat kartına ekleyin</AppLink>.</p>
        )}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <Button asChild variant="koyu" size="lg"><AppLink to="plan">Gelecek ay planına aktar <ArrowRight /></AppLink></Button>
          <Button variant="outline" size="lg" onClick={excelAl} disabled={!girisler.length}><Download />Excel olarak al</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function DosyaYukle({ onEkle }: { onEkle: (l: MetrajGirisi[]) => void }) {
  const [dosyalar, setDosyalar] = React.useState<{ ad: string; durum: "okunuyor" | "tamam" | "ek"; mesaj: string }[]>([]);
  const guncelle = (ad: string, d: Partial<(typeof dosyalar)[number]>) => setDosyalar((l) => l.map((x) => (x.ad === ad ? { ...x, ...d } : x)));

  const sec = async (f: File) => {
    const uz = f.name.split(".").pop()?.toLowerCase() ?? "";
    setDosyalar((l) => [{ ad: f.name, durum: "okunuyor", mesaj: "Okunuyor…" }, ...l.filter((x) => x.ad !== f.name)]);
    if (uz === "csv") {
      const satirlar = csvOku(await f.text(), yeniId);
      onEkle(satirlar);
      guncelle(f.name, { durum: "tamam", mesaj: satirlar.length ? `${satirlar.length} satır listeye eklendi` : "Okunacak satır bulunamadı. Şablonu kullanın." });
    } else if (uz === "xlsx" || uz === "xls") {
      // PROTOTİP: Excel okuma sonraki aşamada (SheetJS ile, tarayıcıda) bağlanacak. Şimdilik örnek satır.
      window.setTimeout(() => {
        onEkle([
          { id: yeniId(), kalemId: "beton-c30", yer: "Radye temel (dosyadan)", mod: "olcu", miktar: "", kaynak: "dosya", olculer: [{ id: yeniId(), aciklama: "Radye d=60", adet: "1", en: "", boy: "90,09", yukseklik: "0,60" }] },
          { id: yeniId(), kalemId: "kalip", yer: "Temel yanakları (dosyadan)", mod: "miktar", miktar: "38", olculer: [], kaynak: "dosya" },
        ]);
        guncelle(f.name, { durum: "tamam", mesaj: "2 satır eklendi (prototip: örnek satırlar)" });
      }, 900);
    } else {
      guncelle(f.name, { durum: "ek", mesaj: "Belge olarak eklendi. Miktarları okutmak için AI metraj sekmesini kullanın." });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dosyadan metraj yükle</CardTitle>
        <CardDescription>Elinizdeki metraj tablosunu yükleyin, satırlar listeye eklensin.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="flex h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-center text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
          <FileUp className="size-8" />
          Dosya seçin
          <span className="px-4 text-xs font-normal">Excel (.xlsx), CSV veya PDF</span>
          <input type="file" hidden accept=".xlsx,.xls,.csv,.pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) sec(f); e.target.value = ""; }} />
        </label>
        <Button variant="link" className="h-auto p-0" onClick={() => dosyaIndir("santiyeradar-metraj-sablonu.csv", sablonCsv())}><Download />Hazır şablonu indir (Excel’de açılır)</Button>
        {dosyalar.length > 0 && (
          <ul className="space-y-2 text-sm">
            {dosyalar.map((d) => (
              <li key={d.ad} className="flex items-start gap-2 rounded-lg bg-muted p-2.5">
                {d.durum === "okunuyor" ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" /> : d.durum === "tamam" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                <div className="min-w-0"><div className="truncate font-medium">{d.ad}</div><div className="text-xs text-muted-foreground">{d.mesaj}</div></div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">Şablon sütunları: Kalem · Yer / açıklama · Miktar · Birim. CSV hemen okunur; Excel okuma prototipte örnek satır ekler.</p>
      </CardContent>
    </Card>
  );
}

// ---------------- Kalem ekleme / düzenleme penceresi ----------------
function KalemPenceresi({ acik, onKapat, ilk, onKaydet }: { acik: boolean; onKapat: () => void; ilk: MetrajGirisi | null; onKaydet: (g: MetrajGirisi) => void }) {
  const { fiyatlar } = useDurum();
  const [g, setG] = React.useState<MetrajGirisi>(
    () => ilk ?? { id: yeniId(), kalemId: "beton-c30", yer: "", mod: "miktar", miktar: "", olculer: [bosOlcu()], kaynak: "manuel" }
  );
  const tanim = kalemBul(g.kalemId);
  const serbest = g.kalemId === SERBEST_KALEM;
  const birim = girisBirimi(g);
  const m = girisMaliyeti(g, fiyatlar);
  const gruplar = Array.from(new Set(METRAJ_KALEMLERI.map((k) => k.grup)));
  const guncelle = (d: Partial<MetrajGirisi>) => setG((x) => ({ ...x, ...d }));
  const olcuGuncelle = (id: string, d: Partial<OlcuSatiri>) => guncelle({ olculer: g.olculer.map((o) => (o.id === id ? { ...o, ...d } : o)) });
  const gecerli = m.miktar > 0 && (!serbest || !!g.ozelAd?.trim());

  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent>
        <DialogTitle>{ilk ? "Metraj kalemini düzenle" : "Metraj kalemi ekle"}</DialogTitle>
        <DialogDescription>Miktarı doğrudan yazın ya da ölçülerden hesaplatın.</DialogDescription>
        <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); if (gecerli) onKaydet({ ...g, olculer: g.mod === "olcu" ? g.olculer : [] }); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="mk-kalem">İnşaat kalemi</Label>
              <NativeSelect id="mk-kalem" value={g.kalemId} onChange={(e) => { const k = kalemBul(e.target.value); guncelle({ kalemId: e.target.value, mod: k?.olcuYok ? "miktar" : g.mod }); }}>
                {gruplar.map((gr) => (
                  <optgroup key={gr} label={gr}>
                    {METRAJ_KALEMLERI.filter((k) => k.grup === gr).map((k) => <option key={k.id} value={k.id}>{k.ad}{k.birim ? ` (${k.birim})` : ""}</option>)}
                  </optgroup>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-2">
              <Label htmlFor="mk-yer">Yer / açıklama</Label>
              <Input id="mk-yer" value={g.yer} onChange={(e) => guncelle({ yer: e.target.value })} placeholder="Örn: 3. kat döşeme" />
            </div>
          </div>

          {serbest && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              <div className="col-span-2 space-y-2 sm:col-span-1"><Label htmlFor="mk-ad">Kalem adı</Label><Input id="mk-ad" value={g.ozelAd ?? ""} onChange={(e) => guncelle({ ozelAd: e.target.value })} placeholder="Örn: Şap" /></div>
              <div className="space-y-2"><Label htmlFor="mk-birim">Birim</Label><Input id="mk-birim" value={g.ozelBirim ?? ""} onChange={(e) => guncelle({ ozelBirim: e.target.value })} placeholder="m²" /></div>
              <div className="space-y-2"><Label htmlFor="mk-fiyat">Birim fiyat (₺)</Label><Input id="mk-fiyat" inputMode="decimal" value={g.ozelFiyat ?? ""} onChange={(e) => guncelle({ ozelFiyat: e.target.value })} placeholder="0" /></div>
            </div>
          )}

          {tanim?.ipucu && <p className="text-xs text-muted-foreground">Nasıl ölçülür: {tanim.ipucu}</p>}

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Giriş şekli">
            {(["miktar", "olcu"] as const).map((md) => (
              <button
                key={md} type="button" role="radio" aria-checked={g.mod === md} disabled={md === "olcu" && tanim?.olcuYok}
                onClick={() => guncelle({ mod: md, olculer: g.olculer.length ? g.olculer : [bosOlcu()] })}
                className={cn("h-11 rounded-lg text-sm font-semibold text-muted-foreground disabled:opacity-40", g.mod === md && "bg-card text-foreground shadow-sm")}
              >
                {md === "miktar" ? "Miktarı yaz" : "Ölçüden hesapla"}
              </button>
            ))}
          </div>

          {g.mod === "miktar" ? (
            <div className="space-y-2">
              <Label htmlFor="mk-miktar">Miktar</Label>
              <div className="relative">
                <Input id="mk-miktar" inputMode="decimal" autoFocus value={g.miktar} onChange={(e) => guncelle({ miktar: e.target.value })} placeholder="0" className="h-14 pr-16 text-xl font-semibold tabular" />
                <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 font-semibold text-muted-foreground">{birim}</span>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-sm font-semibold">Ölçüler <span className="font-normal text-muted-foreground">· adet × en × boy × yükseklik (m), boş alan çarpıma girmez</span></div>
              {g.olculer.map((o, i) => (
                <div key={o.id} className="rounded-xl border bg-background/60 p-2.5">
                  <div className="mb-2 flex items-center gap-2">
                    <Input aria-label={`${i + 1}. ölçü açıklaması`} value={o.aciklama} onChange={(e) => olcuGuncelle(o.id, { aciklama: e.target.value })} placeholder={`${i + 1}. eleman (ör. P118 perde)`} className="h-10 text-sm" />
                    <Button type="button" size="icon" variant="ghost" aria-label="Ölçü satırını sil" disabled={g.olculer.length === 1} onClick={() => guncelle({ olculer: g.olculer.filter((x) => x.id !== o.id) })}><Trash2 className="size-4" /></Button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(["adet", "en", "boy", "yukseklik"] as const).map((a) => (
                      <label key={a} className="space-y-1">
                        <span className="block text-[11px] font-medium text-muted-foreground">{a === "yukseklik" ? "Yükseklik" : a[0].toLocaleUpperCase("tr") + a.slice(1)}</span>
                        <Input inputMode="decimal" value={o[a]} onChange={(e) => olcuGuncelle(o.id, { [a]: e.target.value })} className="h-11 px-2 text-center tabular" />
                      </label>
                    ))}
                  </div>
                  <div className="mt-1.5 text-right text-sm font-semibold tabular">= {fmtSayi(olcuMiktari(o))} {birim}</div>
                </div>
              ))}
              <Button type="button" variant="outline" className="w-full" onClick={() => guncelle({ olculer: [...g.olculer, bosOlcu()] })}><Plus />Ölçü satırı ekle</Button>
            </div>
          )}

          <div className="space-y-1.5 rounded-xl bg-muted p-3 text-sm">
            <div className="flex justify-between font-semibold"><span>Toplam miktar</span><span className="tabular">{fmtSayi(m.miktar)} {birim}</span></div>
            {m.ozet.satirlar.map((s) => (
              <div key={s.id} className="flex justify-between gap-3 text-muted-foreground">
                <span className="min-w-0">{s.aciklama}: {s.miktarMetni} × {fmtTL(s.birimFiyat)}{s.fireOrani ? ` +%${fmtSayi(s.fireOrani)} fire` : ""}</span>
                <span className="tabular whitespace-nowrap">{s.eksikFiyat ? "fiyat yok" : fmtKurus(s.toplamKurus)}</span>
              </div>
            ))}
            <div className="flex justify-between border-t pt-1.5 font-semibold"><span>Tutar</span><span className="text-primary tabular">{m.eksikFiyat ? "Birim fiyat eksik" : fmtKurus(m.ozet.genelToplamKurus)}</span></div>
          </div>

          <Button type="submit" size="xl" className="w-full" disabled={!gecerli}>{ilk ? "Değişiklikleri kaydet" : "Listeye ekle"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// AI METRAJ (Gemini, sunucu üzerinden: /api/ai/metraj)
// =====================================================================
type OneriSatiri = AiOnerisi & { secili: boolean; deger: string };

const GUVEN: Record<AiOnerisi["guven"], React.ReactNode> = {
  yuksek: <Badge variant="success">Yüksek güven</Badge>,
  orta: <Badge variant="warning">Kontrol et</Badge>,
  dusuk: <Badge variant="danger">Düşük güven</Badge>,
};

/** Öneri satırını metraj girişine çevirir (serbest kalemde ad ve birim taşınır, fiyat kullanıcıya kalır). */
const oneriGirisi = (s: OneriSatiri): MetrajGirisi => ({
  id: s.id, kalemId: s.kalemId, yer: s.yer, mod: "miktar", miktar: s.deger, olculer: [], kaynak: "ai",
  ...(s.kalemId === SERBEST_KALEM ? { ozelAd: s.ozelAd ?? "Adsız kalem", ozelBirim: s.ozelBirim ?? "birim", ozelFiyat: "" } : {}),
});

function AiMetraj({ onOnayla, ilkCizim }: { onOnayla: (l: MetrajGirisi[]) => void; ilkCizim?: File[] | null }) {
  const [mod, setMod] = React.useState<"bilgi" | "cizim">(ilkCizim ? "cizim" : "bilgi");
  const [cizimDosyalari, setCizimDosyalari] = React.useState<File[] | null>(ilkCizim ?? null);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1 sm:max-w-xl" role="radiogroup" aria-label="AI metraj kaynağı">
        {([["bilgi", "Proje bilgisi / PDF / Excel"], ["cizim", "AutoCAD çizimleri (DWG)"]] as const).map(([k, ad]) => (
          <button key={k} type="button" role="radio" aria-checked={mod === k} onClick={() => setMod(k)}
            className={cn("flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground", mod === k && "bg-card text-foreground shadow-sm")}>
            {k === "cizim" ? <Layers className="size-4" /> : <Sparkles className="size-4" />}{ad}
          </button>
        ))}
      </div>
      {mod === "cizim"
        ? <CizimMetraj onOnayla={onOnayla} ilkDosyalar={cizimDosyalari} />
        : <BilgiMetraj onOnayla={onOnayla} onCizim={(l) => { setCizimDosyalari(l); setMod("cizim"); }} />}
    </div>
  );
}

function BilgiMetraj({ onOnayla, onCizim }: { onOnayla: (l: MetrajGirisi[]) => void; onCizim: (l: File[]) => void }) {
  const { fiyatlar } = useDurum();
  const [bilgi, setBilgi] = React.useState({ yapiTipi: "konut", tasiyici: "karkas", normalKat: "12", bodrumKat: "2", katAlani: "480", daireSayisi: "48" });
  const [metin, setMetin] = React.useState("");
  const [dosya, setDosya] = React.useState<File | null>(null);
  const [asama, setAsama] = React.useState(-1);
  const [satirlar, setSatirlar] = React.useState<OneriSatiri[]>([]);
  const [cevap, setCevap] = React.useState<MetrajAiCevabi | null>(null);
  const [hataMesaji, setHataMesaji] = React.useState<string | null>(null);
  const zamanlayicilar = React.useRef<number[]>([]);
  const iptal = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => { zamanlayicilar.current.forEach(clearTimeout); iptal.current?.abort(); }, []);

  const ADIMLAR = dosya
    ? ["Dosya sunucuya gönderiliyor", "Gemini dosyayı okuyor", "Kalem kalem metraj önerisi hazırlanıyor"]
    : ["Bilgiler sunucuya gönderiliyor", "Gemini bilgileri değerlendiriyor", "Kalem kalem metraj önerisi hazırlanıyor"];
  const calisiyor = asama >= 0 && asama < 3;

  const sayi = (v: string) => Math.max(0, sayiOku(v) ?? 0);
  const yapi: YapiBilgisi = {
    yapiTipi: bilgi.yapiTipi as YapiBilgisi["yapiTipi"], tasiyici: bilgi.tasiyici as YapiBilgisi["tasiyici"],
    normalKat: sayi(bilgi.normalKat), bodrumKat: sayi(bilgi.bodrumKat), katAlani: sayi(bilgi.katAlani), daireSayisi: sayi(bilgi.daireSayisi),
  };
  const formHazir = yapi.katAlani > 0 && yapi.normalKat + yapi.bodrumKat > 0;
  const hazir = formHazir || !!metin.trim() || !!dosya;

  const sonucuGoster = (c: MetrajAiCevabi) => {
    setCevap(c);
    setSatirlar(c.oneriler.map((o) => ({ ...o, secili: true, deger: String(o.oneri).replace(".", ",") })));
  };

  const baslat = async () => {
    zamanlayicilar.current.forEach(clearTimeout);
    iptal.current?.abort();
    const ctrl = new AbortController();
    iptal.current = ctrl;
    setSatirlar([]);
    setCevap(null);
    setHataMesaji(null);
    setAsama(0);
    zamanlayicilar.current = [window.setTimeout(() => setAsama((a) => (a === 0 ? 1 : a)), 1200), window.setTimeout(() => setAsama((a) => (a === 1 ? 2 : a)), 6000)];
    try {
      const c = await metrajOnerisiIste({ bilgi: yapi, metin, dosya }, ctrl.signal);
      if (ctrl.signal.aborted) return;
      sonucuGoster(c);
      setAsama(3);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      setHataMesaji(e instanceof MetrajAiHatasi ? e.message : "Beklenmeyen bir hata oluştu. Tekrar deneyin.");
      setAsama(-1);
    } finally {
      zamanlayicilar.current.forEach(clearTimeout);
    }
  };

  const prototipleDene = () => {
    setHataMesaji(null);
    sonucuGoster(prototipOnerisi(yapi));
    setAsama(3);
  };

  const girisler: MetrajGirisi[] = satirlar.filter((s) => s.secili).map(oneriGirisi);
  const ozet = metrajOzeti(girisler, fiyatlar);
  const onayla = () => onOnayla(girisler.map((g) => ({ ...g, id: yeniId() })));
  const excelAl = () => dosyaIndir("ai-metraj-onerisi.csv", csvOlustur([[...SABLON_BASLIK], ...girisler.map((g) => [girisAdi(g), g.yer, girisMiktari(g), girisBirimi(g)])]));
  const alan = (ad: keyof typeof bilgi, etiket: string, ek?: string) => (
    <div className="space-y-2">
      <Label htmlFor={"ai-" + ad}>{etiket}</Label>
      <div className="relative">
        <Input id={"ai-" + ad} inputMode="decimal" value={bilgi[ad]} onChange={(e) => setBilgi((b) => ({ ...b, [ad]: e.target.value }))} className={cn("tabular", ek && "pr-12")} />
        {ek && <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">{ek}</span>}
      </div>
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Yapı bilgileri</CardTitle>
            <CardDescription>İşi anlatın, proje dosyasını ekleyin veya birkaç bilgi girin; AI kalem kalem metraj önersin.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="ai-metin">İşi kendi cümlelerinizle anlatın (isteğe bağlı)</Label>
              <Textarea
                id="ai-metin" rows={4} maxLength={8000} value={metin} onChange={(e) => setMetin(e.target.value)}
                placeholder="Örn: 3. ve 4. kat döşemeleri 410'ar m², 12 cm. Kolonlar 30x60, katta 18 adet, kat yüksekliği 2,9 m. 3. katta 520 m² iç duvar örülecek."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="ai-tip">Yapı tipi</Label>
                <NativeSelect id="ai-tip" value={bilgi.yapiTipi} onChange={(e) => setBilgi((b) => ({ ...b, yapiTipi: e.target.value }))}>
                  <option value="konut">Konut</option><option value="ticari">Ofis / ticari</option><option value="villa">Villa</option>
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ai-tas">Taşıyıcı sistem</Label>
                <NativeSelect id="ai-tas" value={bilgi.tasiyici} onChange={(e) => setBilgi((b) => ({ ...b, tasiyici: e.target.value }))}>
                  <option value="karkas">Karkas</option><option value="tunel">Tünel kalıp</option>
                </NativeSelect>
              </div>
              {alan("normalKat", "Normal kat sayısı", "kat")}
              {alan("bodrumKat", "Bodrum kat sayısı", "kat")}
              {alan("katAlani", "Bir katın alanı", "m²")}
              {alan("daireSayisi", "Daire sayısı", "adet")}
            </div>
            <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-center text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
              <FileUp className="size-7" />
              {dosya ? dosya.name : "Proje dosyası ekle (isteğe bağlı)"}
              <span className="px-4 text-xs font-normal">PDF pafta, metraj tablosu (Excel .xlsx / CSV) veya fotoğraf. En fazla 50 MB. DWG/DXF seçerseniz çizimden metraj açılır.</span>
              <input type="file" hidden multiple accept=".pdf,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp,.heic,.dwg,.dxf" onChange={(e) => {
                const l = Array.from(e.target.files ?? []);
                e.target.value = "";
                const cizimler = l.filter((f) => /\.(dwg|dxf)$/i.test(f.name));
                if (cizimler.length) onCizim(cizimler); else setDosya(l[0] ?? null);
              }} />
            </label>
            {dosya && <Button variant="link" className="h-auto p-0 text-muted-foreground" onClick={() => setDosya(null)}><X />Dosyayı kaldır</Button>}
            <Button size="xl" className="w-full" disabled={!hazir || calisiyor} onClick={baslat}><Sparkles className="size-5" />Metraj önerisi çıkar</Button>
            {calisiyor && (
              <ol className="space-y-2 text-sm">
                {ADIMLAR.map((a, i) => (
                  <li key={a} className="flex items-center gap-2">
                    {asama > i ? <CheckCircle2 className="size-5 text-success" /> : asama === i ? <Loader2 className="size-5 animate-spin text-primary" /> : <span className="size-5 rounded-full border-2" />}
                    <span className={asama > i ? "" : "text-muted-foreground"}>{a}</span>
                  </li>
                ))}
              </ol>
            )}
            {hataMesaji && (
              <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                <p className="flex gap-2 font-semibold text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" />AI önerisi alınamadı</p>
                <p>{hataMesaji}</p>
                {formHazir && <Button variant="outline" size="sm" onClick={prototipleDene}>AI olmadan, örnek katsayılarla dene</Button>}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Nasıl çalışır?</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p><span className="font-semibold text-foreground">1. AI önerir:</span> Gemini, anlattığınız işten veya proje dosyasından kalem kalem miktar çıkarır, her birinin gerekçesini yazar.</p>
            <p><span className="font-semibold text-foreground">2. Siz düzeltirsiniz:</span> Miktarları değiştirin, istemediğiniz kalemlerin işaretini kaldırın.</p>
            <p><span className="font-semibold text-foreground">3. Onaylarsınız:</span> Kalemler manuel metraj listesine geçer. Tutar her zaman birim fiyat kartınızla, kesin matematikle hesaplanır. Fiyatlarınız AI’ya gönderilmez.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Metraj önerisi</CardTitle>
          <CardDescription>{satirlar.length ? `${girisler.length}/${satirlar.length} kalem seçili · tutar ${fmtMilyon(ozet.toplamKurus / 100)}` : "Öneri hazırlanınca burada listelenir"}</CardDescription>
        </CardHeader>
        <CardContent>
          {cevap && (cevap.ozet || cevap.uyarilar.length > 0) && (
            <div className="mb-4 space-y-2 rounded-lg bg-muted p-3 text-sm">
              {cevap.ozet && <p>{cevap.ozet}</p>}
              {cevap.uyarilar.length > 0 && (
                <ul className="space-y-1">
                  {cevap.uyarilar.map((u) => <li key={u} className="flex gap-2 text-muted-foreground"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />{u}</li>)}
                </ul>
              )}
            </div>
          )}
          {!satirlar.length ? (
            <div className="grid h-48 place-items-center rounded-lg bg-muted px-4 text-center text-sm text-muted-foreground">
              {calisiyor ? "Hazırlanıyor… (dosyaya göre 10-40 saniye sürebilir)" : cevap ? "AI bu bilgilerden kalem çıkaramadı. Daha fazla ayrıntı yazın veya dosya ekleyin." : "Bilgileri girip “Metraj önerisi çıkar”a basın"}
            </div>
          ) : (
            <div className="space-y-4">
              <ul className="divide-y rounded-lg border">
                {satirlar.map((s) => {
                  const g = oneriGirisi(s);
                  const ad = girisAdi(g);
                  const birim = girisBirimi(g);
                  const duzeltildi = sayiOku(s.deger) !== s.oneri;
                  const tutar = girisMaliyeti(g, fiyatlar);
                  const set = (d: Partial<OneriSatiri>) => setSatirlar((l) => l.map((x) => (x.id === s.id ? { ...x, ...d } : x)));
                  return (
                    <li key={s.id} className={cn("flex flex-wrap items-start gap-x-3 gap-y-2 p-3 text-sm", !s.secili && "opacity-50")}>
                      <input type="checkbox" aria-label={`${ad} kalemini dahil et`} checked={s.secili} onChange={(e) => set({ secili: e.target.checked })} className="mt-1 size-5 accent-[var(--primary)]" />
                      <div className="min-w-0 flex-1 basis-48">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{ad}</span>{GUVEN[s.guven]}
                          {s.kalemId === SERBEST_KALEM && <Badge variant="secondary">Fiyat kartında yok</Badge>}
                          {duzeltildi && <Badge variant="secondary">Düzeltildi</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground">{s.yer}{s.gerekce ? ` · ${s.gerekce}` : ""}</div>
                        {duzeltildi && <div className="text-xs text-muted-foreground">AI önerisi: {fmtSayi(s.oneri)} {birim}</div>}
                      </div>
                      <div className="flex w-full items-center gap-2 pl-8 sm:w-auto sm:pl-0">
                        <div className="relative w-36">
                          <Input aria-label={`${ad} miktarı`} inputMode="decimal" value={s.deger} disabled={!s.secili} onChange={(e) => set({ deger: e.target.value })} className="h-11 pr-11 text-right font-semibold tabular" />
                          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">{birim}</span>
                        </div>
                        <span className="ml-auto w-28 text-right font-semibold tabular sm:ml-0">{tutar.eksikFiyat ? "—" : fmtMilyon(tutar.ozet.genelToplamKurus / 100)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-end justify-between rounded-lg bg-muted p-3">
                <span className="text-sm font-semibold">Seçili kalemlerin tutarı</span>
                <span className="font-display text-2xl font-bold text-primary tabular">{fmtKurus(ozet.toplamKurus)}</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button size="lg" onClick={onayla} disabled={!girisler.length}><CheckCircle2 />Onayla ve listeye ekle</Button>
                <Button size="lg" variant="outline" onClick={excelAl} disabled={!girisler.length}><Download />Excel olarak al</Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {cevap?.kaynak === "gemini"
                  ? `Miktarlar Gemini (${cevap.model}) tarafından önerildi; onaylamadan önce kontrol edin. `
                  : "Bu öneri AI ile değil, örnek katsayılarla üretildi. "}
                Tutarlar AI’dan değil, fiyat kartınızdan hesaplanır. “—” görünen kalemlerin fiyatını listeye ekledikten sonra girebilirsiniz.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
