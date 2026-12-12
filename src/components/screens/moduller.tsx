"use client";
/**
 * Doküman analizindeki "olmazsa olmaz" ve "fark yaratan" ek modüller.
 * Aşama 1'de tıklanabilir yer tutucu ekranlardır; veriler örnektir.
 */
import * as React from "react";
import { EkranBasligi, GRUP_ADLARI, MODULLER } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AppLink, EKRAN_YETKI, useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtMilyon, fmtSayi, fmtTL } from "@/lib/hesap";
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

// ---------------- Metraj (manuel + AI) ----------------
export { MetrajEkrani } from "./metraj";
