/**
 * Çizim (DWG/DXF) özeti için ortak tipler. Hem sunucu (okuma) hem tarayıcı
 * (katman eşleştirme, metraj hesabı) bu tipleri kullanır.
 *
 * Tüm ölçüler ÇİZİM BİRİMİNDEDİR (mm, cm veya m). Metreye çevirme, kullanıcının
 * onayladığı birimle tarayıcıda yapılır (lib/cizim/eslestirme.ts). İstisna: betonarme metrajı
 * sunucuda metre cinsinden hesaplanır (birim, etiket ölçüleriyle çizim karşılaştırılarak bulunur).
 */
import type { BetonarmeMetraji } from "./betonarme-metraj";
import type { TabloMetraji } from "./tablo-metraji";
import type { MahalMetraji } from "./mahal";

export type Dikdortgen = { a: number; b: number; adet: number };

export type KatmanOzeti = {
  ad: string;
  /** Katman AutoCAD'de kapalı veya dondurulmuş mu */
  gizli: boolean;
  /** Katmandaki (bloklar açılmış hâlde) nesne sayısı */
  varlik: number;
  /** Açık çizgiler: LINE, ARC, açık polyline, spline (çizim birimi) */
  uzunluk: number;
  /** Kapalı polyline, daire, elips */
  kapaliAdet: number;
  kapaliAlan: number;
  kapaliCevre: number;
  /** Kapalı şekillerden dik dörtgen olanlar, ölçüye göre gruplu (a ≤ b) */
  dikdortgenler: Dikdortgen[];
  daireler: { cap: number; adet: number }[];
  /** Tarama (HATCH) ve dolgu (SOLID) */
  taramaAdet: number;
  taramaAlan: number;
  bloklar: { ad: string; adet: number }[];
  /** Katmandaki yazılardan örnekler (en fazla 25) */
  yazilar: string[];
};

export type CizimOzeti = {
  dosyaAdi: string;
  tur: "dwg" | "dxf";
  surum: string;
  /** DWG/DXF başlığındaki $INSUNITS (0: birimsiz, 4: mm, 5: cm, 6: m …) */
  insunits: number;
  /** Model alanındaki toplam nesne sayısı (bloklar açılmış hâlde) */
  varlikSayisi: number;
  /** Çizimin kapladığı alan (aykırı uç noktalar atılmış), çizim biriminde */
  kapsam: { genislik: number; yukseklik: number } | null;
  katmanlar: KatmanOzeti[];
  /**
   * Model alanındaki yazılar (eleman etiketleri, kesitler, kotlar, başlıklar), konumlarıyla.
   * t: metin, k: katman, x/y: çizim biriminde konum. AI'ya gönderilmeden önce süzülür.
   */
  metinler: { t: string; k: string; x: number; y: number }[];
  /** Model alanındaki dik dörtgen kapalı şekiller (kolon, perde kesitleri …): merkez ve kenarlar, çizim biriminde */
  sekiller: { k: string; x: number; y: number; a: number; b: number }[];
  /** Okuma sırasında atlanan/yaklaşık hesaplanan şeyler */
  notlar: string[];
  /** Statik çizimde kalıp planları varsa kodla ölçülmüş betonarme metrajı (temelden yukarı kat kat) */
  betonarme?: BetonarmeMetraji | null;
  /** Çizimdeki müellif metraj tabloları (geoteknik: kuyu temel betonu, demiri, kalıbı) — kodla okunur */
  tabloMetraji?: TabloMetraji | null;
  /** Mimari kat planlarındaki oda damgaları ve bunlardan toplanan kaplama alanları — kodla okunur */
  mahal?: MahalMetraji | null;
  sureMs: number;
};
