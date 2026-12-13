"use client";
/**
 * Ürün yöneticisi ekranı: tüm müşterilere ortak METRAJ TARİFLERİ.
 * Müşteri menüsünde yer almaz; adres: /yonetim/metraj-tarifleri
 * Tarifler genel yöntemdir (projeye özel sayı yazılmaz); AI her yeni projede uygular.
 */
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Plus, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { METRAJ_KALEMLERI, SERBEST_KALEM } from "@/lib/metraj";
import { GENEL_TARIF, VARSAYILAN_TARIFLER, type MetrajTarifi } from "@/lib/cizim/tarifler";

export function TarifYonetimi() {
  const [tarifler, setTarifler] = React.useState<MetrajTarifi[] | null>(null);
  const [sifre, setSifre] = React.useState("");
  const [durum, setDurum] = React.useState<{ tur: "bos" | "kaydediliyor" | "tamam" | "hata"; mesaj?: string }>({ tur: "bos" });
  const [yeniKalem, setYeniKalem] = React.useState("");

  React.useEffect(() => {
    fetch("/api/metraj-tarifleri")
      .then((c) => c.json())
      .then((v: { tarifler: MetrajTarifi[] }) => setTarifler(v.tarifler))
      .catch(() => { setTarifler(VARSAYILAN_TARIFLER); setDurum({ tur: "hata", mesaj: "Sunucuya ulaşılamadı; varsayılan tarifler gösteriliyor." }); });
  }, []);

  const guncelle = (i: number, d: Partial<MetrajTarifi>) => setTarifler((l) => l && l.map((t, j) => (j === i ? { ...t, ...d } : t)));
  const kaydet = async () => {
    if (!tarifler) return;
    setDurum({ tur: "kaydediliyor" });
    try {
      const c = await fetch("/api/metraj-tarifleri", { method: "PUT", headers: { "Content-Type": "application/json", "x-yonetici-sifresi": sifre }, body: JSON.stringify({ tarifler }) });
      const v = await c.json();
      if (!c.ok) throw new Error(v.hata ?? "Kaydedilemedi.");
      setTarifler(v.tarifler);
      setDurum({ tur: "tamam", mesaj: "Kaydedildi. Bundan sonraki tüm proje metrajlarında kullanılacak." });
    } catch (e) {
      setDurum({ tur: "hata", mesaj: e instanceof Error ? e.message : "Kaydedilemedi." });
    }
  };
  const kalemAdi = (id: string) => (id === GENEL_TARIF ? "Tüm kalemler" : METRAJ_KALEMLERI.find((k) => k.id === id)?.ad ?? id);
  const eksikKalemler = METRAJ_KALEMLERI.filter((k) => k.id !== SERBEST_KALEM && !tarifler?.some((t) => t.kalemId === k.id));

  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4 sm:p-8">
      <div>
        <Link href="/metraj" className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"><ArrowLeft className="size-4" />Uygulamaya dön</Link>
        <h1 className="font-display text-3xl font-bold">Metraj tarifleri</h1>
        <p className="text-muted-foreground">Ürün yönetimi · Bu tarifler TÜM müşterilerin DWG proje metrajında AI’ya talimat olarak verilir. Projeye özel sayı yazmayın; “nasıl ölçülür” yazın.</p>
      </div>
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="ty-sifre">Yönetici şifresi</Label>
            <Input id="ty-sifre" type="password" value={sifre} onChange={(e) => setSifre(e.target.value)} placeholder="Geliştirme ortamında (npm run dev) boş bırakılabilir" />
          </div>
          <Button variant="outline" onClick={() => setTarifler(VARSAYILAN_TARIFLER)}><RotateCcw />Varsayılanlara dön</Button>
          <Button onClick={kaydet} disabled={!tarifler || durum.tur === "kaydediliyor"}>{durum.tur === "kaydediliyor" ? <Loader2 className="animate-spin" /> : <Save />}Kaydet</Button>
          {durum.mesaj && (
            <p className={`flex gap-2 text-sm sm:col-span-3 ${durum.tur === "hata" ? "text-destructive" : "text-success"}`}>
              {durum.tur === "hata" ? <AlertTriangle className="size-4" /> : <CheckCircle2 className="size-4" />}{durum.mesaj}
            </p>
          )}
        </CardContent>
      </Card>
      {!tarifler ? <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="animate-spin" />Yükleniyor…</p> : tarifler.map((t, i) => (
        <Card key={t.kalemId}>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <Input aria-label="Başlık" value={t.baslik} onChange={(e) => guncelle(i, { baslik: e.target.value })} className="h-10 max-w-sm font-semibold" />
              <label className="flex items-center gap-2 text-sm font-normal"><input type="checkbox" checked={t.aktif} onChange={(e) => guncelle(i, { aktif: e.target.checked })} className="size-4" />Kullanılsın</label>
            </CardTitle>
            <CardDescription>{kalemAdi(t.kalemId)}</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea aria-label={`${t.baslik} tarifi`} rows={Math.min(12, Math.max(3, t.tarif.split("\n").length + 1))} value={t.tarif} onChange={(e) => guncelle(i, { tarif: e.target.value })} />
          </CardContent>
        </Card>
      ))}
      {tarifler && eksikKalemler.length > 0 && (
        <Card>
          <CardContent className="flex flex-wrap items-end gap-2 pt-6">
            <div className="min-w-60 flex-1 space-y-2">
              <Label htmlFor="ty-yeni">Tarifi olmayan kaleme tarif ekle</Label>
              <NativeSelect id="ty-yeni" value={yeniKalem} onChange={(e) => setYeniKalem(e.target.value)}>
                <option value="">Kalem seçin</option>
                {eksikKalemler.map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}
              </NativeSelect>
            </div>
            <Button variant="outline" disabled={!yeniKalem} onClick={() => { setTarifler((l) => l && [...l, { kalemId: yeniKalem, baslik: kalemAdi(yeniKalem), tarif: "", aktif: true }]); setYeniKalem(""); }}><Plus />Ekle</Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
