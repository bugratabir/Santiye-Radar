"use client";
/**
 * Raporlar ve Analiz: grafikli yönetim raporları panosu.
 * - Rapor kartları: her kart bir rapor türü + grafik türü + şantiye + dönem. Düzen modunda sırası,
 *   genişliği ve ayarları değişir, kart kaldırılır. Düzen tarayıcıda saklanır.
 * - Özel rapor: ana rapor seçilir, altına "alt kalem" olarak yakıt, bakım, stok gibi bölümler eklenir.
 * - Görüntüle: tam rapor (özet, grafik, tablo, alt kalemler). Buradan PDF (yazdır) ve Excel (.xlsx) alınır.
 */
import * as React from "react";
import {
  ArrowDown, ArrowUp, BarChart3, ChartLine, ChartPie, Check, Eye, FileDown, FileText, LayoutGrid, Maximize2, Minimize2, Pencil, Plus, RotateCcw, Table2, Trash2, X,
} from "lucide-react";
import { Area, AreaChart, Bar, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ComposedChart } from "recharts";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useDepo } from "@/lib/depo";
import { bakimDeposu, makineDeposu, yakitDeposu } from "@/lib/makine";
import { sirketBilgisi, tarihMetni } from "@/lib/ornek-veri";
import {
  CARI_FIRMALAR, GRAFIK_ADI, GRUP_ADLARI, ONERILEN_ALT_KALEMLER, RAPOR_TANIMLARI, VARSAYILAN_KARTLAR, kartDeposu, kartlariAyarla, kisaTL, raporVerisi, sayi, tanimBul,
  yeniKartId, type Filtre, type GrafikTuru, type Kaynak, type RaporGrubu, type RaporKarti, type RaporTuru, type RaporVerisi,
} from "@/lib/raporlama";
import { hareketDeposu, stokDeposu } from "@/lib/stok";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { xlsxIndir, type XlsxSayfa } from "@/lib/xlsx-yaz";
import { OrnekVeriNotu } from "./ortak";

const DONEMLER = [
  { ay: 3, ad: "Son 3 ay" },
  { ay: 6, ad: "Son 6 ay" },
  { ay: 12, ad: "Son 12 ay" },
];
const PASTA_RENK = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "#8d8d8d", "#c9a27e", "#7c9a8e"];
const GRAFIK_IKON: Record<GrafikTuru, React.ComponentType<{ className?: string }>> = {
  sutun: BarChart3, yigin: BarChart3, cizgi: ChartLine, alan: ChartLine, pasta: ChartPie, tablo: Table2,
};

function useKaynak(): Kaynak {
  const { santiyeler } = useDurum();
  return {
    bugun: useBugun(),
    santiyeler,
    makineler: useDepo(makineDeposu),
    yakitlar: useDepo(yakitDeposu),
    bakimlar: useDepo(bakimDeposu),
    stok: useDepo(stokDeposu),
    hareketler: useDepo(hareketDeposu),
  };
}

// ---------------- Biçim ----------------
function deger(v: number, birim: RaporVerisi["birim"]) {
  if (birim === "TL") return kisaTL(v);
  if (birim === "%") return `%${sayi(v, 1)}`;
  if (birim === "lt") return `${sayi(v)} lt`;
  if (birim === "m²") return sayi(v);
  return sayi(v, 1);
}
function eksen(v: number, birim: RaporVerisi["birim"]) {
  if (birim === "TL") {
    const a = Math.abs(v);
    return a >= 1_000_000 ? `${sayi(v / 1_000_000, 1)} mn` : a >= 1_000 ? `${sayi(v / 1_000)} b` : sayi(v);
  }
  return birim === "%" ? `%${sayi(v)}` : sayi(v);
}
function hucreMetni(v: string | number, baslik: string) {
  if (typeof v !== "number") return v;
  if (baslik.includes("₺")) return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v);
  return sayi(v, 2);
}
const kisaltX = (t: string) => (t.length > 16 ? t.slice(0, 15) + "…" : t);

