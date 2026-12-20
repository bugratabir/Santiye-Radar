"use client";
import * as React from "react";
import { Boxes, Camera, CheckCircle2, FileText, ImagePlus, Landmark, Loader2, MapPin, Mic, Minus, Paperclip, Plus, Sparkles, SquarePen, Trash2 } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { boyutMetni, damgaZamani, fotoSikistir } from "@/lib/foto-sikistir";
import { anlikHava, konumAl, konumIzniVar, konumMetni, type Konum } from "@/lib/hava-durumu";
import { SANTIYE_M_EN_COK_FOTO, SANTIYE_M_GERI_GUN } from "@/lib/santiye-m";
import { DEMO_SEF_ID, HAVA_ADLARI, santiyeListesi, bugunISO, gunFarki, kullaniciBul, santiyeBul, tarihMetni, type GunlukRapor, type Hava } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";
import { HAVA_IKON } from "./ortak";
import { SantiyeMAktarPenceresi } from "./santiye-m";
import { useDepo } from "@/lib/depo";
import { baglantiDeposu, cevrimiciMi, kaydiGonder } from "@/lib/cevrimdisi";
import { gunSahada, puantajDeposu } from "@/lib/puantaj";

type Foto = { id: string; url: string; blob: Blob; once: number; sonra: number };

// Sesli giriş: tarayıcının konuşma tanıma özelliği (Chrome, Edge, Safari; Türkçe). Sunucu / AI anahtarı gerekmez.
type TanimaSonucu = { isFinal: boolean; 0: { transcript: string } };
type Tanima = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<TanimaSonucu> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
};
function tanimaOlustur(): Tanima | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Tanima; webkitSpeechRecognition?: new () => Tanima };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}
/** Konuşmadan işçi sayısını yakalar: "45 işçi", "kırk beş kişi çalıştı" gibi (rakam veya sayı adı) */
const SAYI_ADLARI: Record<string, number> = { bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90, yüz: 100 };
export function konusmadanIsci(metin: string): number | undefined {
  const m = metin.toLocaleLowerCase("tr").match(/(\d+)\s*(?:işçi|kişi|adam|personel)/);
  if (m) return Number(m[1]);
  const k = metin.toLocaleLowerCase("tr").match(/((?:(?:bir|iki|üç|dört|beş|altı|yedi|sekiz|dokuz|on|yirmi|otuz|kırk|elli|altmış|yetmiş|seksen|doksan|yüz)\s*)+)(?:işçi|kişi|adam|personel)/);
  if (!k) return undefined;
  const t = k[1].trim().split(/\s+/).reduce((a, w) => (w === "yüz" ? (a || 1) * 100 : a + (SAYI_ADLARI[w] ?? 0)), 0);
  return t || undefined;
}

/** Yarım kalan rapor telefona yazılır: uygulama kapansa ya da şarj bitse de kaybolmaz */
const TASLAK = "sr-rapor-taslak";

