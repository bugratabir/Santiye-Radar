"use client";
import * as React from "react";
import { FileSpreadsheet, FileText, FileUp, Loader2, Plus, Sparkles, Trash2, Wand2, HardHat, Package, CalendarRange } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { IscilikEklePenceresi, KalemEklePenceresi } from "@/components/screens/plan-ekle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtKurusTam, fmtMilyon, fmtTL, planHesapla, KDV_ORANI, type PlanOzeti, type PlanSatiri } from "@/lib/hesap";
import { metniAyristir } from "@/lib/metin-ayristir";
import { DEMO_SEF_ID, GELECEK_AY, PLANLAR, SANTIYELER, SIRKET, kullaniciBul, santiyeBul } from "@/lib/ornek-veri";

const AKTIF_SEKME = "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground";

const yeniId = () => "x" + Math.random().toString(36).slice(2, 8);

const EXCEL_ORNEK: PlanSatiri[] = [
  { id: "e1", tip: "metraj", kalemId: "beton-c30", miktar: 240 },
  { id: "e2", tip: "metraj", kalemId: "demir", miktar: 28 },
  { id: "e3", tip: "metraj", kalemId: "kalip-isc", miktar: 950 },
  { id: "e4", tip: "metraj", kalemId: "duvar-isc", miktar: 600 },
  { id: "e5", tip: "metraj", kalemId: "tugla", miktar: 19800 },
  { id: "e6", tip: "iscilik", isci: 45, gun: 22, yevmiyeKalemId: "yevmiye" },
];

const XML_ORNEK = [
  { ad: "6. Kat Kalıp ve Donatı", bas: "04.01.2027", bit: "15.01.2027", sure: 10 },
  { ad: "6. Kat Döşeme Betonu (210 m³)", bas: "16.01.2027", bit: "16.01.2027", sure: 1 },
  { ad: "3–4. Kat Duvar Örümü (450 m²)", bas: "05.01.2027", bit: "26.01.2027", sure: 18 },
  { ad: "7. Kat Kalıp ve Donatı", bas: "18.01.2027", bit: "29.01.2027", sure: 10 },
  { ad: "7. Kat Döşeme Betonu (210 m³)", bas: "30.01.2027", bit: "30.01.2027", sure: 1 },
];

