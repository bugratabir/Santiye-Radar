"use client";
import * as React from "react";
import { Check, Database, Download, Palette, RotateCcw, Upload } from "lucide-react";
import { EkranBasligi, TEMALAR, useTema } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useDurum } from "@/lib/uygulama";
import { kaliciYedekAl, kaliciYedekYukle, tumVeriyiSil } from "@/lib/kalici";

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
      <VeriKarti />
    </>
  );
}

/** Bu cihazdaki kayıtlar: yedek al, yedekten yükle, örnek verilere dön */
function VeriKarti() {
  const { rol } = useDurum();
  const [mesaj, setMesaj] = React.useState<{ tur: "ok" | "hata"; metin: string } | null>(null);
  const [mesgul, setMesgul] = React.useState(false);
  const dosya = React.useRef<HTMLInputElement>(null);

  const yedekAl = async () => {
    setMesgul(true);
    try {
      const metin = await kaliciYedekAl();
      const url = URL.createObjectURL(new Blob([metin], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `santiyeradar-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMesaj({ tur: "ok", metin: "Yedek indirildi. Dosyayı güvenli bir yerde saklayın." });
    } catch {
      setMesaj({ tur: "hata", metin: "Yedek alınamadı." });
    } finally { setMesgul(false); }
  };
  const yukle = async (f?: File) => {
    if (!f) return;
    if (!window.confirm("Bu cihazdaki bütün kayıtlar silinip yedekteki kayıtlar yüklenecek. Devam edilsin mi?")) return;
    setMesgul(true);
    try {
      await kaliciYedekYukle(await f.text());
      window.location.reload();
    } catch (e) {
      setMesaj({ tur: "hata", metin: e instanceof Error ? e.message : "Yedek yüklenemedi." });
      setMesgul(false);
    }
  };
  const sifirla = async () => {
    if (!window.confirm("Bu cihazda girdiğiniz bütün kayıtlar (raporlar, puantaj, hakediş, fiyat kartı…) silinecek ve uygulama örnek verilerle yeniden açılacak. Emin misiniz?")) return;
    setMesgul(true);
    await tumVeriyiSil();
    window.location.reload();
  };

  return (
    <Card className="mt-4 max-w-3xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Database className="size-5 text-primary" />Kayıtlarınız</CardTitle>
        <CardDescription>
          Girdiğiniz her şey bu cihazın tarayıcısına kaydedilir; sayfayı yenileseniz de kaybolmaz. Başka cihaza taşımak veya
          güvenceye almak için yedek alın. Sunucu bağlantısı (Aşama 2) gelince kayıtlar buluta taşınacak.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={mesgul} onClick={() => void yedekAl()}><Download />Yedek al</Button>
          <Button variant="outline" disabled={mesgul} onClick={() => dosya.current?.click()}><Upload />Yedekten geri yükle</Button>
          <input ref={dosya} type="file" accept=".json,application/json" hidden onChange={(e) => { void yukle(e.target.files?.[0]); e.target.value = ""; }} />
          {rol === "patron" && <Button variant="ghost" className="text-destructive" disabled={mesgul} onClick={() => void sifirla()}><RotateCcw />Örnek verilere dön</Button>}
        </div>
        {mesaj && <p role="status" className={cn("rounded-lg p-3 text-sm", mesaj.tur === "ok" ? "bg-success-surface text-success" : "bg-danger-surface text-destructive")}>{mesaj.metin}</p>}
      </CardContent>
    </Card>
  );
}
