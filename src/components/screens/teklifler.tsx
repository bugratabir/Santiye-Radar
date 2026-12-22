"use client";
import * as React from "react";
import { Building2, FileText, Plus, Printer, Trash2 } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { CsvButonu } from "@/components/csv-butonu";
import { csvTL } from "@/lib/csv";
import { useDepo, sayiOku } from "@/lib/depo";
import { sirketBilgisi } from "@/lib/ornek-veri";
import { TEKLIF_DURUM_ADI, teklifDeposu, teklifGuncelle, teklifHesapla, type Teklif, type TeklifDurumu, type TeklifSatiri } from "@/lib/teklif";
import { useBugun, useDurum, useNav } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { Kutu, kisaTL, kisaTarih, tlMetni } from "./ortak-finans";

const DURUM_RENK: Record<TeklifDurumu, "secondary" | "warning" | "success" | "danger"> = { taslak: "secondary", gonderildi: "warning", kazanildi: "success", kaybedildi: "danger" };

export function TekliflerEkrani() {
  const teklifler = useDepo(teklifDeposu);
  const bugun = useBugun();
  const [seciliId, setSeciliId] = React.useState<string>(teklifler[0]?.id ?? "");
  const secili = teklifler.find((t) => t.id === seciliId);
  const yeni = () => {
    const t: Teklif = { id: "tk" + Date.now(), no: `TK-${bugun.slice(0, 4)}-${String(teklifler.length + 15).padStart(3, "0")}`, musteri: "", isAdi: "Yeni keşif", tarih: bugun, gecerlilikGun: 30, satirlar: [], genelGiderOrani: 8, karOrani: 15, kdvOrani: 20, durum: "taslak" };
    teklifDeposu.ayarla((l) => [t, ...l]);
    setSeciliId(t.id);
  };
  const acik = teklifler.filter((t) => t.durum === "gonderildi");
  const sonuclanan = teklifler.filter((t) => t.durum === "kazanildi" || t.durum === "kaybedildi");
  return (
    <>
      <EkranBasligi
        baslik="Keşif ve teklif"
        aciklama="Fiyat kartınızdan keşif çıkarın, genel gider ve kâr ekleyip teklif verin. Kazanılan teklif şantiyeye dönüşür."
        sag={<Button onClick={yeni}><Plus />Yeni keşif</Button>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kutu etiket="Cevap bekleyen teklif" deger={acik.length} alt={kisaTL(acik.reduce((a, t) => a + teklifHesapla(t).kdvHaric, 0))} />
        <Kutu etiket="Kazanma oranı" deger={sonuclanan.length ? `%${Math.round((sonuclanan.filter((t) => t.durum === "kazanildi").length / sonuclanan.length) * 100)}` : "—"} alt={`${sonuclanan.length} sonuçlanan teklif`} />
        <Kutu etiket="Toplam teklif" deger={teklifler.length} className="col-span-2 lg:col-span-1" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
        <Card>
          <CardHeader><CardTitle>Teklifler</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-1">
              {teklifler.map((t) => (
                <li key={t.id}>
                  <button onClick={() => setSeciliId(t.id)} className={cn("w-full rounded-xl border border-transparent p-3 text-left hover:bg-muted", t.id === seciliId && "border-turuncu-cizgi bg-turuncu-yuzey")}>
                    <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-sm font-semibold">{t.isAdi}</span><Badge variant={DURUM_RENK[t.durum]}>{TEKLIF_DURUM_ADI[t.durum]}</Badge></div>
                    <div className="mt-0.5 text-xs text-muted-foreground">{t.no} · {kisaTarih(t.tarih)} · {kisaTL(teklifHesapla(t).kdvHaric)}</div>
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        {secili ? <TeklifDuzenle key={secili.id} t={secili} /> : <p className="text-muted-foreground">Bir teklif seçin.</p>}
      </div>
    </>
  );
}

function TeklifDuzenle({ t }: { t: Teklif }) {
  const { fiyatlar, santiyeEkle, santiyeler } = useDurum();
  const { git } = useNav();
  const h = teklifHesapla(t);
  const d = (x: Partial<Teklif>) => teklifGuncelle(t.id, x);
  const satir = (id: string, x: Partial<TeklifSatiri>) => d({ satirlar: t.satirlar.map((s) => (s.id === id ? { ...s, ...x } : s)) });
  const [ekKalem, setEkKalem] = React.useState("");
  const kalemEkle = (kalemId: string) => {
    if (!kalemId) return;
    const k = fiyatlar.find((f) => f.id === kalemId);
    setEkKalem("");
    if (!k) { d({ satirlar: [...t.satirlar, { id: String(Date.now()), aciklama: "", birim: "adet", miktar: 1, birimFiyat: 0 }] }); return; }
    // Fiyat kartındaki fire, birim fiyata eklenir
    d({ satirlar: [...t.satirlar, { id: String(Date.now()), kalemId, aciklama: k.ad, birim: k.birim, miktar: 0, birimFiyat: Math.round(k.fiyat * (100 + k.fireOrani)) / 100 }] });
    setEkKalem("");
  };
  const santiyeyeDonustur = () => {
    const id = "s" + (santiyeler.length + 1) + "-" + Date.now().toString(36);
    santiyeEkle({
      id, ad: t.isAdi, konum: t.konum ?? "", tip: "Tekliften açıldı", ilerleme: 0, bedelTuru: "sozlesme", sozlesmeBedeli: Math.round(h.kdvHaric / 100), paraBirimi: "TRY",
      harcamaKaynagi: "elle", harcanan: 0, sefId: "", durum: "yolunda", bugunIsci: 0, sonRapor: "—", baslangic: t.tarih, bitis: t.tarih,
    });
    d({ durum: "kazanildi", santiyeId: id });
    git("santiyeler");
  };
  const yazdir = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const tl = (k: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(k / 100);
    w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${t.no}</title><style>body{font-family:system-ui,sans-serif;margin:32px;color:#222}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left;font-size:13px}td.s{text-align:right}h1{font-size:20px;margin:0}.alt{color:#666;font-size:13px}.top td{border:none;padding:3px 6px}</style></head><body>
      <h1>${sirketBilgisi().ad}</h1><div class="alt">Teklif ${t.no} · ${t.tarih} · ${t.gecerlilikGun} gün geçerlidir</div>
      <p><b>Sayın ${t.musteri || "—"}</b><br>${t.isAdi}${t.konum ? " · " + t.konum : ""}</p>
      <table><tr><th>#</th><th>İş kalemi</th><th>Miktar</th><th>Birim</th><th>Birim fiyat</th><th>Tutar</th></tr>
      ${h.satirlar.map((s, i) => { const oran = h.maliyet ? h.kdvHaric / h.maliyet : 1; return `<tr><td>${i + 1}</td><td>${s.aciklama}</td><td class="s">${s.miktar.toLocaleString("tr-TR")}</td><td>${s.birim}</td><td class="s">${tl(Math.round(s.birimFiyat * 100 * oran))}</td><td class="s">${tl(Math.round(s.tutar * oran))}</td></tr>`; }).join("")}
      </table><table class="top" style="width:320px;margin-left:auto"><tr><td>Toplam (KDV hariç)</td><td class="s">${tl(h.kdvHaric)}</td></tr><tr><td>KDV %${t.kdvOrani}</td><td class="s">${tl(h.kdv)}</td></tr><tr><td><b>Genel toplam</b></td><td class="s"><b>${tl(h.toplam)}</b></td></tr></table>
      ${t.not ? `<p class="alt">${t.not}</p>` : ""}<script>window.print()</script></body></html>`);
    w.document.close();
  };
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
          <div><CardTitle>{t.no}</CardTitle><CardDescription>Müşteriye giden PDF’te genel gider ve kâr birim fiyatların içine dağıtılır, ayrı görünmez.</CardDescription></div>
          <div className="flex flex-wrap gap-2">
            <CsvButonu dosyaAdi={t.no} basliklar={["Kalem", "Birim", "Miktar", "Birim fiyat (TL)", "Tutar (TL)"]} satirlar={() => h.satirlar.map((s) => [s.aciklama, s.birim, s.miktar, s.birimFiyat, csvTL(s.tutar)])} />
            <Button variant="outline" onClick={yazdir}><Printer />Yazdır / PDF</Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2"><Label htmlFor="tk-i">İş adı</Label><Input id="tk-i" value={t.isAdi} onChange={(e) => d({ isAdi: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="tk-m">Müşteri</Label><Input id="tk-m" value={t.musteri} onChange={(e) => d({ musteri: e.target.value })} placeholder="İşveren veya arsa sahibi" /></div>
          <div className="space-y-2"><Label htmlFor="tk-k">Konum</Label><Input id="tk-k" value={t.konum ?? ""} onChange={(e) => d({ konum: e.target.value })} /></div>
          <div className="space-y-2"><Label htmlFor="tk-d">Durum</Label>
            <NativeSelect id="tk-d" value={t.durum} onChange={(e) => d({ durum: e.target.value as TeklifDurumu })}>
              {(Object.keys(TEKLIF_DURUM_ADI) as TeklifDurumu[]).map((x) => <option key={x} value={x}>{TEKLIF_DURUM_ADI[x]}</option>)}
            </NativeSelect>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Keşif kalemleri</CardTitle><CardDescription>Birim fiyatlar fiyat kartınızdan gelir (fire dahil); bu teklif için değiştirebilirsiniz.</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <ul className="divide-y">
            {h.satirlar.map((s) => (
              <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_100px_70px_130px_120px_auto] sm:items-center">
                <Input aria-label="Kalem" value={s.aciklama} onChange={(e) => satir(s.id, { aciklama: e.target.value })} className="col-span-2 sm:col-span-1" />
                <Input aria-label="Miktar" inputMode="decimal" value={s.miktar || ""} placeholder="Miktar" onChange={(e) => satir(s.id, { miktar: sayiOku(e.target.value) })} className="text-right tabular" />
                <Input aria-label="Birim" value={s.birim} onChange={(e) => satir(s.id, { birim: e.target.value })} />
                <Input aria-label="Birim fiyat" inputMode="decimal" value={s.birimFiyat || ""} placeholder="Birim fiyat" onChange={(e) => satir(s.id, { birimFiyat: sayiOku(e.target.value) })} className="text-right tabular" />
                <div className="text-right font-semibold tabular">{tlMetni(s.tutar)}</div>
                <Button size="icon" variant="ghost" aria-label="Satırı sil" onClick={() => d({ satirlar: t.satirlar.filter((x) => x.id !== s.id) })}><Trash2 /></Button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <NativeSelect aria-label="Fiyat kartından kalem ekle" value={ekKalem} onChange={(e) => { setEkKalem(e.target.value); kalemEkle(e.target.value); }}>
              <option value="">Fiyat kartından kalem ekle…</option>
              <option value="serbest">Serbest satır</option>
              {fiyatlar.map((f) => <option key={f.id} value={f.id}>{f.ad} ({f.birim})</option>)}
            </NativeSelect>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Teklif tutarı</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Oran etiket="Genel gider %" deger={t.genelGiderOrani} onChange={(v) => d({ genelGiderOrani: v })} />
            <Oran etiket="Kâr %" deger={t.karOrani} onChange={(v) => d({ karOrani: v })} />
            <Oran etiket="KDV %" deger={t.kdvOrani} onChange={(v) => d({ kdvOrani: v })} />
          </div>
          <dl className="space-y-1.5 text-sm">
            {([["Keşif (maliyet)", h.maliyet], ["Genel gider", h.genelGider], ["Kâr", h.kar], ["Teklif (KDV hariç)", h.kdvHaric], ["KDV", h.kdv]] as const).map(([a, v]) => (
              <div key={a} className="flex justify-between"><dt className="text-muted-foreground">{a}</dt><dd className="font-semibold tabular">{tlMetni(v)}</dd></div>
            ))}
            <div className="flex justify-between border-t pt-2 text-base"><dt className="font-semibold">Genel toplam</dt><dd className="font-display text-xl font-bold tabular">{tlMetni(h.toplam)}</dd></div>
          </dl>
          {t.durum !== "kazanildi" ? (
            <Button size="lg" className="w-full" onClick={santiyeyeDonustur} disabled={!h.maliyet}><Building2 />Kazanıldı: şantiyeye dönüştür</Button>
          ) : (
            <p className="flex items-center gap-2 text-sm text-success"><FileText className="size-4" />Kazanıldı; keşif tutarı şantiyenin sözleşme bedeli olarak açıldı.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Oran({ etiket, deger, onChange }: { etiket: string; deger: number; onChange: (v: number) => void }) {
  return (
    <div className="space-y-2">
      <Label>{etiket}</Label>
      <Input inputMode="decimal" value={deger} onChange={(e) => onChange(sayiOku(e.target.value))} className="text-right tabular" />
    </div>
  );
}
