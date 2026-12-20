/**
 * İşveren ve arsa sahibi portalı: projenin durumunu salt okunur bir bağlantıyla paylaşmak.
 * Bağlantıyı açan kişi giriş yapmaz; yalnızca patronun seçtiği bölümleri görür. Maliyet, kasa, taşeron fiyatları,
 * stok ve iç uyarılar hiçbir zaman portala çıkmaz.
 * Aşama 2: kod tahmin edilemez uzunlukta olacak; Supabase'de yalnızca paylaşılan alanları döndüren bir fonksiyonla okunacak,
 * erişim kapatılınca bağlantı hemen geçersiz olacak.
 */
import { depoOlustur } from "./depo";
import type { DokumanKategori } from "./dokuman";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type PortalRol = "isveren" | "arsa";
export const PORTAL_ROL_ADI: Record<PortalRol, string> = { isveren: "İşveren", arsa: "Arsa sahibi" };

export type PortalBolum = "ilerleme" | "program" | "saha" | "fotograf" | "hakedis" | "daireler" | "belgeler";
export const BOLUMLER: { id: PortalBolum; ad: string; aciklama: string; rol?: PortalRol }[] = [
  { id: "ilerleme", ad: "İlerleme", aciklama: "Gerçekleşme yüzdesi, başlangıç ve teslim tarihi" },
  { id: "program", ad: "İş programı", aciklama: "Biten, süren ve sıradaki işler (maliyetsiz)" },
  { id: "saha", ad: "Saha günleri", aciklama: "Son raporlardan tarih, işçi sayısı ve hava" },
  { id: "fotograf", ad: "Fotoğraflar", aciklama: "Yalnızca bu bağlantıya eklediğiniz fotoğraflar" },
  { id: "hakedis", ad: "Hakedişler", aciklama: "Bu işverenle kesilen hakedişler ve ek işler", rol: "isveren" },
  { id: "daireler", ad: "Daireler", aciklama: "Arsa sahibine düşen dairelerin aşaması", rol: "arsa" },
  { id: "belgeler", ad: "Belgeler", aciklama: "Seçtiğiniz kategorilerdeki güncel belgeler" },
];
/** Portala açılabilecek belge kategorileri (sözleşme, fatura ve İSG iç belgedir) */
export const PAYLASILABILIR_KATEGORILER: DokumanKategori[] = ["proje", "ruhsat", "sureli", "yazisma"];

export type PortalFoto = { url: string; aciklama?: string; tarih: string };
export type PortalBaglantisi = {
  id: string;
  kod: string;
  santiyeId: string;
  kisi: string;
  telefon?: string;
  rol: PortalRol;
  bolumler: PortalBolum[];
  belgeKategorileri: DokumanKategori[];
  /** Arsa sahibine düşen daire numaraları */
  daireler?: number[];
  not?: string;
  notTarihi?: string;
  fotolar: PortalFoto[];
  olusturma: string;
  iptal?: boolean;
  /** Açılış zamanları (ISO tarih-saat) */
  goruntulemeler: string[];
};

// ---------------- Daire planı ----------------
/** Kat başına daire sayısı ve kat sayısı; daire no = (kat - 1) × katBasi + sıra */
export const DAIRE_PLANI: Record<string, { kat: number; katBasi: number; tipler: { tip: string; m2: number }[] }> = {
  s1: { kat: 12, katBasi: 4, tipler: [{ tip: "3+1", m2: 135 }, { tip: "2+1", m2: 95 }, { tip: "2+1", m2: 95 }, { tip: "3+1", m2: 135 }] },
};
export const DAIRE_ASAMALARI = ["Kaba yapı", "Duvar", "Tesisat ve sıva", "Şap ve zemin", "İnce işler", "Teslime hazır"];
/** Kat bazında aşama (örnek; Aşama 2'de iş programındaki faaliyetlerden çıkarılacak): biten aşama sayısı ve süren aşama var mı */
const KAT_ASAMASI: Record<string, Record<number, { biten: number; suruyor: boolean }>> = {
  s1: {
    1: { biten: 2, suruyor: true }, 2: { biten: 1, suruyor: true }, 3: { biten: 1, suruyor: true }, 4: { biten: 1, suruyor: false }, 5: { biten: 1, suruyor: false },
    6: { biten: 0, suruyor: true },
  },
};
export function katAsamasi(santiyeId: string, kat: number) {
  return KAT_ASAMASI[santiyeId]?.[kat] ?? { biten: 0, suruyor: false };
}
export function daireBilgisi(santiyeId: string, no: number) {
  const p = DAIRE_PLANI[santiyeId];
  if (!p) return null;
  const kat = Math.floor((no - 1) / p.katBasi) + 1;
  const sira = ((no - 1) % p.katBasi) + 1;
  return { no, kat, sira, ...p.tipler[sira - 1] };
}

