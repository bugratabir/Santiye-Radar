"use client";
import * as React from "react";
import { Camera, CheckCircle2, ImagePlus, Loader2, Mic, Minus, Plus, SquarePen, Trash2 } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AppLink, useDurum } from "@/lib/uygulama";
import { fmtKurus, gunlukIscilikKurus } from "@/lib/hesap";
import { boyutMetni, fotoSikistir } from "@/lib/foto-sikistir";
import { DEMO_SEF_ID, HAVA_ADLARI, SANTIYELER, bugunISO, kullaniciBul, santiyeBul, tarihMetni, type Hava } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";
import { HAVA_IKON } from "./ortak";

type Foto = { id: string; url: string; once: number; sonra: number };

// Sesli giriş simülasyonu: Aşama 4'te gerçek ses → yazı (AI) servisine bağlanacak.
const ORNEK_SESLI_NOT = "Bugün B blokta 45 işçi çalıştı, 5. kat döşemeye 120 metreküp beton döküldü. Yarın demirciler 6. kata başlıyor. Pompa 1 saat gecikti.";

export function RaporEkrani() {
  const { rol, fiyatlar, raporEkle } = useDurum();
  const sef = kullaniciBul(DEMO_SEF_ID);
  const varsayilanYevmiye = fiyatlar.find((f) => f.id === "yevmiye")?.fiyat ?? 2400;

  const [santiyeId, setSantiyeId] = React.useState(sef?.santiyeId ?? "s1");
  const [tarih, setTarih] = React.useState("");
  const [isci, setIsci] = React.useState(40);
  const [yevmiye, setYevmiye] = React.useState(varsayilanYevmiye);
  const [not, setNot] = React.useState("");
  const [hava, setHava] = React.useState<Hava>("gunesli");
  const [fotolar, setFotolar] = React.useState<Foto[]>([]);
  const [isleniyor, setIsleniyor] = React.useState(false);
  const [ses, setSes] = React.useState<"bos" | "dinliyor" | "yaziyor">("bos");
  const [gonderildi, setGonderildi] = React.useState(false);
  const dosyaRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => setTarih(bugunISO()), []);

  const fotoEkle = async (liste: FileList | null) => {
    if (!liste?.length) return;
    setIsleniyor(true);
    const yeni: Foto[] = [];
    for (const d of Array.from(liste).slice(0, 10)) {
      try {
        const s = await fotoSikistir(d);
        yeni.push({ id: crypto.randomUUID(), url: s.url, once: d.size, sonra: s.blob.size });
      } catch {
        /* desteklenmeyen dosyayı atla */
      }
    }
    setFotolar((f) => [...f, ...yeni]);
    setIsleniyor(false);
  };

  const sesliGiris = () => {
    if (ses !== "bos") return setSes("bos");
    setSes("dinliyor");
    window.setTimeout(() => {
      setSes("yaziyor");
      let i = 0;
      const t = window.setInterval(() => {
        i += 4;
        setNot(ORNEK_SESLI_NOT.slice(0, i));
        if (i >= ORNEK_SESLI_NOT.length) {
          window.clearInterval(t);
          setIsci(45);
          setSes("bos");
        }
      }, 30);
    }, 1600);
  };

  const gonder = (e: React.FormEvent) => {
    e.preventDefault();
    raporEkle({
      id: "r" + Date.now(),
      santiyeId,
      tarih: tarih || bugunISO(),
      saat: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
      sefId: DEMO_SEF_ID,
      isci,
      yevmiye,
      hava,
      not: not || "(not girilmedi)",
      fotoSayisi: fotolar.length,
    });
    setGonderildi(true);
    window.scrollTo(0, 0);
  };

  const tutar = gunlukIscilikKurus(isci, yevmiye);

  if (gonderildi) {
    return (
      <div className="mx-auto max-w-lg pt-6 text-center">
        <CheckCircle2 className="mx-auto size-16 text-success" />
        <h1 className="mt-4 text-[28px] font-bold">Rapor gönderildi</h1>
        <p className="mt-2 text-muted-foreground">{santiyeBul(santiyeId)?.ad} · {tarih && tarihMetni(tarih)}</p>
        <Card className="mt-6 text-left">
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div><div className="text-muted-foreground">İşçi</div><div className="text-lg font-semibold">{isci}</div></div>
            <div><div className="text-muted-foreground">Günlük işçilik</div><div className="text-lg font-semibold tabular">{fmtKurus(tutar)}</div></div>
            <div><div className="text-muted-foreground">Hava</div><div className="text-lg font-semibold">{HAVA_ADLARI[hava]}</div></div>
            <div><div className="text-muted-foreground">Fotoğraf</div><div className="text-lg font-semibold">{fotolar.length}</div></div>
          </CardContent>
        </Card>
        <p className="mt-4 text-sm text-muted-foreground">Patrona bildirim gitti. İyi akşamlar!</p>
        <div className="mt-6 grid gap-2">
          <Button size="xl" onClick={() => { setGonderildi(false); setFotolar([]); setNot(""); }}>Yeni rapor</Button>
          <Button asChild size="xl" variant="outline"><AppLink to="raporlar">Raporlarımı gör</AppLink></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <EkranBasligi baslik="Günlük saha raporu" aciklama={rol === "sef" ? `${santiyeBul(santiyeId)?.ad} · yaklaşık 60 saniye` : "Patron olarak herhangi bir şantiye için rapor girebilirsiniz"} />

      {/* Şef için 3 ana iş */}
      {rol === "sef" && (
        <div className="mb-5 grid grid-cols-3 gap-2">
          <a href="#rapor-formu" className="flex flex-col items-center gap-1.5 rounded-xl bg-primary p-3 text-center text-sm font-semibold text-primary-foreground"><SquarePen className="size-6" />Rapor gir</a>
          <button type="button" onClick={() => dosyaRef.current?.click()} className="flex flex-col items-center gap-1.5 rounded-xl border bg-card p-3 text-center text-sm font-semibold"><Camera className="size-6 text-primary" />Fotoğraf yükle</button>
          <AppLink to="plan" className="flex flex-col items-center gap-1.5 rounded-xl border bg-card p-3 text-center text-sm font-semibold"><Plus className="size-6 text-primary" />Gelecek ay hedefi</AppLink>
        </div>
      )}

      <form id="rapor-formu" onSubmit={gonder} className="space-y-5">
        {/* Sesli giriş */}
        <Card className="border-primary/40 bg-accent">
          <CardContent className="flex items-center gap-4">
            <button
              type="button"
              onClick={sesliGiris}
              className={cn("grid size-16 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform active:scale-95", ses === "dinliyor" && "animate-pulse ring-8 ring-primary/25")}
              aria-label="Sesli not al"
            >
              {ses === "yaziyor" ? <Loader2 className="size-7 animate-spin" /> : <Mic className="size-7" />}
            </button>
            <div>
              <div className="font-semibold text-accent-foreground">{ses === "dinliyor" ? "Dinliyorum…" : ses === "yaziyor" ? "Yazıya çevriliyor…" : "Konuşarak doldur"}</div>
              <p className="text-sm text-accent-foreground/80">Mikrofona basıp gününüzü anlatın; işçi sayısı ve imalat notu otomatik dolsun.</p>
              <p className="mt-1 text-xs text-accent-foreground/70">Prototipte örnek bir sesli not yazılır.</p>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="santiye">Şantiye</Label>
            <NativeSelect id="santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)} disabled={rol === "sef"}>
              {SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tarih">Tarih</Label>
            <Input id="tarih" type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Bugün çalışan işçi sayısı</Label>
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" className="size-14 rounded-xl" onClick={() => setIsci(Math.max(0, isci - 1))} aria-label="Azalt"><Minus className="size-6" /></Button>
            <Input inputMode="numeric" value={isci} onChange={(e) => setIsci(Number(e.target.value.replace(/\D/g, "")) || 0)} className="h-14 flex-1 text-center font-display text-3xl font-bold tabular" aria-label="İşçi sayısı" />
            <Button type="button" variant="outline" className="size-14 rounded-xl" onClick={() => setIsci(isci + 1)} aria-label="Artır"><Plus className="size-6" /></Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="yevmiye">Ortalama günlük yevmiye (₺)</Label>
          <Input id="yevmiye" inputMode="numeric" value={yevmiye} onChange={(e) => setYevmiye(Number(e.target.value.replace(/\D/g, "")) || 0)} className="tabular" />
          <p className="text-sm text-muted-foreground">Bugünkü işçilik: <span className="font-semibold text-foreground tabular">{fmtKurus(tutar)}</span> ({isci} × {yevmiye.toLocaleString("tr-TR")} ₺)</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="not">Yapılan imalat / metraj notu</Label>
          <Textarea id="not" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Örn: 5. kat döşemeye 120 m³ beton döküldü, 3. kat duvarları bitti (140 m²)" />
        </div>

        <div className="space-y-2">
          <Label>Hava durumu</Label>
          <div className="grid grid-cols-5 gap-2">
            {(Object.keys(HAVA_ADLARI) as Hava[]).map((h) => {
              const I = HAVA_IKON[h];
              return (
                <button key={h} type="button" onClick={() => setHava(h)} aria-pressed={hava === h}
                  className={cn("flex h-16 flex-col items-center justify-center gap-1 rounded-xl border bg-card text-[11px] font-semibold sm:text-xs", hava === h && "border-primary bg-accent text-accent-foreground")}>
                  <I className="size-5" />{HAVA_ADLARI[h]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Şantiye fotoğrafları</Label>
          <input ref={dosyaRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { fotoEkle(e.target.files); e.target.value = ""; }} />
          <button type="button" onClick={() => dosyaRef.current?.click()} className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed bg-card text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
            {isleniyor ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
            {isleniyor ? "Sıkıştırılıyor…" : "Fotoğraf çek veya seç"}
          </button>
          <p className="text-xs text-muted-foreground">Fotoğraflar göndermeden önce telefonda küçültülür (en fazla 1600 px, JPEG).</p>
          {fotolar.length > 0 && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {fotolar.map((f) => (
                <li key={f.id} className="relative overflow-hidden rounded-lg border bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt="Şantiye fotoğrafı" className="aspect-square w-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 bg-black/60 px-1.5 py-1 text-[10px] text-white">{boyutMetni(f.once)} → {boyutMetni(f.sonra)}</div>
                  <button type="button" onClick={() => setFotolar(fotolar.filter((x) => x.id !== f.id))} className="absolute top-1 right-1 grid size-8 place-items-center rounded-md bg-black/60 text-white" aria-label="Fotoğrafı sil"><Trash2 className="size-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="sticky bottom-20 z-10 lg:bottom-4">
          <Button type="submit" size="xl" className="h-16 w-full text-lg shadow-lg">Raporu gönder</Button>
        </div>
      </form>
    </div>
  );
}
