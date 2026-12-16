"use client";
/**
 * Çizimden (DWG / DXF) metraj.
 *  1. Kullanıcı mimari, statik, geoteknik DWG'lerini birlikte yükler (çevirmesi gerekmez).
 *  2. Sunucu her çizimi okur: katman bazında KESİN ölçüler + metraj için anlamlı yazılar (/api/cizim/oku).
 *  3. Proje metrajı: betonarme (beton, kalıp, grobeton) statik çizimden KODLA ölçülür (okuma sırasında,
 *     lib/cizim/betonarme-metraj.ts); AI bu ölçümü yalnızca kontrol eder ve diğer kalemler için ÖLÇÜ
 *     SATIRLARI önerir (/api/ai/proje-metraj). Sonuç kalem kalem gösterilir; her kalemde katlar temelden yukarı.
 *  4. Gelişmiş: tek çizimde katmanları kalemlerle elle/AI ile eşleme (/api/ai/cizim).
 *  Miktar (adet × en × boy × yükseklik) ve tutar her zaman saf JS ile (lib/metraj.ts) hesaplanır.
 */
import * as React from "react";
import { AlertTriangle, Bug, CheckCircle2, ChevronDown, Download, FileUp, Layers, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtMilyon, fmtSayi } from "@/lib/hesap";
import {
  METRAJ_KALEMLERI, SERBEST_KALEM, csvOlustur, dosyaIndir, girisAdi, girisBirimi, girisMaliyeti, girisMiktari, metrajOzeti, olcuMiktari, type MetrajGirisi,
} from "@/lib/metraj";
import {
  BIRIMLER, OLCU_TURLERI, aiOzeti, birimMetre, birimTahmini, carpanEtiketi, cizimTuruBul, cizimTuruTahmini, eslesmeGirisi, kuralEslesmesi, olcuBirimi,
  betonarmeOzetMetni, projeAiPaketi, projeKalemiGirisi, sayiMetni, tabanDeger, type AiProjeKalemi, type BirimKodu, type CizimAyari, type Eslesme, type OlcuTuru,
} from "@/lib/cizim/eslestirme";
import { CizimHatasi, aiEslestir, cizimOku, projeMetrajiIste, type AiEslestirmeCevabi, type OlculenBilgisi, type ProjeMetrajiCevabi } from "@/lib/cizim/istemci";
import { katSirasi } from "@/lib/cizim/kat-sirasi";
import { aiCakismalari, kodlaOlculenler, type AyiklananSatir, type TabloMetraji } from "@/lib/cizim/tablo-metraji";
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

// =====================================================================
// ÇOKLU ÇİZİM: dosya listesi + proje metrajı (AI) + gelişmiş katman eşleştirme
// =====================================================================
type CizimDosyasi = {
  id: string;
  ad: string;
  boyut: number;
  dosya: File;
  durum: "sirada" | "yukleniyor" | "okunuyor" | "hazir" | "hata";
  oran: number;
  hata?: string;
  ozet?: CizimOzeti;
  ayar: CizimAyari;
  birimNedeni?: string;
};

const TUR_ADI: Record<ReturnType<typeof cizimTuruTahmini>, string> = { mimari: "Mimari", statik: "Statik", geoteknik: "Geoteknik", diger: "Çizim" };
const mb = (b: number) => `${fmtSayi(Math.round((b / 1024 / 1024) * 10) / 10)} MB`;
let dosyaSayac = 0;

