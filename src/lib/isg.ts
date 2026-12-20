/**
 * İSG ve kalite kontrol: günlük İSG kontrolü, kaza / ramak kala kaydı, KKD zimmeti,
 * beton döküm öncesi kontrol ve numune (kırım) takibi.
 *
 * Mevzuat notları (2026, İSG uzmanı ve yapı denetimle teyit edilmeli):
 * - İş kazası kolluğa derhal, SGK'ya kazadan sonraki 3 iş günü içinde bildirilir (5510 sk. md. 13; e-Sigorta).
 * - Beton numunesi: laboratuvara dökümden en az 1 gün önce bildirilir; tek transmikserlik dökümde 5 numune
 *   (2'si 7, 3'ü 28 günde kırılır). Daha büyük dökümlerde sayı hacim ve alana göre tablodan belirlenir
 *   (Beton Numuneleri Genelgesi 2015/04).
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

// ---------------- Günlük İSG kontrolü ----------------
export const ISG_MADDELERI = [
  { id: "kkd", ad: "Çalışanlar baret, iş ayakkabısı ve yelek kullanıyor" },
  { id: "kemer", ad: "Yüksekte çalışanların emniyet kemeri bağlı" },
  { id: "iskele", ad: "İskeleler sağlam, korkuluklu ve yeşil kartlı" },
  { id: "bosluk", ad: "Kat kenarları ve döşeme boşlukları kapalı" },
  { id: "elektrik", ad: "Elektrik panoları kapalı, kaçak akım rölesi çalışıyor" },
  { id: "kazi", ad: "Kazı kenarları korunmuş, şev veya iksa uygun" },
  { id: "vinc", ad: "Vinç ve kaldırma ekipmanının periyodik kontrolü geçerli" },
  { id: "yangin", ad: "Yangın söndürücüler yerinde ve dolu" },
  { id: "duzen", ad: "Geçiş yolları açık, malzeme düzenli istiflenmiş" },
  { id: "ilkyardim", ad: "İlk yardım dolabı dolu, acil numaralar asılı" },
] as const;
export type IsgMaddeId = (typeof ISG_MADDELERI)[number]["id"];
export type IsgCevap = { durum: "uygun" | "uygunsuz" | "yok"; not?: string; fotoUrl?: string[]; gorevId?: string };
export type IsgKontrol = { id: string; santiyeId: string; tarih: string; saat: string; yapan: string; cevaplar: Partial<Record<IsgMaddeId, IsgCevap>> };

const hepsiUygun = (haric: Partial<Record<IsgMaddeId, IsgCevap>> = {}) =>
  Object.fromEntries(ISG_MADDELERI.map((m) => [m.id, haric[m.id] ?? { durum: "uygun" }])) as Record<IsgMaddeId, IsgCevap>;

const ORNEK_KONTROLLER: IsgKontrol[] = [
  { id: "ik1", santiyeId: "s1", tarih: "2026-12-08", saat: "08:10", yapan: "Murat Kaya", cevaplar: hepsiUygun({ bosluk: { durum: "uygunsuz", not: "5. kat merdiven boşluğunda korkuluk yok", gorevId: "g1" }, kazi: { durum: "yok" } }) },
  { id: "ik2", santiyeId: "s1", tarih: "2026-12-07", saat: "08:05", yapan: "Murat Kaya", cevaplar: hepsiUygun({ kazi: { durum: "yok" } }) },
  { id: "ik3", santiyeId: "s2", tarih: "2026-12-09", saat: "08:20", yapan: "Emre Demir", cevaplar: hepsiUygun({ kazi: { durum: "yok" }, yangin: { durum: "uygunsuz", not: "Zemin kattaki tüpün dolum tarihi geçmiş" } }) },
  { id: "ik4", santiyeId: "s3", tarih: "2026-12-08", saat: "07:55", yapan: "Hasan Yılmaz", cevaplar: hepsiUygun({ vinc: { durum: "yok" } }) },
];

export function kontrolOzeti(k: IsgKontrol) {
  const l = Object.values(k.cevaplar);
  return { uygunsuz: l.filter((c) => c?.durum === "uygunsuz").length, uygun: l.filter((c) => c?.durum === "uygun").length, toplam: ISG_MADDELERI.length };
}

// ---------------- Kaza ve ramak kala ----------------
export type Yaralanma = "yok" | "hafif" | "is-goremez" | "agir";
export const YARALANMA_ADI: Record<Yaralanma, string> = { yok: "Yaralanma yok", hafif: "Hafif (ilk yardım)", "is-goremez": "İş göremezlik (rapor)", agir: "Ağır / hastaneye kaldırıldı" };
export type Olay = {
  id: string;
  santiyeId: string;
  tur: "kaza" | "ramak-kala";
  tarih: string;
  saat: string;
  yer: string;
  kisi?: string;
  aciklama: string;
  yaralanma: Yaralanma;
  onlem: string;
  tanik?: string;
  kaydeden: string;
  sgkBildirildi?: string; // tarih
  fotoUrl?: string[];
};

const ORNEK_OLAYLAR: Olay[] = [
  {
    id: "o1", santiyeId: "s2", tur: "kaza", tarih: "2026-12-07", saat: "14:35", yer: "3. kat sıva iskelesi", kisi: "Selim Tekin (Usta Sıva Ltd.)",
    aciklama: "İskele platformundan inerken ayağı kaydı, sol bileğini burktu. İlk yardım yapıldı, hastanede kontrol edildi; 2 gün istirahat raporu verildi.",
    yaralanma: "is-goremez", onlem: "İskele merdiven basamaklarına kaydırmaz bant yapıştırıldı; ekibe iskele kullanımı eğitimi tekrarlandı.", tanik: "Cem Arslan", kaydeden: "Emre Demir",
  },
  {
    id: "o2", santiyeId: "s1", tur: "ramak-kala", tarih: "2026-12-04", saat: "10:15", yer: "Vinç yükleme alanı",
    aciklama: "Vinçle taşınan kalıp panelinden bir parça koptu, kimsenin olmadığı alana düştü.",
    yaralanma: "yok", onlem: "Sapanlar değiştirildi; yük altında durma yasağı için alan şeritle kapatıldı.", kaydeden: "Murat Kaya",
  },
  {
    id: "o3", santiyeId: "s1", tur: "kaza", tarih: "2026-11-18", saat: "09:40", yer: "Demir kesme tezgâhı", kisi: "İbrahim Kurt",
    aciklama: "Demir keserken eldivensiz çalışan işçinin elinde kesik oluştu; dikiş atıldı, 3 gün rapor.",
    yaralanma: "is-goremez", onlem: "KKD zimmetleri yenilendi, tezgâha eldiven uyarısı asıldı.", kaydeden: "Murat Kaya", sgkBildirildi: "2026-11-19",
  },
];

/** Kazadan sonraki 3 iş günü (hafta sonu atlanır; resmi tatiller için uyarı verilir) */
export function sgkSonGun(kazaTarihi: string) {
  let t = kazaTarihi;
  let say = 0;
  while (say < 3) {
    t = gunEkle(t, 1);
    const [y, m, g] = t.split("-").map(Number);
    const gun = new Date(y, m - 1, g).getDay();
    if (gun !== 0 && gun !== 6) say++;
  }
  return t;
}

