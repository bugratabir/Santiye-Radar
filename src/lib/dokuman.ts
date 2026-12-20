/**
 * Doküman arşivi: pafta ve projeler (revizyonlu), ruhsat ve izinler, sözleşmeler, yapı denetim yazışmaları,
 * sigorta / teminat gibi süreli belgeler, İSG belgeleri.
 * Prototipte yüklenen dosya tarayıcı belleğinde durur; Aşama 2'de Supabase Storage'a, şirket ve şantiye klasörüne yüklenecek.
 */
import { kaydiGonder } from "./cevrimdisi";
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type DokumanKategori = "proje" | "ruhsat" | "sozlesme" | "yazisma" | "sureli" | "isg" | "fatura";
export const KATEGORI_ADI: Record<DokumanKategori, string> = {
  proje: "Proje ve paftalar",
  ruhsat: "Ruhsat ve izinler",
  sozlesme: "Sözleşmeler",
  yazisma: "Yapı denetim yazışmaları",
  sureli: "Sigorta, teminat, muayene",
  isg: "İSG belgeleri",
  fatura: "Fatura ve irsaliyeler",
};

export type Dokuman = {
  id: string;
  santiyeId: string;
  kategori: DokumanKategori;
  ad: string;
  dosyaAdi: string;
  boyutKB: number;
  yukleyen: string;
  tarih: string;
  /** Paftalarda: aynı "grup" altındaki en yüksek revizyon güncel kabul edilir */
  grup?: string;
  revizyon?: number;
  /** Süreli belgelerde bitiş tarihi */
  bitis?: string;
  /** Yazışmalarda */
  yon?: "gelen" | "giden";
  sayi?: string;
  cevapSonTarih?: string;
  cevaplandi?: boolean;
  /** Yazıdaki eksik için açılan görev */
  gorevId?: string;
  /** Süreli belgenin yerine yenisi yüklendiyse takipten düşer */
  yenilendi?: boolean;
  not?: string;
  /** Yalnızca bu oturumda yüklenen dosyalar için (blob:) */
  url?: string;
};