export function PlanEkrani() {
  const { rol, fiyatlar } = useDurum();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const [santiyeId, setSantiyeId] = React.useState(rol === "sef" ? sefSantiye : "s1");
  const [satirlar, setSatirlar] = React.useState<PlanSatiri[]>(PLANLAR[santiyeId] ?? []);
  const [kdv, setKdv] = React.useState(false);
  const [ai, setAi] = React.useState<"bos" | "yukleniyor" | "hazir">("bos");
  const [pdfAcik, setPdfAcik] = React.useState(false);
  const [sekme, setSekme] = React.useState("manuel");
  const [kalemAcik, setKalemAcik] = React.useState(false);
  const [iscilikAcik, setIscilikAcik] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0); // her açılışta pencere sıfırdan başlasın

  React.useEffect(() => { if (rol === "sef") setSantiyeId(sefSantiye); }, [rol, sefSantiye]);
  React.useEffect(() => { setSatirlar(PLANLAR[santiyeId] ?? []); setAi("bos"); }, [santiyeId]);

  const ozet = React.useMemo(() => planHesapla(satirlar, fiyatlar, kdv), [satirlar, fiyatlar, kdv]);
  const malzemeler = fiyatlar.filter((f) => f.birim !== "gün");
  const yevmiyeler = fiyatlar.filter((f) => f.birim === "gün");

  const guncelle = (id: string, deg: Partial<PlanSatiri>) =>
    setSatirlar((l) => l.map((s) => (s.id === id ? ({ ...s, ...deg } as PlanSatiri) : s)));
  const ekle = (yeni: PlanSatiri[]) => { setSatirlar((l) => [...l, ...yeni]); setSekme("manuel"); setAi("bos"); };

  const aiCalistir = () => { setAi("yukleniyor"); window.setTimeout(() => setAi("hazir"), 1500); };

  return (
    <>
      <EkranBasligi
        baslik={`${GELECEK_AY} iş planı ve maliyet tahmini`}
        aciklama="İşleri girin, tutarı birim fiyat kartınızla anında hesaplayalım."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <Card className="border-yuzey-border bg-yuzey">
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="psantiye">Şantiye</Label>
                <NativeSelect id="psantiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)} disabled={rol === "sef"}>
                  {SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="pay">Dönem</Label>
                <NativeSelect id="pay" defaultValue={GELECEK_AY}>
                  <option>{GELECEK_AY}</option>
                  <option>Şubat 2027</option>
                  <option>Mart 2027</option>
                </NativeSelect>
              </div>
            </CardContent>
          </Card>

          <Tabs value={sekme} onValueChange={setSekme}>
            <TabsList className="border border-yuzey-border bg-yuzey">
              <TabsTrigger value="manuel" className={AKTIF_SEKME}><Package />Manuel</TabsTrigger>
              <TabsTrigger value="metin" className={AKTIF_SEKME}><Wand2 />Metinle</TabsTrigger>
              <TabsTrigger value="excel" className={AKTIF_SEKME}><FileSpreadsheet />Excel</TabsTrigger>
              <TabsTrigger value="xml" className={AKTIF_SEKME}><CalendarRange />MS Project / P6</TabsTrigger>
            </TabsList>

            <TabsContent value="manuel">
              <Card className="border-yuzey-border bg-yuzey">
                <CardHeader>
                  <CardTitle>Planlanan işler</CardTitle>
                  <CardDescription>Metrajlı kalemler ve yevmiyeli işçilik</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {satirlar.length === 0 && <p className="rounded-xl border-2 border-dashed border-yuzey-border p-4 text-sm text-muted-foreground">Henüz iş eklenmedi. Aşağıdan kalem ekleyin veya Excel / metin ile aktarın.</p>}
                  {satirlar.map((s, i) => {
                    const sonuc = ozet.satirlar[i];
                    return (
                      <div key={s.id} className={s.tip === "metraj" ? "rounded-xl border border-yuzey-border border-l-4 border-l-primary bg-background/70 p-3" : "rounded-xl border border-yuzey-border border-l-4 border-l-celik bg-background/70 p-3"}>
                        {s.tip === "metraj" ? (
                          <div className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto] items-end gap-2">
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">Kalem</Label>
                              <NativeSelect value={s.kalemId} onChange={(e) => guncelle(s.id, { kalemId: e.target.value })}>
                                {malzemeler.map((f) => <option key={f.id} value={f.id}>{f.ad}</option>)}
                              </NativeSelect>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">Miktar ({fiyatlar.find((f) => f.id === s.kalemId)?.birim})</Label>
                              <Input inputMode="decimal" value={s.miktar} onChange={(e) => guncelle(s.id, { miktar: Number(e.target.value.replace(",", ".")) || 0 })} className="text-right tabular" />
                            </div>
                            <Button variant="ghost" size="icon" onClick={() => setSatirlar(satirlar.filter((x) => x.id !== s.id))} aria-label="Sil"><Trash2 /></Button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_auto]">
                            <div className="col-span-2 space-y-1 sm:col-span-1">
                              <Label className="text-xs text-muted-foreground">Yevmiyeli işçilik</Label>
                              <NativeSelect value={s.yevmiyeKalemId} onChange={(e) => guncelle(s.id, { yevmiyeKalemId: e.target.value })}>
                                {yevmiyeler.map((f) => <option key={f.id} value={f.id}>{f.ad}</option>)}
                              </NativeSelect>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">İşçi</Label>
                              <Input inputMode="numeric" value={s.isci} onChange={(e) => guncelle(s.id, { isci: Number(e.target.value.replace(/\D/g, "")) || 0 })} className="text-right tabular" />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">Gün</Label>
                              <Input inputMode="numeric" value={s.gun} onChange={(e) => guncelle(s.id, { gun: Number(e.target.value.replace(/\D/g, "")) || 0 })} className="text-right tabular" />
                            </div>
                            <Button variant="ghost" size="icon" className="col-span-2 justify-self-end sm:col-span-1" onClick={() => setSatirlar(satirlar.filter((x) => x.id !== s.id))} aria-label="Sil"><Trash2 /></Button>
                          </div>
                        )}
                        <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm">
                          <span className="text-muted-foreground">{sonuc.miktarMetni} × {fmtTL(sonuc.birimFiyat)}{sonuc.fireOrani > 0 && ` + %${sonuc.fireOrani} fire`}</span>
                          <span className="font-semibold text-accent-foreground tabular">{fmtKurus(sonuc.toplamKurus)}</span>
                        </div>
                      </div>
                    );
                  })}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button size="xl" onClick={() => { setPencereNo((n) => n + 1); setKalemAcik(true); }}><Plus className="size-5" />Malzeme / metraj ekle</Button>
                    <Button variant="koyu" size="xl" onClick={() => { setPencereNo((n) => n + 1); setIscilikAcik(true); }}><HardHat className="size-5" />İşçilik ekle</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="metin"><MetinSekmesi onEkle={ekle} /></TabsContent>
            <TabsContent value="excel"><DosyaSekmesi tur="excel" onEkle={ekle} /></TabsContent>
            <TabsContent value="xml"><DosyaSekmesi tur="xml" onEkle={ekle} /></TabsContent>
          </Tabs>
        </div>

        {/* Sonuç */}
        <div className="space-y-4 lg:sticky lg:top-6">
          <Card className="border-2 border-primary bg-yuzey">
            <CardHeader>
              <CardDescription>{santiyeBul(santiyeId)?.ad} · {GELECEK_AY}</CardDescription>
              <CardTitle className="font-display text-[clamp(32px,5vw,44px)] leading-none font-bold text-primary tabular">{fmtMilyon(ozet.genelToplamKurus / 100)}</CardTitle>
              <div className="text-sm text-muted-foreground tabular">{fmtKurusTam(ozet.genelToplamKurus)} {kdv ? "(KDV dahil)" : "(KDV hariç)"}</div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Toplam etiket="Malzeme ve taşeron" deger={ozet.malzemeKurus + ozet.iscilikKurus - yevmiyeliToplam(ozet)} />
              <Toplam etiket="Yevmiyeli işçilik" deger={yevmiyeliToplam(ozet)} />
              <Toplam etiket="Bunun fire payı" deger={ozet.fireKurus} soluk />
              {kdv && <Toplam etiket={`KDV (%${KDV_ORANI})`} deger={ozet.kdvKurus} />}
              <label className="flex items-center justify-between border-t border-yuzey-border pt-3">
                <span className="font-medium">KDV dahil göster</span>
                <Switch checked={kdv} onCheckedChange={setKdv} />
              </label>
              <p className="pt-1 text-xs text-muted-foreground">Tutarlar yapay zeka ile değil, birim fiyat kartınızla kuruşu kuruşuna hesaplanır.</p>
            </CardContent>
          </Card>

          <Card className="border-yuzey-border bg-celik-soft">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-primary" />AI yönetici özeti</CardTitle>
              <CardDescription>Fire, eksik kalem ve nakit riskleri</CardDescription>
            </CardHeader>
            <CardContent>
              {ai === "bos" && <Button size="lg" className="w-full" onClick={aiCalistir} disabled={!satirlar.length}><Sparkles />AI ile yorumla</Button>}
              {ai === "yukleniyor" && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-5 animate-spin" />Plan inceleniyor…</div>}
              {ai === "hazir" && <AiOzet ozet={ozet} santiyeId={santiyeId} satirlar={satirlar} />}
            </CardContent>
          </Card>

          <Button size="xl" variant="koyu" className="w-full" onClick={() => setPdfAcik(true)}><FileText />PDF raporu oluştur</Button>
        </div>
      </div>

      <KalemEklePenceresi key={`k${pencereNo}`} acik={kalemAcik} onKapat={() => setKalemAcik(false)} onEkle={(x) => ekle([x])} />
      <IscilikEklePenceresi key={`i${pencereNo}`} acik={iscilikAcik} onKapat={() => setIscilikAcik(false)} onEkle={(x) => ekle([x])} />

      <Dialog open={pdfAcik} onOpenChange={setPdfAcik}>
        <DialogContent>
          <DialogTitle>PDF önizleme</DialogTitle>
          <DialogDescription>Aşama 3’te tek tuşla PDF dosyası olarak inecek.</DialogDescription>
          <PdfOnizleme ozet={ozet} santiyeId={santiyeId} kdv={kdv} aiHazir={ai === "hazir"} satirlar={satirlar} />
          <Button size="lg" className="mt-4 w-full" onClick={() => { try { window.print(); } catch { /* önizlemede kapalı */ } }}><FileText />Yazdır / PDF kaydet</Button>
        </DialogContent>
      </Dialog>
    </>
  );
}

