"use client";
/**
 * Doküman analizindeki "olmazsa olmaz" ve "fark yaratan" ek modüller.
 * Aşama 1'de tıklanabilir yer tutucu ekranlardır; veriler örnektir.
 */
import * as React from "react";
import { Camera, CheckCircle2, FileUp, Loader2, QrCode, ScanLine, ArrowRight, AlertTriangle, WifiOff } from "lucide-react";
import { EkranBasligi, GRUP_ADLARI, MODULLER } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { AppLink, EKRAN_YETKI, useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtMilyon, fmtSayi, fmtTL, planHesapla, type PlanSatiri } from "@/lib/hesap";
import { DEMO_SEF_ID, SANTIYELER, kullaniciBul, santiyeBul } from "@/lib/ornek-veri";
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
const ISCILER = [
  { ad: "Mehmet Öztürk", is: "Kalıpçı ustası", yevmiye: 3600 },
  { ad: "Ali Çelik", is: "Kalıpçı", yevmiye: 2400 },
  { ad: "Hüseyin Koç", is: "Demirci ustası", yevmiye: 3600 },
  { ad: "İbrahim Kurt", is: "Demirci", yevmiye: 2400 },
  { ad: "Mustafa Şimşek", is: "Duvarcı", yevmiye: 2600 },
  { ad: "Ramazan Polat", is: "Düz işçi", yevmiye: 2100 },
  { ad: "Yusuf Erdoğan", is: "Düz işçi", yevmiye: 2100 },
  { ad: "Osman Aksoy", is: "Operatör", yevmiye: 3200 },
];
type Yoklama = "tam" | "yarim" | "yok";

