/**
 * ÖRNEK VERİ — Aşama 1 prototipi içindir. Supabase bağlanınca bu dosyadaki
 * sabitler veritabanı sorgularıyla değiştirilecek. Tüm kişi ve firma adları kurgudur.
 */
import type { BirimFiyat, ParaBirimi, PlanSatiri } from "./hesap";
import { depoOlustur } from "./depo";

export type Rol = "patron" | "muhasebe" | "sef";

export const ROL_ADLARI: Record<Rol, string> = {
  patron: "Patron",
  muhasebe: "Muhasebe",
  sef: "Şantiye Şefi",
};

const ORNEK_SIRKET = {
  id: "c_7f3a",
  ad: "Yıldız Yapı İnşaat Taahhüt Ltd. Şti.",
  kisaAd: "Yıldız Yapı",
  sehir: "İstanbul",
  vergiNo: "9480012345",
};

export type Durum = "yolunda" | "dikkat" | "risk";

export type Santiye = {
  id: string;
  ad: string;
  konum: string;
  tip: string;
  ilerleme: number; // %
  /** "sozlesme": sözleşme bedeli belli · "kesif": sözleşme yok, keşif tutarı esas alınır */
  bedelTuru: "sozlesme" | "kesif";
  sozlesmeBedeli: number; // paraBirimi cinsinden (bedelTuru'na göre sözleşme bedeli veya keşif tutarı)
  /** Sözleşme bedelinin para birimi. Harcamalar her zaman TL tutulur. */
  paraBirimi: ParaBirimi;
  /** Euro / Dolar şantiyelerde 1 birimin TL karşılığı (ilerleme hesabında kullanılır) */
  kur?: number;
  /** "elle": harcama elle girilir · "is-programi": iş programından gün gün hesaplanır */
  harcamaKaynagi: "elle" | "is-programi";
  harcanan: number; // TL (elle girilen değer)
  sefId: string;
  durum: Durum;
  bugunIsci: number;
  sonRapor: string;
  baslangic: string;
  bitis: string;
  /** Yapı ruhsatı no. Şantiye-M'de işler ruhsata göre seçilir; şef doğru işi bulsun diye gösterilir. */
  ruhsatNo?: string;
  /** Şantiyenin yaklaşık konumu. Telefon konumu alınamazsa hava durumu buradan alınır. */
  koordinat?: { lat: number; lon: number };
  /** Biten / bırakılan şantiye: listelerden ve tahminlerden düşer, kayıtları silinmez */
  arsiv?: boolean;
};

export const SANTIYELER: Santiye[] = [
  { id: "s1", ad: "Kartal Konut Projesi B Blok", konum: "İstanbul, Kartal", tip: "Konut · 12 kat · 48 daire", ilerleme: 46, bedelTuru: "sozlesme", harcamaKaynagi: "is-programi", sozlesmeBedeli: 186_000_000, paraBirimi: "TRY", harcanan: 79_400_000, sefId: "u3", durum: "yolunda", bugunIsci: 42, sonRapor: "Bugün 17:42", baslangic: "2026-03-02", bitis: "2027-11-30", ruhsatNo: "2026/0412", koordinat: { lat: 40.9061, lon: 29.1902 } },
  { id: "s2", ad: "Bornova Ofis ve Çarşı", konum: "İzmir, Bornova", tip: "Ticari · 6 kat", ilerleme: 72, bedelTuru: "sozlesme", harcamaKaynagi: "elle", sozlesmeBedeli: 94_500_000, paraBirimi: "TRY", harcanan: 71_900_000, sefId: "u4", durum: "dikkat", bugunIsci: 27, sonRapor: "Bugün 18:05", baslangic: "2025-10-14", bitis: "2027-05-31", ruhsatNo: "2025/1187", koordinat: { lat: 38.4622, lon: 27.2167 } },
  { id: "s3", ad: "Çayyolu Villa Sitesi", konum: "Ankara, Çankaya", tip: "Konut · 8 villa", ilerleme: 18, bedelTuru: "kesif", harcamaKaynagi: "is-programi", sozlesmeBedeli: 132_000_000, paraBirimi: "TRY", harcanan: 21_300_000, sefId: "u5", durum: "yolunda", bugunIsci: 31, sonRapor: "Dün 18:20", baslangic: "2026-08-03", bitis: "2028-02-28", ruhsatNo: "2026/0873", koordinat: { lat: 39.876, lon: 32.693 } },
  { id: "s4", ad: "Nilüfer Okul Ek Binası", konum: "Bursa, Nilüfer", tip: "Kamu · 3 kat · 12 derslik", ilerleme: 91, bedelTuru: "sozlesme", harcamaKaynagi: "elle", sozlesmeBedeli: 38_200_000, paraBirimi: "TRY", harcanan: 36_900_000, sefId: "u6", durum: "risk", bugunIsci: 14, sonRapor: "Bugün 16:58", baslangic: "2025-06-09", bitis: "2027-02-15", ruhsatNo: "2025/0356", koordinat: { lat: 40.214, lon: 28.987 } },
];

