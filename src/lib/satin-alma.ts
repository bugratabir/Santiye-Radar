/**
 * Satın alma akışı: talep → teklif karşılaştırma → patron onayı → sipariş → teslim (stoğa giriş).
 * Onaylanan siparişin ödemesi, teslim tarihi + vade ile kesinleşen ödemelere (Kasa, panel) düşer.
 * Tutarlar kuruş cinsinden saf JavaScript ile hesaplanır.
 */
import { depoOlustur } from "./depo";
import { KDV_ORANI } from "./hesap";
import { DEMO_BUGUN, DEMO_SEF_ID, bugunISO, gunEkle, gunFarki, kullaniciBul, type Rol } from "./ornek-veri";
import { depodaVar, stokHareketEkle, stokMiktarDegistir } from "./stok";
import { kaydiGonder, urldenBlob } from "./cevrimdisi";

export type OdemeSekli = "havale" | "cek" | "senet" | "kart" | "nakit";
export const ODEME_SEKLI_ADI: Record<OdemeSekli, string> = { havale: "Havale", cek: "Çek", senet: "Senet", kart: "Kredi kartı", nakit: "Nakit" };

export type Teklif = {
  id: string;
  tedarikci: string;
  /** TL, KDV hariç */
  birimFiyat: number;
  kdvOrani: number;
  teslimGun: number;
  vadeGun: number;
  odemeSekli: OdemeSekli;
  nakliyeDahil: boolean;
  not?: string;
};
export type Teslim = { id: string; tarih: string; miktar: number; irsaliyeNo?: string; fotoUrl?: string[]; alan: string };

export type SatinAlmaDurumu = "talep" | "onay" | "siparis" | "teslim" | "red";
export const SATIN_ALMA_DURUM_ADI: Record<SatinAlmaDurumu, string> = {
  talep: "Teklif bekleniyor",
  onay: "Patron onayı bekliyor",
  siparis: "Sipariş verildi",
  teslim: "Teslim alındı",
  red: "Reddedildi",
};

export type SatinAlma = {
  id: string;
  no: string;
  santiyeId: string;
  malzeme: string;
  /** Teslimde stoğa girecek kalem (yalnızca depo takibi olan şantiyede) */
  stokId?: string;
  /** Birim fiyat kartındaki kalem: teklif bu fiyatla karşılaştırılır */
  fiyatKartiId?: string;
  miktar: number;
  birim: string;
  ihtiyacTarihi: string;
  talepEden: string;
  talepTarihi: string;
  acil: boolean;
  not?: string;
  teklifler: Teklif[];
  secilenTeklifId?: string;
  onayTarihi?: string;
  beklenenTeslim?: string;
  teslimler: Teslim[];
  durum: SatinAlmaDurumu;
  redNedeni?: string;
};

export function teklifTutari(t: Teklif, miktar: number) {
  const haric = Math.round(miktar * t.birimFiyat * 100);
  const kdv = Math.round((haric * t.kdvOrani) / 100);
  return { haric, kdv, dahil: haric + kdv };
}

/** En ucuz, en hızlı teslim ve en uzun vade teklif kimlikleri */
export function teklifOne(sa: SatinAlma) {
  const l = sa.teklifler;
  if (!l.length) return { enUcuz: undefined, enHizli: undefined, enUzunVade: undefined };
  const enIyi = (f: (t: Teklif) => number) => l.reduce((a, t) => (f(t) < f(a) ? t : a)).id;
  return {
    enUcuz: enIyi((t) => t.birimFiyat * (1 + t.kdvOrani / 100)),
    enHizli: enIyi((t) => t.teslimGun),
    enUzunVade: enIyi((t) => -t.vadeGun),
  };
}

export const secilenTeklif = (sa: SatinAlma) => sa.teklifler.find((t) => t.id === sa.secilenTeklifId);
export const teslimEdilen = (sa: SatinAlma) => sa.teslimler.reduce((a, t) => a + t.miktar, 0);

/** Onaylı siparişin ödemesi: (tamamlanan teslim ya da beklenen teslim) + vade */
export function odemeBilgisi(sa: SatinAlma) {
  const t = secilenTeklif(sa);
  if (!t || (sa.durum !== "siparis" && sa.durum !== "teslim")) return null;
  const sonTeslim = sa.teslimler.at(-1)?.tarih;
  const temel = sa.durum === "teslim" && sonTeslim ? sonTeslim : sa.beklenenTeslim ?? sa.onayTarihi ?? sa.talepTarihi;
  return { tarih: gunEkle(temel, t.vadeGun), tutarKurus: teklifTutari(t, sa.miktar).dahil, tedarikci: t.tedarikci, odemeSekli: t.odemeSekli };
}

