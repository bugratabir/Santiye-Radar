"use client";
import * as React from "react";
import { Building2 } from "lucide-react";
import { GeciciSifreKutusu, type Eposta } from "@/components/gecici-sifre-kutusu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppLink } from "@/lib/uygulama";
import { useOturum } from "@/lib/oturum";
import { apiIstek } from "@/lib/supabase";

type Sirket = { id: string; ad: string; olusturma: string; kisiSayisi: number; yonetici: string | null };

/** Yalnızca ürün yöneticisi: yeni müşteri şirketi açar ve başlangıç yöneticisini belirler. Menüde görünmez; /yonetim/sirketler adresinden açılır. */
export function SirketAcma() {
  const { bagli, hazir, kullanici, cikisYap } = useOturum();
  const [yetki, setYetki] = React.useState<"bekle" | "var" | "yok">("bekle");
  const [liste, setListe] = React.useState<Sirket[]>([]);
  const [f, setF] = React.useState({ sirketAdi: "", adSoyad: "", kimlik: "" });
  const [hata, setHata] = React.useState<string | null>(null);
  const [bekle, setBekle] = React.useState(false);
  const [sifre, setSifre] = React.useState<{ ad: string; kimlik: string; sifre: string; eposta?: Eposta } | null>(null);

  const yukle = React.useCallback(async () => {
    const r = await apiIstek<{ sirketler: Sirket[] }>("/api/yonetim/sirketler", "GET");
    if (r.ok) setListe(r.veri.sirketler);
  }, []);
  React.useEffect(() => {
    if (!bagli || !hazir || !kullanici) return;
    void apiIstek<{ yonetici: boolean }>("/api/yonetim/ben", "GET").then((r) => {
      const var_ = r.ok && r.veri.yonetici;
      setYetki(var_ ? "var" : "yok");
      if (var_) void yukle();
    });
  }, [bagli, hazir, kullanici, yukle]);

  const olustur = async (e: React.FormEvent) => {
    e.preventDefault();
    setHata(null); setBekle(true);
    const r = await apiIstek<{ kimlik: string; sifre: string; eposta?: Eposta }>("/api/yonetim/sirketler", "POST", f);
    setBekle(false);
    if (!r.ok) return setHata(r.hata);
    setSifre({ ad: f.adSoyad.trim(), kimlik: r.veri.kimlik, sifre: r.veri.sifre, eposta: r.veri.eposta });
    setF({ sirketAdi: "", adSoyad: "", kimlik: "" });
    void yukle();
  };
  const ayarla = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  if (!bagli) return <Orta>Bu sayfa için Supabase bağlantısı gerekir.</Orta>;
  if (!hazir) return <Orta>Yükleniyor…</Orta>;
  if (!kullanici) return <Orta>Önce <AppLink to="giris" className="font-semibold text-primary">giriş yapın</AppLink>.</Orta>;
  if (yetki === "bekle") return <Orta>Yetki kontrol ediliyor…</Orta>;
  if (yetki === "yok") return <Orta>Bu sayfa yalnızca ürün yöneticisi içindir. <button className="font-semibold text-primary" onClick={() => void cikisYap()}>Çıkış yap</button></Orta>;

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[26px] font-bold"><Building2 className="mr-2 inline size-6" />Yeni müşteri şirketi aç</h1>
        <button className="text-sm font-semibold text-muted-foreground" onClick={() => void cikisYap()}>Çıkış yap</button>
      </div>
      <p className="text-sm text-muted-foreground">Şirketi ve onun <b>başlangıç yöneticisini</b> (genelde muhasebedeki yetkili kişi) buradan açın. Yönetici girince ekibini kendisi ekler.</p>
      {sifre && <GeciciSifreKutusu {...sifre} onKapat={() => setSifre(null)} />}
      <form onSubmit={olustur} className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-2"><Label htmlFor="sa">Şirket unvanı</Label><Input id="sa" required value={f.sirketAdi} onChange={ayarla("sirketAdi")} /></div>
        <div className="space-y-2"><Label htmlFor="sy">Yöneticinin adı soyadı</Label><Input id="sy" required value={f.adSoyad} onChange={ayarla("adSoyad")} /></div>
        <div className="space-y-2">
          <Label htmlFor="sk">Yöneticinin e-postası, telefonu veya kullanıcı adı</Label>
          <Input id="sk" required value={f.kimlik} onChange={ayarla("kimlik")} placeholder="ayse@firma.com" />
        </div>
        {hata && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{hata}</p>}
        <Button type="submit" size="xl" className="w-full" disabled={bekle}>{bekle ? "Açılıyor…" : "Şirketi aç ve geçici şifre üret"}</Button>
      </form>
      <section>
        <h2 className="mb-2 font-semibold">Açılmış şirketler ({liste.length})</h2>
        <ul className="divide-y rounded-xl border bg-card">
          {liste.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <span className="font-medium">{s.ad}</span>
              <span className="text-muted-foreground">{s.yonetici ?? "—"} · {s.kisiSayisi} kişi</span>
            </li>
          ))}
          {liste.length === 0 && <li className="p-3 text-sm text-muted-foreground">Henüz şirket yok.</li>}
        </ul>
      </section>
    </div>
  );
}

function Orta({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-dvh place-items-center px-6 text-center text-sm">{children}</div>;
}