function yevmiyeliToplam(o: PlanOzeti) {
  return o.satirlar.filter((s) => s.miktarMetni.includes("işçi ×")).reduce((a, s) => a + s.toplamKurus, 0);
}

function Toplam({ etiket, deger, soluk }: { etiket: string; deger: number; soluk?: boolean }) {
  return (
    <div className={soluk ? "flex justify-between pl-3 text-muted-foreground" : "flex justify-between"}>
      <span>{etiket}</span>
      <span className="font-semibold tabular whitespace-nowrap">{fmtKurus(deger)}</span>
    </div>
  );
}

function AiOzet({ ozet, santiyeId, satirlar }: { ozet: PlanOzeti; santiyeId: string; satirlar: PlanSatiri[] }) {
  const s = santiyeBul(santiyeId);
  const enBuyuk = [...ozet.satirlar].sort((a, b) => b.toplamKurus - a.toplamKurus)[0];
  const betonVar = satirlar.some((x) => x.tip === "metraj" && x.kalemId.startsWith("beton"));
  const demirVar = satirlar.some((x) => x.tip === "metraj" && x.kalemId === "demir");
  const duvarVar = satirlar.some((x) => x.tip === "metraj" && x.kalemId === "duvar-isc");
  const tuglaVar = satirlar.some((x) => x.tip === "metraj" && x.kalemId === "tugla");
  const maddeler = [
    `${s?.ad} için Ocak nakit ihtiyacı ${fmtMilyon(ozet.genelToplamKurus / 100)}. En büyük kalem: ${enBuyuk?.aciklama} (${fmtMilyon((enBuyuk?.toplamKurus ?? 0) / 100)}).`,
    betonVar && !demirVar ? "Beton dökümü var ama demir kalemi yok. Döşeme betonu için donatı unutulmuş olabilir." : null,
    duvarVar && !tuglaVar ? "Duvar işçiliği var ama tuğla malzemesi yok. 1 m² duvar için ~33 tuğla gerekir." : null,
    betonVar ? "Kış ayı: Ocak'ta antifriz katkı ve beton koruma örtüsü için %2–3 ek maliyet öngörün." : null,
    demirVar ? "Demir fiyatınız 41 gün önce güncellendi. Güncel fiyat %4 yüksekse tahmin yaklaşık ₺90 B artar." : null,
    "Ödemeleri ayın 10'u ve 25'i olarak ikiye bölerseniz nakit yükü dengelenir.",
  ].filter(Boolean) as string[];
  return (
    <div className="space-y-2">
      <ul className="list-disc space-y-1.5 pl-5 text-sm">{maddeler.map((m) => <li key={m}>{m}</li>)}</ul>
      <p className="text-xs text-muted-foreground">Prototip: örnek yorumdur, Aşama 3’te AI servisine bağlanacak.</p>
    </div>
  );
}