// ---------------- Grafik ----------------
export function RaporGrafigi({ v, tur, yukseklik = 240, kucuk }: { v: RaporVerisi; tur: GrafikTuru; yukseklik?: number; kucuk?: boolean }) {
  const { veri, x, seriler } = v.grafik;
  if (tur === "tablo") return <RaporTablosu v={v} sinir={kucuk ? 5 : undefined} />;
  if (!veri.length) return <div className="grid place-items-center rounded-lg bg-muted/50 text-sm text-muted-foreground" style={{ height: yukseklik }}>Bu seçimde veri yok</div>;
  const ipucu = (
    <Tooltip
      formatter={(val, ad) => [deger(Number(val), v.birim), String(ad)]}
      contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--card)", color: "var(--foreground)", fontSize: 13 }}
    />
  );
  const xEkseni = <XAxis dataKey={x} tickLine={false} axisLine={false} fontSize={12} tickFormatter={kisaltX} interval={kucuk ? "preserveStartEnd" : 0} angle={veri.length > 6 && x === "ad" ? -20 : 0} textAnchor={veri.length > 6 && x === "ad" ? "end" : "middle"} height={veri.length > 6 && x === "ad" ? 56 : 30} />;
  const yEkseni = <YAxis tickLine={false} axisLine={false} fontSize={12} width={58} tickFormatter={(t) => eksen(Number(t), v.birim)} />;
  const izgara = <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />;
  const lejant = !kucuk && seriler.length > 1 ? <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} /> : null;

  let icerik: React.ReactElement;
  if (tur === "pasta") {
    // Tek seri: her satır bir dilim · Çok seri: her serinin toplamı bir dilim
    const dilimler =
      seriler.length === 1
        ? veri.map((r) => ({ ad: String(r[x]), deger: Math.max(0, Number(r[seriler[0].anahtar]) || 0) }))
        : seriler.filter((s) => !s.cizgi).map((s) => ({ ad: s.ad, deger: veri.reduce((a, r) => a + Math.max(0, Number(r[s.anahtar]) || 0), 0) }));
    icerik = (
      <PieChart>
        <Pie data={dilimler} dataKey="deger" nameKey="ad" innerRadius="48%" outerRadius="80%" paddingAngle={2} isAnimationActive={false} stroke="var(--card)" strokeWidth={2}>
          {dilimler.map((d, i) => <Cell key={d.ad} fill={PASTA_RENK[i % PASTA_RENK.length]} />)}
        </Pie>
        {ipucu}
        <Legend iconType="circle" layout={kucuk ? "horizontal" : "vertical"} align={kucuk ? "center" : "right"} verticalAlign={kucuk ? "bottom" : "middle"} wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    );
  } else if (tur === "cizgi") {
    icerik = (
      <LineChart data={veri} margin={{ left: 0, right: 16, top: 8 }}>
        {izgara}{xEkseni}{yEkseni}{ipucu}{lejant}
        {seriler.map((s) => <Line key={s.anahtar} type="monotone" dataKey={s.anahtar} name={s.ad} stroke={s.renk} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />)}
      </LineChart>
    );
  } else if (tur === "alan") {
    icerik = (
      <AreaChart data={veri} margin={{ left: 0, right: 16, top: 8 }}>
        {izgara}{xEkseni}{yEkseni}{ipucu}{lejant}
        {seriler.map((s) => <Area key={s.anahtar} type="monotone" dataKey={s.anahtar} name={s.ad} stroke={s.renk} fill={s.renk} fillOpacity={0.18} strokeWidth={2.5} isAnimationActive={false} />)}
      </AreaChart>
    );
  } else {
    // Sütun ve yığılmış sütun; "cizgi" işaretli seri (ör. bakiye, kümülatif) çizgi olarak üstte durur
    const yigin = tur === "yigin";
    const cubuklar = seriler.filter((s) => !s.cizgi);
    const cizgiler = seriler.filter((s) => s.cizgi);
    // Kümülatif / bakiye çizgisi aylık sütunlardan çok büyük olur: sağdaki ayrı eksene çizilir
    const sagEksen = cizgiler.length > 0 && cubuklar.length > 0;
    icerik = (
      <ComposedChart data={veri} margin={{ left: 0, right: 16, top: 8 }}>
        {izgara}{xEkseni}
        <YAxis yAxisId="sol" tickLine={false} axisLine={false} fontSize={12} width={58} tickFormatter={(t) => eksen(Number(t), v.birim)} />
        {sagEksen && <YAxis yAxisId="sag" orientation="right" tickLine={false} axisLine={false} fontSize={12} width={58} tickFormatter={(t) => eksen(Number(t), v.birim)} />}
        {ipucu}{lejant}
        {cubuklar.map((s, i) => (
          <Bar key={s.anahtar} yAxisId="sol" dataKey={s.anahtar} name={s.ad} fill={s.renk} stackId={yigin ? "a" : undefined} maxBarSize={48} isAnimationActive={false}
            radius={yigin ? (i === cubuklar.length - 1 ? [5, 5, 0, 0] : 0) : [5, 5, 0, 0]} />
        ))}
        {cizgiler.map((s) => <Line key={s.anahtar} yAxisId={sagEksen ? "sag" : "sol"} type="monotone" dataKey={s.anahtar} name={s.ad} stroke={s.renk} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />)}
      </ComposedChart>
    );
  }
  return (
    <div style={{ height: yukseklik }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">{icerik}</ResponsiveContainer>
    </div>
  );
}

