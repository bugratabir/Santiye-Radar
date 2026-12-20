"use client";
/**
 * Doküman analizindeki "olmazsa olmaz" ve "fark yaratan" ek modüller.
 * Aşama 1'de tıklanabilir yer tutucu ekranlardır; veriler örnektir.
 */
import * as React from "react";
import { EkranBasligi, menuKategorileri } from "@/components/shell/app-shell";
import { ChevronDown } from "lucide-react";
import { AppLink, useDurum } from "@/lib/uygulama";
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
export { KasaEkrani } from "./kasa";

// ---------------- Metraj (manuel + AI) ----------------
export { MetrajEkrani } from "./metraj";
