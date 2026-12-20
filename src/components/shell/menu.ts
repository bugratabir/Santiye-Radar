/**
 * Menü yapısı: kategori → alt sayfalar.
 * Kenar menüsü ve mobil "Menü" ekranı aynı listeyi kullanır; rol bazlı görünürlük EKRAN_YETKI'den gelir.
 * Görünümden ayrı tutuldu: arayüz teması değişse de menünün içeriği burada kalır.
 */
import {
  Banknote, Bell, Boxes, Building2, CalendarRange, ChartGantt, ClipboardList, FileSpreadsheet, FolderOpen, Handshake, HardHat, Home,
  Landmark, LayoutDashboard, ListChecks, Ruler, Settings, Share2, ShieldCheck, ShoppingCart, SquarePen, Tractor, UserCheck, Wallet, PlayCircle,
  ChartPie, ClipboardCheck, Coins, IdCard, Package, PenLine, Sheet, Users,
} from "lucide-react";
import type { Ekran } from "@/lib/uygulama";

export type MenuOgesi = { ekran: Ekran; ad: string; kisa?: string; ikon: React.ComponentType<{ className?: string }>; yeni?: boolean };
export type MenuKategorisi = { id: string; ad: string; ikon: React.ComponentType<{ className?: string }>; ogeler: MenuOgesi[] };

export const MENU: MenuKategorisi[] = [
  {
    id: "genel",
    ad: "Genel bakış",
    ikon: LayoutDashboard,
    ogeler: [
      { ekran: "panel", ad: "Ana Panel", kisa: "Panel", ikon: LayoutDashboard },
      { ekran: "analiz", ad: "Raporlar ve Analiz", kisa: "Analiz", ikon: ChartPie, yeni: true },
      { ekran: "santiyeler", ad: "Şantiyeler", ikon: Building2 },
      { ekran: "devameden", ad: "Devam Eden Şantiye Ekle", kisa: "Şantiye ekle", ikon: PlayCircle, yeni: true },
    ],
  },
  {
    id: "saha",
    ad: "Saha",
    ikon: HardHat,
    ogeler: [
      { ekran: "rapor", ad: "Rapor Gir", ikon: SquarePen },
      { ekran: "raporlar", ad: "Saha Raporları", kisa: "Raporlar", ikon: ClipboardList },
      { ekran: "gorevler", ad: "Görevler ve Eksikler", kisa: "Görevler", ikon: ListChecks },
      { ekran: "kalite", ad: "Kalite ve Güvenlik", kisa: "Sorunlar", ikon: ShieldCheck },
      { ekran: "makineler", ad: "Makine ve Araçlar", kisa: "Makineler", ikon: Tractor },
    ],
  },
  {
    id: "puantaj",
    ad: "Puantaj",
    ikon: UserCheck,
    ogeler: [
      { ekran: "puantajlistesi", ad: "Puantaj Listesi", kisa: "Puantaj", ikon: Sheet, yeni: true },
      { ekran: "puantajkayit", ad: "Yeni Puantaj", ikon: PenLine, yeni: true },
      { ekran: "puantaj", ad: "Yoklama Al", kisa: "Yoklama", ikon: ClipboardCheck },
      { ekran: "personel", ad: "Personel", ikon: IdCard, yeni: true },
    ],
  },
  {
    id: "plan",
    ad: "Plan ve Maliyet",
    ikon: CalendarRange,
    ogeler: [
      { ekran: "plan", ad: "Gelecek Ay Planı", kisa: "Plan", ikon: CalendarRange },
      { ekran: "isprogrami", ad: "İş Programı", kisa: "Program", ikon: ChartGantt },
      { ekran: "metraj", ad: "Metraj", ikon: Ruler },
      { ekran: "teklifler", ad: "Keşif ve Teklif", kisa: "Teklif", ikon: FileSpreadsheet, yeni: true },
    ],
  },
  {
    id: "para",
    ad: "Para ve Ödemeler",
    ikon: Wallet,
    ogeler: [
      { ekran: "nakit", ad: "Nakit Akışı", kisa: "Nakit", ikon: Coins, yeni: true },
      { ekran: "cekler", ad: "Çek ve Senetler", kisa: "Çekler", ikon: Banknote, yeni: true },
      { ekran: "hakedis", ad: "Hakediş ve Sözleşme", kisa: "Hakediş", ikon: Handshake },
      { ekran: "kasa", ad: "Kasa ve Cari", kisa: "Kasa", ikon: Landmark },
    ],
  },
  {
    id: "malzeme",
    ad: "Malzeme",
    ikon: Package,
    ogeler: [
      { ekran: "satinalma", ad: "Satın Alma", ikon: ShoppingCart },
      { ekran: "stok", ad: "Malzeme ve Stok", kisa: "Stok", ikon: Boxes },
    ],
  },
  {
    id: "musteri",
    ad: "Müşteri ve Satış",
    ikon: Users,
    ogeler: [
      { ekran: "satislar", ad: "Daire Satışı ve Alıcılar", kisa: "Satışlar", ikon: Home, yeni: true },
      { ekran: "portallar", ad: "İşveren ve Alıcı Portalı", kisa: "Portal", ikon: Share2 },
    ],
  },
  {
    id: "sirket",
    ad: "Şirket",
    ikon: Settings,
    ogeler: [
      { ekran: "dokumanlar", ad: "Doküman Arşivi", kisa: "Dokümanlar", ikon: FolderOpen },
      { ekran: "ayarlar", ad: "Fiyatlar ve Ekip", kisa: "Fiyatlar", ikon: Settings },
      { ekran: "bildirimler", ad: "Bildirimler", ikon: Bell },
    ],
  },
  {
    id: "ayar",
    ad: "Ayarlar",
    ikon: Settings,
    ogeler: [{ ekran: "tercihler", ad: "Ayarlar", ikon: Settings }],
  },
];

/** Tüm menü öğeleri düz liste olarak */
export const TUM_OGELER: MenuOgesi[] = MENU.flatMap((k) => k.ogeler);
export const ogeBul = (e: Ekran) => TUM_OGELER.find((o) => o.ekran === e);