export type Kullanici = { id: string; ad: string; eposta: string; rol: Rol; santiyeId?: string; telefon: string; aktif: boolean };

export const KULLANICILAR: Kullanici[] = [
  { id: "u1", ad: "Ahmet Yıldız", eposta: "ahmet@yildizyapi.com.tr", rol: "patron", telefon: "0532 410 22 18", aktif: true },
  { id: "u2", ad: "Elif Şahin", eposta: "elif@yildizyapi.com.tr", rol: "muhasebe", telefon: "0533 287 64 90", aktif: true },
  { id: "u3", ad: "Murat Kaya", eposta: "murat@yildizyapi.com.tr", rol: "sef", santiyeId: "s1", telefon: "0542 318 77 05", aktif: true },
  { id: "u4", ad: "Emre Demir", eposta: "emre@yildizyapi.com.tr", rol: "sef", santiyeId: "s2", telefon: "0535 902 41 63", aktif: true },
  { id: "u5", ad: "Hasan Yılmaz", eposta: "hasan@yildizyapi.com.tr", rol: "sef", santiyeId: "s3", telefon: "0544 615 30 27", aktif: true },
  { id: "u6", ad: "Serkan Aydın", eposta: "serkan@yildizyapi.com.tr", rol: "sef", santiyeId: "s4", telefon: "0530 774 12 89", aktif: false },
];

/** Prototipte "Şantiye Şefi" rolüne geçince bu kullanıcı olarak görünür. */
export const DEMO_SEF_ID = "u3";

export const BIRIM_FIYATLAR: BirimFiyat[] = [
  { id: "beton-c30", ad: "C30 Hazır Beton", kategori: "malzeme", birim: "m³", fiyat: 4250, fireOrani: 3, guncelleme: "2026-12-02" },
  { id: "beton-c25", ad: "C25 Hazır Beton", kategori: "malzeme", birim: "m³", fiyat: 3980, fireOrani: 3, guncelleme: "2026-12-02" },
  { id: "demir", ad: "İnşaat Demiri (Ø8–Ø32)", kategori: "malzeme", birim: "ton", fiyat: 31800, fireOrani: 5, guncelleme: "2026-10-27" },
  { id: "tugla", ad: "Yatay Delikli Tuğla 13,5'luk", kategori: "malzeme", birim: "adet", fiyat: 9.4, fireOrani: 7, guncelleme: "2026-11-18" },
  { id: "cimento", ad: "Çimento (50 kg torba)", kategori: "malzeme", birim: "torba", fiyat: 295, fireOrani: 2, guncelleme: "2026-11-18" },
  { id: "seramik", ad: "Seramik Kaplama (malzeme + işçilik)", kategori: "malzeme", birim: "m²", fiyat: 1150, fireOrani: 8, guncelleme: "2026-11-25" },
  { id: "duvar-isc", ad: "Duvar Örme İşçiliği", kategori: "iscilik", birim: "m²", fiyat: 480, fireOrani: 0, guncelleme: "2026-11-25" },
  { id: "kalip-isc", ad: "Kalıp İşçiliği", kategori: "iscilik", birim: "m²", fiyat: 560, fireOrani: 0, guncelleme: "2026-11-25" },
  { id: "demir-isc", ad: "Demir Bağlama İşçiliği", kategori: "iscilik", birim: "ton", fiyat: 7200, fireOrani: 0, guncelleme: "2026-11-25" },
  { id: "siva-isc", ad: "İç Sıva İşçiliği", kategori: "iscilik", birim: "m²", fiyat: 390, fireOrani: 0, guncelleme: "2026-11-25" },
  { id: "boya-isc", ad: "İç Boya (malzeme + işçilik)", kategori: "iscilik", birim: "m²", fiyat: 165, fireOrani: 0, guncelleme: "2026-11-25" },
  { id: "kazi", ad: "Makineli Kazı ve Nakliye", kategori: "iscilik", birim: "m³", fiyat: 420, fireOrani: 0, guncelleme: "2026-11-20" },
  // Çizimden metraj için eklenen örnek kalemler (malzeme + işçilik birlikte; kendi fiyatlarınızla güncelleyin)
  { id: "beton-c16", ad: "C16 Grobeton", kategori: "malzeme", birim: "m³", fiyat: 3450, fireOrani: 3, guncelleme: "2026-12-12" },
  { id: "dolgu", ad: "Geri Dolgu (sıkıştırmalı)", kategori: "iscilik", birim: "m³", fiyat: 380, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "kuyu-temel", ad: "Kuyu Temel / Keson Kazık İmalatı", kategori: "iscilik", birim: "m³", fiyat: 9800, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "ankraj", ad: "Öngermeli Ankraj (delgi + halat + enjeksiyon)", kategori: "iscilik", birim: "m", fiyat: 2650, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "puskurtme", ad: "Püskürtme Beton (iksa yüzeyi)", kategori: "iscilik", birim: "m²", fiyat: 980, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "su-yalitim", ad: "Temel Su Yalıtımı (bitümlü membran)", kategori: "malzeme", birim: "m²", fiyat: 540, fireOrani: 10, guncelleme: "2026-12-12" },
  { id: "mantolama", ad: "Dış Cephe Isı Yalıtımı (mantolama)", kategori: "malzeme", birim: "m²", fiyat: 1350, fireOrani: 5, guncelleme: "2026-12-12" },
  { id: "cati", ad: "Çatı (ahşap konstrüksiyon + kiremit)", kategori: "malzeme", birim: "m²", fiyat: 2450, fireOrani: 5, guncelleme: "2026-12-12" },
  { id: "gazbeton", ad: "Gazbeton Duvar 20 cm (malzeme + işçilik)", kategori: "malzeme", birim: "m²", fiyat: 960, fireOrani: 5, guncelleme: "2026-12-12" },
  { id: "dis-siva", ad: "Dış Sıva", kategori: "iscilik", birim: "m²", fiyat: 520, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "sap", ad: "Şap (5 cm)", kategori: "iscilik", birim: "m²", fiyat: 390, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "parke", ad: "Laminat Parke (malzeme + işçilik)", kategori: "malzeme", birim: "m²", fiyat: 880, fireOrani: 6, guncelleme: "2026-12-12" },
  { id: "dis-boya", ad: "Dış Cephe Boyası", kategori: "iscilik", birim: "m²", fiyat: 270, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "asma-tavan", ad: "Alçıpan Asma Tavan", kategori: "malzeme", birim: "m²", fiyat: 740, fireOrani: 5, guncelleme: "2026-12-12" },
  { id: "mermer", ad: "Mermer Kaplama (merdiven, denizlik)", kategori: "malzeme", birim: "m²", fiyat: 2300, fireOrani: 8, guncelleme: "2026-12-12" },
  { id: "ic-kapi", ad: "İç Kapı (amerikan panel, takılı)", kategori: "malzeme", birim: "adet", fiyat: 6800, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "celik-kapi", ad: "Çelik Daire Kapısı", kategori: "malzeme", birim: "adet", fiyat: 18500, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "pencere", ad: "PVC Pencere (ısıcamlı)", kategori: "malzeme", birim: "m²", fiyat: 4300, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "korkuluk", ad: "Korkuluk (balkon, merdiven)", kategori: "malzeme", birim: "m", fiyat: 2900, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "vitrifiye", ad: "Vitrifiye Takımı (lavabo + klozet)", kategori: "malzeme", birim: "adet", fiyat: 9800, fireOrani: 0, guncelleme: "2026-12-12" },
  { id: "yevmiye", ad: "Ortalama İşçi Yevmiyesi", kategori: "iscilik", birim: "gün", fiyat: 2400, fireOrani: 0, guncelleme: "2026-12-01" },
  { id: "usta-yevmiye", ad: "Usta Yevmiyesi", kategori: "iscilik", birim: "gün", fiyat: 3600, fireOrani: 0, guncelleme: "2026-12-01" },
];