function MetinSekmesi({ onEkle }: { onEkle: (s: PlanSatiri[]) => void }) {
  const { fiyatlar } = useDurum();
  const [metin, setMetin] = React.useState("Gelecek ay 2 kat duvar örümü (450 m²), 600 m³ beton dökümü bekleniyor, 72 ton demir gelecek, 100 işçi 22 gün çalışacak.");
  const [sonuc, setSonuc] = React.useState<PlanSatiri[] | null>(null);
  return (
    <Card className="border-yuzey-border bg-yuzey">
      <CardHeader>
        <CardTitle>Metinle anlatın</CardTitle>
        <CardDescription>Ne yapılacağını yazın, kalemlere biz ayıralım.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea value={metin} onChange={(e) => setMetin(e.target.value)} className="min-h-32" />
        <Button size="lg" className="w-full" onClick={() => setSonuc(metniAyristir(metin))}><Wand2 />Kalemlere ayır</Button>
        {sonuc && (
          sonuc.length ? (
            <div className="space-y-2">
              <ul className="divide-y divide-yuzey-border rounded-lg border border-yuzey-border bg-background/70 text-sm">
                {planHesapla(sonuc, fiyatlar).satirlar.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2 px-3 py-2"><span>{s.aciklama}</span><span className="text-muted-foreground tabular">{s.miktarMetni}</span></li>
                ))}
              </ul>
              <Button variant="outline" size="lg" className="w-full" onClick={() => onEkle(sonuc)}><Plus />{sonuc.length} kalemi plana ekle</Button>
            </div>
          ) : <p className="text-sm text-muted-foreground">Kalem bulunamadı. Örn: &quot;600 m³ beton, 450 m² duvar, 100 işçi&quot; gibi yazın.</p>
        )}
        <p className="text-xs text-muted-foreground">Prototipte basit kalıp tanıma kullanılıyor; Aşama 3’te AI ayrıştıracak.</p>
      </CardContent>
    </Card>
  );
}