// ---------------- Örnek bağlantılar ----------------
const ORNEK: PortalBaglantisi[] = [
  {
    id: "pb1", kod: "k7d2m9xq4tlw", santiyeId: "s1", kisi: "Kaya ailesi (arsa sahipleri)", telefon: "0533 812 40 66", rol: "arsa",
    bolumler: ["ilerleme", "program", "saha", "fotograf", "daireler", "belgeler"], belgeKategorileri: ["proje", "ruhsat"],
    daireler: Array.from({ length: 10 }, (_, i) => [i * 4 + 1, i * 4 + 2]).flat(),
    not: "5. kat betonunu döktük, bu hafta 6. katın kolon ve perdelerine başladık. Asansör kuyusu revizyonu yapı denetimden onaylandı. 1. katta tesisat ve sıva sürüyor.",
    notTarihi: gunEkle(DEMO_BUGUN, -1), fotolar: [], olusturma: "2026-09-14",
    goruntulemeler: [`${gunEkle(DEMO_BUGUN, -1)}T21:14:00`, `${gunEkle(DEMO_BUGUN, -6)}T19:02:00`, `${gunEkle(DEMO_BUGUN, -13)}T20:40:00`],
  },
  {
    id: "pb2", kod: "e4n8v1rz6pcs", santiyeId: "s2", kisi: "Ege Ofis Yatırım A.Ş. (Selin Ak)", telefon: "0532 977 15 08", rol: "isveren",
    bolumler: ["ilerleme", "program", "saha", "fotograf", "hakedis", "belgeler"], belgeKategorileri: ["ruhsat", "sureli"],
    not: "Cephe panellerinin %70’i takıldı. Çarşı katı vitrin cephesi için ek iş teklifimiz onayınızı bekliyor.",
    notTarihi: gunEkle(DEMO_BUGUN, -2), fotolar: [], olusturma: "2026-10-20",
    goruntulemeler: [`${gunEkle(DEMO_BUGUN, -2)}T10:31:00`],
  },
];

export const portalDeposu = depoOlustur<PortalBaglantisi[]>(ORNEK, (ilk) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  if (!k) return ilk;
  return ilk.map((b) => ({
    ...b,
    ...(b.notTarihi ? { notTarihi: gunEkle(b.notTarihi, k) } : {}),
    goruntulemeler: b.goruntulemeler.map((g) => gunEkle(g.slice(0, 10), k) + g.slice(10)),
  }));
}, "sr-portal");

/** Tahmin edilemeyen 12 karakterlik kod */
export function yeniKod() {
  const harf = "abcdefghjkmnpqrstuvwxyz23456789";
  const r = new Uint32Array(12);
  crypto.getRandomValues(r);
  return Array.from(r, (x) => harf[x % harf.length]).join("");
}
export function yeniBaglanti(v: Omit<PortalBaglantisi, "id" | "kod" | "olusturma" | "goruntulemeler" | "fotolar">) {
  const b: PortalBaglantisi = { ...v, id: "pb" + Date.now().toString(36), kod: yeniKod(), olusturma: bugunISO(), goruntulemeler: [], fotolar: [] };
  portalDeposu.ayarla((l) => [b, ...l]);
  return b;
}
export function baglantiGuncelle(id: string, y: Partial<PortalBaglantisi>) {
  portalDeposu.ayarla((l) => l.map((b) => (b.id === id ? { ...b, ...y } : b)));
}
/** Portal açılınca (önizleme hariç) */
export function goruntulemeKaydet(kod: string) {
  const simdi = new Date();
  const iso = `${bugunISO()}T${String(simdi.getHours()).padStart(2, "0")}:${String(simdi.getMinutes()).padStart(2, "0")}:00`;
  portalDeposu.ayarla((l) => l.map((b) => (b.kod === kod ? { ...b, goruntulemeler: [iso, ...b.goruntulemeler] } : b)));
}

/** Uygulamanın sayfa yolu (Next) ya da önizlemedeki karşılığı */
export function portalAdresi(kod: string, mod: "next" | "hash") {
  if (typeof window === "undefined") return `/portal?k=${kod}`;
  return mod === "next" ? `${window.location.origin}/portal?k=${kod}` : `${window.location.href.split("#")[0]}#portal=${kod}`;
}