// ---------------- Örnek veri (tarihler DEMO_BUGUN'e göre, tarayıcıda bugüne kaydırılır) ----------------
const tk = (id: string, tedarikci: string, birimFiyat: number, teslimGun: number, vadeGun: number, odemeSekli: OdemeSekli, ek: Partial<Teklif> = {}): Teklif =>
  ({ id, tedarikci, birimFiyat, kdvOrani: KDV_ORANI, teslimGun, vadeGun, odemeSekli, nakliyeDahil: true, ...ek });

export const ORNEK_SATIN_ALMALAR: SatinAlma[] = [
  {
    id: "sa1", no: "SA-041", santiyeId: "s1", malzeme: "Ø12 nervürlü demir", stokId: "demir12", fiyatKartiId: "demir", miktar: 12, birim: "ton",
    ihtiyacTarihi: "2026-12-14", talepEden: "Murat Kaya", talepTarihi: "2026-12-07", acil: true, not: "6. kat döşeme demiri için; stok kritik seviyenin altında.",
    teklifler: [
      tk("sa1t1", "Kardemir Bayi", 33_100, 2, 30, "cek"),
      tk("sa1t2", "Anadolu Demir Ticaret", 32_400, 5, 0, "havale"),
      tk("sa1t3", "Kartal Yapı Market", 33_900, 1, 45, "senet", { nakliyeDahil: false, not: "Nakliye ayrıca ₺6.500" }),
    ],
    teslimler: [], durum: "onay",
  },
  {
    id: "sa2", no: "SA-042", santiyeId: "s1", malzeme: "Yatay delikli tuğla 13,5’luk", stokId: "tugla", fiyatKartiId: "tugla", miktar: 12_000, birim: "adet",
    ihtiyacTarihi: "2026-12-16", talepEden: "Murat Kaya", talepTarihi: "2026-12-08", acil: false, not: "4. ve 5. kat iç duvarlar.",
    teklifler: [], teslimler: [], durum: "talep",
  },
  {
    id: "sa3", no: "SA-038", santiyeId: "s1", malzeme: "C30 hazır beton", fiyatKartiId: "beton-c30", miktar: 180, birim: "m³",
    ihtiyacTarihi: "2026-12-11", talepEden: "Murat Kaya", talepTarihi: "2026-12-02", acil: false, not: "6. kat döşeme dökümü, pompa dahil.",
    teklifler: [tk("sa3t1", "Marmara Hazır Beton", 4_180, 1, 30, "cek", { not: "Pompa dahil" }), tk("sa3t2", "Pendik Beton", 4_240, 1, 15, "havale")],
    secilenTeklifId: "sa3t1", onayTarihi: "2026-12-04", beklenenTeslim: "2026-12-11", teslimler: [], durum: "siparis",
  },
  {
    id: "sa4", no: "SA-039", santiyeId: "s1", malzeme: "Çimento (50 kg torba)", stokId: "cimento", fiyatKartiId: "cimento", miktar: 400, birim: "torba",
    ihtiyacTarihi: "2026-12-10", talepEden: "Murat Kaya", talepTarihi: "2026-12-05", acil: false,
    teklifler: [tk("sa4t1", "Kartal Yapı Market", 285, 1, 0, "havale"), tk("sa4t2", "Anadolu Yapı Malzemeleri", 292, 2, 30, "cek")],
    secilenTeklifId: "sa4t1", onayTarihi: "2026-12-06", beklenenTeslim: "2026-12-08",
    teslimler: [{ id: "sa4d1", tarih: "2026-12-08", miktar: 200, irsaliyeNo: "A-55120", alan: "Murat Kaya" }], durum: "siparis",
  },
  {
    id: "sa5", no: "SA-036", santiyeId: "s2", malzeme: "Saten alçı (25 kg torba)", miktar: 600, birim: "torba",
    ihtiyacTarihi: "2026-12-04", talepEden: "Emre Demir", talepTarihi: "2026-11-28", acil: false,
    teklifler: [tk("sa5t1", "İzmir Yapı Market", 182, 2, 15, "havale"), tk("sa5t2", "Ege Alçı Bayi", 188, 1, 30, "cek")],
    secilenTeklifId: "sa5t1", onayTarihi: "2026-11-30", beklenenTeslim: "2026-12-02",
    teslimler: [{ id: "sa5d1", tarih: "2026-12-03", miktar: 600, irsaliyeNo: "İY-20931", alan: "Emre Demir" }], durum: "teslim",
  },
  {
    id: "sa6", no: "SA-040", santiyeId: "s3", malzeme: "Kalıp plywood 18 mm", miktar: 300, birim: "plaka",
    ihtiyacTarihi: "2026-12-12", talepEden: "Hasan Yılmaz", talepTarihi: "2026-12-06", acil: false,
    teklifler: [tk("sa6t1", "Başkent Kereste", 1_240, 3, 30, "cek")],
    teslimler: [], durum: "red", redNedeni: "Kartal deposunda 210 plaka var; oradan transfer edilecek.",
  },
];

