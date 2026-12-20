/**
 * Aylık iş planları (Gelecek Ay Planı ekranı): şantiye + ay başına plan satırları.
 * Cihaza kaydedilir; panel, şantiye kartları, nakit akışı ve tahmin buradan okur.
 */
import { depoOlustur } from "./depo";
import type { PlanSatiri } from "./hesap";
import { PLANLAR, PLAN_AYI, TAHMIN_AYLARI } from "./ornek-veri";

/** Tahmin edilen aylar (YYYY-MM), TAHMIN_AYLARI ile aynı sırada */
export const TAHMIN_AY_ANAHTARLARI = TAHMIN_AYLARI.map((_, i) => {
  const [y, m] = PLAN_AYI.split("-").map(Number);
  const d = new Date(y, m - 1 + i, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
});

export const planAnahtari = (santiyeId: string, ay: string) => `${santiyeId}|${ay}`;

export const planDeposu = depoOlustur<Record<string, PlanSatiri[]>>(
  Object.fromEntries(Object.entries(PLANLAR).map(([s, l]) => [planAnahtari(s, PLAN_AYI), l])),
  undefined,
  "sr-planlar",
);

/** Şantiyenin o ay için girilmiş plan satırları (yoksa boş) */
export const planAl = (santiyeId: string, ay: string = PLAN_AYI, planlar = planDeposu.al()) => planlar[planAnahtari(santiyeId, ay)] ?? [];

/** Şantiyenin plan girilmiş ayları */
export const planliAylar = (santiyeId: string, planlar = planDeposu.al()) =>
  Object.entries(planlar).filter(([k, l]) => k.startsWith(santiyeId + "|") && l.length).map(([k]) => k.split("|")[1]).sort();

export function planKaydet(santiyeId: string, ay: string, satirlar: PlanSatiri[]) {
  planDeposu.ayarla((p) => ({ ...p, [planAnahtari(santiyeId, ay)]: satirlar }));
}