function RaporTablosu({ v, sinir }: { v: RaporVerisi; sinir?: number }) {
  const satirlar = sinir ? v.tablo.satirlar.slice(-sinir) : v.tablo.satirlar;
  // Sütun sayı mı metin mi: sayılar sağa, metinler sola yaslanır
  const sayisal = v.tablo.basliklar.map((_, i) => v.tablo.satirlar.some((s) => typeof s[i] === "number"));
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
          <tr>{v.tablo.basliklar.map((b, i) => <th key={b} className={cn("px-3 py-2 font-semibold whitespace-nowrap", i > 0 && sayisal[i] && "text-right")}>{b}</th>)}</tr>
        </thead>
        <tbody>
          {satirlar.map((s, r) => (
            <tr key={r} className="border-t">
              {s.map((h, i) => <td key={i} className={cn("px-3 py-2", i > 0 && sayisal[i] && "text-right tabular-nums whitespace-nowrap", i === 0 && "font-medium whitespace-nowrap")}>{hucreMetni(h, v.tablo.basliklar[i])}</td>)}
            </tr>
          ))}
          {!sinir && v.tablo.toplam && (
            <tr className="border-t-2 bg-muted/40 font-semibold">
              {v.tablo.toplam.map((h, i) => <td key={i} className={cn("px-3 py-2", i > 0 && sayisal[i] && "text-right tabular-nums whitespace-nowrap")}>{hucreMetni(h, v.tablo.basliklar[i])}</td>)}
            </tr>
          )}
        </tbody>
      </table>
      {sinir && v.tablo.satirlar.length > sinir && <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">Son {sinir} satır gösteriliyor · tamamı için Görüntüle</p>}
    </div>
  );
}

