/**
 * Kalite ve güvenlik: sahadaki sorun, hasar, eksiklik ve tehlike bildirimleri.
 * Küçük firmalar için ağır İSG ve kalite formları yerine tek, sade kayıt: ne oldu, nerede, ne kadar önemli, fotoğrafı.
 * Bildirim açılır, biri ilgilenir, çözülünce "sonrası" fotoğrafı ve kısa notla kapanır.
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type SorunKategori = "guvenlik" | "kalite" | "hasar" | "eksik" | "diger";
export const SORUN_KATEGORI_ADI: Record<SorunKategori, string> = {
  guvenlik: "Güvenlik riski",
  kalite: "Kalite / imalat hatası",
  hasar: "Hasar",
  eksik: "Eksik / kayıp malzeme",
  diger: "Diğer",
};

export type SorunOnem = "dusuk" | "orta" | "yuksek" | "acil";
export const SORUN_ONEM_ADI: Record<SorunOnem, string> = { dusuk: "Düşük", orta: "Orta", yuksek: "Yüksek", acil: "Acil" };
export const ONEM_SIRASI: Record<SorunOnem, number> = { acil: 0, yuksek: 1, orta: 2, dusuk: 3 };

export type SorunDurum = "acik" | "ilgileniliyor" | "cozuldu";
export const SORUN_DURUM_ADI: Record<SorunDurum, string> = { acik: "Açık", ilgileniliyor: "İlgileniliyor", cozuldu: "Çözüldü" };

export type Sorun = {
  id: string;
  santiyeId: string;
  baslik: string;
  kategori: SorunKategori;
  onem: SorunOnem;
  /** Blok, kat, mahal: "B Blok 5. kat merdiven" */
  konum: string;
  /** Telefonun GPS'i, varsa */
  gps?: { lat: number; lon: number };
  aciklama: string;
  tarih: string;
  saat: string;
  bildiren: string;
  /** Kim ilgilenecek: şef, taşeron, usta */
  sorumlu?: string;
  /** Ne zamana kadar çözülmeli */
  hedefTarih?: string;
  durum: SorunDurum;
  fotoUrl?: string[];
  /** Örnek veride gerçek fotoğraf yok; yalnızca sayısı gösterilir */
  fotoSayisi?: number;
  cozumTarihi?: string;
  cozumNotu?: string;
  cozumFotoUrl?: string[];
  /** Göreve çevrildiyse görev numarası */
  gorevId?: string;
};