const ORNEK: Dokuman[] = [
  // Proje ve paftalar (s1)
  { id: "dk1", santiyeId: "s1", kategori: "proje", ad: "Mimari kat planları", dosyaAdi: "B-Blok_Mimari_Kat_Planlari_R4.pdf", boyutKB: 8420, yukleyen: "Ahmet Yıldız", tarih: "2026-11-27", grup: "mimari-kat", revizyon: 4, not: "6–12. katlarda daire bölmeleri değişti." },
  { id: "dk2", santiyeId: "s1", kategori: "proje", ad: "Mimari kat planları", dosyaAdi: "B-Blok_Mimari_Kat_Planlari_R3.pdf", boyutKB: 8110, yukleyen: "Ahmet Yıldız", tarih: "2026-08-14", grup: "mimari-kat", revizyon: 3 },
  { id: "dk3", santiyeId: "s1", kategori: "proje", ad: "Statik proje: 6. kat döşeme ve kirişler", dosyaAdi: "S-06_Doseme_R2.dwg", boyutKB: 2310, yukleyen: "Murat Kaya", tarih: "2026-12-03", grup: "statik-6", revizyon: 2, not: "Asansör kuyusu perdesi eklendi (R3 revizyonu ile uyumlu)." },
  { id: "dk4", santiyeId: "s1", kategori: "proje", ad: "Elektrik tesisat projesi", dosyaAdi: "E-Tesisat_Genel_R1.pdf", boyutKB: 5260, yukleyen: "Ahmet Yıldız", tarih: "2026-04-02", grup: "elektrik", revizyon: 1 },
  // Ruhsat ve izinler
  { id: "dk5", santiyeId: "s1", kategori: "ruhsat", ad: "Yapı ruhsatı 2026/0412", dosyaAdi: "Yapi_Ruhsati_2026-0412.pdf", boyutKB: 640, yukleyen: "Ahmet Yıldız", tarih: "2026-02-18" },
  { id: "dk6", santiyeId: "s1", kategori: "ruhsat", ad: "Kazı ve hafriyat izni", dosyaAdi: "Hafriyat_Izni.pdf", boyutKB: 310, yukleyen: "Ahmet Yıldız", tarih: "2026-03-01" },
  { id: "dk7", santiyeId: "s2", kategori: "ruhsat", ad: "Yapı ruhsatı 2025/1187", dosyaAdi: "Yapi_Ruhsati_2025-1187.pdf", boyutKB: 590, yukleyen: "Ahmet Yıldız", tarih: "2025-09-30" },
  // Sözleşmeler
  { id: "dk8", santiyeId: "s1", kategori: "sozlesme", ad: "Kaya Kalıp İnşaat taşeron sözleşmesi", dosyaAdi: "Taseron_KayaKalip_imzali.pdf", boyutKB: 1220, yukleyen: "Elif Şahin", tarih: "2026-09-12" },
  { id: "dk9", santiyeId: "s2", kategori: "sozlesme", ad: "Ege Ofis Yatırım anahtar teslim sözleşmesi", dosyaAdi: "Isveren_Sozlesmesi_EgeOfis.pdf", boyutKB: 2980, yukleyen: "Ahmet Yıldız", tarih: "2025-10-10" },
  // Yapı denetim yazışmaları
  { id: "dk10", santiyeId: "s1", kategori: "yazisma", ad: "Uygunsuzluk bildirimi: 5. kat kolon pas payı", dosyaAdi: "YD-2026-318.pdf", boyutKB: 420, yukleyen: "Murat Kaya", tarih: "2026-12-05", yon: "gelen", sayi: "YD-2026/318", cevapSonTarih: "2026-12-12", cevaplandi: false, not: "Pas payı takozlarının eksik olduğu 4 kolon için fotoğraflı düzeltme istendi." },
  { id: "dk11", santiyeId: "s1", kategori: "yazisma", ad: "6 no’lu hakediş onayı", dosyaAdi: "YD-2026-301.pdf", boyutKB: 260, yukleyen: "Murat Kaya", tarih: "2026-11-21", yon: "gelen", sayi: "YD-2026/301" },
  { id: "dk12", santiyeId: "s1", kategori: "yazisma", ad: "4. kat döşeme donatı kontrolü talebi", dosyaAdi: "Yazi_2026-112.pdf", boyutKB: 180, yukleyen: "Murat Kaya", tarih: "2026-11-08", yon: "giden", sayi: "YY-2026/112" },
  { id: "dk13", santiyeId: "s2", kategori: "yazisma", ad: "Cephe iskelesi eksiklikleri", dosyaAdi: "YD-2026-0277.pdf", boyutKB: 350, yukleyen: "Emre Demir", tarih: "2026-11-30", yon: "gelen", sayi: "YD-2026/277", cevapSonTarih: "2026-12-07", cevaplandi: true },
  // Süreli belgeler
  { id: "dk14", santiyeId: "s1", kategori: "sureli", ad: "İnşaat all-risk (CAR) sigorta poliçesi", dosyaAdi: "CAR_Police_2026.pdf", boyutKB: 1150, yukleyen: "Elif Şahin", tarih: "2026-01-05", bitis: "2027-01-05" },
  { id: "dk15", santiyeId: "s1", kategori: "sureli", ad: "Kule vinç periyodik kontrol raporu", dosyaAdi: "Vinc_Periyodik_2026.pdf", boyutKB: 870, yukleyen: "Murat Kaya", tarih: "2026-09-10", bitis: "2027-03-10" },
  { id: "dk16", santiyeId: "s1", kategori: "sureli", ad: "Cephe iskelesi uygunluk raporu", dosyaAdi: "Iskele_Uygunluk.pdf", boyutKB: 520, yukleyen: "Murat Kaya", tarih: "2026-09-01", bitis: "2026-12-01", not: "Yenilenmesi için iskele firması arandı." },
  { id: "dk17", santiyeId: "s2", kategori: "sureli", ad: "Kesin teminat mektubu (işverene verilen)", dosyaAdi: "Teminat_Mektubu_EgeOfis.pdf", boyutKB: 210, yukleyen: "Elif Şahin", tarih: "2025-10-10", bitis: "2026-12-20", not: "Banka ile uzatma görüşülecek." },
  // İSG
  { id: "dk18", santiyeId: "s1", kategori: "isg", ad: "Risk değerlendirmesi raporu", dosyaAdi: "Risk_Degerlendirmesi_2026.pdf", boyutKB: 1840, yukleyen: "Murat Kaya", tarih: "2026-03-05" },
  { id: "dk19", santiyeId: "s1", kategori: "isg", ad: "Acil durum eylem planı", dosyaAdi: "Acil_Durum_Plani.pdf", boyutKB: 960, yukleyen: "Murat Kaya", tarih: "2026-03-05" },
  // Fatura
  { id: "dk20", santiyeId: "s1", kategori: "fatura", ad: "Marmara Hazır Beton faturası (Kasım)", dosyaAdi: "Fatura_MarmaraBeton_2026-11.pdf", boyutKB: 140, yukleyen: "Elif Şahin", tarih: "2026-11-30" },
];

const TARIHLER = ["tarih", "bitis", "cevapSonTarih"] as const;
export const dokumanDeposu = depoOlustur<Dokuman[]>(ORNEK, (ilk) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  if (!k) return ilk;
  return ilk.map((d) => {
    const y = { ...d };
    TARIHLER.forEach((a) => {
      if (y[a]) y[a] = gunEkle(y[a]!, k);
    });
    return y;
  });
}, "sr-dokuman");

/** Aynı pafta grubunda daha yeni revizyon varsa eski sayılır */
export function eskiRevizyon(d: Dokuman, tum: Dokuman[]) {
  if (!d.grup || d.revizyon === undefined) return false;
  return tum.some((x) => x.grup === d.grup && x.santiyeId === d.santiyeId && (x.revizyon ?? 0) > d.revizyon!);
}

