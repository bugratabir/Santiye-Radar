"use client";
import * as React from "react";
import { BellRing, ClipboardList, Clock, Sparkles, TrendingUp } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useDurum } from "@/lib/uygulama";
import { BILDIRIMLER, type Bildirim } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";

const TUR_IKON: Record<Bildirim["tur"], React.ComponentType<{ className?: string }>> = {
  rapor: ClipboardList,
  butce: TrendingUp,
  hatirlatma: Clock,
  ai: Sparkles,
};

export function BildirimlerEkrani() {
  const { rol } = useDurum();
  const [okundu, setOkundu] = React.useState<string[]>([]);
  const [izin, setIzin] = React.useState<string>("bilinmiyor");
  const liste = BILDIRIMLER.filter((b) => b.rol.includes(rol));

  React.useEffect(() => {
    try { setIzin(typeof Notification === "undefined" ? "desteklenmiyor" : Notification.permission); } catch { setIzin("desteklenmiyor"); }
  }, []);

  const izinIste = async () => {
    try { setIzin(await Notification.requestPermission()); } catch { setIzin("desteklenmiyor"); }
  };

  const ayarlar = rol === "sef"
    ? [
        { id: "aksam", ad: "Akşam rapor hatırlatması", aciklama: "Rapor girilmediyse bu saatte hatırlat", saat: "18:30", acik: true },
        { id: "plan", ad: "Gelecek ay hedefi hatırlatması", aciklama: "Her ayın 20'sinde", acik: true },
      ]
    : [
        { id: "rapor", ad: "Yeni saha raporu", aciklama: "Bir şef rapor gönderdiğinde", acik: true },
        { id: "butce", ad: "Bütçe aşımı uyarısı", aciklama: "Bir şantiye bütçesinin %90'ını geçince", acik: true },
        { id: "ai", ad: "AI maliyet uyarıları", aciklama: "Her akşam 20:00'de özet", acik: true },
        { id: "eksik", ad: "Rapor girmeyen şef", aciklama: "Saat 20:00'ye kadar rapor gelmezse", acik: false },
      ];

  return (
    <>
      <EkranBasligi baslik="Bildirimler" aciklama={`${liste.filter((b) => !b.okundu && !okundu.includes(b.id)).length} okunmamış`} sag={<Button variant="outline" onClick={() => setOkundu(liste.map((b) => b.id))}>Tümünü okundu say</Button>} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
        <Card className="py-2">
          <CardContent className="px-0">
            <ul className="divide-y">
              {liste.map((b) => {
                const I = TUR_IKON[b.tur];
                const yeni = !b.okundu && !okundu.includes(b.id);
                return (
                  <li key={b.id}>
                    <button onClick={() => setOkundu((o) => [...o, b.id])} className={cn("flex w-full gap-3 px-5 py-4 text-left hover:bg-muted", yeni && "bg-accent/50")}>
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-secondary", b.tur === "butce" && "bg-destructive/10 text-destructive", yeni && b.tur !== "butce" && "bg-primary text-primary-foreground")}><I className="size-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2"><span className="font-semibold">{b.baslik}</span><span className="shrink-0 text-xs text-muted-foreground">{b.zaman}</span></span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">{b.metin}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><BellRing className="size-5 text-primary" />Telefon bildirimleri</CardTitle>
              <CardDescription>Uygulamayı ana ekrana ekleyince uygulama kapalıyken de bildirim gelir.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm">Durum: <span className="font-semibold">{izin === "granted" ? "Açık" : izin === "denied" ? "Engellendi (tarayıcı ayarından açın)" : izin === "desteklenmiyor" ? "Bu görünümde desteklenmiyor" : "Henüz izin verilmedi"}</span></div>
              <Button size="lg" className="w-full" onClick={izinIste} disabled={izin === "granted"}>Bildirimlere izin ver</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Ne zaman haber verelim?</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {ayarlar.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{a.ad}</div>
                      <div className="text-sm text-muted-foreground">{a.aciklama}</div>
                    </div>
                    {"saat" in a && a.saat && <Input type="time" defaultValue={a.saat} className="h-10 w-28" aria-label="Hatırlatma saati" />}
                    <Switch defaultChecked={a.acik} aria-label={a.ad} />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