/** Gelecek ay (Ocak 2027) iş planları — şantiye bazlı */
export const GELECEK_AY = "Ocak 2027";
/** Gelecek Ay Planı ekranındaki maliyetlerin ait olduğu ay (YYYY-MM) */
export const PLAN_AYI = "2027-01";
export const TAHMIN_AYLARI = ["Ocak 2027", "Şubat 2027", "Mart 2027"];

export const PLANLAR: Record<string, PlanSatiri[]> = {
  s1: [
    { id: "p1", tip: "metraj", kalemId: "beton-c30", miktar: 600, not: "5, 6 ve 7. kat döşeme + perde" },
    { id: "p2", tip: "metraj", kalemId: "demir", miktar: 72 },
    { id: "p3", tip: "metraj", kalemId: "demir-isc", miktar: 72 },
    { id: "p4", tip: "metraj", kalemId: "kalip-isc", miktar: 1800 },
    { id: "p5", tip: "metraj", kalemId: "duvar-isc", miktar: 450, not: "2 kat duvar örümü" },
    { id: "p6", tip: "metraj", kalemId: "tugla", miktar: 14900 },
    { id: "p7", tip: "iscilik", isci: 100, gun: 22, yevmiyeKalemId: "yevmiye" },
  ],
  s2: [
    { id: "p1", tip: "metraj", kalemId: "duvar-isc", miktar: 1250 },
    { id: "p2", tip: "metraj", kalemId: "tugla", miktar: 41000 },
    { id: "p3", tip: "metraj", kalemId: "siva-isc", miktar: 2400 },
    { id: "p4", tip: "metraj", kalemId: "cimento", miktar: 620 },
    { id: "p5", tip: "iscilik", isci: 38, gun: 22, yevmiyeKalemId: "yevmiye" },
    { id: "p6", tip: "iscilik", isci: 6, gun: 22, yevmiyeKalemId: "usta-yevmiye" },
  ],
  s3: [
    { id: "p1", tip: "metraj", kalemId: "beton-c25", miktar: 320, not: "Villa 3–5 temel ve bodrum" },
    { id: "p2", tip: "metraj", kalemId: "demir", miktar: 38 },
    { id: "p3", tip: "metraj", kalemId: "demir-isc", miktar: 38 },
    { id: "p4", tip: "metraj", kalemId: "kalip-isc", miktar: 1100 },
    { id: "p5", tip: "iscilik", isci: 30, gun: 22, yevmiyeKalemId: "yevmiye" },
  ],
  s4: [
    { id: "p1", tip: "metraj", kalemId: "siva-isc", miktar: 900 },
    { id: "p2", tip: "metraj", kalemId: "cimento", miktar: 180 },
    { id: "p3", tip: "iscilik", isci: 14, gun: 18, yevmiyeKalemId: "yevmiye" },
  ],
};

