import * as React from "react";
import { kaliciHazir, kaliciOku, kaliciYaz } from "./kalici";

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

/** Kalıcı depoların listesi (veri sıfırlanınca bellekteki değerler de bırakılsın diye) */
const kaliciDepolar: { sifirla: () => void }[] = [];
export function depolariSifirla() {
  kaliciDepolar.forEach((d) => d.sifirla());
}

/**
 * `anahtar` verilirse depo cihaza kaydedilir (lib/kalici.ts): sayfa yenilenince kaybolmaz.
 * İlk açılışta (kayıt yoksa) örnek veri yazılır; tarihler o gün bir kez bugüne kaydırılıp öyle saklanır.
 */
export function depoOlustur<T>(ilk: T, istemcide?: (ilk: T) => T, anahtar?: string): Depo<T> {
  let deger: T | undefined;
  let gecici: T | undefined;
  const dinleyiciler = new Set<() => void>();
  const al = () => {
    if (deger !== undefined) return deger;
    if (anahtar && typeof window !== "undefined") {
      const kayitli = kaliciOku<T>(anahtar);
      if (kayitli !== undefined) return (deger = kayitli);
      // Kayıtlar henüz okunmadıysa geçici değer döner (KaliciKapi bunu önler)
      if (!kaliciHazir()) return (gecici ??= istemcide ? istemcide(ilk) : ilk);
      const yeni = gecici ?? (istemcide ? istemcide(ilk) : ilk);
      kaliciYaz(anahtar, yeni);
      return (deger = yeni);
    }
    return (deger = istemcide ? istemcide(ilk) : ilk);
  };
  if (anahtar) kaliciDepolar.push({ sifirla: () => { deger = undefined; dinleyiciler.forEach((d) => d()); } });
  return {
    al,
    sunucu: () => ilk,
    ayarla: (f) => {
      deger = f(al());
      if (anahtar) kaliciYaz(anahtar, deger);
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
