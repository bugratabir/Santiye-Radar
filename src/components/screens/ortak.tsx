import * as React from "react";
import { AlertTriangle, Info, OctagonAlert, Sun, Cloud, CloudRain, Snowflake, Wind } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Durum, Hava, Seviye } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";

/** Stable, subdued project colors, independent of the selected interface accent. */
const PROJE_PALETI = ["#E8A577", "#8FA9B7", "#A6B78B", "#DDBD83", "#C99DA6", "#B7A3CA", "#86B7AA", "#C3A48B", "#9CAFCB", "#D2A3BE"] as const;
export function santiyeRengi(id: string): string {
  const demo = /^s([1-4])$/.exec(id);
  if (demo) return PROJE_PALETI[Number(demo[1]) - 1];
  let hash = 0;
  for (const c of id) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  // A deterministic hue keeps new sites soft without changing existing colors.
  return `hsl(${(hash * 137.508) % 360} 38% 66%)`;
}
export const SANTIYE_RENK: Record<string, string> = Object.fromEntries(["s1", "s2", "s3", "s4"].map((id) => [id, santiyeRengi(id)]));


export function DurumRozeti({ durum }: { durum: Durum }) {
  if (durum === "yolunda") return <Badge variant="success">Yolunda</Badge>;
  if (durum === "dikkat") return <Badge variant="warning">Dikkat</Badge>;
  return <Badge variant="danger">Risk</Badge>;
}

export function SeviyeIkonu({ seviye, className }: { seviye: Seviye; className?: string }) {
  const c = cn("size-5 shrink-0", className);
  if (seviye === "risk") return <OctagonAlert className={cn(c, "text-destructive")} />;
  if (seviye === "dikkat") return <AlertTriangle className={cn(c, "text-warning")} />;
  return <Info className={cn(c, "text-chart-2")} />;
}

export const HAVA_IKON: Record<Hava, React.ComponentType<{ className?: string }>> = {
  gunesli: Sun,
  bulutlu: Cloud,
  yagmurlu: CloudRain,
  karli: Snowflake,
  ruzgarli: Wind,
};

export function OrnekVeriNotu({ className }: { className?: string }) {
  return <p className={cn("text-xs text-muted-foreground", className)}>Örnek veridir; Supabase bağlanınca gerçek kayıtlarla değişecek.</p>;
}
