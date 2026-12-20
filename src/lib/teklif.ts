/**
 * Keşif ve teklif: fiyat kartındaki kalemlerden iş için keşif (maliyet) çıkarılır,
 * genel gider ve kâr eklenerek müşteriye teklif hazırlanır. Kazanılan teklif şantiyeye dönüşür
 * ve keşif tutarı o şantiyenin bütçesi olur.
 * Hesaplar kuruş cinsinden, saf JavaScript ile.
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type TeklifSatiri = { id: string; kalemId?: string; aciklama: string; birim: string; miktar: number; birimFiyat: number };
export type TeklifDurumu = "taslak" | "gonderildi" | "kazanildi" | "kaybedildi";
export const TEKLIF_DURUM_ADI: Record<TeklifDurumu, string> = { taslak: "Taslak", gonderildi: "Gönderildi", kazanildi: "Kazanıldı", kaybedildi: "Kaybedildi" };

export type Teklif = {
  id: string;
  no: string;
  musteri: string;
  isAdi: string;
  konum?: string;
  tarih: string;
  gecerlilikGun: number;
  satirlar: TeklifSatiri[];
  genelGiderOrani: number;
  karOrani: number;
  kdvOrani: number;
  durum: TeklifDurumu;
  /** Kazanılınca açılan şantiye */
  santiyeId?: string;
  not?: string;
};

const k = (tl: number) => Math.round(tl * 100);
export function teklifHesapla(t: Teklif) {
  const satirlar = t.satirlar.map((s) => ({ ...s, tutar: Math.round(s.miktar * k(s.birimFiyat)) }));
  const maliyet = satirlar.reduce((a, s) => a + s.tutar, 0);
  const genelGider = Math.round((maliyet * t.genelGiderOrani) / 100);
  const kar = Math.round(((maliyet + genelGider) * t.karOrani) / 100);
  const kdvHaric = maliyet + genelGider + kar;
  const kdv = Math.round((kdvHaric * t.kdvOrani) / 100);
  return { satirlar, maliyet, genelGider, kar, kdvHaric, kdv, toplam: kdvHaric + kdv };
}

const ORNEK: Teklif[] = [
  {
    id: "tk1", no: "TK-2026-014", musteri: "Gülşen Ersoy (arsa sahibi)", isAdi: "Pendik 5 katlı konut, kat karşılığı keşif", konum: "İstanbul, Pendik", tarih: "2026-12-01", gecerlilikGun: 30,
    genelGiderOrani: 8, karOrani: 15, kdvOrani: 20, durum: "gonderildi",
    satirlar: [
      { id: "1", kalemId: "kazi", aciklama: "Makineli Kazı ve Nakliye", birim: "m³", miktar: 1450, birimFiyat: 420 },
      { id: "2", kalemId: "beton-c30", aciklama: "C30 Hazır Beton", birim: "m³", miktar: 980, birimFiyat: 4377.5 },
      { id: "3", kalemId: "demir", aciklama: "İnşaat Demiri (Ø8–Ø32)", birim: "ton", miktar: 118, birimFiyat: 33390 },
      { id: "4", kalemId: "kalip-isc", aciklama: "Kalıp İşçiliği", birim: "m²", miktar: 5200, birimFiyat: 560 },
      { id: "5", kalemId: "demir-isc", aciklama: "Demir Bağlama İşçiliği", birim: "ton", miktar: 118, birimFiyat: 7200 },
      { id: "6", kalemId: "gazbeton", aciklama: "Gazbeton Duvar 20 cm", birim: "m²", miktar: 2600, birimFiyat: 1008 },
      { id: "7", kalemId: "mantolama", aciklama: "Dış Cephe Isı Yalıtımı", birim: "m²", miktar: 1350, birimFiyat: 1417.5 },
    ],
  },
  {
    id: "tk2", no: "TK-2026-012", musteri: "Ataşehir Sağlık Ltd.", isAdi: "Poliklinik iç tadilat", konum: "İstanbul, Ataşehir", tarih: "2026-11-12", gecerlilikGun: 15,
    genelGiderOrani: 10, karOrani: 18, kdvOrani: 20, durum: "kaybedildi", not: "Fiyat %9 yüksek bulundu.",
    satirlar: [
      { id: "1", kalemId: "asma-tavan", aciklama: "Alçıpan Asma Tavan", birim: "m²", miktar: 420, birimFiyat: 777 },
      { id: "2", kalemId: "boya-isc", aciklama: "İç Boya", birim: "m²", miktar: 1600, birimFiyat: 165 },
      { id: "3", kalemId: "seramik", aciklama: "Seramik Kaplama", birim: "m²", miktar: 380, birimFiyat: 1242 },
    ],
  },
];

export const teklifDeposu = depoOlustur<Teklif[]>(ORNEK, (ilk) => {
  const g = gunFarki(DEMO_BUGUN, bugunISO());
  return g ? ilk.map((t) => ({ ...t, tarih: gunEkle(t.tarih, g) })) : ilk;
}, "sr-teklif");
export const teklifGuncelle = (id: string, d: Partial<Teklif>) => teklifDeposu.ayarla((l) => l.map((t) => (t.id === id ? { ...t, ...d } : t)));
