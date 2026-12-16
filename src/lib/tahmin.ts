import { planHesapla, type BirimFiyat } from "./hesap";
import { PLANLAR, SANTIYELER, SONRAKI_AY_CARPANI, TAHMIN_AYLARI, type Santiye } from "./ornek-veri";

/** Şantiye bazlı 3 aylık nakit ihtiyacı (TL). Ocak = plan, sonraki aylar = ölçek. */
export function nakitTahmini(fiyatlar: BirimFiyat[], liste: Santiye[] = SANTIYELER) {
  const santiyeler = liste.map((s) => {
    const ocak = planHesapla(PLANLAR[s.id] ?? [], fiyatlar).genelToplamKurus / 100;
    const aylar = (SONRAKI_AY_CARPANI[s.id] ?? [1, 1, 1]).map((c) => Math.round(ocak * c));
    return { santiye: s, aylar };
  });
  const toplam = TAHMIN_AYLARI.map((_, i) => santiyeler.reduce((a, x) => a + x.aylar[i], 0));
  const grafik = TAHMIN_AYLARI.map((ay, i) => {
    const satir: Record<string, number | string> = { ay: ay.split(" ")[0] };
    santiyeler.forEach((x) => (satir[x.santiye.id] = x.aylar[i]));
    return satir;
  });
  return { santiyeler, toplam, grafik };
}
