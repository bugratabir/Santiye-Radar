"use client";
/**
 * Devam eden şantiyeyi ortasından sisteme alma sihirbazı.
 * Müşterilerin çoğu yarısı bitmiş bir işle gelir: sıfırdan kurulum yerine bugünkü durum girilir,
 * kalan iş ve alacak aylara yayılır, açık çekler ve taşeron borçları nakit akışına düşer.
 */
import * as React from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { cekEkle } from "@/lib/cek";
import { elleKalemEkle } from "@/lib/nakit";
import { kullaniciListesi, gunEkle } from "@/lib/ornek-veri";
import { ayAdi, ayAnahtari, sonrakiAy } from "@/lib/is-programi";
import { useBugun, useDurum, useNav } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { TutarGirdisi, kisaTL } from "./ortak-finans";

type Taseron = { id: string; firma: string; is: string; kalanBorc: number; odemeTarihi: string };
type Evrak = { id: string; yon: "verilen" | "alinan"; karsi: string; tutar: number; vade: string };
type Dagilim = "esit" | "s-egrisi" | "one-yigili";

const yeniId = () => "s" + Date.now().toString(36);
const ADIMLAR = ["Şantiye", "Bugüne kadar", "Taşeronlar", "Çekler", "Kalan iş", "Özet"];

/** Kalan tutarı ay sayısına dağıtır (kuruş toplamı korunur) */
function dagit(toplam: number, ay: number, tur: Dagilim) {
  if (ay <= 0) return [];
  const agirlik = Array.from({ length: ay }, (_, i) => {
    const x = (i + 0.5) / ay;
    return tur === "esit" ? 1 : tur === "s-egrisi" ? Math.sin(Math.PI * x) + 0.15 : 1 - x * 0.7;
  });
  const t = agirlik.reduce((a, b) => a + b, 0);
  const l = agirlik.map((w) => Math.floor((toplam * w) / t));
  l[l.length - 1] += toplam - l.reduce((a, b) => a + b, 0);
  return l;
}

