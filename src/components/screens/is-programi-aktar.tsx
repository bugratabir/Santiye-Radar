"use client";
/**
 * İş programı dosyasını okur, işleri fiyat kartıyla eşleştirip kullanıcıya gösterir.
 * Onaylanınca işler aylara bölünerek iş programına, tutarları ödeme vadesiyle nakit akışına düşer.
 */
import * as React from "react";
import { AlertTriangle, CheckCircle2, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { sayiOku } from "@/lib/depo";
import { csvIndir } from "@/lib/csv";
import { PROGRAM_TURU_ADLARI, ayAdi, type ProgramTuru } from "@/lib/is-programi";
import { aylaraBol, faaliyetTutari, kalemOner, programDosyasiOku, type OkunanFaaliyet } from "@/lib/is-programi-oku";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { kisaTarih, kisaTL, tlMetni } from "./ortak-finans";

type Okunan = { dosyaAdi: string; tur: ProgramTuru; faaliyetler: OkunanFaaliyet[]; uyarilar: string[] };

export function ProgramYukleyici({ santiyeId, onAktarildi }: { santiyeId: string; onAktarildi: (ilkAy: string) => void }) {
  const { fiyatlar } = useDurum();
  const [durum, setDurum] = React.useState<"bos" | "okunuyor">("bos");
  const [hata, setHata] = React.useState("");
  const [okunan, setOkunan] = React.useState<Okunan | null>(null);
  const ref = React.useRef<HTMLInputElement>(null);
  const bugun = useBugun();

  const oku = async (dosya: File) => {
    setDurum("okunuyor"); setHata("");
    try {
      const r = await programDosyasiOku(dosya);
      setOkunan({ dosyaAdi: dosya.name, ...r, faaliyetler: r.faaliyetler.map((f) => ({ ...f, kalemId: kalemOner(f.ad, fiyatlar) })) });
    } catch (e) {
      setHata(e instanceof Error ? e.message : "Dosya okunamadı.");
    } finally {
      setDurum("bos");
    }
  };

  return (
    <div className="space-y-3">
      <input ref={ref} type="file" hidden accept=".xml,.xer,.xlsx,.csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) oku(f); e.target.value = ""; }} />
      <Button size="xl" className="w-full" onClick={() => ref.current?.click()} disabled={durum === "okunuyor"}>
        {durum === "okunuyor" ? <Loader2 className="animate-spin" /> : <Upload />}
        {durum === "okunuyor" ? "Dosya okunuyor…" : "Dosya seç ve oku"}
      </Button>
      <Button variant="link" className="h-auto w-full p-0" onClick={() => oku(new File([ornekMsProjectXml(bugun)], "ornek-is-programi.xml", { type: "application/xml" }))}>
        Örnek MS Project dosyasıyla dene
      </Button>
      <Button variant="link" className="h-auto w-full p-0" onClick={() => csvIndir("is-programi-sablonu", ["İş adı", "Başlangıç", "Bitiş", "Miktar", "Birim", "Maliyet"], [["5. kat beton dökümü C30", "2027-01-14", "2027-01-14", 200, "m³", ""], ["3. ve 4. kat duvar örümü", "2027-01-05", "2027-01-28", 900, "m²", ""], ["Elektrik taşeronu 1. etap", "2027-01-10", "2027-02-10", "", "", 850000]])}>
        Excel şablonunu indir
      </Button>
      {hata && <p className="flex gap-2 rounded-lg bg-destructive/8 p-3 text-sm text-destructive"><AlertTriangle className="size-4 shrink-0" />{hata}</p>}
      <p className="text-xs text-muted-foreground">
        MS Project (.xml), Primavera P6 (.xml, .xer), Excel (.xlsx) ve CSV okunur. .mpp dosyasını MS Project’te “Farklı Kaydet → XML” ile kaydedin.
        Excel’de sütunlar: İş adı, Başlangıç, Bitiş (isteğe bağlı Miktar, Birim, Maliyet). Dosya telefondan/bilgisayardan çıkmaz.
      </p>
      {okunan && (
        <Inceleme
          okunan={okunan}
          setOkunan={setOkunan}
          santiyeId={santiyeId}
          kapat={() => setOkunan(null)}
          onAktarildi={onAktarildi}
        />
      )}
    </div>
  );
}

function Inceleme({ okunan, setOkunan, santiyeId, kapat, onAktarildi }: { okunan: Okunan; setOkunan: (o: Okunan) => void; santiyeId: string; kapat: () => void; onAktarildi: (ilkAy: string) => void }) {
  const { fiyatlar, programEkle } = useDurum();
  const bugun = useBugun();
  const guncelle = (id: string, d: Partial<OkunanFaaliyet>) => setOkunan({ ...okunan, faaliyetler: okunan.faaliyetler.map((f) => (f.id === id ? { ...f, ...d } : f)) });
  const dahil = okunan.faaliyetler.filter((f) => !f.haric);
  const toplam = dahil.reduce((a, f) => a + faaliyetTutari(f, fiyatlar), 0);
  const eksik = dahil.filter((f) => !faaliyetTutari(f, fiyatlar)).length;
  const aktar = () => {
    const aylar = aylaraBol(okunan.faaliyetler, fiyatlar, santiyeId, okunan.dosyaAdi, okunan.tur, bugun);
    aylar.forEach(programEkle);
    kapat();
    onAktarildi(aylar.map((a) => a.ay).sort()[0]);
  };
  const aylar = [...new Set(dahil.flatMap((f) => [f.baslangic.slice(0, 7), f.bitis.slice(0, 7)]))].sort();
  return (
    <Dialog open onOpenChange={(a) => !a && kapat()}>
      <DialogContent className="max-w-5xl">
        <DialogTitle>{okunan.dosyaAdi}</DialogTitle>
        <DialogDescription>
          {PROGRAM_TURU_ADLARI[okunan.tur]} · {okunan.faaliyetler.length} iş · {aylar.length ? `${ayAdi(aylar[0])} – ${ayAdi(aylar.at(-1)!)}` : ""}.
          Her işin fiyat kartındaki karşılığını ve miktarını kontrol edin; tutar miktar × birim fiyat (+fire), işçilik ise işçi-gün × yevmiye ile hesaplanır.
        </DialogDescription>
        {okunan.uyarilar.map((u) => <p key={u} className="mt-3 flex gap-2 rounded-lg bg-warning/10 p-2.5 text-sm"><AlertTriangle className="size-4 shrink-0 text-warning" />{u}</p>)}
        <div className="mt-3 max-h-[52dvh] overflow-auto rounded-xl border">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground shadow-[0_1px_0_var(--border)]">
              <tr><th className="p-2">Al</th><th className="p-2">İş</th><th className="p-2">Tarih</th><th className="p-2">Fiyat kartı kalemi</th><th className="p-2 text-right">Miktar</th><th className="p-2 text-right">İşçi-gün</th><th className="p-2 text-right">Tutar</th></tr>
            </thead>
            <tbody className="divide-y">
              {okunan.faaliyetler.map((f) => {
                const tutar = faaliyetTutari(f, fiyatlar);
                const k = fiyatlar.find((x) => x.id === f.kalemId);
                return (
                  <tr key={f.id} className={cn(f.haric && "opacity-50")}>
                    <td className="p-2"><input type="checkbox" className="size-5" aria-label="Hesaba kat" checked={!f.haric} onChange={(e) => guncelle(f.id, { haric: !e.target.checked })} /></td>
                    <td className="max-w-[240px] p-2"><div className="truncate font-medium" title={f.ad}>{f.ad}</div>{f.dosyaMaliyeti ? <Badge variant="outline">Dosyada maliyet var</Badge> : null}</td>
                    <td className="p-2 whitespace-nowrap text-muted-foreground">{kisaTarih(f.baslangic)} – {kisaTarih(f.bitis)}</td>
                    <td className="p-2">
                      <NativeSelect aria-label="Fiyat kartı kalemi" value={f.kalemId ?? ""} onChange={(e) => guncelle(f.id, { kalemId: e.target.value || undefined, birim: fiyatlar.find((x) => x.id === e.target.value)?.birim ?? f.birim })} className="h-10 text-sm">
                        <option value="">Eşleşmedi</option>
                        {fiyatlar.map((x) => <option key={x.id} value={x.id}>{x.ad}</option>)}
                      </NativeSelect>
                    </td>
                    <td className="p-2">
                      <div className="flex items-center justify-end gap-1">
                        <Input aria-label="Miktar" inputMode="decimal" value={f.miktar ?? ""} onChange={(e) => guncelle(f.id, { miktar: sayiOku(e.target.value) || undefined })} className="h-10 w-24 text-right tabular" />
                        <span className="w-10 text-xs text-muted-foreground">{k?.birim ?? f.birim ?? ""}</span>
                      </div>
                    </td>
                    <td className="p-2">
                      <Input aria-label="İşçi-gün" inputMode="decimal" value={f.isciGun ? Math.round(f.isciGun * 10) / 10 : ""} onChange={(e) => guncelle(f.id, { isciGun: sayiOku(e.target.value) || undefined })} className="ml-auto h-10 w-20 text-right tabular" />
                    </td>
                    <td className={cn("p-2 text-right font-semibold tabular whitespace-nowrap", !tutar && !f.haric && "text-warning")}>{tutar ? tlMetni(Math.round(tutar * 100)) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <div>Toplam: <b className="font-display text-lg">{kisaTL(Math.round(toplam * 100))}</b></div>
            {eksik > 0 && <div className="text-warning">{eksik} işin tutarı yok: kalem ya da miktar girin, ya da hesaba katmayın.</div>}
          </div>
          <Button size="lg" onClick={aktar} disabled={!dahil.length}><CheckCircle2 />Programa ve nakit tahminine aktar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Deneme için gerçekçi bir MS Project XML’i (MSPDI) üretir: bu aydan başlayan 3 aylık kaba inşaat */
function ornekMsProjectXml(bugun: string) {
  const [y, m] = bugun.split("-").map(Number);
  const t = (ay: number, gun: number) => { const d = new Date(Date.UTC(y, m - 1 + ay, gun)); return d.toISOString().slice(0, 10) + "T08:00:00"; };
  const isler: [string, string, string, number?][] = [
    ["7. kat kolon ve perde kalıbı (640 m²)", t(0, 18), t(1, 2)],
    ["7. kat demir bağlama (48 ton)", t(1, 3), t(1, 10)],
    ["7. kat beton dökümü C30 (210 m³)", t(1, 12), t(1, 12)],
    ["3. ve 4. kat duvar örümü (900 m²)", t(1, 5), t(1, 28)],
    ["8. kat döşeme kalıbı (1800 m²)", t(1, 14), t(1, 24)],
    ["8. kat demir (52 ton)", t(1, 20), t(2, 3)],
    ["8. kat beton dökümü C30 (220 m³)", t(2, 5), t(2, 5)],
    ["1. ve 2. kat iç sıva (2400 m²)", t(2, 1), t(2, 26)],
    ["Islak hacim su yalıtımı (380 m²)", t(2, 10), t(2, 20)],
    ["Kaba inşaat bitti (kilometre taşı)", t(2, 27), t(2, 27)],
  ];
  const isler2: typeof isler = [...isler.slice(0, 9), ["Saha genel işçiliği (şantiye ekibi)", t(1, 1), t(1, 27)], ...isler.slice(9)];
  const gorevler = isler2.map(([ad, bas, bit], i) => `<Task><UID>${i + 1}</UID><Name>${ad}</Name><Start>${bas}</Start><Finish>${bit}</Finish><PercentComplete>0</PercentComplete><Summary>0</Summary><Milestone>${ad.includes("kilometre") ? 1 : 0}</Milestone></Task>`).join("");
  // Kaynaklar: 1 = iş gücü. Atama süresi (Work) saat olarak yazılır: işçi × gün × 8 saat.
  const saat = (isci: number, gun: number) => `PT${isci * gun * 8}H0M0S`;
  const kaynaklar = `<Resources><Resource><UID>1</UID><Name>Şantiye işçi ekibi</Name><Type>1</Type></Resource><Resource><UID>2</UID><Name>Kule vinç</Name><Type>1</Type></Resource></Resources>`;
  const suGorevi = isler2.findIndex(([ad]) => ad.includes("su yalıtımı")) + 1;
  const sahaGorevi = isler2.findIndex(([ad]) => ad.includes("Saha genel")) + 1;
  const atamalar = `<Assignments><Assignment><UID>1</UID><TaskUID>${suGorevi}</TaskUID><ResourceUID>1</ResourceUID><Work>${saat(6, 8)}</Work></Assignment><Assignment><UID>2</UID><TaskUID>${sahaGorevi}</TaskUID><ResourceUID>1</ResourceUID><Work>${saat(40, 22)}</Work></Assignment><Assignment><UID>3</UID><TaskUID>${sahaGorevi}</TaskUID><ResourceUID>2</ResourceUID><Work>${saat(1, 22)}</Work></Assignment></Assignments>`;
  return `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><Name>Kartal B Blok</Name><Tasks><Task><UID>0</UID><Name>Kartal B Blok</Name><Start>${t(0, 18)}</Start><Finish>${t(2, 27)}</Finish><Summary>1</Summary></Task>${gorevler}</Tasks>${kaynaklar}${atamalar}</Project>`;
}
