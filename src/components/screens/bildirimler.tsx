"use client";
import * as React from "react";
import { BellRing, ClipboardList, Clock, TrendingUp, Wallet } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useDurum, useNav, type Ekran } from "@/lib/uygulama";
import { useDepo } from "@/lib/depo";
import { bildirimAyarDeposu, okunduDeposu, okunduSay, useBildirimler, type BildirimTuru } from "@/lib/bildirim";
import { cn } from "@/lib/utils";

const TUR_IKON: Record<BildirimTuru, React.ComponentType<{ className?: string }>> = {
  rapor: ClipboardList,
  butce: TrendingUp,
  hatirlatma: Clock,
  odeme: Wallet,
};

export function BildirimlerEkrani() {
  const { rol } = useDurum();
  const { git } = useNav();
  const okundu = useDepo(okunduDeposu);
  const ayar = useDepo(bildirimAyarDeposu);
  const [izin, setIzin] = React.useState<string>("bilinmiyor");
  const liste = useBildirimler(rol);

  React.useEffect(() => {
    try { setIzin(typeof Notification === "undefined" ? "desteklenmiyor" : Notification.permission); } catch { setIzin("desteklenmiyor"); }
  }, []);

  const izinIste = async () => {
    try { setIzin(await Notification.requestPermission()); } catch { setIzin("desteklenmiyor"); }
  };
  const denemeGonder = async () => {
    const ilk = liste.find((b) => !okundu.includes(b.id)) ?? liste[0];
    const baslik = ilk?.baslik ?? "ŞantiyeRadar";
    const metin = ilk?.metin ?? "Bildirimler çalışıyor.";
    try {
      const kayit = await navigator.serviceWorker?.getRegistration();
      if (kayit) await kayit.showNotification(baslik, { body: metin, icon: "/icon-192.png", badge: "/icon-192.png" });
      else new Notification(baslik, { body: metin, icon: "/icon-192.png" });
    } catch { setIzin("desteklenmiyor"); }
  };
  const ayarDegis = (k: string, v: boolean | string) => bildirimAyarDeposu.ayarla((a) => ({ ...a, [k]: v }));

  const ayarlar = rol === "sef"
    ? [
        { id: "aksam", ad: "Akşam rapor hatırlatması", aciklama: "Bugünkü rapor girilmediyse", saat: true },
        { id: "puantaj", ad: "Puantajı girilmemiş günler", aciklama: "Bu ay eksik gün varsa" },
        { id: "santiyem", ad: "Şantiye-M hatırlatması", aciklama: "Rapor Şantiye-M'e geçirilmediyse" },
        { id: "gorev", ad: "Geciken görevler", aciklama: "Son tarihi geçen görev ve eksikler" },
        { id: "plan", ad: "Gelecek ay planı", aciklama: "Ayın 15'inden sonra plan girilmediyse" },
      ]
    : [
        { id: "rapor", ad: "Yeni saha raporu", aciklama: "Bir şef rapor gönderdiğinde" },
        { id: "butce", ad: "Bütçe aşımı uyarısı", aciklama: "Bir şantiye bütçesinin %90'ını geçince" },
        { id: "odeme", ad: "Ödeme vadesi", aciklama: "Vadesine 3 gün kalan ve geçen ödemeler" },
        { id: "plan", ad: "Gelecek ay planı", aciklama: "Ayın 15'inden sonra plan girilmediyse" },
        ...(rol === "patron" ? [{ id: "gorev", ad: "Geciken görevler", aciklama: "Son tarihi geçen görev ve eksikler" }, { id: "puantaj", ad: "Puantaj eksikleri", aciklama: "Puantajı girilmemiş günler" }] : []),
      ];

  return (
    <>
      <EkranBasligi baslik="Bildirimler" aciklama={`${liste.filter((b) => !okundu.includes(b.id)).length} okunmamış`} sag={<Button variant="outline" onClick={() => okunduSay(liste.map((b) => b.id))}>Tümünü okundu say</Button>} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
        <Card className="py-2">
          <CardContent className="px-0">
            {liste.length === 0 && <p className="px-5 py-8 text-center text-sm text-muted-foreground">Bildirim yok. Her şey yolunda.</p>}
            <ul className="divide-y">
              {liste.map((b) => {
                const I = TUR_IKON[b.tur];
                const yeni = !okundu.includes(b.id);
                return (
                  <li key={b.id}>
                    <button onClick={() => { okunduSay([b.id]); if (b.hedef) git(b.hedef as Ekran); }} className={cn("flex w-full gap-3 px-5 py-4 text-left hover:bg-muted", yeni && "bg-accent/50")}>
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
              {izin === "granted"
                ? <Button size="lg" variant="outline" className="w-full" onClick={() => void denemeGonder()}>Deneme bildirimi gönder</Button>
                : <Button size="lg" className="w-full" onClick={izinIste} disabled={izin === "desteklenmiyor" || izin === "denied"}>Bildirimlere izin ver</Button>}
              <p className="text-xs text-muted-foreground">Uygulama kapalıyken gelen bildirim (push) sunucu bağlantısıyla gelecek. Şimdilik bildirimler uygulama açılınca bu listede görünür.</p>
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
                    {"saat" in a && a.saat && <Input type="time" value={String(ayar.aksamSaat ?? "18:30")} onChange={(e) => ayarDegis("aksamSaat", e.target.value)} className="h-10 w-28" aria-label="Hatırlatma saati" />}
                    <Switch checked={ayar[a.id] !== false} onCheckedChange={(v) => ayarDegis(a.id, v)} aria-label={a.ad} />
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