const ORNEK: Sorun[] = [
  {
    id: "sr1", santiyeId: "s1", baslik: "Merdiven boşluğunda korkuluk yok", kategori: "guvenlik", onem: "acil", konum: "B Blok 5. kat merdiven",
    aciklama: "Kalıp sökümünden sonra geçici korkuluk takılmamış. Düşme riski var, bölgede çalışma durduruldu.", tarih: "2026-12-08", saat: "08:15",
    bildiren: "Murat Kaya", sorumlu: "Kaya Kalıp İnşaat", hedefTarih: "2026-12-09", durum: "ilgileniliyor", fotoSayisi: 2, gorevId: "g1",
  },
  {
    id: "sr2", santiyeId: "s1", baslik: "Kolonda segregasyon (çakıl yuvası)", kategori: "kalite", onem: "yuksek", konum: "B Blok 5. kat, S12 kolonu",
    aciklama: "Kalıp alınınca kolon dibinde 30 cm boyunca çakıl yuvası görüldü. Statik mühendise ve yapı denetime fotoğraf gönderilmeli.",
    tarih: "2026-12-04", saat: "16:40", bildiren: "Murat Kaya", sorumlu: "Murat Kaya (şef)", hedefTarih: "2026-12-11", durum: "acik", fotoSayisi: 3,
  },
  {
    id: "sr3", santiyeId: "s2", baslik: "Yangın tüpünün dolum tarihi geçmiş", kategori: "guvenlik", onem: "orta", konum: "Zemin kat giriş",
    aciklama: "Girişteki 6 kg KKT tüpünün dolum tarihi Ekim’de dolmuş.", tarih: "2026-12-02", saat: "09:05", bildiren: "Emre Demir",
    sorumlu: "Emre Demir (şef)", durum: "cozuldu", cozumTarihi: "2026-12-03", cozumNotu: "Tüp dolduruldu, yeni etiket takıldı.", fotoSayisi: 1,
  },
  {
    id: "sr4", santiyeId: "s2", baslik: "Cephe camı çatlak teslim edildi", kategori: "hasar", onem: "orta", konum: "3. kat güney cephe, 4. pencere",
    aciklama: "Gelen camlardan biri köşesinden çatlak. Tedarikçiye irsaliye ile bildirildi, değişim bekleniyor.", tarih: "2026-11-27", saat: "11:20",
    bildiren: "Emre Demir", sorumlu: "Ege Cam", hedefTarih: "2026-12-10", durum: "ilgileniliyor", fotoSayisi: 2,
  },
  {
    id: "sr5", santiyeId: "s1", baslik: "Şantiye deposundan 12 torba çimento eksik", kategori: "eksik", onem: "dusuk", konum: "Malzeme deposu",
    aciklama: "Sayımda irsaliyeye göre 12 torba eksik çıktı. Gece bekçisiyle konuşuldu.", tarih: "2026-11-20", saat: "17:30",
    bildiren: "Murat Kaya", durum: "cozuldu", cozumTarihi: "2026-11-22", cozumNotu: "Sıva ekibinin kullandığı ortaya çıktı, puantajdan düşüldü.",
  },
  {
    id: "sr6", santiyeId: "s3", baslik: "Temel su yalıtımında yırtık", kategori: "kalite", onem: "yuksek", konum: "Villa 2 temel, kuzey perde",
    aciklama: "Geri dolgu öncesi kontrolde membranda 40 cm’lik yırtık görüldü. Dolgu bekletiliyor.", tarih: "2026-12-07", saat: "15:10",
    bildiren: "Hasan Yılmaz", sorumlu: "Hasan Yılmaz (şef)", hedefTarih: "2026-12-10", durum: "acik", fotoSayisi: 2,
  },
  {
    id: "sr7", santiyeId: "s1", baslik: "Vinç sapanında aşınma", kategori: "guvenlik", onem: "yuksek", konum: "Kule vinç",
    aciklama: "Zincir sapanın bir kolunda belirgin aşınma. Sapan kullanımdan alındı.", tarih: "2026-10-28", saat: "10:00",
    bildiren: "Murat Kaya", sorumlu: "Osman Aksoy", durum: "cozuldu", cozumTarihi: "2026-10-29", cozumNotu: "Yeni sertifikalı sapan alındı.",
  },
];

/** Açık kalan sorun hedef tarihini geçtiyse kaç gün geçti (yoksa 0) */
export function gecikmeGunu(s: Sorun, bugun: string) {
  if (s.durum === "cozuldu" || !s.hedefTarih) return 0;
  return Math.max(0, gunFarki(s.hedefTarih, bugun));
}

/** Kaç gündür açık (çözüldüyse kaç günde çözüldü) */
export function acikGun(s: Sorun, bugun: string) {
  return gunFarki(s.tarih, s.cozumTarihi ?? bugun);
}

const kayma = () => gunFarki(DEMO_BUGUN, bugunISO());
const kaydir = (l: Sorun[]) => {
  const k = kayma();
  if (!k) return l;
  const g = (t?: string) => (t ? gunEkle(t, k) : t);
  return l.map((s) => ({ ...s, tarih: gunEkle(s.tarih, k), hedefTarih: g(s.hedefTarih), cozumTarihi: g(s.cozumTarihi) }));
};

export const sorunDeposu = depoOlustur<Sorun[]>(ORNEK, kaydir, "sr-sorun");
export const sorunGuncelle = (id: string, degisen: Partial<Sorun>) => sorunDeposu.ayarla((l) => l.map((x) => (x.id === id ? { ...x, ...degisen } : x)));
