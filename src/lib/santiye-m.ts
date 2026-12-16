/**
 * Şantiye-M (Bakanlığın elektronik şantiye defteri) uyumu.
 *
 * Şantiye-M’in açık bir API’si yok: şef kayıtları Bakanlığın "Şantiyem" mobil uygulamasına kendi e-Devlet
 * kimliğiyle girer ve doğruluğundan kişisel olarak sorumludur. Bu yüzden ŞantiyeRadar raporu oraya
 * GÖNDERMEZ; Şantiye-M’in istediği alanları aynı düzende toplar, metni ve fotoğrafları aktarmaya hazırlar,
 * girilip girilmediğini takip eder. Kurallar Bakanlığın "Şantiyem Mobil Uygulama Kullanıcı Kılavuzu"ndan:
 * - Zorunlu: tarih, hava durumu, sıcaklık, 1-5 fotoğraf (yüklerken konum alınır), açıklama
 * - Açıklama: çalışılan mahal, kat ve kot; yapılan iş, ilerleme ve engeller
 * - En fazla 7 gün geriye kayıt girilir, ileri tarih girilemez, düzeltme yalnızca aynı gün yapılır
 */
import { HAVA_ADLARI, gunEkle, gunFarki, type GunlukRapor, type Santiye } from "./ornek-veri";

export const SANTIYE_M_GERI_GUN = 7;
export const SANTIYE_M_EN_AZ_FOTO = 1;
export const SANTIYE_M_EN_COK_FOTO = 5;

/** Şantiye-M açıklama alanına yapıştırılacak metin */
export function santiyeMMetni(r: Pick<GunlukRapor, "mahal" | "not" | "isci" | "engel" | "malzeme">) {
  const satirlar = [
    r.mahal?.trim() && `Çalışılan yer: ${r.mahal.trim()}`,
    `Yapılan iş ve ilerleme: ${r.not.trim() || "-"}`,
    `Çalışan: ${r.isci} kişi`,
    r.engel?.trim() && !/^yok$/i.test(r.engel.trim()) && `Engel / gecikme: ${r.engel.trim()}`,
    r.malzeme?.trim() && !/^yok$/i.test(r.malzeme.trim()) && `Gelen malzeme: ${r.malzeme.trim()}`,
  ];
  return satirlar.filter(Boolean).join("\n");
}

/** Şantiye-M’de de görülecek alanların kısa özeti (kontrol için) */
export function santiyeMOzet(r: GunlukRapor) {
  return `${HAVA_ADLARI[r.hava]}${r.sicaklik !== undefined ? `, ${r.sicaklik} °C` : ""}`;
}

export type SantiyeMDurumu =
  | { tur: "girildi" }
  | { tur: "bekliyor"; kalanGun: number } // kalanGun: Şantiye-M’e girmek için kaç gün kaldı (0 = bugün son gün)
  | { tur: "suresi-doldu" }
  | { tur: "ileri-tarih" };

export function santiyeMDurumu(r: Pick<GunlukRapor, "tarih" | "santiyeM">, bugun: string): SantiyeMDurumu {
  if (r.santiyeM?.girildi) return { tur: "girildi" };
  const gecen = gunFarki(r.tarih, bugun);
  if (gecen < 0) return { tur: "ileri-tarih" };
  if (gecen > SANTIYE_M_GERI_GUN) return { tur: "suresi-doldu" };
  return { tur: "bekliyor", kalanGun: SANTIYE_M_GERI_GUN - gecen };
}

export type GunDurumu = "girildi" | "bekliyor" | "rapor-yok" | "calisilmadi" | "bugun";
export type SeritGunu = { tarih: string; durum: GunDurumu; rapor?: GunlukRapor; kalanGun: number };

/**
 * Son 7 günün (bugün dahil) Şantiye-M durumu. Bugün için rapor yoksa "bugun" döner (henüz gecikme değil).
 * Çalışılmayan günler Şantiye-M’de de "Çalışılmayan Günleri Seç" ile işaretlenir.
 */
export function uyumSeridi(santiyeId: string, raporlar: GunlukRapor[], calisilmayan: string[], bugun: string): SeritGunu[] {
  const gunler: SeritGunu[] = [];
  for (let i = SANTIYE_M_GERI_GUN - 1; i >= 0; i--) {
    const tarih = gunEkle(bugun, -i);
    const rapor = raporlar.find((r) => r.santiyeId === santiyeId && r.tarih === tarih);
    const kalanGun = SANTIYE_M_GERI_GUN - i;
    let durum: GunDurumu;
    if (rapor) durum = rapor.santiyeM?.girildi ? "girildi" : "bekliyor";
    else if (calisilmayan.includes(tarih)) durum = "calisilmadi";
    else durum = i === 0 ? "bugun" : "rapor-yok";
    gunler.push({ tarih, durum, rapor, kalanGun });
  }
  return gunler;
}

/** Eksik gün sayısı: rapor var ama girilmemiş + rapor hiç yok (bugün hariç) */
export function eksikGunSayisi(serit: SeritGunu[]) {
  return serit.filter((g) => g.durum === "bekliyor" || g.durum === "rapor-yok").length;
}

/** Süresi 2 gün içinde dolacak eksik gün var mı? */
export function acilEksik(serit: SeritGunu[]) {
  return serit.some((g) => (g.durum === "bekliyor" || g.durum === "rapor-yok") && g.kalanGun <= 2);
}

const ANDROID_PAKET = "com.santiyem";
export const SANTIYEM_IOS = "https://apps.apple.com/tr/app/santiyem/id6743222266";
export const SANTIYEM_ANDROID = `https://play.google.com/store/apps/details?id=${ANDROID_PAKET}`;

/**
 * Şantiyem uygulamasını açan adres. Uygulamanın bilinen bir derin bağlantısı (deep link) yok:
 * Android’de intent ile açmayı dener, olmazsa Play Store sayfası açılır (yüklüyse "Aç" düğmesi çıkar).
 * iPhone’da App Store sayfası açılır, yüklüyse oradan "Aç".
 */
export function santiyemAdresi(userAgent: string) {
  if (/android/i.test(userAgent)) {
    return `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${ANDROID_PAKET};S.browser_fallback_url=${encodeURIComponent(SANTIYEM_ANDROID)};end`;
  }
  return SANTIYEM_IOS;
}

/** Şantiye-M’de doğru işi bulmak için yol tarifi */
export function santiyemYolu(s?: Pick<Santiye, "ruhsatNo">) {
  return `Şantiyem → Şantiye Defteri → Aktif İşler → ${s?.ruhsatNo ? `ruhsat ${s.ruhsatNo}` : "ruhsatı seçin"} → Günlük Rapor`;
}