/** Ocak planına göre Şubat ve Mart için kaba ölçek (Aşama 1 örneği). */
export const SONRAKI_AY_CARPANI: Record<string, [number, number, number]> = {
  s1: [1, 1.08, 1.15],
  s2: [1, 0.85, 0.6],
  s3: [1, 1.3, 1.45],
  s4: [1, 0.35, 0],
};

/** Son 6 ayın gerçekleşen harcaması (tüm şantiyeler, milyon TL) */
export const AYLIK_HARCAMA = [
  { ay: "Haz", beton: 4.4, demir: 3.7, iscilik: 7.1, diger: 1.8 },
  { ay: "Tem", beton: 5.5, demir: 4.8, iscilik: 7.8, diger: 2.1 },
  { ay: "Ağu", beton: 6.4, demir: 5.8, iscilik: 9.0, diger: 2.5 },
  { ay: "Eyl", beton: 7.1, demir: 5.1, iscilik: 9.7, diger: 2.3 },
  { ay: "Eki", beton: 6.0, demir: 4.4, iscilik: 9.2, diger: 2.8 },
  { ay: "Kas", beton: 5.1, demir: 4.6, iscilik: 8.7, diger: 2.5 },
];

export type Hava = "gunesli" | "bulutlu" | "yagmurlu" | "karli" | "ruzgarli";
export const HAVA_ADLARI: Record<Hava, string> = {
  gunesli: "Güneşli",
  bulutlu: "Bulutlu",
  yagmurlu: "Yağmurlu",
  karli: "Karlı",
  ruzgarli: "Rüzgârlı",
};

export type GunlukRapor = {
  id: string;
  santiyeId: string;
  tarih: string; // YYYY-MM-DD
  saat: string;
  sefId: string;
  isci: number;
  yevmiye: number;
  hava: Hava;
  not: string;
  fotoSayisi: number;
  /** Kağıt rapor fotoğrafı veya PDF olarak eklenen dosyalar */
  dosyalar?: string[];
  /** Hava sıcaklığı (°C). Şantiye-M'de zorunlu alan. */
  sicaklik?: number;
  /** Çalışılan mahal, kat ve kot (Şantiye-M açıklama kuralı) */
  mahal?: string;
  /** Engel, gecikme veya aksaklık */
  engel?: string;
  /** Bugün gelen malzeme (Şantiye-M'in malzeme alanı için) */
  malzeme?: string;
  /** Raporun girildiği andaki telefon konumu */
  konum?: { lat: number; lon: number };
  /** Şef raporu Bakanlığın Şantiye-M uygulamasına da girdi mi? */
  santiyeM?: { girildi: boolean; zaman?: string };
};