export function PuantajEkrani() {
  const { rol } = useDurum();
  const sef = kullaniciBul(DEMO_SEF_ID);
  const [durum, setDurum] = React.useState<Yoklama[]>(ISCILER.map((_, i) => (i === 6 ? "yok" : i === 5 ? "yarim" : "tam")));
  const carpan = { tam: 1, yarim: 0.5, yok: 0 };
  const toplamKurus = ISCILER.reduce((a, w, i) => a + Math.round(w.yevmiye * 100 * carpan[durum[i]]), 0);
  const gelen = durum.filter((d) => d !== "yok").length;
  return (
    <>
      <EkranBasligi baslik="Puantaj" aciklama={`${rol === "sef" ? santiyeBul(sef?.santiyeId)?.ad : "Kartal Konut Projesi B Blok"} · bugün`} sag={<Button variant="outline"><QrCode />QR ile yoklama</Button>} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <Card className="py-2">
          <CardContent className="px-0">
            <ul className="divide-y">
              {ISCILER.map((w, i) => (
                <li key={w.ad} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{w.ad}</div>
                    <div className="text-xs text-muted-foreground">{w.is} · {fmtTL(w.yevmiye)}/gün</div>
                  </div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-secondary p-1">
                    {(["tam", "yarim", "yok"] as Yoklama[]).map((d) => (
                      <button key={d} onClick={() => setDurum(durum.map((x, j) => (j === i ? d : x)))}
                        className={cn("h-10 rounded-md px-3 text-xs font-semibold text-muted-foreground", durum[i] === d && (d === "yok" ? "bg-destructive text-white" : "bg-card text-foreground shadow-sm"))}>
                        {d === "tam" ? "Geldi" : d === "yarim" ? "Yarım" : "Yok"}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardContent className="grid grid-cols-2 gap-4">
              <div><div className="text-sm text-muted-foreground">Sahada</div><div className="font-display text-3xl font-bold">{gelen} / {ISCILER.length}</div></div>
              <div><div className="text-sm text-muted-foreground">Bugünkü yevmiye</div><div className="font-display text-3xl font-bold tabular">{fmtKurus(toplamKurus)}</div></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Aralık özeti</CardTitle><CardDescription>Ay sonu yevmiye listesi otomatik çıkar</CardDescription></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Toplam adam-gün</span><span className="font-semibold">214</span></div>
              <div className="flex justify-between"><span>Ödenecek yevmiye</span><span className="font-semibold tabular">{fmtTL(541_800)}</span></div>
              <div className="flex justify-between"><span>Avans verilen</span><span className="font-semibold tabular">{fmtTL(85_000)}</span></div>
            </CardContent>
          </Card>
          <Button size="xl" className="w-full"><CheckCircle2 />Puantajı kaydet</Button>
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><WifiOff className="size-4" />İnternet yoksa telefona kaydedilir, çekince gönderilir (Aşama 5).</p>
        </div>
      </div>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}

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
const STOK = [
  { ad: "Ø12 nervürlü demir", birim: "ton", miktar: 8.4, min: 10 },
  { ad: "Ø16 nervürlü demir", birim: "ton", miktar: 14.2, min: 8 },
  { ad: "Çimento (50 kg)", birim: "torba", miktar: 340, min: 200 },
  { ad: "Yatay delikli tuğla", birim: "adet", miktar: 6200, min: 10000 },
  { ad: "Kalıp plywood 18 mm", birim: "plaka", miktar: 210, min: 120 },
  { ad: "Bağ teli", birim: "kg", miktar: 95, min: 50 },
];
const IRSALIYELER = [
  { tarih: "7 Ara", tedarikci: "Marmara Hazır Beton", kalem: "C30 beton", miktar: "18 m³", santiye: "s1" },
  { tarih: "6 Ara", tedarikci: "Marmara Hazır Beton", kalem: "C30 beton", miktar: "120 m³", santiye: "s1" },
  { tarih: "6 Ara", tedarikci: "İzmir Yapı Market", kalem: "Tuğla 13,5'luk", miktar: "12.000 adet", santiye: "s2" },
  { tarih: "5 Ara", tedarikci: "Kardemir Bayi", kalem: "Ø16 demir", miktar: "12,5 ton", santiye: "s1" },
];

export function StokEkrani() {
  const [tarandi, setTarandi] = React.useState<"bos" | "okunuyor" | "hazir">("bos");
  const tara = () => { setTarandi("okunuyor"); window.setTimeout(() => setTarandi("hazir"), 1400); };
  return (
    <>
      <EkranBasligi baslik="Malzeme ve stok" aciklama="Kartal Konut Projesi B Blok deposu" />
      <Card className="mb-4 border-primary/40 bg-accent">
        <CardContent className="flex flex-wrap items-center gap-4">
          <ScanLine className="size-10 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-accent-foreground">İrsaliye fotoğrafından otomatik kayıt</div>
            <p className="text-sm text-accent-foreground/80">Gelen irsaliyenin fotoğrafını çekin; tedarikçi, kalem ve miktar okunup stoğa işlensin.</p>
          </div>
          <Button size="lg" onClick={tara}>{tarandi === "okunuyor" ? <Loader2 className="animate-spin" /> : <Camera />}İrsaliye çek</Button>
          {tarandi === "hazir" && (
            <div className="w-full rounded-lg border bg-card p-3 text-sm">
              <div className="font-semibold">Okunan: Marmara Hazır Beton · C30 beton · 24 m³ · İrsaliye no 004812</div>
              <div className="mt-2 flex gap-2"><Button size="sm">Stoğa işle</Button><Button size="sm" variant="outline">Düzelt</Button></div>
              <p className="mt-2 text-xs text-muted-foreground">Prototip: örnek okuma sonucudur.</p>
            </div>
          )}
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader><CardTitle>Depodaki malzeme</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y">
              {STOK.map((s) => {
                const az = s.miktar < s.min;
                return (
                  <li key={s.ad} className="py-3">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="font-medium">{s.ad}</span>
                      <span className={cn("font-semibold tabular whitespace-nowrap", az && "text-destructive")}>{fmtSayi(s.miktar)} {s.birim}</span>
                    </div>
                    <Progress value={(s.miktar / (s.min * 2)) * 100} className="mt-1.5 h-2" barClassName={az ? "bg-destructive" : "bg-success"} />
                    {az && <div className="mt-1 flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="size-3.5" />Kritik seviyenin altında ({fmtSayi(s.min)} {s.birim})</div>}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Son irsaliyeler</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {IRSALIYELER.map((r, i) => (
                <li key={i} className="flex items-start justify-between gap-3 py-3">
                  <div><div className="font-medium">{r.kalem} · {r.miktar}</div><div className="text-xs text-muted-foreground">{r.tedarikci}</div></div>
                  <span className="shrink-0 text-xs text-muted-foreground">{r.tarih}</span>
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