// ---------------- KKD zimmeti ----------------
export const KKD_TURLERI = ["Baret", "İş ayakkabısı", "Reflektörlü yelek", "İş eldiveni", "Emniyet kemeri", "Koruyucu gözlük", "Kulak koruyucu", "Toz maskesi"] as const;
export type KkdZimmet = { id: string; santiyeId: string; calisan: string; gorevi: string; malzemeler: string[]; tarih: string; veren: string; imza?: string };

const ORNEK_ZIMMETLER: KkdZimmet[] = [
  { id: "z1", santiyeId: "s1", calisan: "Mehmet Öztürk", gorevi: "Kalıpçı ustası", malzemeler: ["Baret", "İş ayakkabısı", "Reflektörlü yelek", "Emniyet kemeri", "İş eldiveni"], tarih: "2026-09-16", veren: "Murat Kaya" },
  { id: "z2", santiyeId: "s1", calisan: "Ali Çelik", gorevi: "Kalıpçı", malzemeler: ["Baret", "İş ayakkabısı", "Reflektörlü yelek", "Emniyet kemeri"], tarih: "2026-09-16", veren: "Murat Kaya" },
  { id: "z3", santiyeId: "s1", calisan: "İbrahim Kurt", gorevi: "Demirci", malzemeler: ["Baret", "İş ayakkabısı", "Reflektörlü yelek", "İş eldiveni", "Koruyucu gözlük"], tarih: "2026-11-18", veren: "Murat Kaya" },
  { id: "z4", santiyeId: "s1", calisan: "Osman Aksoy", gorevi: "Operatör", malzemeler: ["Baret", "İş ayakkabısı", "Reflektörlü yelek", "Kulak koruyucu"], tarih: "2026-10-02", veren: "Murat Kaya" },
  { id: "z5", santiyeId: "s2", calisan: "Cem Arslan", gorevi: "Duvarcı ustası", malzemeler: ["Baret", "İş ayakkabısı", "Reflektörlü yelek", "Toz maskesi"], tarih: "2026-10-12", veren: "Emre Demir" },
];