export const RAPORLAR: GunlukRapor[] = [
  { id: "r12", santiyeId: "s3", tarih: "2026-12-08", saat: "18:10", sefId: "u5", isci: 29, yevmiye: 2400, hava: "bulutlu", not: "Villa 2 temel betonu döküldü (46 m³). Villa 3 kazısı yeniden başladı.", fotoSayisi: 4, sicaklik: 8, mahal: "Villa 2 temel, Villa 3 kazı", malzeme: "46 m³ C25 hazır beton", santiyeM: { girildi: true, zaman: "18:24" } },
  { id: "r11", santiyeId: "s2", tarih: "2026-12-08", saat: "17:58", sefId: "u4", isci: 26, yevmiye: 2400, hava: "gunesli", not: "2. kat sıvası başladı (~180 m²). 4. kat tesisat boşlukları açıldı.", fotoSayisi: 3, sicaklik: 15, mahal: "2. kat iç sıva, 4. kat tesisat", santiyeM: { girildi: true, zaman: "18:09" } },
  { id: "r10", santiyeId: "s1", tarih: "2026-12-08", saat: "17:50", sefId: "u3", isci: 44, yevmiye: 2400, hava: "gunesli", not: "1. kat ıslak hacimlerde şap döküldü (yaklaşık 40 m²). 4. katta 60 m² iç duvar örüldü. 6. kat kolon kalıpları kuruluyor.", fotoSayisi: 5, sicaklik: 9, mahal: "B Blok 1. ve 4. kat, 6. kat kolonlar", santiyeM: { girildi: false } },
  { id: "r9", santiyeId: "s2", tarih: "2026-12-07", saat: "18:05", sefId: "u4", isci: 27, yevmiye: 2400, hava: "bulutlu", not: "3. kat iç duvarlar tamamlandı (~140 m²). Sıvacı ekip yarın 2. kata giriyor. Tuğla stoğu 2 gün yeter.", fotoSayisi: 4, sicaklik: 14, mahal: "3. kat iç bölmeler", malzeme: "Yok", santiyeM: { girildi: true, zaman: "18:20" } },
  { id: "r8", santiyeId: "s1", tarih: "2026-12-07", saat: "17:42", sefId: "u3", isci: 42, yevmiye: 2400, hava: "gunesli", not: "B blok 5. kat döşeme kalıbı %80 bitti. Demirciler yarın başlıyor. 18 m³ grobeton döküldü.", fotoSayisi: 6, sicaklik: 11, mahal: "B Blok 5. kat döşeme (+15,00)", engel: "Yok", santiyeM: { girildi: true, zaman: "17:58" } },
  { id: "r7", santiyeId: "s4", tarih: "2026-12-07", saat: "16:58", sefId: "u6", isci: 14, yevmiye: 2400, hava: "gunesli", not: "Derslik zeminlerinde şap bitti. Boya ekibi pazartesi başlayacak. Doğrama montajı için ölçü alındı.", fotoSayisi: 3, sicaklik: 12, mahal: "Zemin ve 1. kat derslikler", santiyeM: { girildi: false } },
  { id: "r6", santiyeId: "s3", tarih: "2026-12-06", saat: "18:20", sefId: "u5", isci: 31, yevmiye: 2400, hava: "yagmurlu", not: "Yağmur nedeniyle öğleden sonra kazı durdu. Villa 2 temel demiri bağlandı, kontrol bekleniyor.", fotoSayisi: 5, sicaklik: 7, mahal: "Villa 2 temel", engel: "Yağmur nedeniyle kazı durdu", santiyeM: { girildi: true, zaman: "18:31" } },
  { id: "r5", santiyeId: "s1", tarih: "2026-12-06", saat: "17:55", sefId: "u3", isci: 45, yevmiye: 2400, hava: "bulutlu", not: "120 m³ C30 beton döküldü (4. kat döşeme). Pompa 2 saat gecikti.", fotoSayisi: 8, sicaklik: 10, mahal: "B Blok 4. kat döşeme (+12,00)", engel: "Pompa 2 saat gecikti", malzeme: "120 m³ C30 hazır beton", santiyeM: { girildi: true, zaman: "18:02" } },
  { id: "r4", santiyeId: "s2", tarih: "2026-12-06", saat: "18:11", sefId: "u4", isci: 25, yevmiye: 2400, hava: "bulutlu", not: "Zemin kat dükkan bölmeleri örüldü. Elektrik tavaları geldi.", fotoSayisi: 2, sicaklik: 13, mahal: "Zemin kat dükkanlar", malzeme: "Elektrik kablo tavaları", santiyeM: { girildi: true, zaman: "18:15" } },
  { id: "r3c", santiyeId: "s1", tarih: "2026-12-05", saat: "17:48", sefId: "u3", isci: 43, yevmiye: 2400, hava: "gunesli", not: "6. kat perde kalıpları kuruldu. Döşeme demir siparişi verildi.", fotoSayisi: 3, sicaklik: 12, mahal: "B Blok 6. kat", santiyeM: { girildi: true, zaman: "17:48" } },
  { id: "r3b", santiyeId: "s2", tarih: "2026-12-05", saat: "18:02", sefId: "u4", isci: 24, yevmiye: 2400, hava: "bulutlu", not: "3. kat duvar örümü sürüyor (~120 m²).", fotoSayisi: 3, sicaklik: 14, mahal: "3. kat iç bölmeler", santiyeM: { girildi: true, zaman: "18:02" } },
  { id: "r3a", santiyeId: "s3", tarih: "2026-12-05", saat: "18:15", sefId: "u5", isci: 30, yevmiye: 2400, hava: "gunesli", not: "Villa 2 temel kalıbı tamamlandı.", fotoSayisi: 3, sicaklik: 9, mahal: "Villa 2 temel", santiyeM: { girildi: true, zaman: "18:15" } },
  { id: "r2c", santiyeId: "s1", tarih: "2026-12-04", saat: "17:40", sefId: "u3", isci: 41, yevmiye: 2400, hava: "bulutlu", not: "5. kat kolonları döküldü (34 m³).", fotoSayisi: 3, sicaklik: 11, mahal: "B Blok 5. kat kolonlar (+15,00)", santiyeM: { girildi: true, zaman: "17:40" } },
  { id: "r2b", santiyeId: "s2", tarih: "2026-12-04", saat: "18:00", sefId: "u4", isci: 25, yevmiye: 2400, hava: "yagmurlu", not: "Yağmur nedeniyle dış cephe işi durdu, iç duvar sürüyor.", fotoSayisi: 3, sicaklik: 12, mahal: "3. kat, dış cephe", santiyeM: { girildi: true, zaman: "18:00" } },
  { id: "r2a", santiyeId: "s3", tarih: "2026-12-04", saat: "18:12", sefId: "u5", isci: 28, yevmiye: 2400, hava: "gunesli", not: "Villa 2 temel demiri bağlanıyor.", fotoSayisi: 3, sicaklik: 8, mahal: "Villa 2 temel", santiyeM: { girildi: true, zaman: "18:12" } },
  { id: "r2d", santiyeId: "s4", tarih: "2026-12-04", saat: "16:50", sefId: "u6", isci: 15, yevmiye: 2400, hava: "bulutlu", not: "1. kat derslik sıvası bitti.", fotoSayisi: 3, sicaklik: 11, mahal: "1. kat derslikler", santiyeM: { girildi: true, zaman: "16:50" } },
  { id: "r1c", santiyeId: "s1", tarih: "2026-12-03", saat: "17:52", sefId: "u3", isci: 40, yevmiye: 2400, hava: "gunesli", not: "5. kat kolon demirleri kontrol edildi, kalıp kapatıldı.", fotoSayisi: 3, sicaklik: 13, mahal: "B Blok 5. kat kolonlar", santiyeM: { girildi: true, zaman: "17:52" } },
  { id: "r1b", santiyeId: "s2", tarih: "2026-12-03", saat: "18:06", sefId: "u4", isci: 23, yevmiye: 2400, hava: "gunesli", not: "Zemin kat dükkan döşemesi temizlendi, 3. kat duvar başladı.", fotoSayisi: 3, sicaklik: 15, mahal: "Zemin kat, 3. kat", santiyeM: { girildi: true, zaman: "18:06" } },
  { id: "r1a", santiyeId: "s3", tarih: "2026-12-03", saat: "18:18", sefId: "u5", isci: 27, yevmiye: 2400, hava: "bulutlu", not: "Villa 2 grobeton döküldü (12 m³).", fotoSayisi: 3, sicaklik: 9, mahal: "Villa 2 temel altı", santiyeM: { girildi: true, zaman: "18:18" } },
  { id: "r1d", santiyeId: "s4", tarih: "2026-12-03", saat: "16:45", sefId: "u6", isci: 15, yevmiye: 2400, hava: "gunesli", not: "Zemin kat derslik şapı döküldü.", fotoSayisi: 3, sicaklik: 12, mahal: "Zemin kat derslikler", santiyeM: { girildi: true, zaman: "16:45" } },
];