const TARIH_ALANLARI = ["ihtiyacTarihi", "talepTarihi", "onayTarihi", "beklenenTeslim"] as const;

export const satinAlmaDeposu = depoOlustur<SatinAlma[]>(ORNEK_SATIN_ALMALAR, (ilk) => {
  const kayma = gunFarki(DEMO_BUGUN, bugunISO());
  if (!kayma) return ilk;
  return ilk.map((sa) => {
    const y: SatinAlma = { ...sa, teslimler: sa.teslimler.map((t) => ({ ...t, tarih: gunEkle(t.tarih, kayma) })) };
    TARIH_ALANLARI.forEach((a) => {
      if (y[a]) y[a] = gunEkle(y[a]!, kayma);
    });
    return y;
  });
}, "sr-satinAlma");

export const satinAlmaGuncelle = (id: string, degisen: Partial<SatinAlma>) =>
  satinAlmaDeposu.ayarla((l) => l.map((x) => (x.id === id ? { ...x, ...degisen } : x)));

export function rolKullanici(rol: Rol) {
  return kullaniciBul(rol === "sef" ? DEMO_SEF_ID : rol === "muhasebe" ? "u2" : "u1")?.ad ?? "";
}

export function yeniTalepOlustur(v: { santiyeId: string; malzeme: string; stokId?: string; fiyatKartiId?: string; miktar: number; birim: string; ihtiyacTarihi: string; acil: boolean; not?: string; rol: Rol }) {
  const id = "sa" + Date.now().toString(36);
  const l = satinAlmaDeposu.al();
  const sonNo = Math.max(0, ...l.map((x) => Number(x.no.replace(/\D/g, "")) || 0));
  const { rol, ...alanlar } = v;
  const sa: SatinAlma = { ...alanlar, id, no: `SA-${String(sonNo + 1).padStart(3, "0")}`, talepEden: rolKullanici(rol), talepTarihi: bugunISO(), teklifler: [], teslimler: [], durum: "talep" };
  satinAlmaDeposu.ayarla((eski) => [sa, ...eski]);
  void kaydiGonder({ tur: "talep", ozet: `${sa.no} · ${fmtMiktar(sa.miktar)} ${sa.birim} ${sa.malzeme}`, veri: sa });
  return id;
}
const fmtMiktar = (n: number) => n.toLocaleString("tr-TR");

/** Teslim kaydı; malzeme depo takibindeyse stoğa giriş yapar, miktar tamamlanınca talebi kapatır */
export function teslimAl(sa: SatinAlma, t: Omit<Teslim, "id">) {
  const yeni: Teslim = { ...t, id: "d" + Date.now().toString(36) };
  const teslimler = [...sa.teslimler, yeni];
  urldenBlob(t.fotoUrl).then((fotolar) => kaydiGonder({ tur: "teslim", ozet: `${sa.no} · ${fmtMiktar(t.miktar)} ${sa.birim} ${sa.malzeme}`, veri: { satinAlmaId: sa.id, teslim: { ...yeni, fotoUrl: [] } }, fotolar }));
  const toplam = teslimler.reduce((a, x) => a + x.miktar, 0);
  satinAlmaGuncelle(sa.id, { teslimler, durum: toplam >= sa.miktar ? "teslim" : "siparis" });
  if (sa.stokId && depodaVar(sa.stokId, sa.santiyeId)) {
    stokMiktarDegistir(sa.stokId, t.miktar, sa.santiyeId);
    stokHareketEkle({ santiyeId: sa.santiyeId, yon: "giris", kalem: sa.malzeme, miktar: `${t.miktar.toLocaleString("tr-TR")} ${sa.birim}`, aciklama: `${secilenTeklif(sa)?.tedarikci ?? ""} · ${sa.no}${t.irsaliyeNo ? ` · İrsaliye ${t.irsaliyeNo}` : ""}`, kaynak: "satinalma" });
  }
}
