"use client";
/**
 * "Bu tutar nasıl çıktı?" penceresi: nakit tahmininin hangi işten, hangi fiyat kartı kaleminden,
 * hangi çarpımla oluştuğunu şantiye ve ay bazında gösterir.
 */
import * as React from "react";
import { AlertTriangle, Calculator, FileSpreadsheet, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useDepo } from "@/lib/depo";
import { fmtKurusTam, fmtMilyon } from "@/lib/hesap";
import { ayAdi } from "@/lib/is-programi";
import { planDeposu } from "@/lib/plan";
import { tahminDokumu } from "@/lib/tahmin-motoru";
import { useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";

export function TahminAciklamaButonu({ santiyeId, className }: { santiyeId?: string; className?: string }) {
  const [acik, setAcik] = React.useState(false);
  return (
    <>
      <Button variant="outline" size="sm" className={className} onClick={() => setAcik(true)}>
        <Calculator />Bu tutar nasıl çıktı?
      </Button>
      {acik && <TahminAciklamaPenceresi santiyeId={santiyeId} kapat={() => setAcik(false)} />}
    </>
  );
}

function TahminAciklamaPenceresi({ santiyeId, kapat }: { santiyeId?: string; kapat: () => void }) {
  const { fiyatlar, programlar, santiyeler } = useDurum();
  const planlar = useDepo(planDeposu);
  const dokum = React.useMemo(() => tahminDokumu(fiyatlar, santiyeler, planlar, programlar), [fiyatlar, santiyeler, planlar, programlar]);
  const [secSantiye, setSecSantiye] = React.useState(santiyeId ?? dokum[0]?.santiye.id ?? "");
  const [ayNo, setAyNo] = React.useState(0);
  const santiye = dokum.find((d) => d.santiye.id === secSantiye) ?? dokum[0];
  const ay = santiye?.aylar[ayNo];
  const imalat = ay?.satirlar.filter((s) => s.tur === "imalat").reduce((a, s) => a + s.tutarKurus, 0) ?? 0;
  const iscilik = ay?.satirlar.filter((s) => s.tur === "iscilik").reduce((a, s) => a + s.tutarKurus, 0) ?? 0;

  return (
    <Dialog open onOpenChange={(a) => !a && kapat()}>
      <DialogContent className="max-w-4xl">
        <DialogTitle>Bu tutar nasıl çıktı?</DialogTitle>
        <DialogDescription>
          Tutarlar yapay zekayla değil, düz çarpmayla hesaplanır: metraj × birim fiyat (+ fire) ve işçi-gün × yevmiye. Fiyatlar Ayarlar’daki firma birim fiyat kartından gelir.
        </DialogDescription>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ta-santiye">Şantiye</Label>
            <NativeSelect id="ta-santiye" value={santiye?.santiye.id} onChange={(e) => setSecSantiye(e.target.value)}>
              {dokum.map((d) => <option key={d.santiye.id} value={d.santiye.id}>{d.santiye.ad}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label>Ay</Label>
            <div className="grid grid-cols-3 gap-2">
              {santiye?.aylar.map((a, i) => (
                <button key={a.ay} type="button" aria-pressed={i === ayNo} onClick={() => setAyNo(i)}
                  className={cn("rounded-xl border-2 px-2 py-2 text-left text-sm", i === ayNo ? "border-primary bg-primary/10" : "border-border bg-card")}>
                  <div className="font-semibold">{ayAdi(a.ay).split(" ")[0]}</div>
                  <div className="text-xs text-muted-foreground tabular">{a.kaynak === "yok" ? "Veri yok" : fmtMilyon(a.toplamKurus / 100)}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {ay && (
          <div className="mt-4 space-y-3">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {ay.kaynak === "plan" && <><ListChecks className="size-4 text-primary" /><b>Gelecek Ay Planı</b> esas alındı.{ay.programDaVar && <span className="text-muted-foreground">Bu ay için iş programı da yüklü, ama elle girilen plan önceliklidir.</span>}</>}
              {ay.kaynak === "is-programi" && <><FileSpreadsheet className="size-4 text-primary" /><b>İş programı</b> esas alındı: {ay.dosyaAdi}</>}
              {ay.kaynak === "yok" && <><AlertTriangle className="size-4 text-warning" />{ayAdi(ay.ay)} için ne plan girilmiş ne de iş programı yüklenmiş. Tahmin uydurulmaz, bu ay 0 görünür. İş programı ekranından dosya yükleyin ya da Gelecek Ay Planı’nı doldurun.</>}
            </p>

            {ay.satirlar.length > 0 && (
              <div className="max-h-[42dvh] overflow-auto rounded-xl border">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground shadow-[0_1px_0_var(--border)]">
                    <tr><th className="p-2">İş</th><th className="p-2">Fiyat kalemi</th><th className="p-2">Hesap</th><th className="p-2 text-right">Tutar</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {ay.satirlar.map((s) => (
                      <tr key={s.id}>
                        <td className="max-w-[220px] p-2 font-medium">{s.ad}{s.tur === "iscilik" && <Badge variant="outline" className="ml-1.5">İşçilik</Badge>}</td>
                        <td className="p-2 text-muted-foreground">{s.kalem}</td>
                        <td className="p-2 tabular">{s.formul}</td>
                        <td className="p-2 text-right font-semibold tabular whitespace-nowrap">{fmtKurusTam(s.tutarKurus)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {ay.eksikler.length > 0 && (
              <div className="rounded-xl bg-warning/10 p-3 text-sm">
                <div className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle className="size-4 text-warning" />{ay.eksikler.length} işin tutarı hesaba girmedi</div>
                <ul className="space-y-0.5 text-muted-foreground">
                  {ay.eksikler.map((e) => <li key={e.id}>{e.ad}: {e.neden}</li>)}
                </ul>
              </div>
            )}

            {ay.satirlar.length > 0 && (
              <dl className="ml-auto max-w-xs space-y-1 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Malzeme ve imalat</dt><dd className="tabular">{fmtKurusTam(imalat)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">İşçilik (yevmiye)</dt><dd className="tabular">{fmtKurusTam(iscilik)}</dd></div>
                <div className="flex justify-between gap-3 border-t pt-1.5 font-display text-lg font-bold"><dt>{ayAdi(ay.ay)} toplamı</dt><dd className="tabular">{fmtKurusTam(ay.toplamKurus)}</dd></div>
                <div className="text-right text-xs text-muted-foreground">KDV hariç</div>
              </dl>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
