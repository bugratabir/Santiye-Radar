import * as React from "react";
import { AlertTriangle, Info, OctagonAlert, Sun, Cloud, CloudRain, Snowflake, Wind } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Durum, Hava, Seviye } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";

export const SANTIYE_RENK: Record<string, string> = {
  s1: "var(--chart-1)",
  s2: "var(--chart-2)",
  s3: "var(--chart-3)",
  s4: "var(--chart-4)",
};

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