function DosyaSekmesi({ tur, onEkle }: { tur: "excel" | "xml"; onEkle: (s: PlanSatiri[]) => void }) {
  const { fiyatlar } = useDurum();
  const [dosya, setDosya] = React.useState<string | null>(null);
  const [okunuyor, setOkunuyor] = React.useState(false);
  const [gorevler, setGorevler] = React.useState(XML_ORNEK);
  const sec = async (f?: File) => {
    if (!f) return;
    setOkunuyor(true);
    setDosya(f.name);
    if (tur === "xml") {
      try {
        const doc = new DOMParser().parseFromString(await f.text(), "application/xml");
        const t = Array.from(doc.getElementsByTagName("Task")).map((el) => ({
          ad: el.getElementsByTagName("Name")[0]?.textContent ?? "",
          bas: (el.getElementsByTagName("Start")[0]?.textContent ?? "").slice(0, 10),
          bit: (el.getElementsByTagName("Finish")[0]?.textContent ?? "").slice(0, 10),
          sure: 0,
        })).filter((x) => x.ad).slice(0, 12);
        if (t.length) setGorevler(t);
      } catch { /* örnek görevlerle devam */ }
    }
    window.setTimeout(() => setOkunuyor(false), 900);
  };
  const ad = tur === "excel" ? "Excel şablonu" : "MS Project / Primavera P6 (.xml)";
  return (
    <Card className="border-yuzey-border bg-yuzey">
      <CardHeader>
        <CardTitle>{ad} yükleyin</CardTitle>
        <CardDescription>{tur === "excel" ? "Hazır şablonumuzu doldurup yükleyin: Kalem, Miktar, Birim sütunları." : "İş programınızdaki Ocak görevleri okunur, AI metrajları kalemlere eşler."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="flex h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-yuzey-border bg-background/70 text-sm font-semibold text-muted-foreground hover:border-primary hover:text-primary">
          <FileUp className="size-7" />
          {dosya ?? "Dosya seçin veya buraya bırakın"}
          <span className="text-xs font-normal">{tur === "excel" ? ".xlsx, .xls, .csv" : ".xml (MSPDI veya P6 XML)"}</span>
          <input type="file" hidden accept={tur === "excel" ? ".xlsx,.xls,.csv" : ".xml"} onChange={(e) => sec(e.target.files?.[0])} />
        </label>
        {tur === "excel" && <Button variant="link" className="h-auto p-0" onClick={() => setDosya("ornek-plan-ocak-2027.xlsx")}>Örnek şablonla dene</Button>}
        {tur === "xml" && <Button variant="link" className="h-auto p-0" onClick={() => setDosya("kartal-b-blok-is-programi.xml")}>Örnek iş programıyla dene</Button>}
        {okunuyor && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-5 animate-spin" />Dosya okunuyor…</div>}
        {dosya && !okunuyor && (
          <div className="space-y-2">
            {tur === "xml" && (
              <ul className="divide-y divide-yuzey-border rounded-lg border border-yuzey-border bg-background/70 text-sm">
                {gorevler.map((g) => (
                  <li key={g.ad} className="flex flex-wrap justify-between gap-x-3 px-3 py-2"><span className="font-medium">{g.ad}</span><span className="text-muted-foreground tabular">{g.bas} – {g.bit}</span></li>
                ))}
              </ul>
            )}
            <div className="text-sm font-semibold">{tur === "xml" ? "Görevlerden çıkarılan kalemler" : "Şablondan okunan satırlar"}</div>
            <ul className="divide-y divide-yuzey-border rounded-lg border border-yuzey-border bg-background/70 text-sm">
              {planHesapla(EXCEL_ORNEK, fiyatlar).satirlar.map((s) => (
                <li key={s.id} className="flex justify-between gap-2 px-3 py-2"><span>{s.aciklama}</span><span className="text-muted-foreground tabular">{s.miktarMetni}</span></li>
              ))}
            </ul>
            <Button size="lg" className="w-full" onClick={() => onEkle(EXCEL_ORNEK.map((s) => ({ ...s, id: yeniId() })))}><Plus />Plana aktar</Button>
            <p className="text-xs text-muted-foreground">Prototip: satırlar örnektir. Gerçek okuma Aşama 3’te.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PdfOnizleme({ ozet, santiyeId, kdv, aiHazir, satirlar }: { ozet: PlanOzeti; santiyeId: string; kdv: boolean; aiHazir: boolean; satirlar: PlanSatiri[] }) {
  const s = santiyeBul(santiyeId);
  return (
    <div className="mt-4 rounded-lg border bg-white p-5 text-[13px] text-neutral-900">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-[#ea580c] pb-3">
        <div>
          <div className="font-display text-lg font-bold">{GELECEK_AY} Maliyet Tahmini</div>
          <div className="text-neutral-600">{s?.ad} · {s?.konum}</div>
        </div>
        <div className="text-neutral-600 sm:text-right">{SIRKET.ad}<br />Hazırlanma: {new Date().toLocaleDateString("tr-TR")}</div>
      </div>
      <div className="my-4 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">Toplam nakit ihtiyacı {kdv ? "(KDV dahil)" : "(KDV hariç)"}</span>
        <span className="font-display text-2xl font-bold text-[#ea580c]">{fmtKurusTam(ozet.genelToplamKurus)}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr className="border-b text-neutral-600"><th className="py-1.5 font-semibold">Kalem</th><th className="py-1.5 pl-3 text-right font-semibold">Miktar</th><th className="hidden py-1.5 pl-3 text-right font-semibold sm:table-cell">Birim fiyat</th><th className="py-1.5 pl-3 text-right font-semibold">Tutar</th></tr></thead>
          <tbody>
            {ozet.satirlar.map((r) => (
              <tr key={r.id} className="border-b border-neutral-200">
                <td className="py-1.5">{r.aciklama}</td>
                <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular">{r.miktarMetni}</td>
                <td className="hidden py-1.5 pl-3 text-right whitespace-nowrap tabular sm:table-cell">{fmtTL(r.birimFiyat)}</td>
                <td className="py-1.5 pl-3 text-right whitespace-nowrap tabular">{fmtKurus(r.toplamKurus)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {aiHazir ? (
        <div className="mt-4 rounded-md bg-orange-50 p-3"><div className="mb-1 font-semibold">Yönetici özeti</div><AiOzet ozet={ozet} santiyeId={santiyeId} satirlar={satirlar} /></div>
      ) : (
        <p className="mt-4 text-neutral-500">AI özeti eklemek için önce &quot;AI ile yorumla&quot;ya basın.</p>
      )}
    </div>
  );
}