export type SureDurumu = { tur: "doldu" | "yaklasti" | "gecerli"; gun: number };
export function sureDurumu(d: Dokuman, bugun: string): SureDurumu | null {
  if (!d.bitis || d.yenilendi) return null;
  const gun = gunFarki(bugun, d.bitis);
  return { tur: gun < 0 ? "doldu" : gun <= 30 ? "yaklasti" : "gecerli", gun };
}

/** Cevap bekleyen gelen yazı: kalan gün (eksi: gecikti) */
export function cevapDurumu(d: Dokuman, bugun: string) {
  if (d.kategori !== "yazisma" || d.yon !== "gelen" || !d.cevapSonTarih || d.cevaplandi) return null;
  return gunFarki(bugun, d.cevapSonTarih);
}

export const dosyaTuru = (ad: string) => (ad.split(".").pop() ?? "").toLowerCase();
export const boyutYaz = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1).replace(".", ",")} MB` : `${kb} KB`);

/** Takip edilmesi gerekenler: süresi dolan / 30 gün içinde dolacak belgeler ve cevap bekleyen gelen yazılar, en acil önce */
export type TakipMaddesi = { d: Dokuman; tur: "sure" | "cevap"; gun: number };
export function takipListesi(l: Dokuman[], bugun: string): TakipMaddesi[] {
  const sonuc: TakipMaddesi[] = [];
  l.forEach((d) => {
    const s = sureDurumu(d, bugun);
    if (s && s.tur !== "gecerli") sonuc.push({ d, tur: "sure", gun: s.gun });
    const c = cevapDurumu(d, bugun);
    if (c !== null) sonuc.push({ d, tur: "cevap", gun: c });
  });
  return sonuc.sort((a, b) => a.gun - b.gun);
}

/** Şef sözleşme ve faturaları görmez (fiyat içerir) */
export const SEF_KATEGORILERI: DokumanKategori[] = ["proje", "ruhsat", "yazisma", "sureli", "isg"];

/** Bu oturumda yüklenen dosyalar: paylaşmak ve metraja göndermek için. Aşama 2'de Storage yolu tutulacak. */
const dosyalar = new Map<string, File>();
export const dokumanDosyasi = (id: string) => dosyalar.get(id);

export type YeniDokuman = Omit<Dokuman, "id" | "tarih" | "dosyaAdi" | "boyutKB" | "url">;
/**
 * Arşive ekler. Aynı pafta grubuna yüklenen yeni revizyon eskisini kendiliğinden "eski" yapar.
 * `cevapVerilen`: bu yazı bir gelen yazıya cevapsa o yazı cevaplandı olur. `yerine`: süreli belgenin yenisi.
 */
export function dokumanEkle(v: YeniDokuman, dosya: File, bag?: { cevapVerilen?: string; yerine?: string }) {
  const id = "dk" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const d: Dokuman = {
    ...v,
    id,
    ...(v.kategori === "proje" ? { grup: v.grup ?? id, revizyon: v.revizyon ?? 0 } : {}),
    tarih: bugunISO(),
    dosyaAdi: dosya.name,
    boyutKB: Math.max(1, Math.round(dosya.size / 1024)),
    url: URL.createObjectURL(dosya),
  };
  dosyalar.set(d.id, dosya);
  dokumanDeposu.ayarla((l) => [
    d,
    ...l.map((x) => (x.id === bag?.cevapVerilen ? { ...x, cevaplandi: true } : x.id === bag?.yerine ? { ...x, yenilendi: true } : x)),
  ]);
  void kaydiGonder({ tur: "dokuman", ozet: `${KATEGORI_ADI[d.kategori]} · ${d.ad}`, veri: { dokuman: { ...d, url: undefined }, ...bag }, fotolar: [dosya] });
  return d;
}

/** Çevrimdışı kutudan geri konunca (uygulama kapanıp açıldıysa) */
export function dokumanGeriKoy(v: { dokuman: Dokuman; cevapVerilen?: string; yerine?: string }, dosya?: Blob) {
  const { dokuman, cevapVerilen, yerine } = v;
  if (dokumanDeposu.al().some((x) => x.id === dokuman.id)) return;
  const url = dosya ? URL.createObjectURL(dosya) : undefined;
  if (dosya) dosyalar.set(dokuman.id, new File([dosya], dokuman.dosyaAdi, { type: dosya.type }));
  dokumanDeposu.ayarla((l) => [
    { ...dokuman, url },
    ...l.map((x) => (x.id === cevapVerilen ? { ...x, cevaplandi: true } : x.id === yerine ? { ...x, yenilendi: true } : x)),
  ]);
}

/** Arşivdeki DWG/DXF'i metraj ekranına bir kez taşır */
let metrajIcin: File[] | null = null;
export function metrajaGonder(f: File) {
  metrajIcin = [f];
}
export function metrajCizimiAl() {
  const l = metrajIcin;
  metrajIcin = null;
  return l;
}

export const CIZIM_UZANTILARI = ["dwg", "dxf"];
export const GORSEL_UZANTILARI = ["jpg", "jpeg", "png", "webp", "heic"];
