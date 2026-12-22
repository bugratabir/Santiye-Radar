import type { BirimFiyat } from "./hesap";
import type { PlanSatiri } from "./hesap";
import type { AylikProgram } from "./is-programi";
import { santiyeListesi, TAHMIN_AYLARI, type Santiye } from "./ornek-veri";
import { planDeposu } from "./plan";
import { tahminDokumu } from "./tahmin-motoru";

/**
 * Şantiye bazlı 3 aylık nakit ihtiyacı (TL). Her ay için o ayın planı ya da yüklenen iş programı
 * fiyat kartıyla hesaplanır (bkz. tahmin-motoru.ts). Planı ve programı olmayan ay 0 görünür; sabit çarpanla tahmin uydurulmaz.
 */
export function nakitTahmini(
  fiyatlar: BirimFiyat[],
  liste: Santiye[] = santiyeListesi(),
  planlar: Record<string, PlanSatiri[]> = planDeposu.al(),
  programlar: AylikProgram[] = [],
) {
  const dokum = tahminDokumu(fiyatlar, liste, planlar, programlar);
  const santiyeler = dokum.map((d) => ({ santiye: d.santiye, aylar: d.aylar.map((a) => Math.round(a.toplamKurus / 100)), dokum: d.aylar }));
  const toplam = TAHMIN_AYLARI.map((_, i) => santiyeler.reduce((a, x) => a + x.aylar[i], 0));
  const grafik = TAHMIN_AYLARI.map((ay, i) => {
    const satir: Record<string, number | string> = { ay: ay.split(" ")[0] };
    santiyeler.forEach((x) => (satir[x.santiye.id] = x.aylar[i]));
    return satir;
  });
  return { santiyeler, toplam, grafik };
}