export function CizimMetraj({ onOnayla, ilkDosyalar }: { onOnayla: (l: MetrajGirisi[]) => void; ilkDosyalar?: File[] | null }) {
  const [dosyalar, setDosyalar] = React.useState<CizimDosyasi[]>([]);
  const [hata, setHata] = React.useState<string | null>(null);
  const [gelismis, setGelismis] = React.useState<string | null>(null);
  const guncelle = (id: string, d: Partial<CizimDosyasi>) => setDosyalar((l) => l.map((x) => (x.id === id ? { ...x, ...d } : x)));

  /**
   * Dosyaları sırayla sunucuya gönderir. Bilerek effect temizliğinde iptal edilmez:
   * React geliştirme modunda (Strict Mode) bileşen bir kez söküp yeniden takılır; eski sürüm
   * bu sırada isteği iptal ettiği için yükleme %0'da takılıyordu.
   */
  const ekle = React.useCallback(async (secilen: File[]) => {
    setHata(null);
    const uygun = secilen.filter((f) => /\.(dwg|dxf)$/i.test(f.name));
    const reddedilen = secilen.filter((f) => !/\.(dwg|dxf)$/i.test(f.name));
    if (reddedilen.length)
      setHata(`${reddedilen.map((f) => f.name).join(", ")}: yalnızca .dwg ve .dxf okunur. PDF ve Excel'i "Proje bilgisi / PDF / Excel" bölümünden yükleyin.`);
    const yeni: CizimDosyasi[] = uygun.map((f) => ({
      id: `d${Date.now().toString(36)}${(dosyaSayac++).toString(36)}`, ad: f.name, boyut: f.size, dosya: f, durum: "sirada", oran: 0,
      ayar: { birim: "cm", katYuksekligi: "2,90", katTekrari: "1" },
    }));
    if (!yeni.length) return;
    setDosyalar((l) => [...l, ...yeni]);
    for (const d of yeni) {
      guncelle(d.id, { durum: "yukleniyor", oran: 0 });
      try {
        const ozet = await cizimOku(d.dosya, (oran) => guncelle(d.id, { oran }), () => guncelle(d.id, { durum: "okunuyor", oran: 1 }));
        const t = birimTahmini(ozet);
        guncelle(d.id, { durum: "hazir", ozet, ayar: { ...d.ayar, birim: t.kod }, birimNedeni: t.neden });
      } catch (e) {
        guncelle(d.id, { durum: "hata", hata: e instanceof CizimHatasi ? e.message : "Beklenmeyen bir hata oluştu." });
      }
    }
  }, []);

  // "Proje bilgisi" bölümündeki dosya seçiciden DWG gelirse bir kez işle (Strict Mode'da iki kez değil)
  const islenen = React.useRef(new WeakSet<File[]>());
  React.useEffect(() => {
    if (ilkDosyalar?.length && !islenen.current.has(ilkDosyalar)) {
      islenen.current.add(ilkDosyalar);
      void ekle(ilkDosyalar);
    }
  }, [ilkDosyalar, ekle]);

  const hazirlar = dosyalar.filter((d) => d.durum === "hazir" && d.ozet);
  const calisiyor = dosyalar.some((d) => d.durum === "sirada" || d.durum === "yukleniyor" || d.durum === "okunuyor");
  const gelismisDosya = dosyalar.find((d) => d.id === gelismis && d.ozet);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>AutoCAD çizimlerini yükleyin</CardTitle>
            <CardDescription>Mimari, statik ve geoteknik DWG dosyalarını birlikte seçin. Çevirmenize gerek yok; hepsi birlikte incelenir.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label
              className="flex h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-center text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); void ekle(Array.from(e.dataTransfer.files ?? [])); }}
            >
              <FileUp className="size-8" />
              DWG / DXF dosyalarını seçin (birden fazla seçebilirsiniz)
              <span className="px-4 text-xs font-normal">Ctrl ile birden çok dosya seçin veya sürükleyip bırakın · dosya başına en fazla 150 MB</span>
              <input type="file" hidden multiple accept=".dwg,.dxf" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; void ekle(l); }} />
            </label>
            {hata && <p role="alert" className="flex gap-2 rounded-lg bg-destructive/10 p-2.5 text-sm text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{hata}</p>}
            {dosyalar.length > 0 && (
              <ul className="space-y-2">
                {dosyalar.map((d) => (
                  <li key={d.id} className="rounded-xl border bg-background/60 p-3 text-sm">
                    <div className="flex items-start gap-2">
                      {d.durum === "hazir" ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                        : d.durum === "hata" ? <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
                        : <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-primary" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold break-all">{d.ad}</span>
                          <Badge variant="secondary">{TUR_ADI[d.ozet ? cizimTuruBul(d.ozet) : cizimTuruTahmini(d.ad)]}</Badge>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {mb(d.boyut)} ·{" "}
                          {d.durum === "sirada" ? "sırada bekliyor"
                            : d.durum === "yukleniyor" ? `yükleniyor %${Math.round(d.oran * 100)}`
                            : d.durum === "okunuyor" ? "çizim okunuyor, ölçülüyor…"
                            : d.durum === "hata" ? d.hata
                            : `${fmtSayi(d.ozet!.varlikSayisi)} nesne · ${d.ozet!.katmanlar.length} katman · ${fmtSayi(d.ozet!.metinler.length)} yazı · ${fmtSayi(Math.round(d.ozet!.sureMs / 100) / 10)} sn`}
                        </div>
                      </div>
                      <Button size="icon" variant="ghost" aria-label="Listeden çıkar" onClick={() => { setDosyalar((l) => l.filter((x) => x.id !== d.id)); if (gelismis === d.id) setGelismis(null); }}><X className="size-4" /></Button>
                    </div>
                    {(d.durum === "yukleniyor" || d.durum === "okunuyor") && <Progress className="mt-2" value={d.durum === "yukleniyor" ? d.oran * 90 : 95} />}
                    {d.durum === "hazir" && d.ozet && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 text-xs text-muted-foreground">Birim</span>
                          <NativeSelect aria-label={`${d.ad} çizim birimi`} className="h-9 text-sm" value={d.ayar.birim} onChange={(e) => guncelle(d.id, { ayar: { ...d.ayar, birim: e.target.value as BirimKodu } })}>
                            {BIRIMLER.map((x) => <option key={x.kod} value={x.kod}>{x.ad}</option>)}
                          </NativeSelect>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => setGelismis(gelismis === d.id ? null : d.id)}>
                          <Layers />{gelismis === d.id ? "Katman listesini gizle" : "Katman listesi"}
                        </Button>
                        {d.ozet.kapsam && (
                          <p className="text-xs text-muted-foreground sm:col-span-2">
                            Çizim alanı {m(d.ozet.kapsam.genislik * birimMetre(d.ayar.birim), 0)} × {m(d.ozet.kapsam.yukseklik * birimMetre(d.ayar.birim), 0)} m (tüm paftalar yan yana). {d.birimNedeni}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Nasıl çalışır?</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p><span className="font-semibold text-foreground">1. Çizimler kodla ölçülür:</span> Her DWG sunucumuzda açılır. Statikten kolon, perde, kiriş, döşeme, radye ve kalıp kat kat ölçülür; geoteknikteki müellif metraj özeti (kuyu temel) okunur; mimarideki oda damgalarından parke, zemin seramiği ve tavan boyası alanları toplanır.</p>
            <p><span className="font-semibold text-foreground">2. AI eksikleri tamamlar:</span> Kodla ölçülemeyen kalemleri (kazı, donatı, duvar, sıva, fayans, doğrama …) metraj tariflerine göre kalem kalem ölçü satırı olarak yazar ve kod ölçümünü kontrol eder. 1-3 dakika sürebilir.</p>
            <p><span className="font-semibold text-foreground">3. Çarpımı uygulama yapar:</span> Her satır adet × en × boy × yükseklik olarak hesaplanır, tutar fiyat kartınızdan gelir. Sonuç kalem kalem gelir (beton, kalıp, donatı …); her kalemin içinde katlar temelden yukarı dizilir. Siz satırları kontrol edip onaylarsınız.</p>
          </CardContent>
        </Card>
      </div>

      {hazirlar.length > 0 && <ProjeMetraji cizimler={hazirlar} bekleniyor={calisiyor} onOnayla={onOnayla} />}

      {gelismisDosya && (
        <KatmanEslestirme
          key={gelismisDosya.id}
          ozet={gelismisDosya.ozet!}
          ayar={gelismisDosya.ayar}
          setAyar={(a) => guncelle(gelismisDosya.id, { ayar: a })}
          onOnayla={onOnayla}
        />
      )}
    </div>
  );
}

// ---------------- Proje metrajı: betonarme kodla ölçülür, diğer kalemleri AI önerir ----------------
type ProjeSatiri = AiProjeKalemi & { id: string; secili: boolean };

/** Kat sırası (temelden yukarı): kodla ölçülenlerde katSira, AI kalemlerinde yer adından. */
const siraBul = (s: AiProjeKalemi) => s.katSira ?? katSirasi(s.yer);
const katEtiketi = (sira: number): string | null => {
  if (sira === -1000) return "Temel";
  if (sira < 0 && Number.isInteger(sira)) return `${-sira}. Bodrum Kat`;
  if (sira === 0) return "Zemin Kat";
  if (sira === 0.5) return "Asma Kat";
  if (sira > 0 && sira < 100 && Number.isInteger(sira)) return `${sira}. Normal Kat`;
  if (sira === 800) return "Çekme Kat";
  if (sira === 900) return "Çatı";
  return null;
};
/** Kot yazımı: +3,88 / −4,40 / ±0,00 */
const kotMetni = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(2).replace(".", ",")}`;
const kalemSirasi = (id: string) => {
  const i = METRAJ_KALEMLERI.findIndex((k) => k.id === id);
  return i < 0 ? 999 : i;
};

type KatKutusu = { anahtar: string; ad: string; sira: number; satirlar: ProjeSatiri[] };
type KatBlogu = { tur: "kat"; kat: KatKutusu } | { tur: "benzer"; katlar: KatKutusu[] };
/** Bir kalemin (ör. C30 betonu) tüm katlardaki satırları; katlar temelden yukarı. */
type KalemBolumu = { anahtar: string; kalemId: string; satirlar: ProjeSatiri[]; bloklar: KatBlogu[] };

/** Ardışık katlarda bir kalemin miktarı en fazla bu oranda farklıysa o katlar açılır tek satırda toplanır. */
const BENZERLIK = 0.02;
/** Kat adı tanınmayan yerler ("Genel", "Cephe") kalemin en sonunda gösterilir. */
const yukariSira = (s: AiProjeKalemi) => {
  const k = siraBul(s);
  return k === 500 ? 5000 : k;
};
const kalemAnahtari = (s: AiProjeKalemi) => `${s.kalemId}|${s.ozelAd ?? ""}`;

/** Tek kalemin satırlarını temelden yukarı KAT KAT dizer; miktarı aynı ya da çok yakın ardışık katları tek blokta toplar. */
function katBloklari(satirlar: ProjeSatiri[], miktar: (s: ProjeSatiri) => number): KatBlogu[] {
  const sirali = satirlar
    .map((s, i) => ({ s, i }))
    .sort((a, b) => yukariSira(a.s) - yukariSira(b.s) || a.i - b.i)
    .map((x) => x.s);
  const katlar: KatKutusu[] = [];
  for (const s of sirali) {
    const sira = siraBul(s);
    const tanindi = sira !== 500;
    const anahtar = tanindi ? `k${sira}` : `y${s.yer}`;
    let k = katlar.find((x) => x.anahtar === anahtar);
    if (!k) {
      k = { anahtar, ad: (tanindi && katEtiketi(sira)) || s.yer, sira, satirlar: [] };
      katlar.push(k);
    }
    k.satirlar.push(s);
  }
  const toplam = (k: KatKutusu) => k.satirlar.reduce((t, s) => t + miktar(s), 0);
  const benzer = (a: number, b: number) => Math.abs(a - b) <= Math.max(BENZERLIK * Math.max(Math.abs(a), Math.abs(b)), 0.01);
  const katMi = (k: KatKutusu) => k.anahtar.startsWith("k") && k.sira !== -1000;
  const bloklar: KatBlogu[] = [];
  for (let i = 0; i < katlar.length; ) {
    let j = i + 1;
    if (katMi(katlar[i])) {
      const ilk = toplam(katlar[i]);
      while (j < katlar.length && katMi(katlar[j]) && benzer(ilk, toplam(katlar[j]))) j++;
    }
    bloklar.push(j - i >= 2 ? { tur: "benzer", katlar: katlar.slice(i, j) } : { tur: "kat", kat: katlar[i] });
    i = j;
  }
  return bloklar;
}

/**
 * Sonuç KALEM KALEM gösterilir (grobeton → beton → kalıp → donatı …): önce bir kalemin
 * tüm katları temelden yukarı, sonra bir sonraki kalemin tüm katları.
 */
function kalemBolumleri(satirlar: ProjeSatiri[], miktar: (s: ProjeSatiri) => number): KalemBolumu[] {
  const gruplar = new Map<string, ProjeSatiri[]>();
  for (const s of satirlar) gruplar.set(kalemAnahtari(s), [...(gruplar.get(kalemAnahtari(s)) ?? []), s]);
  return [...gruplar]
    .map(([anahtar, l]) => ({ anahtar, kalemId: l[0].kalemId, satirlar: l, bloklar: katBloklari(l, miktar) }))
    .sort((a, b) => kalemSirasi(a.kalemId) - kalemSirasi(b.kalemId));
}

/** Otomatik tekrarın sonucunu ilk sonuca ekler; tekrar istenen grupların eski "alınamadı" uyarıları düşer. */
function cevaplariBirlestir(ilk: ProjeMetrajiCevabi, ek: ProjeMetrajiCevabi, istenen: string[]): ProjeMetrajiCevabi {
  return {
    ...ilk,
    katlar: ilk.katlar.length ? ilk.katlar : ek.katlar,
    kalemler: [...ilk.kalemler, ...ek.kalemler],
    uyarilar: [...ek.uyarilar, ...ilk.uyarilar.filter((u) => !istenen.some((p) => u.startsWith(`"${p}"`)))],
    ozet: [ilk.ozet, ek.ozet].filter(Boolean).join(" "),
    eksikParcalar: [...ilk.eksikParcalar.filter((p) => !istenen.includes(p)), ...ek.eksikParcalar],
    geciciEksik: [],
  };
}

/**
 * Analiz kaydı (hata ayıklama): bir proje metrajı çalıştırmasında AI'ya giden her istek, sunucunun
 * döndürdüğü iz (adım adım talimat, çizim metinleri, denemeler, ham cevap, elenen kalemler) ve
 * kodla yazıldığı için ayıklanan AI satırları. Kullanıcı yanlış bir sonucu bu dosyayla paylaşır.
 */
type IstekKaydi = {
  tur: "ilk" | "otomatik-tekrar" | "eksikleri-tamamla";
  baslangic: string;
  sureMs: number;
  istenenGruplar: string[] | "hepsi";
  sonuc: "tamam" | "hata";
  hata?: string;
  eksikParcalar?: string[];
  kalemler?: AiProjeKalemi[];
  iz?: unknown;
};
type AnalizKaydi = { baslangic: string; paket: unknown; olculen?: OlculenBilgisi; istekler: IstekKaydi[]; ayiklanan: AyiklananSatir[] };

function ProjeMetraji({ cizimler, bekleniyor, onOnayla }: { cizimler: CizimDosyasi[]; bekleniyor: boolean; onOnayla: (l: MetrajGirisi[]) => void }) {
  const { fiyatlar } = useDurum();
  const [not, setNot] = React.useState("");
  const [durum, setDurum] = React.useState<"bos" | "calisiyor">("bos");
  const [gecen, setGecen] = React.useState(0);
  const [hata, setHata] = React.useState<string | null>(null);
  const [cevap, setCevap] = React.useState<ProjeMetrajiCevabi | null>(null);
  const [satirlar, setSatirlar] = React.useState<ProjeSatiri[]>([]);
  const [otomatikTekrar, setOtomatikTekrar] = React.useState<string[] | null>(null);
  const kayit = React.useRef<AnalizKaydi | null>(null);
  const [kayitVar, setKayitVar] = React.useState(false);
  const iptal = React.useRef<AbortController | null>(null);

  // Statik çizimden kodla ölçülmüş betonarme (birden fazla statik çizim varsa ilki) ve geoteknik
  // çizimdeki müellif metraj tabloları (kuyu temel) — ikisi de kodla; AI bu kalemleri yazmaz.
  const betonarme = cizimler.map((c) => c.ozet?.betonarme).find((b) => b && b.kalemler.length) ?? null;
  const tablolar = cizimler.map((c) => c.ozet?.tabloMetraji).filter((t): t is TabloMetraji => !!t);
  const mahal = cizimler.map((c) => c.ozet?.mahal).find((m) => m && m.kalemler.length) ?? null;
  const kodla = kodlaOlculenler(betonarme, tablolar, mahal);
  const kodlaVar = kodla.kalemler.length > 0;

  React.useEffect(() => {
    if (durum !== "calisiyor") return;
    const bas = Date.now();
    const z = window.setInterval(() => setGecen(Math.floor((Date.now() - bas) / 1000)), 1000);
    return () => window.clearInterval(z);
  }, [durum]);

  const baslat = async (tamamla = false) => {
    iptal.current?.abort();
    const ctrl = new AbortController();
    iptal.current = ctrl;
    setDurum("calisiyor"); setGecen(0); setHata(null); setOtomatikTekrar(null);
    const eksik = tamamla && cevap ? cevap.eksikParcalar : undefined;
    const kodKatlari = betonarme?.katlar.map((k) => ({ ad: k.ad, altKot: k.altKot, ustKot: k.ustKot, yukseklik: k.yukseklik ?? 0 })) ?? [];
    const ekBilgi = kodla.geoOzet ? `${kodla.geoOzet} Donatıyı (demir) yazarken bu tablodaki kuyu temel demirini tekrar ekleme.` : "";
    const olculen = kodlaVar
      ? { kalemler: kodla.olculenIdler, katlar: kodKatlari, ozet: [betonarme ? betonarmeOzetMetni(betonarme) : "", ekBilgi, kodla.mahalOzet].filter(Boolean).join("\n") }
      : undefined;
    let c: ProjeMetrajiCevabi | null = null;
    let aiHatasi: string | null = null;
    const paket = projeAiPaketi(cizimler.map((x) => ({ ozet: x.ozet!, ayar: x.ayar })));
    // Yeni çalıştırmada kayıt sıfırlanır; "Eksikleri tamamla" aynı kayda eklenir
    if (!eksik || !kayit.current) kayit.current = { baslangic: new Date().toISOString(), paket, olculen, istekler: [], ayiklanan: [] };
    const k = kayit.current;
    setKayitVar(true);
    const iste = async (tur: IstekKaydi["tur"], gruplar?: string[]) => {
      const t0 = Date.now();
      const ortak = { tur, baslangic: new Date(t0).toISOString(), istenenGruplar: gruplar ?? ("hepsi" as const) };
      try {
        const r = await projeMetrajiIste(paket, not, ctrl.signal, gruplar, olculen);
        k.istekler.push({ ...ortak, sureMs: Date.now() - t0, sonuc: "tamam", eksikParcalar: r.eksikParcalar, kalemler: r.kalemler, iz: r.iz });
        return r;
      } catch (e) {
        if (!ctrl.signal.aborted) k.istekler.push({ ...ortak, sureMs: Date.now() - t0, sonuc: "hata", hata: e instanceof Error ? e.message : String(e), iz: e instanceof CizimHatasi ? e.iz : undefined });
        throw e;
      }
    };
    try {
      c = await iste(eksik ? "eksikleri-tamamla" : "ilk", eksik);
      // Google'ın geçici hatasıyla (503 yoğunluk, 500 iç hata) alınamayan gruplar bir kez kendiliğinden yeniden istenir
      const tekrar = c.geciciEksik ?? [];
      if (tekrar.length) {
        setOtomatikTekrar(tekrar);
        try {
          c = cevaplariBirlestir(c, await iste("otomatik-tekrar", tekrar), tekrar);
        } catch (e) {
          if (ctrl.signal.aborted) throw e;
        }
      }
    } catch (e) {
      if (ctrl.signal.aborted) { if (iptal.current === ctrl) setDurum("bos"); return; }
      aiHatasi = e instanceof CizimHatasi ? e.message : "Beklenmeyen bir hata oluştu. Tekrar deneyin.";
    }
    try {
      const yeni = (l: AiProjeKalemi[]) => l.map((k, i) => ({ ...k, id: `pk${Date.now().toString(36)}${i}${k.olculdu ? "k" : ""}`, secili: true }));
      if (eksik && cevap) {
        if (!c) { setHata(aiHatasi); return; }
        // Önceki sonuca ekle: eksik grupların eski uyarılarını kaldır, yenilerini koy
        const eskiUyarilar = cevap.uyarilar.filter((u) => !eksik.some((p) => u.startsWith(`"${p}"`)));
        setCevap({
          ...cevap,
          katlar: cevap.katlar.length ? cevap.katlar : c.katlar,
          uyarilar: [...c.uyarilar, ...eskiUyarilar],
          ozet: [cevap.ozet, c.ozet].filter(Boolean).join(" "),
          eksikParcalar: c.eksikParcalar,
        });
        const { kalan, ayiklanan } = aiCakismalari(c.kalemler, kodla.kalemler);
        k.ayiklanan.push(...ayiklanan);
        setSatirlar((s) => [...s, ...yeni(kalan)]);
        return;
      }
      if (!c && !kodlaVar) { setHata(aiHatasi); return; }
      const ai: ProjeMetrajiCevabi = c ?? { katlar: [], kalemler: [], uyarilar: [], ozet: "", model: "", eksikParcalar: [] };
      setCevap({
        ...ai,
        katlar: betonarme ? kodKatlari : ai.katlar,
        uyarilar: [...kodla.uyarilar, ...ai.uyarilar],
        ozet: [kodla.ozet, ai.ozet].filter(Boolean).join(" "),
      });
      const { kalan, ayiklanan } = aiCakismalari(ai.kalemler, kodla.kalemler);
      k.ayiklanan.push(...ayiklanan);
      setSatirlar([...yeni(kodla.kalemler), ...yeni(kalan)]);
      if (aiHatasi) setHata(`Çizimden kodla ölçülen kalemler listelendi; AI'nın çıkaracağı diğer kalemler alınamadı: ${aiHatasi}`);
    } finally {
      if (iptal.current === ctrl) { setDurum("bos"); setOtomatikTekrar(null); }
    }
  };

  const girisBul = (s: ProjeSatiri) => projeKalemiGirisi(s, s.id);
  const satirMiktari = (s: ProjeSatiri) => girisMiktari(girisBul(s));
  const gruplar = Array.from(new Set(METRAJ_KALEMLERI.map((k) => k.grup)));
  const grupBul = (id: string) => METRAJ_KALEMLERI.find((k) => k.id === id)?.grup ?? "Diğer";
  const grupBolumleri = gruplar
    .map((gr) => ({ gr, bolumler: kalemBolumleri(satirlar.filter((s) => grupBul(s.kalemId) === gr), satirMiktari) }))
    .filter((x) => x.bolumler.length);
  // Ekran, Excel ve onay aynı sırayı (grup → kalem → temelden yukarı kat) kullanır
  const siraliSatirlar = grupBolumleri.flatMap((x) => x.bolumler.flatMap((b) => b.bloklar.flatMap((k) => (k.tur === "kat" ? [k.kat] : k.katlar).flatMap((kat) => kat.satirlar))));
  const girisler = siraliSatirlar.filter((s) => s.secili).map(girisBul);
  const ozet = metrajOzeti(girisler, fiyatlar);
  const sure = `${Math.floor(gecen / 60)}:${String(gecen % 60).padStart(2, "0")}`;
  const kodlu = satirlar.some((s) => s.olculdu);
  const secimDegis = (id: string, secili: boolean) => setSatirlar((l) => l.map((x) => (x.id === id ? { ...x, secili } : x)));
  const excelAl = () => {
    const satir: (string | number)[][] = [["Kalem", "Yer", "Açıklama", "Adet", "En", "Boy", "Yükseklik", "Miktar", "Birim", "Kaynak"]];
    for (const s of siraliSatirlar.filter((x) => x.secili)) {
      const g = girisBul(s);
      const ad = girisAdi(g), birim = girisBirimi(g), kaynak = s.olculdu ? "Çizimden ölçüldü" : "AI önerisi";
      for (const o of g.olculer) satir.push([ad, g.yer, o.aciklama, o.adet, o.en, o.boy, o.yukseklik, olcuMiktari(o), birim, kaynak]);
      satir.push([ad, g.yer, "TOPLAM", "", "", "", "", girisMiktari(g), birim, kaynak]);
    }
    dosyaIndir("proje-metraji.csv", csvOlustur(satir));
  };

  /** Analiz kaydını JSON olarak indirir: her kalemin kaynağı ve formülü, AI'ya giden ve dönen her şey. */
  const kayitIndir = () => {
    const k = kayit.current;
    const izVar = k?.istekler.some((x) => x.iz) ?? false;
    const veri = {
      aciklama: "ŞantiyeRadar proje metrajı analiz kaydı: her kalemin kaynağı (kod/AI) ve ölçü satırları (adet × en × boy × yükseklik), kodun çizimden okuduğu ham ölçümler, AI'ya giden talimatlar ve çizim metinleri, AI'nın ham cevabı, alınmayan kalemler ve nedenleri.",
      surum: 1,
      olusturma: new Date().toISOString(),
      analizBaslangici: k?.baslangic ?? null,
      model: cevap?.model || null,
      kullaniciNotu: not,
      cizimler: cizimler.map((c) => ({
        dosya: c.ad,
        boyutBayt: c.boyut,
        tur: c.ozet ? cizimTuruBul(c.ozet) : cizimTuruTahmini(c.ad),
        birim: c.ayar.birim,
        okumaSuresiMs: c.ozet?.sureMs,
        varlikSayisi: c.ozet?.varlikSayisi,
        katmanSayisi: c.ozet?.katmanlar.length,
        yaziSayisi: c.ozet?.metinler.length,
        notlar: c.ozet?.notlar ?? [],
        betonarme: c.ozet?.betonarme ?? null,
        tabloMetraji: c.ozet?.tabloMetraji ?? null,
        mahal: c.ozet?.mahal ?? null,
      })),
      kodlaOlculen: { kalemler: kodla.kalemler, uyarilar: kodla.uyarilar, ozet: kodla.ozet, aiyaBildirilen: k?.olculen ?? null },
      ai: {
        // Sunucunun izinde çizim metinleri zaten var; yoksa (istek sunucuya ulaşmadıysa) gönderilen paket eklenir
        gonderilenPaket: izVar ? undefined : k?.paket,
        istekler: k?.istekler ?? [],
        kodlaCakistigiIcinAyiklananSatirlar: k?.ayiklanan ?? [],
      },
      sonuc: {
        katlar: cevap?.katlar ?? [],
        uyarilar: cevap?.uyarilar ?? [],
        ozet: cevap?.ozet ?? "",
        eksikGruplar: cevap?.eksikParcalar ?? [],
        secilenKalemTutariKurus: ozet.toplamKurus,
        satirlar: siraliSatirlar.map((s) => {
          const g = girisBul(s);
          return {
            kalem: girisAdi(g), kalemId: s.kalemId, yer: s.yer, katSira: siraBul(s),
            kaynak: s.olculdu ? "kod" : "ai", kaynakAciklamasi: s.kaynak, guven: s.guven, secili: s.secili,
            miktar: girisMiktari(g), birim: girisBirimi(g), gerekce: s.gerekce,
            olculer: g.olculer.map((o) => ({ aciklama: o.aciklama, adet: o.adet, en: o.en, boy: o.boy, yukseklik: o.yukseklik, miktar: olcuMiktari(o) })),
          };
        }),
      },
    };
    const zaman = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
    dosyaIndir(`metraj-analiz-kaydi-${zaman}.json`, JSON.stringify(veri, null, 1), "application/json;charset=utf-8");
  };

  const kayitDugmesi = (
    <div className="flex flex-col gap-1 rounded-lg border border-dashed p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <p className="text-xs text-muted-foreground">
        Yanlış çıkan bir kalem mi var? Analiz kaydı her kalemin nereden geldiğini (kod mu AI mı), hangi ölçü satırlarıyla hesaplandığını, AI&apos;ya ne gönderildiğini ve ne döndüğünü içerir. Dosyayı destekle paylaşın; proje bilgilerini içerir.
      </p>
      <Button variant="outline" onClick={() => kayitIndir()} className="shrink-0"><Bug />Analiz kaydını indir</Button>
    </div>
  );

  const yuvarla = (n: number) => fmtSayi(Math.round(n * 100) / 100);
  const katSatirlari = (k: KatKutusu) =>
    // Kodla ölçülen satır kendi yer adıyla görünür ("Kuyu temel / kuyu perde"), AI satırı katın adıyla
    k.satirlar.map((s) => <ProjeKalemSatiri key={s.id} s={s} baslik={s.olculdu ? s.yer : k.ad} giris={girisBul(s)} onSecim={(v) => secimDegis(s.id, v)} />);
  const kalemBolumu = (b: KalemBolumu) => {
    const g = girisBul(b.satirlar[0]);
    const birim = girisBirimi(g);
    const toplam = b.satirlar.filter((s) => s.secili).reduce((t, s) => t + satirMiktari(s), 0);
    const yerSayisi = b.bloklar.reduce((t, k) => t + (k.tur === "kat" ? 1 : k.katlar.length), 0);
    return (
      <section key={b.anahtar} className="overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b bg-muted/50 px-3 py-2">
          <h4 className="text-sm font-semibold">{girisAdi(g)}{b.satirlar[0].ozelAd && b.kalemId !== SERBEST_KALEM ? `: ${b.satirlar[0].ozelAd}` : ""}</h4>
          <span className="text-sm font-semibold tabular">
            {yuvarla(toplam)} {birim}
            {yerSayisi > 1 && <span className="font-normal text-muted-foreground"> · {yerSayisi} kat, temelden yukarı</span>}
          </span>
        </div>
        <ul className="divide-y">
          {b.bloklar.map((k) => {
            if (k.tur === "kat") return katSatirlari(k.kat);
            const katToplamlari = k.katlar.map((kat) => kat.satirlar.reduce((t, s) => t + satirMiktari(s), 0));
            const enAz = Math.min(...katToplamlari), enCok = Math.max(...katToplamlari);
            return (
              <li key={k.katlar[0].anahtar}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 p-3 text-sm [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
                      <span>
                        <span className="font-semibold">{k.katlar[0].ad} – {k.katlar[k.katlar.length - 1].ad}</span>
                        <span className="block text-xs text-muted-foreground">
                          {k.katlar.length} kat · her katta {enAz === enCok ? yuvarla(enAz) : `${yuvarla(enAz)}–${yuvarla(enCok)}`} {birim} · kat kat görmek için tıklayın
                        </span>
                      </span>
                    </span>
                    <span className="font-display text-lg font-bold tabular whitespace-nowrap">
                      {yuvarla(katToplamlari.reduce((t, x) => t + x, 0))} <span className="text-sm text-muted-foreground">{birim}</span>
                    </span>
                  </summary>
                  <ul className="divide-y border-t bg-muted/20">{k.katlar.flatMap(katSatirlari)}</ul>
                </details>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-accent" />Proje metrajı</CardTitle>
        <CardDescription>
          {cizimler.length} çizim birlikte incelenir: {cizimler.map((c) => TUR_ADI[c.ozet ? cizimTuruBul(c.ozet) : cizimTuruTahmini(c.ad)]).join(" + ")}
          {betonarme && <> · Betonarme statik çizimden kodla ölçüldü ({betonarme.katlar.length} kat{betonarme.ham.radye ? " + radye" : ""})</>}
          {kodla.geoOzet && <> · Kuyu temel geoteknikteki metraj özetinden okundu</>}
          {mahal && <> · Parke, zemin seramiği ve tavan boyası mimarideki oda damgalarından toplandı ({mahal.mahaller.length} oda)</>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="pm-not">AI için not (isteğe bağlı)</Label>
            <Input id="pm-not" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Örn: Çatı ahşap, bahçe duvarı yok, 2 bodrum + zemin + 3 normal kat" />
          </div>
          <Button size="xl" onClick={() => baslat()} disabled={durum === "calisiyor" || bekleniyor}>
            {durum === "calisiyor" ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
            {durum === "calisiyor" ? `İnceleniyor… ${sure}` : cevap ? "Yeniden çıkar" : "Proje metrajını çıkar"}
          </Button>
        </div>
        {bekleniyor && <p className="text-xs text-muted-foreground">Tüm çizimler okununca başlatabilirsiniz.</p>}
        {durum === "calisiyor" && (
          <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
            <p>{otomatikTekrar
              ? `Gemini (Google) şu gruplarda geçici bir sunucu hatası verdi: ${otomatikTekrar.join(", ")}. Bu gruplar kendiliğinden bir kez daha isteniyor; diğer kalemler hazır.`
              : betonarme ? "Betonarme çizimden ölçüldü; AI ölçümü kontrol ediyor ve diğer kalemleri (kazı, donatı, mimari işler) çıkarıyor." : "AI kat başlıklarını, kotları, eleman etiketlerini ve katman ölçülerini inceliyor."} Büyük projelerde 1-3 dakika sürer; sayfadan ayrılmayın.</p>
            <Progress value={Math.min(95, (gecen / 150) * 100)} />
          </div>
        )}
        {cevap && cevap.eksikParcalar.length > 0 && durum !== "calisiyor" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            <span>Alınamayan gruplar: {cevap.eksikParcalar.join(", ")}. Diğer kalemler korunur, yalnızca bunlar tekrar istenir.</span>
            <Button variant="outline" onClick={() => baslat(true)}><RotateCcw />Eksikleri tamamla</Button>
          </div>
        )}
        {hata && (
          <div role="alert" className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" /><span>{hata}</span>
          </div>
        )}
        {hata && !cevap && kayitVar && durum !== "calisiyor" && kayitDugmesi}

        {cevap && (
          <>
            {(cevap.ozet || cevap.katlar.length > 0 || cevap.uyarilar.length > 0) && (
              <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
                {cevap.ozet && <p>{cevap.ozet}</p>}
                {cevap.katlar.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {cevap.katlar.map((k) => (
                      <Badge key={k.ad} variant="secondary">{k.ad}{k.yukseklik ? ` · ${fmtSayi(k.yukseklik)} m` : ""}{k.altKot !== null && k.ustKot !== null ? ` (${kotMetni(k.altKot)} / ${kotMetni(k.ustKot)})` : ""}</Badge>
                    ))}
                  </div>
                )}
                {cevap.uyarilar.map((u) => <p key={u} className="flex gap-2 text-muted-foreground"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />{u}</p>)}
              </div>
            )}
            {!satirlar.length ? (
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">AI bu çizimlerden kalem çıkaramadı. Nota katları ve çizimlerin ne olduğunu yazıp tekrar deneyin.</p>
            ) : (
              <div className="space-y-4">
                {grupBolumleri.map(({ gr, bolumler }) => (
                  <div key={gr}>
                    <div className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{gr}</div>
                    <div className="space-y-2">{bolumler.map(kalemBolumu)}</div>
                  </div>
                ))}
                <div className="flex items-end justify-between rounded-lg bg-muted p-3">
                  <span className="text-sm font-semibold">{girisler.length}/{satirlar.length} kalem · toplam</span>
                  <span className="font-display text-2xl font-bold text-primary tabular">{fmtKurus(ozet.toplamKurus)}</span>
                </div>
                {ozet.eksikFiyatSayisi > 0 && <p className="text-xs text-warning">{ozet.eksikFiyatSayisi} kalemin birim fiyatı yok, toplama girmedi.</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button size="lg" onClick={() => onOnayla(girisler.map((g) => ({ ...g, id: `${g.id}-${Date.now().toString(36)}` })))} disabled={!girisler.length}><CheckCircle2 />Onayla ve metraj listesine ekle</Button>
                  <Button size="lg" variant="outline" onClick={excelAl} disabled={!girisler.length}><Download />Excel olarak al</Button>
                </div>
                {kayitDugmesi}
                <p className="text-xs text-muted-foreground">
                  {kodlu && `Betonarme kalemleri (beton, kalıp, grobeton) statik çizimden KODLA ölçüldü; yapay zeka bu sayıları üretmedi${cevap.model ? ", yalnızca kontrol etti" : ""}. `}
                  {cevap.model ? `Diğer kalemlerin ölçü satırlarını ${cevap.model} çizimdeki yazı ve ölçülerden önerdi; miktarlar bu satırların çarpımıdır. ` : ""}
                  Onayladıktan sonra listede her satırı düzeltebilirsiniz. Bir kalem sürekli yanlış çıkıyorsa <a href="/yonetim/metraj-tarifleri" target="_blank" className="font-semibold underline">metraj tarifini</a> düzeltin; sonraki projelerde de uygulanır.
                </p>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Kalem bölümündeki bir satır: başlıkta kat adı (baslik), altında yer ve kaynak. */
function ProjeKalemSatiri({ s, baslik, giris: g, onSecim }: { s: ProjeSatiri; baslik: string; giris: MetrajGirisi; onSecim: (secili: boolean) => void }) {
  const { fiyatlar } = useDurum();
  const miktar = girisMiktari(g);
  const t = girisMaliyeti(g, fiyatlar);
  const ad = girisAdi(g), birim = girisBirimi(g);
  return (
    <li className={cn("p-3 text-sm", !s.secili && "opacity-50")}>
      <div className="flex items-start gap-3">
        <input type="checkbox" aria-label={`${ad}, ${baslik}: dahil et`} checked={s.secili} onChange={(e) => onSecim(e.target.checked)} className="mt-1 size-5 accent-[var(--primary)]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold">{baslik}</span>
            {s.olculdu && <Badge variant="secondary">Çizimden ölçüldü</Badge>}
            {GUVEN[s.guven]}
          </div>
          <div className="text-xs text-muted-foreground">{[s.yer !== baslik ? s.yer : "", s.kaynak].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="text-right">
          <div className="font-display text-lg font-bold tabular whitespace-nowrap">{fmtSayi(miktar)} <span className="text-sm text-muted-foreground">{birim}</span></div>
          <div className="text-xs font-semibold text-primary tabular">{t.eksikFiyat ? "fiyat yok" : fmtMilyon(t.ozet.genelToplamKurus / 100)}</div>
        </div>
      </div>
      <details className="mt-2 rounded-lg bg-muted/60 px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium">{g.olculer.length} ölçü satırı ve gerekçe</summary>
        {s.gerekce && <p className="mt-1.5 text-xs text-muted-foreground">{s.gerekce}</p>}
        <ul className="mt-1.5 divide-y text-xs">
          {g.olculer.map((o) => {
            const q = olcuMiktari(o);
            return (
              <li key={o.id} className="flex justify-between gap-3 py-1">
                <span className="min-w-0">{o.aciklama || "—"} <span className="text-muted-foreground">({[o.adet, o.en, o.boy, o.yukseklik].filter((x) => x.trim()).join(" × ")})</span></span>
                <span className={cn("font-medium tabular whitespace-nowrap", q < 0 && "text-destructive")}>{fmtSayi(q)} {birim}</span>
              </li>
            );
          })}
        </ul>
      </details>
    </li>
  );
}

// ---------------- Gelişmiş: tek çizimde katman katman eşleştirme ----------------
function KatmanEslestirme({ ozet, ayar, setAyar, onOnayla }: { ozet: CizimOzeti; ayar: CizimAyari; setAyar: (a: CizimAyari) => void; onOnayla: (l: MetrajGirisi[]) => void }) {
  const { fiyatlar } = useDurum();
  const [eslesmeler, setEslesmeler] = React.useState<Record<string, Eslesme>>(() => Object.fromEntries(ozet.katmanlar.map((k) => [k.ad, kuralEslesmesi(k, ayar)])));
  const [ai, setAi] = React.useState<AiEslestirmeCevabi | null>(null);
  const [aiDurum, setAiDurum] = React.useState<"bos" | "calisiyor">("bos");
  const [aiHata, setAiHata] = React.useState<string | null>(null);
  const [aiNot, setAiNot] = React.useState("");
  const [digerleri, setDigerleri] = React.useState(false);

  const katmanHaritasi = React.useMemo(() => new Map(ozet.katmanlar.map((k) => [k.ad, k])), [ozet]);
  const girisler: MetrajGirisi[] = React.useMemo(() => {
    const sira = (id: string) => METRAJ_KALEMLERI.findIndex((k) => k.id === id);
    return Object.values(eslesmeler)
      .filter((e) => e.kalemId)
      .sort((x, y) => sira(x.kalemId) - sira(y.kalemId))
      .map((e) => { const k = katmanHaritasi.get(e.katman); return k ? eslesmeGirisi(e, k, ayar) : null; })
      .filter((g): g is MetrajGirisi => !!g && girisMiktari(g) > 0);
  }, [eslesmeler, katmanHaritasi, ayar]);
  const toplam = metrajOzeti(girisler, fiyatlar);

  const eslesmeGuncelle = (katman: string, d: Partial<Eslesme>) =>
    setEslesmeler((x) => ({ ...x, [katman]: { ...x[katman], ...d, kaynak: "kullanici" } }));
  const katYuksekligiDegis = (v: string) => {
    setEslesmeler((x) => Object.fromEntries(Object.entries(x).map(([k, e]) => [k, e.kalemId && e.carpan === ayar.katYuksekligi ? { ...e, carpan: v } : e])));
    setAyar({ ...ayar, katYuksekligi: v });
  };
  const aiCalistir = async () => {
    setAiDurum("calisiyor"); setAiHata(null);
    try {
      const c = await aiEslestir(aiOzeti(ozet, ayar), aiNot);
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
      setAiHata(e instanceof CizimHatasi ? e.message : "Beklenmeyen bir hata oluştu. Tekrar deneyin.");
    } finally {
      setAiDurum("bos");
    }
  };

  const sirali = [...ozet.katmanlar].sort((x, y) => (eslesmeler[x.ad]?.kalemId ? 0 : 1) - (eslesmeler[y.ad]?.kalemId ? 0 : 1) || y.varlik - x.varlik);
  const esli = sirali.filter((k) => eslesmeler[k.ad]?.kalemId);
  const bos = sirali.filter((k) => !eslesmeler[k.ad]?.kalemId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Layers className="size-5 text-primary" /><span className="min-w-0 truncate">Katman listesi: {ozet.dosyaAdi}</span></CardTitle>
        <CardDescription>Gelişmiş: tek bir kat planı çiziminde katmanları kalemlerle elle eşleyin. Çok paftalı proje çizimlerinde “Proje metrajı” daha doğru sonuç verir.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="cz-kat-y">Kat yüksekliği (m)</Label>
              <Input id="cz-kat-y" inputMode="decimal" value={ayar.katYuksekligi} onChange={(e) => katYuksekligiDegis(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cz-kat-t">Kaç katta var?</Label>
              <Input id="cz-kat-t" inputMode="numeric" value={ayar.katTekrari} onChange={(e) => setAyar({ ...ayar, katTekrari: e.target.value })} />
            </div>
          </div>
          <div className="space-y-2 rounded-xl border border-accent/40 bg-accent/8 p-3">
            <Input aria-label="AI için not" value={aiNot} onChange={(e) => setAiNot(e.target.value)} placeholder="AI için not (isteğe bağlı)" />
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={aiCalistir} disabled={aiDurum === "calisiyor"}>{aiDurum === "calisiyor" ? <Loader2 className="animate-spin" /> : <Sparkles />}AI ile eşleştir</Button>
              <Button variant="outline" onClick={() => { setEslesmeler(Object.fromEntries(ozet.katmanlar.map((k) => [k.ad, kuralEslesmesi(k, ayar)]))); setAi(null); }}><RotateCcw />Otomatiğe dön</Button>
            </div>
            {aiHata && <p role="alert" className="text-sm text-destructive">{aiHata}</p>}
            {ai?.ozet && <p className="text-xs text-muted-foreground">{ai.ozet}</p>}
          </div>
          {ozet.notlar.length > 0 && (
            <ul className="space-y-1 text-xs text-muted-foreground">
              {ozet.notlar.map((n) => <li key={n} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />{n}</li>)}
            </ul>
          )}
          <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
            {toplam.kalemler.map((k) => (
              <div key={k.anahtar} className="flex justify-between gap-3"><span className="min-w-0 truncate">{k.ad} · {fmtSayi(k.miktar)} {k.birim}</span><span className="font-semibold tabular">{k.kurus ? fmtKurus(k.kurus) : "—"}</span></div>
            ))}
            <div className="flex justify-between border-t pt-1.5 font-semibold"><span>Toplam</span><span className="text-primary tabular">{fmtKurus(toplam.toplamKurus)}</span></div>
          </div>
          <Button size="lg" className="w-full" disabled={!girisler.length} onClick={() => onOnayla(girisler)}><CheckCircle2 />Bu eşleştirmeyi listeye ekle</Button>
        </div>
        <div className="space-y-2">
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
        </div>
      </CardContent>
    </Card>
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