export type Seviye = "risk" | "dikkat" | "bilgi";

export type AiUyari = { id: string; santiyeId?: string; seviye: Seviye; baslik: string; detay: string; oneri: string };

export const AI_UYARILARI: AiUyari[] = [
  { id: "a1", santiyeId: "s4", seviye: "risk", baslik: "Bütçenin %97'si harcandı, iş %91'de", detay: "Kalan %9'luk iş için ₺1,3 Mn bütçe kaldı. Ocak planı tek başına ₺1,0 Mn tutuyor; boya ve doğrama henüz plana girmedi.", oneri: "Doğrama ve boya kalemlerini Ocak planına ekleyin, idareyle keşif artışı görüşün." },
  { id: "a2", santiyeId: "s1", seviye: "dikkat", baslik: "Beton tüketimi metrajın %6 üzerinde", detay: "Son 30 günde raporlara göre 412 m³ döküldü, projeye göre 389 m³ olmalıydı. Kartınızdaki %3 fire payını aşıyor.", oneri: "Santral irsaliyelerini pompa sayaçlarıyla karşılaştırın." },
  { id: "a3", santiyeId: "s2", seviye: "dikkat", baslik: "İşçi sayısı 3 gündür planın %25 altında", detay: "Plan 36 işçi diyor, raporlarda ortalama 26 işçi var. Bu tempoda duvar işi Ocak sonuna sarkar.", oneri: "Duvar taşeronuyla ekip takviyesini konuşun." },
  { id: "a4", seviye: "bilgi", baslik: "Demir fiyatınız 41 gündür güncellenmedi", detay: "Ocak tahminindeki ₺3,7 Mn demir harcaması 27 Ekim fiyatıyla hesaplandı.", oneri: "Birim fiyat kartında demir fiyatını güncelleyin." },
];

export type Bildirim = { id: string; tur: "rapor" | "butce" | "hatirlatma" | "ai"; baslik: string; metin: string; zaman: string; okundu: boolean; rol: Rol[] };