export function DevamEdenEkrani() {
  const { santiyeEkle, santiyeler } = useDurum();
  const { git } = useNav();
  const bugun = useBugun();
  const [adim, setAdim] = React.useState(0);
  // 1. Şantiye
  const [ad, setAd] = React.useState("");
  const [konum, setKonum] = React.useState("");
  const [tip, setTip] = React.useState("");
  const [isveren, setIsveren] = React.useState("");
  const [bedelTuru, setBedelTuru] = React.useState<"sozlesme" | "kesif">("sozlesme");
  const [bedel, setBedel] = React.useState(0);
  const [baslangic, setBaslangic] = React.useState("");
  const [bitis, setBitis] = React.useState("");
  const [ilerleme, setIlerleme] = React.useState(40);
  const [sefId, setSefId] = React.useState("");
  // 2. Bugüne kadar
  const [harcanan, setHarcanan] = React.useState(0);
  const [tahsilEdilen, setTahsilEdilen] = React.useState(0);
  const [hakedisSayisi, setHakedisSayisi] = React.useState(0);
  const [bekleyenHakedis, setBekleyenHakedis] = React.useState(0);
  const [bekleyenTarih, setBekleyenTarih] = React.useState("");
  // 3-4
  const [taseronlar, setTaseronlar] = React.useState<Taseron[]>([]);
  const [evraklar, setEvraklar] = React.useState<Evrak[]>([]);
  // 5. Kalan iş
  const [kalanIsElle, setKalanIsElle] = React.useState<number | null>(null);
  const [dagilim, setDagilim] = React.useState<Dagilim>("s-egrisi");
  const [tahsilVadesi, setTahsilVadesi] = React.useState(45);

  const buAy = ayAnahtari(bugun);
  const bitisAyi = bitis ? ayAnahtari(bitis) : sonrakiAy(buAy, 12);
  const aySayisi = Math.max(1, (Number(bitisAyi.slice(0, 4)) - Number(buAy.slice(0, 4))) * 12 + Number(bitisAyi.slice(5, 7)) - Number(buAy.slice(5, 7)) + 1);
  const otomatikKalan = Math.max(0, Math.round(bedel * (1 - ilerleme / 100) * 0.85)); // sözleşmenin kalan kısmının ~%85’i maliyet varsayımı
  const kalanIs = kalanIsElle ?? otomatikKalan;
  const aylikIs = dagit(kalanIs, aySayisi, dagilim);
  const kalanAlacak = Math.max(0, bedel - tahsilEdilen - bekleyenHakedis);
  const aylikAlacak = dagit(kalanAlacak, aySayisi, dagilim);
  const aylar = Array.from({ length: aySayisi }, (_, i) => sonrakiAy(buAy, i));

  const kaydet = () => {
    const id = yeniId();
    santiyeEkle({
      id, ad: ad || "Yeni şantiye", konum, tip: tip || "Devam eden proje", ilerleme, bedelTuru, sozlesmeBedeli: Math.round(bedel / 100), paraBirimi: "TRY",
      harcamaKaynagi: "elle", harcanan: Math.round(harcanan / 100), sefId, durum: "yolunda", bugunIsci: 0, sonRapor: "—", baslangic: baslangic || bugun, bitis: bitis || gunEkle(bugun, 365),
    });
    const ek = (k: Parameters<typeof elleKalemEkle>[0]) => elleKalemEkle(k);
    let n = 0;
    const kid = () => `sh-${id}-${n++}`;
    if (bekleyenHakedis) ek({ id: kid(), santiyeId: id, ad: `${isveren || "İşveren"}: kesilmiş, tahsil edilmemiş hakediş`, yon: "giris", grup: "isveren", kaynak: "elle", durum: "kesin", tarih: bekleyenTarih || gunEkle(bugun, 30), tutarKurus: bekleyenHakedis, ilkTutarKurus: bekleyenHakedis });
    taseronlar.filter((t) => t.firma && t.kalanBorc).forEach((t) => ek({ id: kid(), santiyeId: id, ad: `${t.firma}${t.is ? ` (${t.is})` : ""}: devreden borç`, yon: "cikis", grup: "taseron", kaynak: "elle", durum: "kesin", tarih: t.odemeTarihi || gunEkle(bugun, 30), tutarKurus: t.kalanBorc, ilkTutarKurus: t.kalanBorc }));
    evraklar.filter((e) => e.karsi && e.tutar).forEach((e, i) => cekEkle({ id: `${id}-c${i}`, tur: "cek", yon: e.yon, no: "", karsiTaraf: e.karsi, tutarKurus: e.tutar, duzenleme: bugun, vade: e.vade || bugun, santiyeId: id, durum: e.yon === "verilen" ? "bekliyor" : "portfoyde" }));
    aylar.forEach((ay, i) => {
      if (aylikIs[i]) ek({ id: kid(), santiyeId: id, ad: `Kalan iş tahmini · ${ayAdi(ay)}`, yon: "cikis", grup: "diger", kaynak: "elle", durum: "tahmin", tarih: `${ay}-20`, tutarKurus: aylikIs[i], ilkTutarKurus: aylikIs[i], not: "Sihirbazdan; iş programı yükleyince bunları silebilirsiniz" });
      if (aylikAlacak[i]) ek({ id: kid(), santiyeId: id, ad: `İşveren hakedişi tahmini · ${ayAdi(ay)}`, yon: "giris", grup: "isveren", kaynak: "elle", durum: "tahmin", tarih: gunEkle(`${ay}-28`, tahsilVadesi), tutarKurus: aylikAlacak[i], ilkTutarKurus: aylikAlacak[i] });
    });
    git("nakit");
  };

  const ileri = adim < ADIMLAR.length - 1;
  return (
    <>
      <EkranBasligi baslik="Devam eden şantiyeyi ekle" aciklama="Yarısı bitmiş işi ortasından alın: bugünkü durumu girin, gelecek ayların nakit tablosu hemen çıksın. Yaklaşık 10 dakika." />
      <div className="mb-4">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {ADIMLAR.map((a, i) => (
            <button key={a} onClick={() => setAdim(i)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", i === adim ? "bg-accent text-accent-foreground ring-1 ring-turuncu-cizgi" : i < adim ? "bg-success-surface text-success" : "bg-secondary text-muted-foreground")}>{i + 1}. {a}</button>
          ))}
        </div>
        <Progress value={((adim + 1) / ADIMLAR.length) * 100} />
      </div>

      <Card className="max-w-3xl">
        {adim === 0 && (
          <>
            <CardHeader><CardTitle>Şantiye bilgileri</CardTitle><CardDescription>Sözleşmedeki bilgiler; bilmediğinizi boş bırakın.</CardDescription></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <Alan id="de-ad" etiket="Şantiye adı"><Input id="de-ad" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Ör. Maltepe Konut A Blok" /></Alan>
              <Alan id="de-k" etiket="Konum"><Input id="de-k" value={konum} onChange={(e) => setKonum(e.target.value)} placeholder="İl, ilçe" /></Alan>
              <Alan id="de-t" etiket="Yapı tipi"><Input id="de-t" value={tip} onChange={(e) => setTip(e.target.value)} placeholder="Ör. Konut · 8 kat · 32 daire" /></Alan>
              <Alan id="de-i" etiket="İşveren / arsa sahibi"><Input id="de-i" value={isveren} onChange={(e) => setIsveren(e.target.value)} /></Alan>
              <Alan id="de-bt" etiket="Bedel türü">
                <NativeSelect id="de-bt" value={bedelTuru} onChange={(e) => setBedelTuru(e.target.value as "sozlesme" | "kesif")}><option value="sozlesme">Sözleşme bedeli</option><option value="kesif">Keşif tutarı (kendi işimiz / kat karşılığı)</option></NativeSelect>
              </Alan>
              <Alan id="de-b" etiket={bedelTuru === "sozlesme" ? "Sözleşme bedeli (KDV hariç)" : "Keşif tutarı"}><TutarGirdisi id="de-b" kurus={bedel} onChange={setBedel} /></Alan>
              <Alan id="de-bs" etiket="Başlangıç"><Input id="de-bs" type="date" value={baslangic} onChange={(e) => setBaslangic(e.target.value)} /></Alan>
              <Alan id="de-bi" etiket="Planlanan bitiş"><Input id="de-bi" type="date" value={bitis} onChange={(e) => setBitis(e.target.value)} /></Alan>
              <Alan id="de-il" etiket={`Fiziki ilerleme: %${ilerleme}`}><input id="de-il" type="range" min={0} max={100} step={5} value={ilerleme} onChange={(e) => setIlerleme(Number(e.target.value))} className="h-12 w-full accent-[var(--primary)]" /></Alan>
              <Alan id="de-s" etiket="Şantiye şefi">
                <NativeSelect id="de-s" value={sefId} onChange={(e) => setSefId(e.target.value)}><option value="">Sonra atanacak</option>{kullaniciListesi().filter((k) => k.rol === "sef").map((k) => <option key={k.id} value={k.id}>{k.ad}</option>)}</NativeSelect>
              </Alan>
            </CardContent>
          </>
        )}
        {adim === 1 && (
          <>
            <CardHeader><CardTitle>Bugüne kadar</CardTitle><CardDescription>Muhasebeden ya da son hakediş dosyasından yaklaşık rakamlar yeterli.</CardDescription></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <Alan id="de-h" etiket="Bugüne kadar harcanan"><TutarGirdisi id="de-h" kurus={harcanan} onChange={setHarcanan} /></Alan>
              <Alan id="de-te" etiket="İşverenden tahsil edilen"><TutarGirdisi id="de-te" kurus={tahsilEdilen} onChange={setTahsilEdilen} /></Alan>
              <Alan id="de-hs" etiket="Kesilen hakediş sayısı"><Input id="de-hs" inputMode="numeric" value={hakedisSayisi || ""} onChange={(e) => setHakedisSayisi(Number(e.target.value.replace(/\D/g, "")) || 0)} /></Alan>
              <div />
              <Alan id="de-bh" etiket="Kesilmiş ama tahsil edilmemiş hakediş"><TutarGirdisi id="de-bh" kurus={bekleyenHakedis} onChange={setBekleyenHakedis} /></Alan>
              <Alan id="de-bht" etiket="Ne zaman tahsil edilir?"><Input id="de-bht" type="date" value={bekleyenTarih} onChange={(e) => setBekleyenTarih(e.target.value)} /></Alan>
              {bedel > 0 && harcanan > 0 && (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  Bedelin %{Math.round((harcanan / bedel) * 100)}’i harcanmış, iş %{ilerleme} ilerlemiş.
                  {harcanan / bedel > ilerleme / 100 + 0.05 && <b className="text-destructive"> Harcama ilerlemenin önünde: kâr marjı eriyor olabilir.</b>}
                </p>
              )}
            </CardContent>
          </>
        )}
        {adim === 2 && (
          <>
            <CardHeader><CardTitle>Taşeronlara borçlar</CardTitle><CardDescription>Bu şantiyede çalışan taşeronlara şu an ödenmemiş bakiye.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {taseronlar.map((t) => (
                <div key={t.id} className="grid grid-cols-2 gap-2 rounded-xl border p-2 sm:grid-cols-[1.2fr_1fr_1fr_150px_auto]">
                  <Input aria-label="Firma" placeholder="Firma" value={t.firma} onChange={(e) => setTaseronlar((l) => l.map((x) => (x.id === t.id ? { ...x, firma: e.target.value } : x)))} />
                  <Input aria-label="İş" placeholder="İş (kaba, elektrik…)" value={t.is} onChange={(e) => setTaseronlar((l) => l.map((x) => (x.id === t.id ? { ...x, is: e.target.value } : x)))} />
                  <TutarGirdisi aria-label="Kalan borç" placeholder="Kalan borç" kurus={t.kalanBorc} onChange={(k) => setTaseronlar((l) => l.map((x) => (x.id === t.id ? { ...x, kalanBorc: k } : x)))} />
                  <Input aria-label="Ödeme tarihi" type="date" value={t.odemeTarihi} onChange={(e) => setTaseronlar((l) => l.map((x) => (x.id === t.id ? { ...x, odemeTarihi: e.target.value } : x)))} />
                  <Button size="icon" variant="ghost" aria-label="Sil" onClick={() => setTaseronlar((l) => l.filter((x) => x.id !== t.id))}><Trash2 /></Button>
                </div>
              ))}
              <Button variant="outline" onClick={() => setTaseronlar((l) => [...l, { id: String(Date.now()), firma: "", is: "", kalanBorc: 0, odemeTarihi: "" }])}><Plus />Taşeron ekle</Button>
              <p className="text-xs text-muted-foreground">Taşeron sözleşmelerini ve geçmiş hakedişlerini sonra Hakediş ekranında “devir” ile ayrıntılı girebilirsiniz.</p>
            </CardContent>
          </>
        )}
        {adim === 3 && (
          <>
            <CardHeader><CardTitle>Vadesi gelmemiş çek ve senetler</CardTitle><CardDescription>Bu şantiye için verdiğiniz ve aldığınız, henüz vadesi gelmemiş evraklar.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {evraklar.map((e) => (
                <div key={e.id} className="grid grid-cols-2 gap-2 rounded-xl border p-2 sm:grid-cols-[130px_1.3fr_1fr_150px_auto]">
                  <NativeSelect aria-label="Yön" value={e.yon} onChange={(x) => setEvraklar((l) => l.map((y) => (y.id === e.id ? { ...y, yon: x.target.value as Evrak["yon"] } : y)))}><option value="verilen">Verdik</option><option value="alinan">Aldık</option></NativeSelect>
                  <Input aria-label="Karşı taraf" placeholder={e.yon === "verilen" ? "Kime" : "Kimden"} value={e.karsi} onChange={(x) => setEvraklar((l) => l.map((y) => (y.id === e.id ? { ...y, karsi: x.target.value } : y)))} />
                  <TutarGirdisi aria-label="Tutar" kurus={e.tutar} onChange={(k) => setEvraklar((l) => l.map((y) => (y.id === e.id ? { ...y, tutar: k } : y)))} />
                  <Input aria-label="Vade" type="date" value={e.vade} onChange={(x) => setEvraklar((l) => l.map((y) => (y.id === e.id ? { ...y, vade: x.target.value } : y)))} />
                  <Button size="icon" variant="ghost" aria-label="Sil" onClick={() => setEvraklar((l) => l.filter((y) => y.id !== e.id))}><Trash2 /></Button>
                </div>
              ))}
              <Button variant="outline" onClick={() => setEvraklar((l) => [...l, { id: String(Date.now()), yon: "verilen", karsi: "", tutar: 0, vade: "" }])}><Plus />Çek / senet ekle</Button>
            </CardContent>
          </>
        )}
        {adim === 4 && (
          <>
            <CardHeader><CardTitle>Kalan iş ve alacak</CardTitle><CardDescription>İş programınız varsa sonra yükleyin; o zamana kadar kalan iş bitişe kadar aylara yayılır.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Alan id="de-ki" etiket="Kalan işin tahmini maliyeti"><TutarGirdisi id="de-ki" kurus={kalanIs} onChange={setKalanIsElle} /></Alan>
                <Alan id="de-dg" etiket="Aylara dağılım">
                  <NativeSelect id="de-dg" value={dagilim} onChange={(e) => setDagilim(e.target.value as Dagilim)}><option value="s-egrisi">Ortada yoğun (S eğrisi)</option><option value="esit">Eşit</option><option value="one-yigili">Başta yoğun</option></NativeSelect>
                </Alan>
                <Alan id="de-tv" etiket="İşveren ödeme süresi (gün)"><Input id="de-tv" inputMode="numeric" value={tahsilVadesi} onChange={(e) => setTahsilVadesi(Number(e.target.value.replace(/\D/g, "")) || 0)} /></Alan>
              </div>
              {kalanIsElle === null && <p className="text-xs text-muted-foreground">Otomatik: bedelin kalan %{100 - ilerleme}’sinin %85’i (kalan kısım kâr payı). Kendi rakamınızı yazabilirsiniz.</p>}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1.5">Ay</th><th className="py-1.5 text-right">Kalan iş (çıkış)</th><th className="py-1.5 text-right">Hakediş (giriş, {tahsilVadesi} gün sonra)</th></tr></thead>
                  <tbody className="divide-y">{aylar.map((a, i) => <tr key={a}><td className="py-1.5">{ayAdi(a)}</td><td className="py-1.5 text-right tabular">{kisaTL(aylikIs[i])}</td><td className="py-1.5 text-right tabular text-success">{kisaTL(aylikAlacak[i])}</td></tr>)}</tbody>
                </table>
              </div>
            </CardContent>
          </>
        )}
        {adim === 5 && (
          <>
            <CardHeader><CardTitle>Özet</CardTitle><CardDescription>Kaydedince şantiye açılır ve nakit akışı ekranına geçersiniz. Her rakamı sonra değiştirebilirsiniz.</CardDescription></CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <Satir a="Şantiye" b={ad || "—"} />
                <Satir a={bedelTuru === "sozlesme" ? "Sözleşme bedeli" : "Keşif tutarı"} b={kisaTL(bedel)} />
                <Satir a="İlerleme" b={`%${ilerleme}`} />
                <Satir a="Harcanan" b={kisaTL(harcanan)} />
                <Satir a="Tahsil edilen" b={kisaTL(tahsilEdilen)} />
                <Satir a="Bekleyen hakediş" b={kisaTL(bekleyenHakedis)} />
                <Satir a="Taşeron borçları" b={`${taseronlar.length} firma · ${kisaTL(taseronlar.reduce((x, t) => x + t.kalanBorc, 0))}`} />
                <Satir a="Çek ve senet" b={`${evraklar.length} evrak`} />
                <Satir a="Kalan iş" b={`${kisaTL(kalanIs)} · ${aySayisi} aya`} />
                <Satir a="Kalan alacak" b={kisaTL(kalanAlacak)} />
              </dl>
            </CardContent>
          </>
        )}
        <CardContent className="flex justify-between gap-2 border-t pt-4">
          <Button variant="outline" size="lg" onClick={() => setAdim((a) => Math.max(0, a - 1))} disabled={adim === 0}><ArrowLeft />Geri</Button>
          {ileri
            ? <Button size="lg" onClick={() => setAdim((a) => a + 1)} disabled={adim === 0 && !ad}>İleri<ArrowRight /></Button>
            : <Button size="lg" onClick={kaydet} disabled={!ad}><CheckCircle2 />Şantiyeyi kaydet</Button>}
        </CardContent>
      </Card>
      <p className="mt-3 text-xs text-muted-foreground">Şu an {santiyeler.length} şantiye kayıtlı. Sıfırdan başlayan iş için Şantiyeler ekranındaki “Şantiye ekle”yi kullanın.</p>
    </>
  );
}

function Alan({ id, etiket, children }: { id: string; etiket: string; children: React.ReactNode }) {
  return <div className="space-y-2"><Label htmlFor={id}>{etiket}</Label>{children}</div>;
}
function Satir({ a, b }: { a: string; b: string }) {
  return <div className="flex justify-between gap-3 border-b py-1.5"><dt className="text-muted-foreground">{a}</dt><dd className="font-semibold tabular">{b}</dd></div>;
}