// ---------------- Beton döküm ve numune ----------------
export const DOKUM_MADDELERI = [
  { id: "kalip", ad: "Kalıp ölçü, şakul ve terazisi kontrol edildi" },
  { id: "iskele", ad: "Kalıp iskelesi ve dikmeler sağlam" },
  { id: "donati", ad: "Donatı projeye uygun (çap, adet, aralık, bindirme)" },
  { id: "paspayi", ad: "Pas payı takozları yerinde" },
  { id: "tesisat", ad: "Elektrik ve tesisat boruları yerleştirildi" },
  { id: "temizlik", ad: "Kalıp içi temiz ve ıslatıldı" },
  { id: "denetim", ad: "Yapı denetim donatı kontrolünü yaptı, onay verdi" },
  { id: "lab", ad: "Laboratuvara en az 1 gün önce bildirildi" },
  { id: "ekipman", ad: "Pompa, vibratör ve yedek vibratör hazır" },
  { id: "hava", ad: "Hava uygun; don veya aşırı sıcak önlemi alındı" },
] as const;
export type DokumMaddeId = (typeof DOKUM_MADDELERI)[number]["id"];

/** Beton sınıfı → karakteristik küp dayanımı (MPa) */
export const BETON_SINIFLARI: Record<string, number> = { "C20/25": 25, "C25/30": 30, "C30/37": 37, "C35/45": 45, "C40/50": 50 };

export type Dokum = {
  id: string;
  santiyeId: string;
  tarih: string;
  mahal: string;
  sinif: string;
  hacimM3: number;
  tedarikci: string;
  kontrol: Partial<Record<DokumMaddeId, boolean>>;
  dokuldu: boolean;
  numuneSayisi?: number;
  /** Laboratuvar sonuçları, MPa (küp) */
  kirim7?: number[];
  kirim28?: number[];
};

/** Genelge 2015/04 tablosundan yaklaşık numune sayısı (laboratuvarla teyit edilir) */
export function onerilenNumune(hacimM3: number) {
  if (hacimM3 <= 12) return { toplam: 5, yedi: 2, yirmiSekiz: 3, not: "Tek transmikser" };
  if (hacimM3 < 25) return { toplam: 6, yedi: 2, yirmiSekiz: 4, not: "0–24 m³" };
  if (hacimM3 <= 100) return { toplam: 9, yedi: 3, yirmiSekiz: 6, not: "25–100 m³" };
  return { toplam: 9, yedi: 3, yirmiSekiz: 6, not: "100 m³ üstü: tablodan artar, laboratuvarla belirleyin" };
}

/** TS EN 206 ilk üretim ölçütüne benzer basit kontrol: ortalama ≥ fck + 4, her biri ≥ fck − 4 */
export function kirimDegerlendir(sonuclar: number[] | undefined, fck: number) {
  if (!sonuclar?.length) return null;
  const ort = sonuclar.reduce((a, x) => a + x, 0) / sonuclar.length;
  const uygun = ort >= fck + 4 && sonuclar.every((x) => x >= fck - 4);
  return { ort, uygun };
}

