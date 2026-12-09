"use client";
/**
 * Doküman analizindeki "olmazsa olmaz" ve "fark yaratan" ek modüller.
 * Aşama 1'de tıklanabilir yer tutucu ekranlardır; veriler örnektir.
 */
import * as React from "react";
import { CheckCircle2, FileUp, Loader2, ArrowRight } from "lucide-react";
import { EkranBasligi, GRUP_ADLARI, MODULLER } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/select";
import { AppLink, EKRAN_YETKI, useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtMilyon, fmtSayi, fmtTL, planHesapla, type PlanSatiri } from "@/lib/hesap";
import { SANTIYELER, santiyeBul } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";

// ---------------- Menü (mobil "daha fazla") ----------------
export function MenuEkrani() {
  const { rol } = useDurum();
  const ogeler = MODULLER.filter((o) => EKRAN_YETKI[o.ekran].includes(rol));
  return (
    <>
      <EkranBasligi baslik="Tüm modüller" />
      {(Object.keys(GRUP_ADLARI) as (keyof typeof GRUP_ADLARI)[]).map((g) => {
        const l = ogeler.filter((o) => o.grup === g);
        if (!l.length) return null;
        return (
          <section key={g} className="mb-5">
            <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{GRUP_ADLARI[g]}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {l.map((o) => (
                <AppLink key={o.ekran} to={o.ekran} className="flex h-24 flex-col items-start justify-between rounded-xl border bg-card p-3.5 font-semibold hover:border-primary">
                  <o.ikon className="size-6 text-primary" />
                  {o.ad}
                </AppLink>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

// ---------------- Puantaj ----------------
export { PuantajEkrani } from "./puantaj";

// ---------------- Taşeron ve Hakediş ----------------
const HAKEDISLER = [
  { taseron: "Kaya Kalıp İnşaat", is: "Kalıp işçiliği", santiye: "s1", metraj: 1640, birim: "m²", fiyat: 560, durum: "onay" },
  { taseron: "Demirtaş Demir Bağlama", is: "Demir bağlama", santiye: "s1", metraj: 66, birim: "ton", fiyat: 7200, durum: "taslak" },
  { taseron: "Ege Duvar Ekibi", is: "Duvar örme", santiye: "s2", metraj: 1180, birim: "m²", fiyat: 480, durum: "odendi" },
  { taseron: "Usta Sıva Ltd.", is: "İç sıva", santiye: "s2", metraj: 2050, birim: "m²", fiyat: 390, durum: "onay" },
  { taseron: "Bursa Elektrik", is: "Elektrik tesisatı", santiye: "s4", metraj: 1, birim: "götürü", fiyat: 640000, durum: "taslak" },
];
const HAKEDIS_DURUM: Record<string, React.ReactNode> = {
  taslak: <Badge variant="secondary">Taslak</Badge>,
  onay: <Badge variant="warning">Onay bekliyor</Badge>,
  odendi: <Badge variant="success">Ödendi</Badge>,
};

export function HakedisEkrani() {
  return (
    <>
      <EkranBasligi baslik="Taşeron ve hakediş" aciklama="Kasım 2026 dönemi · metraj × anlaşma fiyatı" sag={<Button>Yeni hakediş</Button>} />
      <div className="space-y-3">
        {HAKEDISLER.map((h) => {
          const brut = Math.round(h.metraj * h.fiyat * 100);
          const teminat = Math.round(brut * 0.05);
          return (
            <Card key={h.taseron}>
              <CardContent>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold">{h.taseron}</h2>
                    <div className="text-sm text-muted-foreground">{h.is} · {santiyeBul(h.santiye)?.ad}</div>
                  </div>
                  {HAKEDIS_DURUM[h.durum]}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div><dt className="text-muted-foreground">Bu ay metraj</dt><dd className="font-semibold">{fmtSayi(h.metraj)} {h.birim}</dd></div>
                  <div><dt className="text-muted-foreground">Birim fiyat</dt><dd className="font-semibold tabular">{fmtTL(h.fiyat)}</dd></div>
                  <div><dt className="text-muted-foreground">Teminat kesintisi (%5)</dt><dd className="font-semibold tabular">−{fmtKurus(teminat)}</dd></div>
                  <div><dt className="text-muted-foreground">Ödenecek</dt><dd className="font-semibold text-primary tabular">{fmtKurus(brut - teminat)}</dd></div>
                </dl>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}

// ---------------- Malzeme ve Stok ----------------
export { StokEkrani } from "./stok";

// ---------------- Kasa ve Cari ----------------
const ODEMELER = [
  { tarih: "10 Ara", ad: "Marmara Hazır Beton", tur: "Çek", tutar: 1_840_000, santiye: "s1" },
  { tarih: "12 Ara", ad: "Kaya Kalıp İnşaat (hakediş)", tur: "Havale", tutar: 872_640, santiye: "s1" },
  { tarih: "15 Ara", ad: "SGK primleri", tur: "Havale", tutar: 610_000 },
  { tarih: "20 Ara", ad: "Kardemir Bayi", tur: "Senet", tutar: 2_250_000, santiye: "s1" },
  { tarih: "25 Ara", ad: "Usta Sıva Ltd. (hakediş)", tur: "Havale", tutar: 759_525, santiye: "s2" },
];
const CARILER = [
  { ad: "Marmara Hazır Beton", bakiye: -3_420_000 },
  { ad: "Kardemir Bayi", bakiye: -2_250_000 },
  { ad: "İzmir Yapı Market", bakiye: -486_000 },
  { ad: "Bornova Ofis işvereni (hakediş alacağı)", bakiye: 6_800_000 },
];

export function KasaEkrani() {
  const toplamOdeme = ODEMELER.reduce((a, o) => a + o.tutar, 0);
  return (
    <>
      <EkranBasligi baslik="Kasa ve cari hesaplar" aciklama={`Aralık'ta ${fmtMilyon(toplamOdeme)} ödeme var`} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SANTIYELER.map((s, i) => (
          <Card key={s.id}><CardContent>
            <div className="truncate text-sm text-muted-foreground">{s.ad}</div>
            <div className="mt-1 font-display text-2xl font-bold tabular">{fmtMilyon([1_240_000, 860_000, 2_100_000, 190_000][i])}</div>
            <div className="text-xs text-muted-foreground">Şantiye kasası</div>
          </CardContent></Card>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader><CardTitle>Yaklaşan ödemeler</CardTitle><CardDescription>Çek, senet ve havaleler</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {ODEMELER.map((o) => (
                <li key={o.ad} className="flex items-center gap-3 py-3">
                  <span className="w-14 shrink-0 font-semibold">{o.tarih}</span>
                  <div className="min-w-0 flex-1"><div className="truncate font-medium">{o.ad}</div><div className="text-xs text-muted-foreground">{o.tur}{o.santiye ? ` · ${santiyeBul(o.santiye)?.ad}` : ""}</div></div>
                  <span className="font-semibold tabular whitespace-nowrap">{fmtTL(o.tutar)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Cari hesaplar</CardTitle><CardDescription>Eksi: borcumuz, artı: alacağımız</CardDescription></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {CARILER.map((c) => (
                <li key={c.ad} className="flex justify-between gap-3 py-3">
                  <span className="font-medium">{c.ad}</span>
                  <span className={cn("font-semibold tabular whitespace-nowrap", c.bakiye < 0 ? "text-destructive" : "text-success")}>{c.bakiye > 0 ? "+" : "−"}{fmtTL(Math.abs(c.bakiye))}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}

// ---------------- AI Metraj ----------------
type MetrajKalemi = { grup: string; ad: string; miktar: number; birim: string; kaynak: string; guven: "yuksek" | "orta" | "dusuk"; kalemId?: string };
const METRAJ_ORNEK: MetrajKalemi[] = [
  { grup: "Betonarme", ad: "Temel betonu (radye)", miktar: 412.5, birim: "m³", kaynak: "S-01 Temel planı", guven: "yuksek", kalemId: "beton-c30" },
  { grup: "Betonarme", ad: "Kolon ve perde betonu", miktar: 286.2, birim: "m³", kaynak: "S-02…S-13 Kat kalıp planları", guven: "yuksek", kalemId: "beton-c30" },
  { grup: "Betonarme", ad: "Kiriş ve döşeme betonu", miktar: 1148.0, birim: "m³", kaynak: "S-02…S-13", guven: "yuksek", kalemId: "beton-c30" },
  { grup: "Betonarme", ad: "Kalıp (tüm elemanlar)", miktar: 9820, birim: "m²", kaynak: "S-02…S-13", guven: "orta", kalemId: "kalip-isc" },
  { grup: "Donatı", ad: "Ø8–Ø12 donatı", miktar: 61.4, birim: "ton", kaynak: "Donatı açılımları", guven: "orta", kalemId: "demir" },
  { grup: "Donatı", ad: "Ø14–Ø32 donatı", miktar: 118.7, birim: "ton", kaynak: "Donatı açılımları", guven: "orta", kalemId: "demir" },
  { grup: "Duvar", ad: "13,5'luk tuğla duvar", miktar: 6340, birim: "m²", kaynak: "M-02…M-13 Mimari kat planları", guven: "yuksek", kalemId: "duvar-isc" },
  { grup: "İnce işler", ad: "İç sıva", miktar: 15210, birim: "m²", kaynak: "Mimari planlar (duvar × 2 yüz − boşluk)", guven: "orta", kalemId: "siva-isc" },
  { grup: "İnce işler", ad: "Seramik kaplama (ıslak hacim)", miktar: 2180, birim: "m²", kaynak: "M-14 Islak hacim detayı", guven: "dusuk" },
];

export function MetrajEkrani() {
  const { fiyatlar } = useDurum();
  const [asama, setAsama] = React.useState(-1);
  const [dosya, setDosya] = React.useState<string | null>(null);
  const ADIMLAR = ["Paftalar okunuyor", "Katlar ve yapı elemanları tanınıyor", "Kalem kalem metraj hesaplanıyor"];
  const basla = (ad: string) => {
    setDosya(ad);
    setAsama(0);
    [1, 2, 3].forEach((n) => window.setTimeout(() => setAsama(n), n * 900));
  };
  const satirlar: PlanSatiri[] = METRAJ_ORNEK.filter((m) => m.kalemId).map((m, i) => ({ id: "mt" + i, tip: "metraj", kalemId: m.kalemId!, miktar: m.miktar }));
  const ozet = planHesapla(satirlar, fiyatlar);
  const gruplar = Array.from(new Set(METRAJ_ORNEK.map((m) => m.grup)));

  return (
    <>
      <EkranBasligi baslik="AI ile metraj çıkarma" aciklama="Projeyi yükleyin, metraj kalem kalem çıksın. Mühendis onayıyla plana aktarın." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <span className="text-sm font-semibold">Şantiye</span>
                <NativeSelect defaultValue="s1" aria-label="Şantiye">{SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}</NativeSelect>
              </div>
              <label className="flex h-36 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-center text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
                <FileUp className="size-8" />
                {dosya ?? "Proje dosyasını seçin"}
                <span className="px-4 text-xs font-normal">DWG, DXF, IFC (BIM) veya PDF paftalar</span>
                <input type="file" hidden accept=".dwg,.dxf,.ifc,.pdf" onChange={(e) => e.target.files?.[0] && basla(e.target.files[0].name)} />
              </label>
              <Button variant="link" className="h-auto p-0" onClick={() => basla("kartal-b-blok-statik-mimari.dwg")}>Örnek projeyle dene</Button>
              {asama >= 0 && (
                <ol className="space-y-2 text-sm">
                  {ADIMLAR.map((a, i) => (
                    <li key={a} className="flex items-center gap-2">
                      {asama > i ? <CheckCircle2 className="size-5 text-success" /> : asama === i ? <Loader2 className="size-5 animate-spin text-primary" /> : <span className="size-5 rounded-full border-2" />}
                      <span className={asama > i ? "" : "text-muted-foreground"}>{a}</span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Nasıl çalışacak?</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p><span className="font-semibold text-foreground">DWG / IFC:</span> Çizimdeki katmanlar ve yapı elemanları okunur, alan ve hacimler geometriden hesaplanır. En güvenilir yol budur.</p>
              <p><span className="font-semibold text-foreground">PDF pafta:</span> Görüntüden ölçek ve ölçüler okunur. Daha yaklaşık sonuç verir, düşük güvenli kalemler işaretlenir.</p>
              <p>Hesaplanan metraj birim fiyat kartınızla çarpılır. Son kontrol her zaman mühendistedir.</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Çıkarılan metraj</CardTitle>
            <CardDescription>{asama >= 3 ? `${METRAJ_ORNEK.length} kalem · fiyatlı kalemlerin tutarı ${fmtMilyon(ozet.genelToplamKurus / 100)}` : "Proje yüklenince burada listelenir"}</CardDescription>
          </CardHeader>
          <CardContent>
            {asama < 3 ? (
              <div className="grid h-48 place-items-center rounded-lg bg-muted text-sm text-muted-foreground">{asama >= 0 ? "Hesaplanıyor…" : "Henüz proje yüklenmedi"}</div>
            ) : (
              <div className="space-y-4">
                {gruplar.map((g) => (
                  <div key={g}>
                    <div className="mb-1 text-sm font-semibold text-muted-foreground">{g}</div>
                    <ul className="divide-y rounded-lg border">
                      {METRAJ_ORNEK.filter((m) => m.grup === g).map((m) => (
                        <li key={m.ad} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
                          <div className="min-w-0 flex-1"><div className="font-medium">{m.ad}</div><div className="text-xs text-muted-foreground">Kaynak: {m.kaynak}</div></div>
                          <Badge variant={m.guven === "yuksek" ? "success" : m.guven === "orta" ? "warning" : "danger"}>{m.guven === "yuksek" ? "Yüksek güven" : m.guven === "orta" ? "Kontrol et" : "Düşük güven"}</Badge>
                          <span className="w-28 text-right font-semibold tabular whitespace-nowrap">{fmtSayi(m.miktar)} {m.birim}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button asChild size="lg"><AppLink to="plan">Gelecek ay planına aktar <ArrowRight /></AppLink></Button>
                  <Button size="lg" variant="outline">Excel olarak al</Button>
                </div>
                <p className="text-xs text-muted-foreground">Prototip: örnek sonuçtur. Gerçek okuma ayrı bir aşamada geliştirilecek.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
