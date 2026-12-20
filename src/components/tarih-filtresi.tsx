"use client";
/**
 * Ortak tarih süzgeci: Tümü · Bugün · Son 7 gün · Bu ay · Geçen ay · Özel aralık.
 * Listelerde geçmişe dönük kayıtları bulmak için kullanılır. `tarihUygun` ile süzülür.
 */
import * as React from "react";
import { CalendarRange } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { bugunISO, gunEkle } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";

export type TarihSecimi = "hepsi" | "bugun" | "7gun" | "30gun" | "buay" | "gecenay" | "ozel";
export type TarihAraligi = { secim: TarihSecimi; bas?: string; bit?: string };
export const TUM_TARIHLER: TarihAraligi = { secim: "hepsi" };

const SECIM_ADI: Record<TarihSecimi, string> = {
  hepsi: "Tüm tarihler", bugun: "Bugün", "7gun": "Son 7 gün", "30gun": "Son 30 gün", buay: "Bu ay", gecenay: "Geçen ay", ozel: "Tarih aralığı seç…",
};

/** Seçimin gerçek başlangıç / bitiş günleri (dahil). Tümü: sınırsız. */
export function aralikSinirlari(a: TarihAraligi, bugun = bugunISO()): { bas?: string; bit?: string } {
  switch (a.secim) {
    case "bugun": return { bas: bugun, bit: bugun };
    case "7gun": return { bas: gunEkle(bugun, -6), bit: bugun };
    case "30gun": return { bas: gunEkle(bugun, -29), bit: bugun };
    case "buay": return { bas: bugun.slice(0, 8) + "01", bit: gunEkle(gunEkle(bugun.slice(0, 8) + "01", 32).slice(0, 8) + "01", -1) };
    case "gecenay": { const s = gunEkle(bugun.slice(0, 8) + "01", -1); return { bas: s.slice(0, 8) + "01", bit: s }; }
    case "ozel": return { bas: a.bas || undefined, bit: a.bit || undefined };
    default: return {};
  }
}

export function tarihUygun(tarih: string | undefined, a: TarihAraligi, bugun?: string) {
  if (a.secim === "hepsi") return true;
  if (!tarih) return false;
  const { bas, bit } = aralikSinirlari(a, bugun);
  const t = tarih.slice(0, 10);
  return (!bas || t >= bas) && (!bit || t <= bit);
}

/** Kalite/sorun ekranındaki adlarla aynı süzgeç */
export type TarihFiltresiDegeri = TarihAraligi;
export const TARIH_SECIM_ADI = SECIM_ADI;
export const tarihAraligi = (f: TarihAraligi, bugun: string) => aralikSinirlari(f, bugun);
export const tarihUyar = (tarih: string | undefined, f: TarihAraligi, bugun: string) => tarihUygun(tarih, f, bugun);

export function TarihFiltresi({ deger, onDegis: onDegisProp, onChange, etiket = "Tarih", className, secenekler }: {
  deger: TarihAraligi;
  onDegis?: (a: TarihAraligi) => void;
  /** onDegis ile aynı */
  onChange?: (a: TarihAraligi) => void;
  etiket?: string;
  className?: string;
  /** Varsayılan: hepsi, bugun, 7gun, buay, gecenay, ozel */
  secenekler?: TarihSecimi[];
}) {
  const onDegis = (a: TarihAraligi) => (onDegisProp ?? onChange)?.(a);
  const l = secenekler ?? ["hepsi", "bugun", "7gun", "30gun", "buay", "gecenay", "ozel"];
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div className="relative">
        <CalendarRange className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <NativeSelect aria-label={etiket} className="h-10 w-auto pl-9 text-sm" value={deger.secim} onChange={(e) => onDegis({ ...deger, secim: e.target.value as TarihSecimi })}>
          {l.map((s) => <option key={s} value={s}>{s === "hepsi" ? `${etiket}: tümü` : SECIM_ADI[s]}</option>)}
        </NativeSelect>
      </div>
      {deger.secim === "ozel" && (
        <div className="flex items-center gap-1.5 text-sm">
          <Input type="date" aria-label="Başlangıç tarihi" className="h-10 w-[9.5rem]" value={deger.bas ?? ""} max={deger.bit || undefined} onChange={(e) => onDegis({ ...deger, bas: e.target.value })} />
          <span className="text-muted-foreground">–</span>
          <Input type="date" aria-label="Bitiş tarihi" className="h-10 w-[9.5rem]" value={deger.bit ?? ""} min={deger.bas || undefined} onChange={(e) => onDegis({ ...deger, bit: e.target.value })} />
        </div>
      )}
    </div>
  );
}