function OzetKutulari({ v, kucuk }: { v: RaporVerisi; kucuk?: boolean }) {
  const l = kucuk ? v.ozet.slice(0, 2) : v.ozet;
  return (
    <div className={cn("grid gap-2", kucuk ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4")}>
      {l.map((o) => (
        <div key={o.ad} className="rounded-lg border bg-muted/30 px-3 py-2">
          <div className="text-xs text-muted-foreground">{o.ad}</div>
          <div className={cn("truncate font-semibold tabular-nums", kucuk ? "text-[15px]" : "text-base", o.ton === "kotu" && "text-destructive", o.ton === "iyi" && "text-success-text")} title={o.deger}>{o.deger}</div>
        </div>
      ))}
    </div>
  );
}

// ---------------- Excel ----------------
function filtreMetni(k: Pick<RaporKarti, "santiyeId" | "aySayisi" | "tur" | "firma">, kaynak: Kaynak) {
  const s = k.santiyeId === "hepsi" ? "Tüm şantiyeler" : kaynak.santiyeler.find((x) => x.id === k.santiyeId)?.ad ?? "";
  const firma = k.tur === "cari" ? ` · ${CARI_FIRMALAR.find((f) => f.id === (k.firma ?? CARI_FIRMALAR[0].id))?.ad}` : "";
  return `${s} · Son ${k.aySayisi} ay${firma}`;
}
function excelIndir(k: RaporKarti, kaynak: Kaynak) {
  const filtre: Filtre = { santiyeId: k.santiyeId, aySayisi: k.aySayisi, firma: k.firma };
  const sayfa = (tur: RaporTuru, ad: string): XlsxSayfa => {
    const v = raporVerisi(tur, filtre, kaynak);
    return {
      ad,
      ustBilgi: [ad, `${sirketBilgisi().ad} · ${filtreMetni({ ...k, tur }, kaynak)}`, `Oluşturma: ${tarihMetni(kaynak.bugun)}`, ...v.ozet.map((o) => `${o.ad}: ${o.deger}`)],
      basliklar: v.tablo.basliklar,
      satirlar: v.tablo.toplam ? [...v.tablo.satirlar, v.tablo.toplam] : v.tablo.satirlar,
    };
  };
  xlsxIndir(`${k.baslik} ${kaynak.bugun}`, [sayfa(k.tur, k.baslik), ...k.altKalemler.map((t) => sayfa(t, tanimBul(t).ad))]);
}

// ---------------- Rapor kartı ----------------
function KartGorunumu({ k, kaynak, duzen, ilk, son, onGor, onPdf, onDuzenle, onTasi, onSil, onGenislik }: {
  k: RaporKarti; kaynak: Kaynak; duzen: boolean; ilk: boolean; son: boolean;
  onGor: () => void; onPdf: () => void; onDuzenle: () => void; onTasi: (yon: -1 | 1) => void; onSil: () => void; onGenislik: () => void;
}) {
  const v = raporVerisi(k.tur, { santiyeId: k.santiyeId, aySayisi: k.aySayisi, firma: k.firma }, kaynak);
  const Ikon = GRAFIK_IKON[k.grafik];
  return (
    <section className={cn("flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-xs", k.genis && "lg:col-span-2", duzen && "ring-2 ring-primary/25")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base leading-tight font-semibold">
            <Ikon className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{k.baslik}</span>
            {k.ozel && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">Özel</span>}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{filtreMetni(k, kaynak)}</p>
        </div>
        {duzen ? (
          <div className="flex shrink-0 gap-1">
            <Button size="icon" variant="ghost" className="size-9" aria-label="Yukarı taşı" disabled={ilk} onClick={() => onTasi(-1)}><ArrowUp /></Button>
            <Button size="icon" variant="ghost" className="size-9" aria-label="Aşağı taşı" disabled={son} onClick={() => onTasi(1)}><ArrowDown /></Button>
            <Button size="icon" variant="ghost" className="hidden size-9 lg:inline-flex" aria-label={k.genis ? "Daralt" : "Genişlet"} onClick={onGenislik}>{k.genis ? <Minimize2 /> : <Maximize2 />}</Button>
            <Button size="icon" variant="ghost" className="size-9" aria-label="Kartı düzenle" onClick={onDuzenle}><Pencil /></Button>
            <Button size="icon" variant="ghost" className="size-9 text-destructive" aria-label="Kartı kaldır" onClick={onSil}><Trash2 /></Button>
          </div>
        ) : null}
      </div>
      <OzetKutulari v={v} kucuk />
      <button type="button" onClick={onGor} className="rounded-lg text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" aria-label={`${k.baslik} raporunu aç`}>
        <RaporGrafigi v={v} tur={k.grafik} yukseklik={k.genis ? 260 : 220} kucuk />
      </button>
      {k.altKalemler.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <span className="text-xs text-muted-foreground">Alt kalemler:</span>
          {k.altKalemler.map((t) => <span key={t} className="rounded-full border px-2 py-0.5 text-xs">{tanimBul(t).ad}</span>)}
        </div>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Button size="sm" variant="koyu" onClick={onGor}><Eye />Görüntüle</Button>
        <Button size="sm" variant="outline" onClick={onPdf}><FileText />PDF</Button>
        <Button size="sm" variant="outline" onClick={() => excelIndir(k, kaynak)}><FileDown />Excel</Button>
      </div>
    </section>
  );
}

// ---------------- Kart ayarı / özel rapor penceresi ----------------
function KartAyarPenceresi({ acik, baslangic, yeni, kaynak, onKapat, onKaydet }: {
  acik: boolean; baslangic: RaporKarti; yeni: boolean; kaynak: Kaynak; onKapat: () => void; onKaydet: (k: RaporKarti) => void;
}) {
  const [k, setK] = React.useState(baslangic);
  const tanim = tanimBul(k.tur);
  const ayarla = (d: Partial<RaporKarti>) => setK((e) => ({ ...e, ...d }));
  const turDegis = (tur: RaporTuru) => {
    const t = tanimBul(tur);
    // Başlığa dokunulmadıysa yeni türün adını al
    const baslikVarsayilan = k.baslik === tanim.ad || !k.baslik;
    ayarla({ tur, grafik: t.varsayilanGrafik, baslik: baslikVarsayilan ? t.ad : k.baslik, altKalemler: k.altKalemler.filter((a) => a !== tur) });
  };
  const altlar = [...ONERILEN_ALT_KALEMLER, ...RAPOR_TANIMLARI.map((r) => r.tur).filter((t) => !ONERILEN_ALT_KALEMLER.includes(t))].filter((t) => t !== k.tur);
  const onizleme = raporVerisi(k.tur, { santiyeId: k.santiyeId, aySayisi: k.aySayisi, firma: k.firma }, kaynak);
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-3xl">
        <DialogTitle>{yeni ? "Özel rapor oluştur" : "Rapor kartını düzenle"}</DialogTitle>
        <DialogDescription>Ana raporu ve grafiği seç, istersen altına yakıt, stok, bakım gibi alt kalemler ekle.</DialogDescription>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="rk-ad">Rapor adı</Label>
            <Input id="rk-ad" value={k.baslik} onChange={(e) => ayarla({ baslik: e.target.value })} placeholder="Örn: Kartal aylık yönetim raporu" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rk-tur">Ana rapor</Label>
            <NativeSelect id="rk-tur" value={k.tur} onChange={(e) => turDegis(e.target.value as RaporTuru)}>
              {(Object.keys(GRUP_ADLARI) as RaporGrubu[]).map((g) => (
                <optgroup key={g} label={GRUP_ADLARI[g]}>
                  {RAPOR_TANIMLARI.filter((r) => r.grup === g).map((r) => <option key={r.tur} value={r.tur}>{r.ad}</option>)}
                </optgroup>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rk-s">Şantiye</Label>
            <NativeSelect id="rk-s" value={k.santiyeId} onChange={(e) => ayarla({ santiyeId: e.target.value })}>
              <option value="hepsi">Tüm şantiyeler</option>
              {kaynak.santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rk-d">Dönem</Label>
            <NativeSelect id="rk-d" value={k.aySayisi} onChange={(e) => ayarla({ aySayisi: Number(e.target.value) })}>
              {DONEMLER.map((d) => <option key={d.ay} value={d.ay}>{d.ad}</option>)}
            </NativeSelect>
          </div>
          {k.tur === "cari" && (
            <div className="grid gap-1.5">
              <Label htmlFor="rk-f">Firma</Label>
              <NativeSelect id="rk-f" value={k.firma ?? CARI_FIRMALAR[0].id} onChange={(e) => ayarla({ firma: e.target.value })}>
                {CARI_FIRMALAR.map((f) => <option key={f.id} value={f.id}>{f.ad} ({f.tur})</option>)}
              </NativeSelect>
            </div>
          )}
          <p className="text-sm text-muted-foreground sm:col-span-2">{tanim.aciklama}</p>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Grafik türü</Label>
            <div className="flex flex-wrap gap-2">
              {tanim.grafikler.map((g) => {
                const I = GRAFIK_IKON[g];
                return (
                  <Button key={g} type="button" size="sm" variant={k.grafik === g ? "default" : "outline"} aria-pressed={k.grafik === g} onClick={() => ayarla({ grafik: g })}>
                    <I />{GRAFIK_ADI[g]}
                  </Button>
                );
              })}
            </div>
          </div>
          <div className="rounded-xl border p-3 sm:col-span-2">
            <div className="mb-2 text-xs font-semibold text-muted-foreground">Önizleme</div>
            <RaporGrafigi v={onizleme} tur={k.grafik} yukseklik={180} kucuk />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Alt kalemler (raporun altında gösterilir)</Label>
            <div className="flex flex-wrap gap-2">
              {altlar.map((t) => {
                const secili = k.altKalemler.includes(t);
                return (
                  <button key={t} type="button" aria-pressed={secili}
                    onClick={() => ayarla({ altKalemler: secili ? k.altKalemler.filter((a) => a !== t) : [...k.altKalemler, t] })}
                    className={cn("inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm", secili ? "border-transparent bg-accent font-semibold text-accent-foreground" : "hover:bg-muted")}>
                    {secili ? <Check className="size-4" /> : <Plus className="size-4" />}
                    {tanimBul(t).ad}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl border p-3 sm:col-span-2">
            <span className="text-sm">Panoda geniş göster (bilgisayarda iki sütun kaplar)</span>
            <Switch checked={!!k.genis} onCheckedChange={(c) => ayarla({ genis: c })} />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onKapat}>Vazgeç</Button>
          <Button onClick={() => onKaydet({ ...k, baslik: k.baslik.trim() || tanim.ad })} disabled={!k.tur}><Check />{yeni ? "Raporu oluştur" : "Kaydet"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Tam rapor görünümü ----------------
function RaporBolumu({ tur, filtre, kaynak, grafik, ana }: { tur: RaporTuru; filtre: Filtre; kaynak: Kaynak; grafik: GrafikTuru; ana?: boolean }) {
  const v = raporVerisi(tur, filtre, kaynak);
  const t = tanimBul(tur);
  return (
    <section className={cn("grid gap-3", !ana && "break-inside-avoid border-t pt-5")}>
      {!ana && (
        <div>
          <h3 className="text-lg font-semibold">{t.ad}</h3>
          <p className="text-sm text-neutral-600">{t.aciklama}</p>
        </div>
      )}
      <OzetKutulari v={v} />
      {grafik !== "tablo" && <RaporGrafigi v={v} tur={grafik} yukseklik={ana ? 300 : 220} />}
      <RaporTablosu v={v} />
      {v.not && <p className="text-xs text-neutral-600">{v.not}</p>}
    </section>
  );
}

function RaporPenceresi({ k, kaynak, yazdir, onKapat, onAltKalemler }: {
  k: RaporKarti; kaynak: Kaynak; yazdir: boolean; onKapat: () => void; onAltKalemler?: (l: RaporTuru[]) => void;
}) {
  const [grafik, setGrafik] = React.useState<GrafikTuru>(k.grafik);
  const [altlar, setAltlar] = React.useState<RaporTuru[]>(k.altKalemler);
  React.useEffect(() => {
    if (!yazdir) return;
    // Pencere ve grafikler çizilsin, sonra yazdırma (PDF olarak kaydet) açılsın
    const z = setTimeout(() => { try { window.print(); } catch { /* önizlemede kapalı */ } }, 450);
    return () => clearTimeout(z);
  }, [yazdir]);
  const tanim = tanimBul(k.tur);
  const filtre: Filtre = { santiyeId: k.santiyeId, aySayisi: k.aySayisi, firma: k.firma };
  const altDegis = (l: RaporTuru[]) => { setAltlar(l); onAltKalemler?.(l); };
  const eklenebilir = RAPOR_TANIMLARI.filter((r) => r.tur !== k.tur && !altlar.includes(r.tur));
  // Alt kalemlerde kendi varsayılan grafiği; pasta yerine okunaklı sütun
  const altGrafik = (t: RaporTuru) => (grafik === "tablo" ? "tablo" : tanimBul(t).varsayilanGrafik);
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-5xl">
        <DialogTitle>{k.baslik}</DialogTitle>
        <DialogDescription>{filtreMetni(k, kaynak)}</DialogDescription>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-lg border p-1">
            {tanim.grafikler.map((g) => {
              const I = GRAFIK_IKON[g];
              return <Button key={g} size="sm" variant={grafik === g ? "default" : "ghost"} aria-pressed={grafik === g} onClick={() => setGrafik(g)}><I />{GRAFIK_ADI[g]}</Button>;
            })}
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => { try { window.print(); } catch { /* önizlemede kapalı */ } }}><FileText />PDF olarak kaydet</Button>
            <Button variant="outline" onClick={() => excelIndir({ ...k, altKalemler: altlar }, kaynak)}><FileDown />Excel indir</Button>
          </div>
        </div>

        <div data-yazdir className="mt-4 grid gap-5 rounded-xl border bg-white p-4 text-neutral-900 sm:p-6">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
            <div>
              <div className="text-xs text-neutral-500">{sirketBilgisi().ad}</div>
              <h2 className="text-xl font-bold">{k.baslik}</h2>
              <div className="text-sm text-neutral-600">{filtreMetni(k, kaynak)}</div>
            </div>
            <div className="text-right text-xs text-neutral-500">Rapor tarihi<br /><span className="text-sm font-semibold text-neutral-800">{tarihMetni(kaynak.bugun)}</span></div>
          </header>
          <p className="rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-700"><b>{tanim.ad}:</b> {tanim.aciklama}</p>
          <RaporBolumu ana tur={k.tur} filtre={filtre} kaynak={kaynak} grafik={grafik} />
          {altlar.map((t) => (
            <div key={t} className="relative">
              <Button size="icon" variant="ghost" className="absolute top-4 right-0 size-9 print:hidden" aria-label={`${tanimBul(t).ad} alt kalemini çıkar`} onClick={() => altDegis(altlar.filter((a) => a !== t))}><X /></Button>
              <RaporBolumu tur={t} filtre={filtre} kaynak={kaynak} grafik={altGrafik(t)} />
            </div>
          ))}
        </div>

        {eklenebilir.length > 0 && (
          <div className="mt-4 rounded-xl border border-dashed p-3">
            <div className="mb-2 text-sm font-semibold">Alt kalem ekle</div>
            <div className="flex flex-wrap gap-2">
              {[...eklenebilir].sort((a, b) => Number(!ONERILEN_ALT_KALEMLER.includes(a.tur)) - Number(!ONERILEN_ALT_KALEMLER.includes(b.tur))).map((r) => (
                <Button key={r.tur} size="sm" variant="outline" onClick={() => altDegis([...altlar, r.tur])}><Plus />{r.ad}</Button>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Ekran ----------------
export function AnalizEkrani() {
  const kaynak = useKaynak();
  const kartlar = useDepo(kartDeposu);
  const [duzen, setDuzen] = React.useState(false);
  const [goster, setGoster] = React.useState<{ k: RaporKarti; yazdir: boolean; panoda: boolean } | null>(null);
  const [ayar, setAyar] = React.useState<{ k: RaporKarti; yeni: boolean } | null>(null);
  const [santiyeId, setSantiyeId] = React.useState("hepsi");
  const [aySayisi, setAySayisi] = React.useState(6);

  // Üstteki şantiye/dönem seçimi tüm kartlara uygulanır; "kartın kendi ayarı" seçilirse dokunulmaz
  const [genelUygula, setGenelUygula] = React.useState(false);
  const etkin = (k: RaporKarti): RaporKarti => (genelUygula ? { ...k, santiyeId, aySayisi } : k);

  const ozet = raporVerisi("karzarar", { santiyeId, aySayisi }, kaynak);
  const harcama = raporVerisi("harcama", { santiyeId, aySayisi }, kaynak);
  const hakedis = raporVerisi("hakedis", { santiyeId, aySayisi }, kaynak);
  const butce = raporVerisi("butce", { santiyeId, aySayisi }, kaynak);

  const tasi = (i: number, yon: -1 | 1) => kartlariAyarla((l) => {
    const y = [...l];
    [y[i], y[i + yon]] = [y[i + yon], y[i]];
    return y;
  });
  const yeniOzel = (): RaporKarti => ({ id: yeniKartId(), tur: "santiyeozet", baslik: "", grafik: "sutun", santiyeId: santiyeId, aySayisi, altKalemler: ["malzeme", "yakit", "bakim"], ozel: true });
  const panodaki = new Set(kartlar.map((k) => k.tur));

  return (
    <div>
      <EkranBasligi
        baslik="Raporlar ve Analiz"
        aciklama="Harcama, nakit, hakediş, ilerleme, stok ve makine raporları grafiklerle. Kartları düzenle, kendi raporunu oluştur, PDF ve Excel olarak indir."
        sag={
          <div className="flex gap-2">
            <Button variant={duzen ? "default" : "outline"} className={duzen ? "bg-accent" : undefined} onClick={() => setDuzen((d) => !d)}>{duzen ? <><Check />Bitti</> : <><LayoutGrid />Kartları düzenle</>}</Button>
            <Button className="bg-accent" onClick={() => setAyar({ k: yeniOzel(), yeni: true })}><Plus />Özel rapor oluştur</Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-3 rounded-2xl border bg-card p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="grid gap-1">
          <Label htmlFor="an-s" className="text-xs">Şantiye</Label>
          <NativeSelect id="an-s" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}>
            <option value="hepsi">Tüm şantiyeler</option>
            {kaynak.santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="an-d" className="text-xs">Dönem</Label>
          <NativeSelect id="an-d" value={aySayisi} onChange={(e) => setAySayisi(Number(e.target.value))}>
            {DONEMLER.map((d) => <option key={d.ay} value={d.ay}>{d.ad}</option>)}
          </NativeSelect>
        </div>
        <label className="flex h-12 items-center gap-3 rounded-lg border px-3 text-sm">
          <Switch checked={genelUygula} onCheckedChange={setGenelUygula} />
          Tüm kartlara uygula
        </label>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { ad: "Dönem harcaması", deger: harcama.ozet[0].deger },
          { ad: "Dönemde kesilen hakediş", deger: hakedis.ozet[0].deger },
          { ad: "Kâr / zarar (bugüne kadar)", deger: ozet.ozet[2].deger, ton: ozet.ozet[2].ton },
          { ad: "Bütçe kullanımı", deger: butce.ozet[1].deger },
        ].map((o) => (
          <div key={o.ad} className="rounded-2xl border bg-card p-4">
            <div className="text-xs text-muted-foreground">{o.ad}</div>
            <div className={cn("mt-1 text-xl font-bold tabular-nums", o.ton === "kotu" && "text-destructive", o.ton === "iyi" && "text-success-text")}>{o.deger}</div>
          </div>
        ))}
      </div>

      {duzen && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-accent/40 px-4 py-3 text-sm">
          <span>Kartların sırasını oklarla değiştir, kalemle ayarlarını aç, çöp kutusuyla panodan kaldır.</span>
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => kartlariAyarla(() => VARSAYILAN_KARTLAR)}><RotateCcw />Varsayılan düzene dön</Button>
        </div>
      )}

      {kartlar.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">Panoda rapor kartı yok. Aşağıdaki hazır raporlardan ekle ya da özel rapor oluştur.</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {kartlar.map((k, i) => (
            <KartGorunumu key={k.id} k={etkin(k)} kaynak={kaynak} duzen={duzen} ilk={i === 0} son={i === kartlar.length - 1}
              onGor={() => setGoster({ k: etkin(k), yazdir: false, panoda: true })}
              onPdf={() => setGoster({ k: etkin(k), yazdir: true, panoda: true })}
              onDuzenle={() => setAyar({ k, yeni: false })}
              onTasi={(y) => tasi(i, y)}
              onSil={() => kartlariAyarla((l) => l.filter((x) => x.id !== k.id))}
              onGenislik={() => kartlariAyarla((l) => l.map((x) => (x.id === k.id ? { ...x, genis: !x.genis } : x)))}
            />
          ))}
        </div>
      )}

      <h2 className="mt-8 mb-1 text-lg font-semibold">Hazır raporlar</h2>
      <p className="mb-3 text-sm text-muted-foreground">Bir raporu hemen açıp görüntüleyebilir ya da panona kart olarak ekleyebilirsin.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {(Object.keys(GRUP_ADLARI) as RaporGrubu[]).map((g) => (
          <div key={g} className="rounded-2xl border bg-card p-4">
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground uppercase">{GRUP_ADLARI[g]}</h3>
            <ul className="divide-y">
              {RAPOR_TANIMLARI.filter((r) => r.grup === g).map((r) => {
                const k: RaporKarti = { id: yeniKartId(), tur: r.tur, baslik: r.ad, grafik: r.varsayilanGrafik, santiyeId, aySayisi, altKalemler: [] };
                return (
                  <li key={r.tur} className="flex flex-wrap items-center gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{r.ad}</div>
                      <div className="text-xs text-muted-foreground">{r.aciklama}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => setGoster({ k, yazdir: false, panoda: false })}><Eye />Aç</Button>
                      <Button size="sm" variant="outline" disabled={panodaki.has(r.tur) && !duzen} onClick={() => kartlariAyarla((l) => [...l, k])}>
                        {panodaki.has(r.tur) ? <><Check />Panoda</> : <><Plus />Panoya ekle</>}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <OrnekVeriNotu className="mt-4" />

      {goster && (
        <RaporPenceresi
          key={`${goster.k.id}-${goster.yazdir}`}
          k={goster.k}
          yazdir={goster.yazdir}
          kaynak={kaynak}
          onKapat={() => setGoster(null)}
          onAltKalemler={goster.panoda ? (l) => kartlariAyarla((liste) => liste.map((x) => (x.id === goster.k.id ? { ...x, altKalemler: l } : x))) : undefined}
        />
      )}
      {ayar && (
        <KartAyarPenceresi key={ayar.k.id} acik baslangic={ayar.k} yeni={ayar.yeni} kaynak={kaynak} onKapat={() => setAyar(null)}
          onKaydet={(k) => {
            kartlariAyarla((l) => (ayar.yeni ? [k, ...l] : l.map((x) => (x.id === k.id ? k : x))));
            setAyar(null);
          }} />
      )}
    </div>
  );
}