const tamKontrol = Object.fromEntries(DOKUM_MADDELERI.map((m) => [m.id, true])) as Record<DokumMaddeId, boolean>;
const ORNEK_DOKUMLER: Dokum[] = [
  { id: "d1", santiyeId: "s1", tarih: "2026-12-11", mahal: "B Blok 6. kat döşeme ve kirişler", sinif: "C30/37", hacimM3: 180, tedarikci: "Marmara Hazır Beton", kontrol: { kalip: true, iskele: true, donati: true, paspayi: true, temizlik: false, lab: true, ekipman: true }, dokuldu: false },
  { id: "d2", santiyeId: "s1", tarih: "2026-12-02", mahal: "B Blok 5. kat perde ve kolonlar", sinif: "C30/37", hacimM3: 64, tedarikci: "Marmara Hazır Beton", kontrol: tamKontrol, dokuldu: true, numuneSayisi: 9, kirim7: [29.4, 30.1, 28.8] },
  { id: "d3", santiyeId: "s1", tarih: "2026-11-10", mahal: "B Blok 4. kat döşeme", sinif: "C30/37", hacimM3: 172, tedarikci: "Marmara Hazır Beton", kontrol: tamKontrol, dokuldu: true, numuneSayisi: 12, kirim7: [28.9, 30.4, 29.7], kirim28: [41.8, 43.2, 40.9, 42.5, 39.8, 42.1] },
  { id: "d4", santiyeId: "s3", tarih: "2026-11-24", mahal: "Villa 3 temel", sinif: "C30/37", hacimM3: 38, tedarikci: "Başkent Beton", kontrol: tamKontrol, dokuldu: true, numuneSayisi: 9, kirim7: [24.1, 25.3, 23.8] },
];

// ---------------- Depolar (örnek tarihler tarayıcıda bugüne kaydırılır) ----------------
const kayma = () => gunFarki(DEMO_BUGUN, bugunISO());
const kaydir = <T extends { tarih: string }>(l: T[], ek?: (x: T, k: number) => Partial<T>) => {
  const k = kayma();
  return k ? l.map((x) => ({ ...x, tarih: gunEkle(x.tarih, k), ...(ek?.(x, k) ?? {}) })) : l;
};

export const isgKontrolDeposu = depoOlustur<IsgKontrol[]>(ORNEK_KONTROLLER, (l) => kaydir(l), "sr-isgKontrol");
export const olayDeposu = depoOlustur<Olay[]>(ORNEK_OLAYLAR, (l) => kaydir(l, (x, k) => (x.sgkBildirildi ? { sgkBildirildi: gunEkle(x.sgkBildirildi, k) } : {})), "sr-olay");
export const zimmetDeposu = depoOlustur<KkdZimmet[]>(ORNEK_ZIMMETLER, (l) => kaydir(l), "sr-zimmet");
export const dokumDeposu = depoOlustur<Dokum[]>(ORNEK_DOKUMLER, (l) => kaydir(l), "sr-dokum");

export const ISG_CALISANLARI: Record<string, { ad: string; gorevi: string }[]> = {
  s1: [
    { ad: "Mehmet Öztürk", gorevi: "Kalıpçı ustası" }, { ad: "Ali Çelik", gorevi: "Kalıpçı" }, { ad: "Hüseyin Koç", gorevi: "Demirci ustası" },
    { ad: "İbrahim Kurt", gorevi: "Demirci" }, { ad: "Mustafa Şimşek", gorevi: "Duvarcı" }, { ad: "Ramazan Polat", gorevi: "Düz işçi" },
    { ad: "Yusuf Erdoğan", gorevi: "Düz işçi" }, { ad: "Osman Aksoy", gorevi: "Operatör" },
  ],
  s2: [{ ad: "Cem Arslan", gorevi: "Duvarcı ustası" }, { ad: "Kadir Yıldırım", gorevi: "Duvarcı" }, { ad: "Selim Tekin", gorevi: "Sıvacı" }],
};
