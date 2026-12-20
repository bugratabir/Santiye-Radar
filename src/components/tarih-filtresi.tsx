"use client";
/**
 * Ortak tarih filtresi: listeli ekranlarda (sorunlar, görevler, raporlar, satın alma) aynı seçenekler.
 * "Özel aralık" seçilince iki tarih kutusu açılır. Tarihler YYYY-MM-DD metni olarak karşılaştırılır.
 */
import * as React from "react";
import { CalendarDays } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { gunEkle } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";

export type TarihSecimi = "hepsi" | "bugun" | "7gun" | "buay" | "30gun" | "gecenay" | "ozel";
export type TarihFiltresiDegeri = { secim: TarihSecimi; bas?: string; bit?: string };

export const TARIH_SECIM_ADI: Record<TarihSecimi, string> = {
  hepsi: "Tüm tarihler",
  bugun: "Bugün",
  "7gun": "Son 7 gün",
  buay: "Bu ay",
  "30gun": "Son 30 gün",
  gecenay: "Geçen ay",
  ozel: "Tarih aralığı seç",
};

export const TUM_TARIHLER: TarihFiltresiDegeri = { secim: "hepsi" };

/** Seçimin kapsadığı [başlangıç, bitiş] aralığı; sınırsız uçlar undefined */
export function tarihAraligi(f: TarihFiltresiDegeri, bugun: string): { bas?: string; bit?: string } {
  const ayBasi = bugun.slice(0, 8) + "01";
  switch (f.secim) {
    case "bugun":
      return { bas: bugun, bit: bugun };
    case "7gun":
      return { bas: gunEkle(bugun, -6), bit: bugun };
    case "30gun":
      return { bas: gunEkle(bugun, -29), bit: bugun };
    case "buay":
      return { bas: ayBasi, bit: bugun };
    case "gecenay": {
      const gecenAySonu = gunEkle(ayBasi, -1);
      return { bas: gecenAySonu.slice(0, 8) + "01", bit: gecenAySonu };
    }
    case "ozel":
      return { bas: f.bas || undefined, bit: f.bit || undefined };
    default:
      return {};
  }
}

export function tarihUyar(tarih: string | undefined, f: TarihFiltresiDegeri, bugun: string) {
  if (f.secim === "hepsi") return true;
  if (!tarih) return false;
  const { bas, bit } = tarihAraligi(f, bugun);
  return (!bas || tarih >= bas) && (!bit || tarih <= bit);
}

export function TarihFiltresi({ deger, onChange, className }: { deger: TarihFiltresiDegeri; onChange: (d: TarihFiltresiDegeri) => void; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="relative">
        <CalendarDays className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <NativeSelect value={deger.secim} onChange={(e) => onChange({ ...deger, secim: e.target.value as TarihSecimi })} aria-label="Tarih" className="h-11 w-auto pl-9">
          {(Object.keys(TARIH_SECIM_ADI) as TarihSecimi[]).map((k) => <option key={k} value={k}>{TARIH_SECIM_ADI[k]}</option>)}
        </NativeSelect>
      </div>
      {deger.secim === "ozel" && (
        <div className="flex items-center gap-1.5">
          <Input type="date" value={deger.bas ?? ""} max={deger.bit || undefined} onChange={(e) => onChange({ ...deger, bas: e.target.value })} aria-label="Başlangıç tarihi" className="h-11 w-auto" />
          <span className="text-muted-foreground">–</span>
          <Input type="date" value={deger.bit ?? ""} min={deger.bas || undefined} onChange={(e) => onChange({ ...deger, bit: e.target.value })} aria-label="Bitiş tarihi" className="h-11 w-auto" />
        </div>
      )}
    </div>
  );
}