export const BILDIRIMLER: Bildirim[] = [
  { id: "b1", tur: "rapor", baslik: "Yeni günlük rapor", metin: "Emre Demir, Bornova Ofis ve Çarşı için raporunu gönderdi (27 işçi).", zaman: "18:05", okundu: false, rol: ["patron", "muhasebe"] },
  { id: "b2", tur: "rapor", baslik: "Yeni günlük rapor", metin: "Murat Kaya, Kartal Konut Projesi B Blok için raporunu gönderdi (42 işçi, 6 fotoğraf).", zaman: "17:42", okundu: false, rol: ["patron", "muhasebe"] },
  { id: "b3", tur: "butce", baslik: "Bütçe aşımı uyarısı", metin: "Nilüfer Okul Ek Binası bütçesinin %97'sine ulaştı.", zaman: "Bugün 09:00", okundu: false, rol: ["patron", "muhasebe"] },
  { id: "b4", tur: "hatirlatma", baslik: "Akşam raporu hatırlatması", metin: "Bugünkü saha raporunu henüz göndermediniz. 60 saniye sürer.", zaman: "18:30", okundu: false, rol: ["sef"] },
  { id: "b5", tur: "ai", baslik: "AI maliyet uyarısı", metin: "Kartal B Blok: beton tüketimi metrajın %6 üzerinde.", zaman: "Dün 20:00", okundu: true, rol: ["patron"] },
  { id: "b7", tur: "hatirlatma", baslik: "Şantiye-M’e girilmemiş rapor", metin: "Kartal B Blok’un dünkü raporu Şantiye-M’e girilmedi. Bakanlık 7 günden eski kayıt kabul etmiyor.", zaman: "Bugün 09:00", okundu: false, rol: ["sef", "patron"] },
  { id: "b6", tur: "hatirlatma", baslik: "Ocak iş planını girin", metin: "Gelecek ay tahmininin çıkması için Ocak hedeflerini 25 Aralık'a kadar girin.", zaman: "Dün 10:00", okundu: true, rol: ["sef", "patron"] },
];

// ---------- Görevler ve eksik-kusur listesi ----------
export type GorevTuru = "gorev" | "eksik";
export type GorevDurumu = "acik" | "yapiliyor" | "kontrol" | "kapandi";
export type Gorev = {
  id: string;
  santiyeId: string;
  tur: GorevTuru;
  baslik: string;
  /** Mahal, kat, daire, aks: işin yapılacağı yer */
  yer: string;
  /** Sorumlu kişi veya taşeron */
  sorumlu: string;
  sonTarih: string; // YYYY-MM-DD
  durum: GorevDurumu;
  acil: boolean;
  olusturan: string;
  olusturma: string; // YYYY-MM-DD
  not?: string;
  /** Prototipte yalnızca sayı; Supabase Storage'a geçince dosya yolları */
  fotoOnce: number;
  fotoSonra: number;
  /** Yeni eklenen kayıtlarda telefonda küçültülmüş fotoğraflar */
  fotoUrl?: string[];
};

export const GOREV_DURUM_ADLARI: Record<GorevDurumu, string> = {
  acik: "Açık",
  yapiliyor: "Yapılıyor",
  kontrol: "Kontrol bekliyor",
  kapandi: "Kapandı",
};

/** Sorumlu seçimi için taşeron ve ekip listesi (Supabase'de cari/taşeron tablosundan gelecek) */
export const SORUMLULAR = ["Kaya Kalıp İnşaat", "Demirtaş Demir Bağlama", "Ege Duvar Ekibi", "Usta Sıva Ltd.", "Bursa Elektrik", "Akın Tesisat", "Murat Kaya (şef)", "Emre Demir (şef)"];

