import * as React from "react";

/**
 * Modül başına küçük veri deposu (Aşama 2'de Supabase tablolarına taşınacak).
 * DurumSaglayici'yi şişirmeden modüller birbirinin verisini okuyabilsin diye var:
 * ör. satın almada teslim alınan malzeme stoğa girer, onaylı sipariş nakit tahminine düşer.
 *
 * `istemcide`: örnek tarihleri bugüne kaydırmak gibi yalnızca tarayıcıda yapılacak ilk hazırlık.
 * Sunucu çiziminde ve hidrasyonda `ilk` kullanılır; React ardından tarayıcıdaki değerle yeniden çizer.
 */
export type Depo<T> = {
  al: () => T;
  sunucu: () => T;
  ayarla: (f: (eski: T) => T) => void;
  abone: (dinleyici: () => void) => () => void;
};

export function depoOlustur<T>(ilk: T, istemcide?: (ilk: T) => T): Depo<T> {
  let deger: T | undefined;
  const dinleyiciler = new Set<() => void>();
  const al = () => {
    if (deger === undefined) deger = istemcide ? istemcide(ilk) : ilk;
    return deger;
  };
  return {
    al,
    sunucu: () => ilk,
    ayarla: (f) => {
      deger = f(al());
      dinleyiciler.forEach((d) => d());
    },
    abone: (d) => {
      dinleyiciler.add(d);
      return () => {
        dinleyiciler.delete(d);
      };
    },
  };
}

export function useDepo<T>(d: Depo<T>) {
  return React.useSyncExternalStore(d.abone, d.al, d.sunucu);
}

/**
 * Türkçe klavyeden girilen sayılar: "1.250,5" → 1250.5 · "5.200" → 5200 · "2.400.000" → 2400000 · "12.5" → 12.5
 * Virgül varsa ondalık ayracıdır; virgül yoksa üçlü gruplanmış noktalar binlik ayracı sayılır.
 */
export function sayiOku(v: string) {
  const t = v.trim().replace(/[\s₺]/g, "").replace(/TL$/i, "");
  if (!t) return 0;
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, "")) : Number(t);
  return Number.isFinite(n) ? n : 0;
}