export function RaporEkrani() {
  const { rol, fiyatlar, raporEkle } = useDurum();
  const sef = kullaniciBul(DEMO_SEF_ID);
  const varsayilanYevmiye = fiyatlar.find((f) => f.id === "yevmiye")?.fiyat ?? 2400;

  const [santiyeId, setSantiyeId] = React.useState(sef?.santiyeId ?? "s1");
  const [tarih, setTarih] = React.useState("");
  const [isci, setIsci] = React.useState(40);
  // Yevmiye formda sorulmaz; maliyet hesabı için birim fiyat kartındaki ortalama kullanılır.
  const yevmiye = varsayilanYevmiye;
  const [dosyalar, setDosyalar] = React.useState<{ id: string; ad: string; pdf: boolean }[]>([]);
  const raporDosyaRef = React.useRef<HTMLInputElement>(null);
  const [not, setNot] = React.useState("");
  const [hava, setHava] = React.useState<Hava>("gunesli");
  const [sicaklik, setSicaklik] = React.useState("");
  const [mahal, setMahal] = React.useState("");
  const [engel, setEngel] = React.useState("");
  const [malzeme, setMalzeme] = React.useState("");
  const [fotolar, setFotolar] = React.useState<Foto[]>([]);
  const [isleniyor, setIsleniyor] = React.useState(false);
  const [ses, setSes] = React.useState<"bos" | "dinliyor" | "yaziyor">("bos");
  const [gonderilen, setGonderilen] = React.useState<GunlukRapor | null>(null);
  const [aktarAcik, setAktarAcik] = React.useState(false);
  const dosyaRef = React.useRef<HTMLInputElement>(null);
  const bugun = useBugun();
  const baglanti = useDepo(baglantiDeposu);
  const [kuyrukta, setKuyrukta] = React.useState(false);
  const yoklamalar = useDepo(puantajDeposu);
  const puantajSayisi = gunSahada(santiyeId, tarih || bugun, yoklamalar);
  const [taslakGeldi, setTaslakGeldi] = React.useState(false);

  // Konum: fotoğraf damgası ve hava durumu için. "otomatik" = hava ve sıcaklık servisten geldi.
  const [konum, setKonum] = React.useState<Konum | null>(null);
  const [konumDurumu, setKonumDurumu] = React.useState<"bos" | "aliniyor" | "tamam" | "yok">("bos");
  const [havaOtomatik, setHavaOtomatik] = React.useState(false);
  const konumSozu = React.useRef<Promise<Konum | null> | null>(null);

  const konumVeHava = React.useCallback(() => {
    if (konumSozu.current) return konumSozu.current;
    setKonumDurumu("aliniyor");
    konumSozu.current = konumAl().then((k) => {
      setKonum(k);
      // Telefon konumu yoksa şantiyenin kayıtlı konumundan hava alınır. Fotoğraflar havayı beklemez.
      const yer = k ?? santiyeBul(santiyeId)?.koordinat;
      (yer ? anlikHava(yer) : Promise.resolve(null)).then((h) => {
        if (h) {
          setHava(h.hava);
          setSicaklik(String(h.sicaklik));
          setHavaOtomatik(true);
        }
        setKonumDurumu(k ? "tamam" : "yok");
      });
      return k;
    });
    return konumSozu.current;
  }, [santiyeId]);

  React.useEffect(() => setTarih(bugunISO()), []);
  React.useEffect(() => {
    try {
      const t = JSON.parse(localStorage.getItem(TASLAK) ?? "null");
      if (t) {
        setNot(t.not ?? ""); setMahal(t.mahal ?? ""); setEngel(t.engel ?? ""); setMalzeme(t.malzeme ?? "");
        if (t.isci) setIsci(t.isci);
        setTaslakGeldi(true);
      }
    } catch {
      /* bozuk taslak yok sayılır */
    }
  }, []);
  React.useEffect(() => {
    if (gonderilen || !(not || mahal || engel || malzeme)) return;
    try {
      localStorage.setItem(TASLAK, JSON.stringify({ not, mahal, engel, malzeme, isci }));
    } catch {
      /* depolama dolu */
    }
  }, [not, mahal, engel, malzeme, isci, gonderilen]);
  const taslakSil = () => {
    try { localStorage.removeItem(TASLAK); } catch { /* depolama yok */ }
    setTaslakGeldi(false);
  };
  // İzin daha önce verildiyse form açılır açılmaz konum ve hava gelsin (izin penceresi açılmaz)
  React.useEffect(() => { konumIzniVar().then((v) => { if (v) konumVeHava(); }); }, [konumVeHava]);

  const fotoEkle = async (liste: FileList | null) => {
    if (!liste?.length) return;
    // Dosyalar hemen kopyalanır: input aşağıda temizlenince FileList boşalır
    const secilen = Array.from(liste).slice(0, 10);
    setIsleniyor(true);
    // Damgada konum olsun diye önce konum istenir (ilk fotoğrafta bir kez)
    const k = await konumVeHava();
    const damga = [`${damgaZamani()} · ${santiyeBul(santiyeId)?.ad ?? ""}`, k ? `Konum: ${konumMetni(k)}` : "Konum alınamadı"];
    const yeni: Foto[] = [];
    for (const d of secilen) {
      try {
        const s = await fotoSikistir(d, 1600, 0.72, damga);
        yeni.push({ id: crypto.randomUUID(), url: s.url, blob: s.blob, once: d.size, sonra: s.blob.size });
      } catch {
        /* desteklenmeyen dosyayı atla */
      }
    }
    setFotolar((f) => [...f, ...yeni]);
    setIsleniyor(false);
  };

  const tanimaRef = React.useRef<Tanima | null>(null);
  const [sesHata, setSesHata] = React.useState<string | null>(null);
  const [araMetin, setAraMetin] = React.useState("");
  const sesliGiris = () => {
    if (ses !== "bos") { tanimaRef.current?.stop(); return; }
    const t = tanimaOlustur();
    if (!t) { setSesHata("Bu tarayıcı sesli girişi desteklemiyor. Telefonda Chrome veya Safari kullanın; klavyedeki mikrofon tuşu da işe yarar."); return; }
    setSesHata(null);
    t.lang = "tr-TR";
    t.continuous = true;
    t.interimResults = true;
    t.onresult = (e) => {
      let kesin = "";
      let ara = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) kesin += r[0].transcript; else ara += r[0].transcript;
      }
      setAraMetin(ara);
      if (kesin.trim()) {
        const cumle = kesin.trim().replace(/^./, (h) => h.toLocaleUpperCase("tr"));
        setNot((n) => (n.trim() ? `${n.trim().replace(/[.]?$/, ".")} ${cumle}` : cumle));
        const sayi = konusmadanIsci(kesin);
        if (sayi) setIsci(sayi);
      }
      setSes("yaziyor");
    };
    t.onerror = (e) => {
      setSesHata(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Mikrofon izni verilmedi. Tarayıcı ayarlarından bu siteye mikrofon izni verin." : e.error === "network" ? "Sesli giriş için internet gerekiyor." : e.error === "no-speech" ? "Ses duyulmadı, tekrar deneyin." : "Sesli giriş durdu, tekrar deneyin.");
    };
    t.onend = () => { setSes("bos"); setAraMetin(""); tanimaRef.current = null; };
    tanimaRef.current = t;
    try { t.start(); setSes("dinliyor"); } catch { setSesHata("Sesli giriş başlatılamadı."); }
  };
  React.useEffect(() => () => tanimaRef.current?.stop(), []);

  const gonder = (e: React.FormEvent) => {
    e.preventDefault();
    const sicaklikSayi = Number(sicaklik.replace(",", "."));
    const r: GunlukRapor = {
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
      dosyalar: dosyalar.map((d) => d.ad),
      ...(sicaklik.trim() && Number.isFinite(sicaklikSayi) ? { sicaklik: Math.round(sicaklikSayi) } : {}),
      ...(mahal.trim() ? { mahal: mahal.trim() } : {}),
      ...(engel.trim() ? { engel: engel.trim() } : {}),
      ...(malzeme.trim() ? { malzeme: malzeme.trim() } : {}),
      ...(konum ? { konum: { lat: konum.lat, lon: konum.lon } } : {}),
      santiyeM: { girildi: false },
    };
    raporEkle(r);
    // Önce telefondaki giden kutusuna yazılır; bağlantı varsa hemen gönderilir
    setKuyrukta(!cevrimiciMi());
    void kaydiGonder({ tur: "rapor", ozet: `${santiyeBul(santiyeId)?.ad ?? ""} · ${tarihMetni(r.tarih)}`, veri: r, fotolar: fotolar.map((f) => f.blob) });
    taslakSil();
    setGonderilen(r);
    window.scrollTo(0, 0);
  };

  const stokIpucu = /şap|duvar|sıva|beton/i.test(not);
  const gecenGun = tarih ? gunFarki(tarih, bugun) : 0;

  if (gonderilen) {
    return (
      <div className="mx-auto max-w-lg pt-6 text-center">
        <CheckCircle2 className="mx-auto size-16 text-success" />
        <h1 className="mt-4 text-[28px] font-bold">{kuyrukta ? "Rapor telefona kaydedildi" : "Rapor gönderildi"}</h1>
        <p className="mt-2 text-muted-foreground">{santiyeBul(santiyeId)?.ad} · {tarih && tarihMetni(tarih)}</p>
        {kuyrukta && (
          <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            Şu an bağlantı yok. Rapor fotoğraflarıyla birlikte telefonda saklanıyor; sinyal gelince kendiliğinden gönderilecek. Uygulamayı kapatsanız da kaybolmaz.
          </p>
        )}

        {/* Şantiye-M: şef sahadan çıkmadan Bakanlık defterine de girsin */}
        <div className="mt-6 rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-4 text-left">
          <div className="flex items-start gap-3">
            <Landmark className="size-6 shrink-0 text-primary" />
            <div className="min-w-0">
              <div className="font-semibold text-accent-foreground">Şimdi Şantiye-M’e geçirin</div>
              <p className="text-sm text-accent-foreground/85">Metin hazır, fotoğraflar damgalı. Şantiye-M konumunuzu aldığı için şantiyeden çıkmadan girin.</p>
            </div>
          </div>
          <Button size="xl" className="mt-3 w-full" onClick={() => setAktarAcik(true)}>Şantiye-M’e geçir</Button>
        </div>

        <Card className="mt-4 text-left">
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div><div className="text-muted-foreground">İşçi</div><div className="text-lg font-semibold">{isci}</div></div>
            <div><div className="text-muted-foreground">Rapor dosyası</div><div className="text-lg font-semibold">{dosyalar.length}</div></div>
            <div><div className="text-muted-foreground">Hava</div><div className="text-lg font-semibold">{HAVA_ADLARI[hava]}{sicaklik ? `, ${sicaklik} °C` : ""}</div></div>
            <div><div className="text-muted-foreground">Fotoğraf</div><div className="text-lg font-semibold">{fotolar.length}</div></div>
          </CardContent>
        </Card>
        {stokIpucu && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-4 text-left text-sm">
            <Boxes className="size-6 shrink-0 text-primary" />
            <div>
              <div className="font-semibold text-accent-foreground">Otomatik stok takip</div>
              <p className="text-accent-foreground/85">Rapordaki imalat metrajdan bulundu. Kullanılan malzeme hesaplanıp stoktan düşme önerisi hazırlandı.</p>
              <AppLink to="stok" className="mt-1 inline-block font-semibold text-primary underline-offset-4 hover:underline">Öneriyi incele</AppLink>
            </div>
          </div>
        )}
        <p className="mt-4 text-sm text-muted-foreground">{kuyrukta ? "Bağlantı gelince patrona bildirim gidecek." : "Patrona bildirim gitti."} İyi akşamlar!</p>
        <div className="mt-6 grid gap-2">
          <Button size="xl" variant="outline" onClick={() => { setGonderilen(null); setFotolar([]); setDosyalar([]); setNot(""); setMahal(""); setEngel(""); setMalzeme(""); }}>Yeni rapor</Button>
          <Button asChild size="xl" variant="outline"><AppLink to="raporlar">Raporlarımı gör</AppLink></Button>
        </div>
        <SantiyeMAktarPenceresi rapor={gonderilen} fotolar={fotolar.map((f, i) => ({ blob: f.blob, ad: `santiye-${gonderilen.tarih}-${i + 1}.jpg` }))} acik={aktarAcik} onKapat={() => setAktarAcik(false)} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <EkranBasligi baslik="Günlük saha raporu" aciklama={rol === "sef" ? `${santiyeBul(santiyeId)?.ad} · yaklaşık 60 saniye` : "Patron olarak herhangi bir şantiye için rapor girebilirsiniz"} />

      {/* Şef için 3 ana iş */}
      {rol === "sef" && (
        <div className="mb-5 grid grid-cols-3 gap-2">
          <a href="#rapor-formu" className="flex flex-col items-center gap-1.5 rounded-xl bg-accent p-3 text-center text-sm font-semibold text-accent-foreground"><SquarePen className="size-6" />Rapor gir</a>
          <button type="button" onClick={() => dosyaRef.current?.click()} className="flex flex-col items-center gap-1.5 rounded-xl border bg-card p-3 text-center text-sm font-semibold"><Camera className="size-6 text-primary" />Fotoğraf yükle</button>
          <AppLink to="plan" className="flex flex-col items-center gap-1.5 rounded-xl border bg-card p-3 text-center text-sm font-semibold"><Plus className="size-6 text-primary" />Gelecek ay hedefi</AppLink>
        </div>
      )}

      {taslakGeldi && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
          <span>Yarım kalan rapor taslağınız geri getirildi.</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => { taslakSil(); setNot(""); setMahal(""); setEngel(""); setMalzeme(""); }}>Taslağı sil</Button>
        </div>
      )}

      <form id="rapor-formu" onSubmit={gonder} className="space-y-5">
        {/* Sesli giriş */}
        <Card className="border-primary/40 bg-accent">
          <CardContent className="flex items-center gap-4">
            <button
              type="button"
              onClick={sesliGiris}
              className={cn("grid size-16 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground shadow-sm transition-transform active:scale-95", ses === "dinliyor" && "animate-pulse ring-8 ring-primary/25")}
              aria-label="Sesli not al"
            >
              {ses === "yaziyor" ? <Loader2 className="size-7 animate-spin" /> : <Mic className="size-7" />}
            </button>
            <div>
              <div className="font-semibold text-accent-foreground">{ses === "dinliyor" ? "Dinliyorum… bitince tekrar basın" : ses === "yaziyor" ? "Yazıya çevriliyor… bitince tekrar basın" : "Konuşarak doldur"}</div>
              <p className="text-sm text-accent-foreground/80">{araMetin || "Mikrofona basıp gününüzü anlatın; imalat notu yazılır, \"45 işçi\" derseniz işçi sayısı da dolar."}</p>
              {sesHata && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{sesHata}</p>}
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="santiye">Şantiye</Label>
            <NativeSelect id="santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)} disabled={rol === "sef"}>
              {santiyeListesi().map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tarih">Tarih</Label>
            <Input id="tarih" type="date" value={tarih} max={bugun} onChange={(e) => setTarih(e.target.value)} aria-describedby="tarih-not" />
          </div>
        </div>
        {gecenGun > SANTIYE_M_GERI_GUN && (
          <p id="tarih-not" role="alert" className="-mt-2 rounded-lg bg-warning/15 p-3 text-sm text-warning">
            Şantiye-M {SANTIYE_M_GERI_GUN} günden eski kayıt kabul etmiyor. Bu rapor yalnızca ŞantiyeRadar arşivine girer.
          </p>
        )}

        <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2.5">
          <div>
            <Label htmlFor="isci" className="text-sm">Bugün çalışan işçi</Label>
            {puantajSayisi !== undefined && puantajSayisi !== isci && (
              <button type="button" className="mt-0.5 block text-xs font-semibold text-primary underline-offset-2 hover:underline" onClick={() => setIsci(puantajSayisi)}>Puantajdan al: {puantajSayisi}</button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="outline" size="icon" className="size-10" onClick={() => setIsci(Math.max(0, isci - 1))} aria-label="Azalt"><Minus /></Button>
            <Input id="isci" inputMode="numeric" value={isci} onChange={(e) => setIsci(Number(e.target.value.replace(/\D/g, "")) || 0)} className="h-10 w-16 px-1 text-center font-semibold tabular" />
            <Button type="button" variant="outline" size="icon" className="size-10" onClick={() => setIsci(isci + 1)} aria-label="Artır"><Plus /></Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="mahal">Çalışılan yer (mahal, kat, kot)</Label>
          <Input id="mahal" value={mahal} onChange={(e) => setMahal(e.target.value)} placeholder="Örn: B Blok 5. kat döşeme (+15,00)" />
        </div>

        <div className="space-y-2">
          <Label htmlFor="not">Yapılan iş ve ilerleme</Label>
          <Textarea id="not" value={not} onChange={(e) => setNot(e.target.value)} placeholder="Örn: 5. kat döşemeye 120 m³ beton döküldü, 3. kat duvarları bitti (140 m²)" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="engel">Engel / gecikme (varsa)</Label>
            <Input id="engel" value={engel} onChange={(e) => setEngel(e.target.value)} placeholder="Örn: Pompa 1 saat gecikti" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="malzeme">Gelen malzeme (varsa)</Label>
            <Input id="malzeme" value={malzeme} onChange={(e) => setMalzeme(e.target.value)} placeholder="Örn: 200 torba çimento" />
          </div>
        </div>
        <p className="-mt-2 flex items-start gap-1.5 text-xs text-muted-foreground"><Landmark className="mt-0.5 size-3.5 shrink-0 text-primary" />Bu alanlar Bakanlığın Şantiye-M defterinin istediği düzende; gönderince tek tuşla oraya aktarılacak metin hazırlanır.</p>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>Hava durumu ve sıcaklık</Label>
            <button type="button" onClick={() => { konumSozu.current = null; konumVeHava(); }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary disabled:opacity-60" disabled={konumDurumu === "aliniyor"}>
              {konumDurumu === "aliniyor" ? <Loader2 className="size-4 animate-spin" /> : <MapPin className="size-4" />}
              {konumDurumu === "aliniyor" ? "Konum alınıyor…" : havaOtomatik ? "Yeniden al" : "Konumdan doldur"}
            </button>
          </div>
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
          <div className="flex items-center gap-3">
            <div className="relative w-28">
              <Input id="sicaklik" inputMode="decimal" value={sicaklik} onChange={(e) => { setSicaklik(e.target.value.replace(/[^\d,.-]/g, "")); setHavaOtomatik(false); }} placeholder="12" className="pr-9 font-semibold tabular" aria-label="Sıcaklık (°C)" />
              <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted-foreground">°C</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {havaOtomatik ? "Konumdan otomatik geldi, düzeltebilirsiniz." : konumDurumu === "yok" ? "Konum alınamadı; elle seçin." : "Şantiye-M’de sıcaklık zorunlu."}
              {konum && <><br />Konum: {konumMetni(konum)}</>}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Hazır rapor dosyası (isteğe bağlı)</Label>
          <input ref={raporDosyaRef} type="file" accept="image/*,application/pdf" multiple hidden
            onChange={(e) => { const l = Array.from(e.target.files ?? []); setDosyalar((d) => [...d, ...l.map((f) => ({ id: crypto.randomUUID(), ad: f.name, pdf: f.type === "application/pdf" }))]); e.target.value = ""; }} />
          <button type="button" onClick={() => raporDosyaRef.current?.click()} className="flex h-20 w-full items-center justify-center gap-3 rounded-xl border-2 border-dashed border-turuncu-cizgi bg-turuncu-yuzey text-sm font-semibold text-accent-foreground hover:border-primary">
            <Paperclip className="size-5" />Kağıt raporun fotoğrafı veya PDF
          </button>
          {dosyalar.length > 0 && (
            <ul className="space-y-1.5">
              {dosyalar.map((d) => (
                <li key={d.id} className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
                  {d.pdf ? <FileText className="size-4 shrink-0 text-primary" /> : <ImagePlus className="size-4 shrink-0 text-primary" />}
                  <span className="min-w-0 flex-1 truncate">{d.ad}</span>
                  <button type="button" onClick={() => setDosyalar(dosyalar.filter((x) => x.id !== d.id))} className="grid size-8 place-items-center rounded-md hover:bg-muted" aria-label="Dosyayı kaldır"><Trash2 className="size-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />Yakında: AI bu dosyayı okuyup özet çıkaracak ve formu kendisi dolduracak.</p>
        </div>

        <div className="space-y-2">
          <Label>Şantiye fotoğrafları</Label>
          <input ref={dosyaRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => { fotoEkle(e.target.files); e.target.value = ""; }} />
          <button type="button" onClick={() => dosyaRef.current?.click()} className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed bg-card text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
            {isleniyor ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
            {isleniyor ? "Sıkıştırılıyor…" : "Fotoğraf çek veya seç"}
          </button>
          <p className="text-xs text-muted-foreground">Fotoğraflara tarih, saat, şantiye ve konum damgası basılır; telefonda küçültülür (en fazla 1600 px). Şantiye-M en az 1, en fazla {SANTIYE_M_EN_COK_FOTO} fotoğraf ister; ilk {SANTIYE_M_EN_COK_FOTO} fotoğraf aktarılır.</p>
          {fotolar.length > 0 && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {fotolar.map((f, i) => (
                <li key={f.id} className="relative overflow-hidden rounded-lg border bg-muted">
                  {i < SANTIYE_M_EN_COK_FOTO && <span className="absolute top-1 left-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">Şantiye-M</span>}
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
          {fotolar.length === 0 && <p className="mb-2 rounded-lg bg-card/95 px-3 py-1.5 text-center text-xs text-muted-foreground shadow-sm">Şantiye-M için en az 1 fotoğraf gerekir.</p>}
          <Button type="submit" size="xl" className="h-16 w-full text-lg shadow-lg">{baglanti.cevrimici ? "Raporu gönder" : "Telefona kaydet (çevrimdışı)"}</Button>
        </div>
      </form>
    </div>
  );
}
