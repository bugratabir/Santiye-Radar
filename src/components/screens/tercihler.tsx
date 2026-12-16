"use client";
import { Check, Palette } from "lucide-react";
import { EkranBasligi, TEMALAR, useTema } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TercihlerEkrani() {
  const { tema, sec } = useTema();
  return (
    <>
      <EkranBasligi baslik="Ayarlar" aciklama="Uygulamanın görünümünü kişiselleştirin." />
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Palette className="size-5 text-primary" />Renk teması</CardTitle>
          <CardDescription>Vurgu rengini seçin. Kartlar beyaza çok yakın, hafif renkli kalır; menüler, düğmeler ve grafikler seçiminize uyum sağlar.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="group" aria-label="Renk teması">
            {TEMALAR.map((t) => (
              <button type="button" key={t.id} onClick={() => sec(t.id)} aria-pressed={tema === t.id}
                className={cn("flex items-center gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring", tema === t.id && "border-turuncu-cizgi bg-accent/40")}>
                <span aria-hidden className="size-8 shrink-0 rounded-full" style={{ backgroundColor: t.renk }} />
                <span className="flex-1 text-sm font-medium">{t.ad}</span>
                {tema === t.id && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <p className="text-sm text-muted-foreground">Seçiminiz otomatik olarak bu tarayıcıya kaydedilir.</p>
            <Button variant="outline" size="sm" onClick={() => sec("orange")} disabled={tema === "orange"}>Varsayılana dön</Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
