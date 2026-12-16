"use client";
/**
 * Doküman analizindeki "olmazsa olmaz" ve "fark yaratan" ek modüller.
 * Aşama 1'de tıklanabilir yer tutucu ekranlardır; veriler örnektir.
 */
import * as React from "react";
import { EkranBasligi, menuKategorileri } from "@/components/shell/app-shell";
import { ChevronDown } from "lucide-react";
import { CsvButonu } from "@/components/csv-butonu";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AppLink, useDurum } from "@/lib/uygulama";
import { fmtMilyon, fmtTL } from "@/lib/hesap";
import { SANTIYELER, santiyeBul } from "@/lib/ornek-veri";
import { useDepo } from "@/lib/depo";
import { acikHakedisler, ekIsDeposu, hakedisDeposu, sozlesmeDeposu } from "@/lib/hakedis";
import { useKesinOdemeler } from "@/lib/odemeler";

const kisaTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
};
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";
import { CevrimdisiKarti } from "@/components/cevrimdisi";

// ---------------- Menü (mobil "daha fazla") ----------------
export function MenuEkrani() {
  const { rol } = useDurum();
  const kategoriler = menuKategorileri(rol);
  return (
    <>
      <EkranBasligi baslik="Tüm modüller" aciklama="Kategoriye dokununca altındaki sayfalar açılır" />
      <div className="space-y-2">
        {kategoriler.map((k, i) => (
          <details key={k.id} open={i === 0} className="group rounded-xl border bg-card">
            <summary className="flex h-14 cursor-pointer list-none items-center gap-3 px-4 font-semibold [&::-webkit-details-marker]:hidden">
              <k.ikon className="size-5 text-primary" />
              <span className="flex-1">{k.ad}</span>
              <span className="text-xs font-medium text-muted-foreground">{k.ogeler.length} sayfa</span>
              <ChevronDown className="size-5 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid grid-cols-1 gap-1 border-t p-2 sm:grid-cols-2">
              {k.ogeler.map((o) => (
                <AppLink key={o.ekran} to={o.ekran} className="flex h-12 items-center gap-3 rounded-lg px-3 text-[15px] font-medium hover:bg-muted">
                  <o.ikon className="size-5 text-muted-foreground" />
                  <span className="flex-1">{o.ad}</span>
                  {o.yeni && <span className="rounded bg-primary/15 px-1.5 text-[10px] font-bold text-primary">YENİ</span>}
                </AppLink>
              ))}
            </div>
          </details>
        ))}
      </div>
      <CevrimdisiKarti />
    </>
  );
}

// ---------------- Puantaj ----------------
export { PuantajEkrani } from "./puantaj";

// ---------------- Taşeron ve Hakediş ----------------
export { HakedisEkrani } from "./hakedis";

// ---------------- Malzeme ve Stok ----------------
export { StokEkrani } from "./stok";

// ---------------- Kasa ve Cari ----------------
const ODEMELER = [
  { tarih: "10 Ara", ad: "Marmara Hazır Beton", tur: "Çek", tutar: 1_840_000, santiye: "s1" },
  { tarih: "15 Ara", ad: "SGK primleri", tur: "Havale", tutar: 610_000 },
  { tarih: "20 Ara", ad: "Kardemir Bayi", tur: "Senet", tutar: 2_250_000, santiye: "s1" },
];
const CARILER = [
  { ad: "Marmara Hazır Beton", bakiye: -3_420_000 },
  { ad: "Kardemir Bayi", bakiye: -2_250_000 },
  { ad: "İzmir Yapı Market", bakiye: -486_000 },
];

export function KasaEkrani() {
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  // Hakediş ve satın alma modüllerinden: onaydaki taşeron hakedişleri ve onaylı siparişler ödeme,
  // işverene gönderilen hakedişler cari alacak olarak düşer
  const kesin = useKesinOdemeler();
  const acik = acikHakedisler(sozlesmeler, hakedisler, ekIsler);
  const odemeler: { tarih: string; ad: string; tur: string; tutar: number; santiye?: string }[] = [
    ...ODEMELER,
    ...kesin.map((o) => ({ tarih: o.kaynak === "hakedis" ? "Onayda" : kisaTarih(o.tarih), ad: o.ad, tur: o.tur, tutar: Math.round(o.tutarKurus / 100), santiye: o.santiyeId })),
  ];
  const cariler = [
    ...CARILER,
    ...acik.filter((x) => x.s.taraf === "isveren" && x.h.durum === "onay").map((x) => ({ ad: `${x.s.firma} (hakediş #${x.h.no} alacağı)`, bakiye: Math.round(x.sonuc.net / 100) })),
  ];
  const toplamOdeme = odemeler.reduce((a, o) => a + o.tutar, 0);
  return (
    <>
      <EkranBasligi baslik="Kasa ve cari hesaplar" aciklama={`Yaklaşan ${fmtMilyon(toplamOdeme)} ödeme var`} sag={
        <div className="flex flex-wrap gap-2">
          <CsvButonu dosyaAdi="yaklasan-odemeler" etiket="Ödemeleri aktar" basliklar={["Tarih", "Ad", "Tür", "Tutar (TL)", "Şantiye"]} satirlar={() => odemeler.map((o) => [o.tarih, o.ad, o.tur, o.tutar, o.santiye ? santiyeBul(o.santiye)?.ad ?? "" : ""])} />
          <CsvButonu dosyaAdi="cari-hesaplar" etiket="Carileri aktar" basliklar={["Cari", "Bakiye (TL)"]} satirlar={() => cariler.map((c) => [c.ad, c.bakiye])} />
        </div>
      } />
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
              {odemeler.map((o) => (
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
              {cariler.map((c) => (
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
