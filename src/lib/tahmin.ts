import { planHesapla, type BirimFiyat } from "./hesap";
import { santiyeListesi, SONRAKI_AY_CARPANI, TAHMIN_AYLARI, type Santiye } from "./ornek-veri";
import { TAHMIN_AY_ANAHTARLARI, planAl, planDeposu } from "./plan";

/**
 * Şantiye bazlı 3 aylık nakit ihtiyacı (TL). O ay için plan girildiyse plan esas alınır;
 * girilmediyse ilk ayın planı örnek ölçekle (yalnızca örnek şantiyelerde) uzatılır.
 */
export function nakitTahmini(fiyatlar: BirimFiyat[], liste: Santiye[] = santiyeListesi(), planlar = planDeposu.al()) {
  const santiyeler = liste.map((s) => {
    const tutar = (ay: string) => planHesapla(planAl(s.id, ay, planlar), fiyatlar).genelToplamKurus / 100;
    const ilk = tutar(TAHMIN_AY_ANAHTARLARI[0]);
    const carpan = SONRAKI_AY_CARPANI[s.id] ?? [1, 0, 0];
    const aylar = TAHMIN_AY_ANAHTARLARI.map((ay, i) => (planAl(s.id, ay, planlar).length ? Math.round(tutar(ay)) : Math.round(ilk * carpan[i])));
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