export const GOREVLER: Gorev[] = [
  { id: "g1", santiyeId: "s1", tur: "eksik", baslik: "Merdiven boşluğu korkuluğu eksik", yer: "B Blok 5. kat merdiven", sorumlu: "Kaya Kalıp İnşaat", sonTarih: "2026-12-09", durum: "acik", acil: true, olusturan: "Murat Kaya", olusturma: "2026-12-08", not: "İSG: düşme riski var, bugün kapatılmalı.", fotoOnce: 2, fotoSonra: 0 },
  { id: "g2", santiyeId: "s1", tur: "gorev", baslik: "6. kat kolon demirlerini kontrole hazırla", yer: "B Blok 6. kat", sorumlu: "Demirtaş Demir Bağlama", sonTarih: "2026-12-11", durum: "yapiliyor", acil: false, olusturan: "Murat Kaya", olusturma: "2026-12-07", fotoOnce: 0, fotoSonra: 0 },
  { id: "g3", santiyeId: "s1", tur: "eksik", baslik: "Şap yüzeyinde çatlak", yer: "B Blok 1. kat, D2 banyo", sorumlu: "Usta Sıva Ltd.", sonTarih: "2026-12-12", durum: "acik", acil: false, olusturan: "Murat Kaya", olusturma: "2026-12-08", fotoOnce: 1, fotoSonra: 0 },
  { id: "g4", santiyeId: "s1", tur: "eksik", baslik: "Perde beton yüzeyinde segregasyon", yer: "B Blok 4. kat, P118", sorumlu: "Kaya Kalıp İnşaat", sonTarih: "2026-12-06", durum: "kontrol", acil: false, olusturan: "Murat Kaya", olusturma: "2026-12-03", not: "Tamir harcı uygulandı, kontrol bekliyor.", fotoOnce: 2, fotoSonra: 1 },
  { id: "g5", santiyeId: "s2", tur: "eksik", baslik: "Dükkan vitrin boşluğu ölçüsü projeye uymuyor", yer: "Zemin kat, Dükkan 3", sorumlu: "Ege Duvar Ekibi", sonTarih: "2026-12-08", durum: "acik", acil: false, olusturan: "Emre Demir", olusturma: "2026-12-05", fotoOnce: 1, fotoSonra: 0 },
  { id: "g6", santiyeId: "s2", tur: "gorev", baslik: "Tuğla siparişini ver (2 günlük stok kaldı)", yer: "Depo", sorumlu: "Emre Demir (şef)", sonTarih: "2026-12-09", durum: "acik", acil: true, olusturan: "Ahmet Yıldız", olusturma: "2026-12-07", fotoOnce: 0, fotoSonra: 0 },
  { id: "g7", santiyeId: "s4", tur: "eksik", baslik: "Derslik 4 priz sayısı eksik", yer: "1. kat, Derslik 4", sorumlu: "Bursa Elektrik", sonTarih: "2026-12-15", durum: "yapiliyor", acil: false, olusturan: "Serkan Aydın", olusturma: "2026-12-04", fotoOnce: 1, fotoSonra: 0 },
  { id: "g8", santiyeId: "s3", tur: "gorev", baslik: "Villa 2 temel demiri için yapı denetim çağır", yer: "Villa 2", sorumlu: "Hasan Yılmaz (şef)", sonTarih: "2026-12-08", durum: "kapandi", acil: false, olusturan: "Hasan Yılmaz", olusturma: "2026-12-06", fotoOnce: 0, fotoSonra: 0 },
  { id: "g9", santiyeId: "s1", tur: "eksik", baslik: "Islak hacim su yalıtımı bindirme payı yetersiz", yer: "B Blok 2. kat, D5 banyo", sorumlu: "Akın Tesisat", sonTarih: "2026-12-05", durum: "kapandi", acil: false, olusturan: "Murat Kaya", olusturma: "2026-12-01", fotoOnce: 1, fotoSonra: 1 },
];

/** Şantiyeler (eklenen ve düzenlenenlerle birlikte). Cihaza kaydedilir. */
export const santiyeDeposu = depoOlustur<Santiye[]>(SANTIYELER, undefined, "sr-santiyeler");
/** Güncel şantiye listesi: örnek şantiyeler + kullanıcının eklediği şantiyeler */
export const santiyeListesi = () => aktifSantiyeler(santiyeDeposu.al());
let sonTum: Santiye[] | undefined;
let sonAktif: Santiye[] = [];
/** Arşivlenmemiş şantiyeler (aynı liste için aynı dizi döner; React gereksiz yere yeniden çizmesin) */
export function aktifSantiyeler(tum: Santiye[]) {
  if (tum !== sonTum) { sonTum = tum; sonAktif = tum.filter((s) => !s.arsiv); }
  return sonAktif;
}
export const santiyeBul = (id?: string) => santiyeDeposu.al().find((s) => s.id === id);
/** Ekip (davet edilen ve düzenlenenlerle). Cihaza kaydedilir. */
export const kullaniciDeposu = depoOlustur<Kullanici[]>(KULLANICILAR, undefined, "sr-kullanicilar");
export const kullaniciListesi = () => kullaniciDeposu.al();
export const kullaniciBul = (id?: string) => kullaniciDeposu.al().find((k) => k.id === id);

export type Sirket = typeof ORNEK_SIRKET;
/** Şirket bilgileri (Ayarlar > Şirket'ten değiştirilir) */
export const sirketDeposu = depoOlustur<Sirket>(ORNEK_SIRKET, undefined, "sr-sirket");
export const sirketBilgisi = () => sirketDeposu.al();

/** Sunucuda ve ilk çizimde kullanılan tarih; tarayıcıda gerçek tarihle değişir. */
export const DEMO_BUGUN = "2026-12-09";

/** Bugünün tarihi (yerel saat), YYYY-MM-DD */
export function bugunISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** ISO tarihe gün ekler (eksi değer geri gider). Saat dilimi kaymasın diye yerel tarih kullanılır. */
export function gunEkle(iso: string, gun: number) {
  const [y, m, g] = iso.split("-").map(Number);
  const d = new Date(y, m - 1, g + gun);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** b - a, gün olarak */
export function gunFarki(a: string, b: string) {
  const [y1, m1, g1] = a.split("-").map(Number);
  const [y2, m2, g2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, g2) - Date.UTC(y1, m1 - 1, g1)) / 86_400_000);
}

/** "Bugün", "Dün" veya "8 Aralık" */
export function goreliGun(iso: string, bugun: string) {
  const f = gunFarki(iso, bugun);
  if (f === 0) return "Bugün";
  if (f === 1) return "Dün";
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
}

export function tarihMetni(iso: string) {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
}
