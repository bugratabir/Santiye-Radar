/**
 * Bir işin (faaliyetin) tutarını hesaplar. Saf JavaScript, kuruş cinsinden tam sayı; yapay zeka kullanılmaz.
 *
 *  İmalat / malzeme : miktar × birim fiyat (+ fire payı)          ← fiyat kartından
 *  İşçilik          : işçi-gün × ortalama yevmiye                  ← işçi-gün dosyadaki kaynak atamalarından gelir
 *
 * Dosyada o işin maliyeti varsa o kullanılır (kaynak maliyeti zaten içindedir), işçilik ayrıca eklenmez.
 * Eşleşen fiyat kartı kalemi zaten işçilik fiyatıysa (ör. "Duvar Örme İşçiliği m²") yevmiye eklenmez: çift sayım olur.
 */
import { fmtSayi, fmtTL, type BirimFiyat } from "./hesap";
import { gunFarki } from "./is-programi";

export type HesapGirdisi = {
  baslangic: string;
  bitis: string;
  miktar?: number;
  kalemId?: string;
  /** Dosyadaki maliyet (TL) */
  dosyaMaliyeti?: number;
  /** Dosyadaki kaynak atamalarından: toplam işçi-gün */
  isciGun?: number;
};

export type HesapSonucu = {
  imalatKurus: number;
  iscilikKurus: number;
  toplamKurus: number;
  /** "450 m² × 480 ₺" gibi okunur açıklama */
  imalatFormul?: string;
  iscilikFormul?: string;
  kalem?: BirimFiyat;
  /** Tutar hesaplanamadıysa ya da bilgi vermek gerekiyorsa kısa Türkçe uyarılar */
  uyarilar: string[];
};

const kurus = (tl: number) => Math.round(tl * 100);

/** Ortalama işçi yevmiyesi kalemi */
export const yevmiyeKalemi = (fiyatlar: BirimFiyat[]) =>
  fiyatlar.find((f) => f.id === "yevmiye") ?? fiyatlar.find((f) => f.kategori === "iscilik" && f.birim === "gün");

/** İki tarih arasındaki çalışma günü (pazar hariç, en az 1) */
export function calismaGunu(bas: string, bit: string) {
  let n = 0;
  const [y, m, g] = bas.split("-").map(Number);
  const toplam = gunFarki(bas, bit) + 1;
  for (let i = 0; i < toplam; i++) if (new Date(Date.UTC(y, m - 1, g + i)).getUTCDay() !== 0) n++;
  return Math.max(1, n);
}

export function faaliyetHesabi(f: HesapGirdisi, fiyatlar: BirimFiyat[]): HesapSonucu {
  const uyarilar: string[] = [];
  const kalem = fiyatlar.find((x) => x.id === f.kalemId);
  let imalatKurus = 0;
  let imalatFormul: string | undefined;

  if (f.dosyaMaliyeti) {
    imalatKurus = kurus(f.dosyaMaliyeti);
    imalatFormul = "Dosyadaki maliyet";
  } else if (kalem && f.miktar) {
    const net = Math.round(f.miktar * kurus(kalem.fiyat));
    const fire = Math.round((net * kalem.fireOrani) / 100);
    imalatKurus = net + fire;
    imalatFormul = `${fmtSayi(f.miktar)} ${kalem.birim} × ${fmtTL(kalem.fiyat)}${kalem.fireOrani ? ` + %${fmtSayi(kalem.fireOrani)} fire` : ""}`;
  } else if (!kalem && f.miktar) {
    uyarilar.push("Fiyat kartında karşılığı seçilmedi");
  } else if (kalem && !f.miktar) {
    uyarilar.push("Miktar girilmedi");
  }

  let iscilikKurus = 0;
  let iscilikFormul: string | undefined;
  const yev = yevmiyeKalemi(fiyatlar);
  if (f.isciGun && f.isciGun > 0) {
    if (f.dosyaMaliyeti) {
      // Dosya maliyeti kaynak maliyetini de içerir
    } else if (kalem?.kategori === "iscilik") {
      // Birim fiyat zaten işçilik: yevmiye eklenmez
    } else if (!yev) {
      uyarilar.push("Fiyat kartında işçi yevmiyesi yok");
    } else {
      iscilikKurus = Math.round(f.isciGun * kurus(yev.fiyat));
      const gun = calismaGunu(f.baslangic, f.bitis);
      const ort = Math.max(1, Math.round(f.isciGun / gun));
      iscilikFormul = `${fmtSayi(Math.round(f.isciGun * 10) / 10)} işçi-gün (yaklaşık ${ort} işçi × ${gun} gün) × ${fmtTL(yev.fiyat)} yevmiye`;
    }
  }

  if (!imalatKurus && !iscilikKurus && !uyarilar.length) uyarilar.push("Tutar hesaplanamadı: kalem ve miktar ya da işçi bilgisi yok");
  return { imalatKurus, iscilikKurus, toplamKurus: imalatKurus + iscilikKurus, imalatFormul, iscilikFormul, kalem, uyarilar };
}
