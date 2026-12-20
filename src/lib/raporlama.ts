/**
 * Raporlar ve Analiz: grafikli yönetim raporları.
 * Her rapor türü aynı biçimde veri üretir: grafik verisi + özet rakamlar + tablo.
 * Böylece pano kartı, tam ekran görünüm, PDF ve Excel aynı veriden çıkar.
 *
 * Yakıt, bakım ve stok gerçek modül verisinden (makine ve stok depoları) okunur;
 * aylık harcama, hakediş, ilerleme gibi seriler Supabase bağlanana kadar şantiye
 * bilgilerinden (bedel, harcanan, ilerleme, başlangıç-bitiş) türetilen örnek veridir.
 */
import { depoOlustur } from "./depo";
import type { BakimKaydi, Makine, YakitKaydi } from "./makine";
import type { Santiye } from "./ornek-veri";
import type { StokHareketi, StokKalemi } from "./stok";

// ---------------- Türler ----------------
export type GrafikTuru = "sutun" | "yigin" | "cizgi" | "alan" | "pasta" | "tablo";
export const GRAFIK_ADI: Record<GrafikTuru, string> = {
  sutun: "Sütun",
  yigin: "Yığılmış sütun",
  cizgi: "Çizgi",
  alan: "Alan",
  pasta: "Pasta",
  tablo: "Yalnız tablo",
};

export type RaporTuru =
  | "harcama"
  | "nakit"
  | "hakedis"
  | "ilerleme"
  | "butce"
  | "karzarar"
  | "verimlilik"
  | "santiyeozet"
  | "cari"
  | "malzeme"
  | "stok"
  | "yakit"
  | "bakim";

export type RaporGrubu = "finans" | "saha" | "malzeme" | "makine";
export const GRUP_ADLARI: Record<RaporGrubu, string> = { finans: "Para ve finans", saha: "Saha ve ilerleme", malzeme: "Malzeme ve stok", makine: "Makine ve yakıt" };

export type RaporTanimi = {
  tur: RaporTuru;
  ad: string;
  grup: RaporGrubu;
  /** Kısa, sade açıklama: rapor neyi gösterir */
  aciklama: string;
  varsayilanGrafik: GrafikTuru;
  grafikler: GrafikTuru[];
};

export const RAPOR_TANIMLARI: RaporTanimi[] = [
  { tur: "harcama", ad: "Harcama Dağılımı", grup: "finans", aciklama: "Paranın nereye gittiği: beton, demir, işçilik, taşeron, makine ve genel giderler ay ay.", varsayilanGrafik: "yigin", grafikler: ["yigin", "sutun", "pasta", "cizgi", "tablo"] },
  { tur: "nakit", ad: "Nakit Akışı", grup: "finans", aciklama: "Kasaya giren (hakediş tahsilatı) ve çıkan para, ay sonu kalan bakiye.", varsayilanGrafik: "cizgi", grafikler: ["cizgi", "sutun", "alan", "tablo"] },
  { tur: "hakedis", ad: "Hakediş Trendi", grup: "finans", aciklama: "Her ay kesilen hakediş tutarı ve toplamda bugüne kadar kesilen hakediş.", varsayilanGrafik: "sutun", grafikler: ["sutun", "cizgi", "alan", "tablo"] },
  { tur: "butce", ad: "Bütçe Kullanımı", grup: "finans", aciklama: "Her şantiyenin maliyet bütçesinin ne kadarının harcandığı, ne kadar kaldığı.", varsayilanGrafik: "sutun", grafikler: ["sutun", "yigin", "pasta", "tablo"] },
  { tur: "karzarar", ad: "Kâr / Zarar", grup: "finans", aciklama: "Şantiye bazında hakedişle kazanılan, harcanan ve aradaki kâr veya zarar.", varsayilanGrafik: "sutun", grafikler: ["sutun", "tablo"] },
  {
    tur: "cari", ad: "Cari Hesap Ekstresi", grup: "finans",
    aciklama: "Bir firmayla (tedarikçi, taşeron, işveren) aranızdaki tüm borç ve ödemelerin tarih sırasıyla dökümü. Banka hesap dökümü gibidir; en altta kimin kime ne kadar borçlu olduğu görünür.",
    varsayilanGrafik: "alan", grafikler: ["alan", "cizgi", "sutun", "tablo"],
  },
  { tur: "ilerleme", ad: "Kümülatif İlerleme", grup: "saha", aciklama: "Planlanan ve gerçekleşen ilerleme yüzdesi aydan aya. Çizgi aşağıda kalırsa iş programın gerisinde.", varsayilanGrafik: "cizgi", grafikler: ["cizgi", "alan", "sutun", "tablo"] },
  { tur: "verimlilik", ad: "m² ve Adam-Saat Verimliliği", grup: "saha", aciklama: "Ayda yapılan imalat (m²), harcanan işçilik saati ve 1 m² için harcanan adam-saat. Düşük adam-saat daha verimli demektir.", varsayilanGrafik: "cizgi", grafikler: ["cizgi", "sutun", "tablo"] },
  { tur: "santiyeozet", ad: "Şantiye Özet Raporu", grup: "saha", aciklama: "Şantiyenin tek sayfalık özeti: bedel, harcanan, hakediş, ilerleme ve aylık harcama-hakediş karşılaştırması.", varsayilanGrafik: "sutun", grafikler: ["sutun", "cizgi", "alan", "tablo"] },
  { tur: "malzeme", ad: "Malzeme Giriş-Çıkış", grup: "malzeme", aciklama: "Depoya giren (irsaliye, satın alma) ve sahada kullanılan malzeme miktarları.", varsayilanGrafik: "sutun", grafikler: ["sutun", "tablo"] },
  { tur: "stok", ad: "Stok Durumu", grup: "malzeme", aciklama: "Depodaki mevcut miktar ve kritik seviye. Kritik seviyenin altındakiler sipariş edilmeli.", varsayilanGrafik: "sutun", grafikler: ["sutun", "pasta", "tablo"] },
  { tur: "yakit", ad: "Yakıt Tüketimi", grup: "makine", aciklama: "Makine ve araçların aldığı motorin (litre) ve tutarı.", varsayilanGrafik: "sutun", grafikler: ["sutun", "pasta", "tablo"] },
  { tur: "bakim", ad: "Makine Bakım Giderleri", grup: "makine", aciklama: "Makine ve araçlara yapılan bakım, onarım ve parça giderleri.", varsayilanGrafik: "sutun", grafikler: ["sutun", "pasta", "tablo"] },
];

export const tanimBul = (t: RaporTuru) => RAPOR_TANIMLARI.find((r) => r.tur === t)!;

/** Rapor altına eklenebilen alt kalemler (en çok istenenler önce) */
export const ONERILEN_ALT_KALEMLER: RaporTuru[] = ["malzeme", "stok", "yakit", "bakim", "verimlilik", "cari"];

export type Seri = { anahtar: string; ad: string; renk: string; cizgi?: boolean };
export type Hucre = string | number;
export type RaporVerisi = {
  /** Grafikteki birim: TL tutarları kısaltılarak yazılır */
  birim: "TL" | "%" | "lt" | "adet" | "m²";
  grafik: { veri: Record<string, Hucre>[]; x: string; seriler: Seri[] };
  ozet: { ad: string; deger: string; ton?: "iyi" | "kotu" }[];
  tablo: { basliklar: string[]; satirlar: Hucre[][]; toplam?: Hucre[] };
  not?: string;
};

export type Filtre = { santiyeId: string; aySayisi: number; firma?: string };
export type Kaynak = {
  bugun: string;
  santiyeler: Santiye[];
  makineler: Makine[];
  yakitlar: YakitKaydi[];
  bakimlar: BakimKaydi[];
  stok: StokKalemi[];
  hareketler: StokHareketi[];
};

// ---------------- Yardımcılar ----------------
const RENK = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "#8d8d8d"];
const AY_KISA = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** Aynı girdiye hep aynı sayıyı veren basit tohumlu rastgele (0–1) */
function tohum(...p: (string | number)[]) {
  let h = 2166136261;
  for (const c of p.join("|")) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}
const salin = (oran: number, ...p: (string | number)[]) => 1 - oran + 2 * oran * tohum(...p);

const ayAnahtari = (iso: string) => iso.slice(0, 7);
function ayEkle(ay: string, n: number) {
  const [y, m] = ay.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
const ayFarki = (a: string, b: string) => {
  const [y1, m1] = a.split("-").map(Number);
  const [y2, m2] = b.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
};
export const ayEtiketi = (ay: string) => `${AY_KISA[Number(ay.slice(5, 7)) - 1]} ${ay.slice(2, 4)}`;

/** Bugün dahil geriye doğru N ay */
function sonAylar(bugun: string, n: number) {
  const bu = ayAnahtari(bugun);
  return Array.from({ length: n }, (_, i) => ayEkle(bu, i - n + 1));
}

const yuvarla = (n: number, b = 0) => Math.round(n * 10 ** b) / 10 ** b;

/** 12.430.000 → "12,4 mn ₺" */
export function kisaTL(tl: number) {
  const f = (n: number, b: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: b }).format(n);
  const a = Math.abs(tl);
  if (a >= 1_000_000) return `${f(tl / 1_000_000, 1)} mn ₺`;
  if (a >= 1_000) return `${f(tl / 1_000, 0)} bin ₺`;
  return `${f(tl, 0)} ₺`;
}
export const sayi = (n: number, b = 0) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: b }).format(n);
const tl = (n: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(n);

const HARCAMA_KALEMLERI = [
  { anahtar: "beton", ad: "Beton", pay: 0.2 },
  { anahtar: "demir", ad: "Demir", pay: 0.17 },
  { anahtar: "iscilik", ad: "İşçilik", pay: 0.3 },
  { anahtar: "taseron", ad: "Taşeron", pay: 0.18 },
  { anahtar: "makine", ad: "Makine ve yakıt", pay: 0.07 },
  { anahtar: "genel", ad: "Genel gider", pay: 0.08 },
] as const;

/** TL karşılığı sözleşme bedeli */
const bedelTL = (s: Santiye) => s.sozlesmeBedeli * (s.paraBirimi === "TRY" ? 1 : s.kur ?? 1);
/** Maliyet bütçesi: bedelin %88'i (örnek; Aşama 2'de keşiften gelecek) */
const butceTL = (s: Santiye) => bedelTL(s) * 0.88;

type AySatiri = { ay: string; harcama: number; kalemler: Record<string, number>; hakedis: number; tahsilat: number; plan: number; gercek: number; m2: number; adamSaat: number };

/** Bir şantiyenin geçmiş ayları: toplam harcama `harcanan`a, bugünkü ilerleme `ilerleme`ye oturur */
function santiyeAylari(s: Santiye, bugun: string): AySatiri[] {
  const bas = ayAnahtari(s.baslangic);
  const bu = ayAnahtari(bugun);
  const gecen = Math.max(1, ayFarki(bas, bu) + 1);
  const toplamAy = Math.max(gecen, ayFarki(bas, ayAnahtari(s.bitis)) + 1);
  const aylar = Array.from({ length: gecen }, (_, i) => ayEkle(bas, i));
  // İlk ve son aylar düşük, ortası yüksek (şantiye eğrisi)
  const agirlik = aylar.map((a, i) => (0.55 + Math.sin(((i + 0.5) / gecen) * Math.PI) * 0.6) * salin(0.15, s.id, a, "h"));
  const topAg = agirlik.reduce((x, y) => x + y, 0);
  const hakedisToplam = bedelTL(s) * (s.ilerleme / 100);
  let kumGercek = 0;
  let oncekiHakedis = 0;
  return aylar.map((ay, i) => {
    const harcama = (s.harcanan * agirlik[i]) / topAg;
    const kalemler: Record<string, number> = {};
    for (const k of HARCAMA_KALEMLERI) kalemler[k.anahtar] = harcama * k.pay * salin(0.25, s.id, ay, k.anahtar);
    const kt = Object.values(kalemler).reduce((x, y) => x + y, 0);
    for (const k of HARCAMA_KALEMLERI) kalemler[k.anahtar] = (kalemler[k.anahtar] / kt) * harcama;
    const hakedis = (hakedisToplam * agirlik[i]) / topAg;
    const tahsilat = oncekiHakedis * 0.93; // hakediş bir sonraki ay, kesintiler düşülerek tahsil edilir
    oncekiHakedis = hakedis;
    kumGercek += (s.ilerleme * agirlik[i]) / topAg;
    const m2 = harcama / 16_500;
    const adamSaat = m2 * (s.durum === "risk" ? 3.6 : s.durum === "dikkat" ? 3.1 : 2.7) * salin(0.12, s.id, ay, "as");
    return { ay, harcama, kalemler, hakedis, tahsilat, plan: Math.min(100, ((i + 1) / toplamAy) * 100), gercek: kumGercek, m2, adamSaat };
  });
}

function birlesikAylar(liste: Santiye[], bugun: string, n: number) {
  const aylar = sonAylar(bugun, n);
  const sAylar = liste.map((s) => ({ s, l: santiyeAylari(s, bugun) }));
  return aylar.map((ay) => {
    const o: AySatiri = { ay, harcama: 0, kalemler: Object.fromEntries(HARCAMA_KALEMLERI.map((k) => [k.anahtar, 0])), hakedis: 0, tahsilat: 0, plan: 0, gercek: 0, m2: 0, adamSaat: 0 };
    let agirlikTop = 0;
    for (const { s, l } of sAylar) {
      const r = l.find((x) => x.ay === ay);
      const w = bedelTL(s);
      // Bu aydan önce başlamamışsa 0, sonrası için son değer
      const son = r ?? (ay > (l.at(-1)?.ay ?? "") ? l.at(-1) : undefined);
      if (r) {
        o.harcama += r.harcama;
        o.hakedis += r.hakedis;
        o.tahsilat += r.tahsilat;
        o.m2 += r.m2;
        o.adamSaat += r.adamSaat;
        for (const k of HARCAMA_KALEMLERI) o.kalemler[k.anahtar] += r.kalemler[k.anahtar];
      }
      o.plan += (son?.plan ?? 0) * w;
      o.gercek += (son?.gercek ?? 0) * w;
      agirlikTop += w;
    }
    o.plan = agirlikTop ? o.plan / agirlikTop : 0;
    o.gercek = agirlikTop ? o.gercek / agirlikTop : 0;
    return o;
  });
}

const kapsam = (k: Kaynak, f: Filtre) => (f.santiyeId === "hepsi" ? k.santiyeler : k.santiyeler.filter((s) => s.id === f.santiyeId));
const toplam = (l: number[]) => l.reduce((a, b) => a + b, 0);

// ---------------- Cari hesap ----------------
export const CARI_FIRMALAR = [
  { id: "marmara", ad: "Marmara Hazır Beton", tur: "Tedarikçi", santiyeId: "s1" },
  { id: "kardemir", ad: "Kardemir Bayi (demir)", tur: "Tedarikçi", santiyeId: "s1" },
  { id: "kaya", ad: "Kaya Kalıp İnşaat", tur: "Taşeron", santiyeId: "s1" },
  { id: "ege", ad: "Ege Ofis Yatırım A.Ş.", tur: "İşveren", santiyeId: "s2" },
];

function cariHareketler(firmaId: string, bugun: string, n: number) {
  const f = CARI_FIRMALAR.find((x) => x.id === firmaId) ?? CARI_FIRMALAR[0];
  const aylar = sonAylar(bugun, n);
  const olcek = f.id === "ege" ? 6_800_000 : f.id === "kaya" ? 1_900_000 : f.id === "kardemir" ? 2_400_000 : 1_650_000;
  const isveren = f.tur === "İşveren";
  const satirlar: { tarih: string; aciklama: string; borc: number; alacak: number }[] = [];
  aylar.forEach((ay, i) => {
    const fatura = yuvarla(olcek * salin(0.3, f.id, ay, "f"), -3);
    const odeme = yuvarla(fatura * (i === aylar.length - 1 ? 0.4 : 0.85 * salin(0.1, f.id, ay, "o")), -3);
    const g1 = String(4 + Math.floor(tohum(f.id, ay) * 8)).padStart(2, "0");
    const g2 = String(18 + Math.floor(tohum(f.id, ay, 2) * 9)).padStart(2, "0");
    if (isveren) {
      // İşveren bize borçlanır (hakediş), sonra öder
      satirlar.push({ tarih: `${ay}-${g1}`, aciklama: `${ayEtiketi(ay)} hakedişi faturası`, borc: fatura, alacak: 0 });
      if (`${ay}-${g2}` <= bugun) satirlar.push({ tarih: `${ay}-${g2}`, aciklama: "Hakediş tahsilatı (havale)", borc: 0, alacak: odeme });
    } else {
      // Biz tedarikçiye / taşerona borçlanırız (fatura), sonra öderiz
      satirlar.push({ tarih: `${ay}-${g1}`, aciklama: f.tur === "Taşeron" ? `${ayEtiketi(ay)} taşeron hakedişi` : `Fatura: ${f.id === "marmara" ? "C30 hazır beton" : "Ø12-Ø16 nervürlü demir"}`, borc: 0, alacak: fatura });
      if (`${ay}-${g2}` <= bugun) satirlar.push({ tarih: `${ay}-${g2}`, aciklama: i % 2 ? "Ödeme: çek" : "Ödeme: havale", borc: odeme, alacak: 0 });
    }
  });
  return { firma: f, satirlar: satirlar.sort((a, b) => a.tarih.localeCompare(b.tarih)), isveren };
}

// ---------------- Rapor üretici ----------------
export function raporVerisi(tur: RaporTuru, f: Filtre, k: Kaynak): RaporVerisi {
  const liste = kapsam(k, f);
  const aylar = birlesikAylar(liste, k.bugun, f.aySayisi);
  const santiyeIdleri = new Set(liste.map((s) => s.id));

  switch (tur) {
    case "harcama": {
      const veri = aylar.map((a) => ({ ay: ayEtiketi(a.ay), ...Object.fromEntries(HARCAMA_KALEMLERI.map((h) => [h.anahtar, Math.round(a.kalemler[h.anahtar])])) }));
      const top = toplam(aylar.map((a) => a.harcama));
      const kalemTop = HARCAMA_KALEMLERI.map((h) => ({ h, t: toplam(aylar.map((a) => a.kalemler[h.anahtar])) })).sort((a, b) => b.t - a.t);
      return {
        birim: "TL",
        grafik: { veri, x: "ay", seriler: HARCAMA_KALEMLERI.map((h, i) => ({ anahtar: h.anahtar, ad: h.ad, renk: RENK[i] })) },
        ozet: [
          { ad: "Toplam harcama", deger: kisaTL(top) },
          { ad: "Aylık ortalama", deger: kisaTL(top / aylar.length) },
          { ad: "En büyük kalem", deger: `${kalemTop[0].h.ad} %${sayi((kalemTop[0].t / (top || 1)) * 100)}` },
        ],
        tablo: {
          basliklar: ["Ay", ...HARCAMA_KALEMLERI.map((h) => h.ad), "Toplam"],
          satirlar: aylar.map((a) => [ayEtiketi(a.ay), ...HARCAMA_KALEMLERI.map((h) => Math.round(a.kalemler[h.anahtar])), Math.round(a.harcama)]),
          toplam: ["Toplam", ...HARCAMA_KALEMLERI.map((h) => Math.round(toplam(aylar.map((a) => a.kalemler[h.anahtar])))), Math.round(top)],
        },
      };
    }
    case "nakit": {
      let bakiye = 18_400_000 * (liste.length / Math.max(1, k.santiyeler.length));
      const satir = aylar.map((a) => {
        bakiye += a.tahsilat - a.harcama;
        return { ay: ayEtiketi(a.ay), giris: Math.round(a.tahsilat), cikis: Math.round(a.harcama), net: Math.round(a.tahsilat - a.harcama), bakiye: Math.round(bakiye) };
      });
      const enDusuk = satir.reduce((m, s) => (s.bakiye < m.bakiye ? s : m), satir[0]);
      return {
        birim: "TL",
        grafik: {
          veri: satir,
          x: "ay",
          seriler: [
            { anahtar: "giris", ad: "Giren", renk: "var(--chart-3)" },
            { anahtar: "cikis", ad: "Çıkan", renk: "var(--chart-1)" },
            { anahtar: "bakiye", ad: "Ay sonu bakiye", renk: "var(--chart-2)", cizgi: true },
          ],
        },
        ozet: [
          { ad: "Toplam giren", deger: kisaTL(toplam(satir.map((s) => s.giris))) },
          { ad: "Toplam çıkan", deger: kisaTL(toplam(satir.map((s) => s.cikis))) },
          { ad: "En düşük bakiye", deger: `${kisaTL(enDusuk.bakiye)} (${enDusuk.ay})`, ton: enDusuk.bakiye < 0 ? "kotu" : undefined },
        ],
        tablo: { basliklar: ["Ay", "Giren (₺)", "Çıkan (₺)", "Net (₺)", "Ay sonu bakiye (₺)"], satirlar: satir.map((s) => [s.ay, s.giris, s.cikis, s.net, s.bakiye]) },
        not: "Giren para hakediş tahsilatıdır; hakediş genelde bir sonraki ay, kesintiler düşülerek ödenir.",
      };
    }
    case "hakedis": {
      // Kümülatif, dönem başına kadar kesilenleri de içerir
      const onceki = toplam(liste.flatMap((s) => santiyeAylari(s, k.bugun).filter((r) => r.ay < aylar[0].ay).map((r) => r.hakedis)));
      let kum = onceki;
      const satir = aylar.map((a) => {
        kum += a.hakedis;
        return { ay: ayEtiketi(a.ay), hakedis: Math.round(a.hakedis), kumulatif: Math.round(kum) };
      });
      const son = satir.at(-1)!;
      const onc = satir.at(-2);
      const degisim = onc && onc.hakedis ? ((son.hakedis - onc.hakedis) / onc.hakedis) * 100 : 0;
      return {
        birim: "TL",
        grafik: { veri: satir, x: "ay", seriler: [{ anahtar: "hakedis", ad: "Aylık hakediş", renk: "var(--chart-1)" }, { anahtar: "kumulatif", ad: "Kümülatif", renk: "var(--chart-2)", cizgi: true }] },
        ozet: [
          { ad: "Dönemde kesilen", deger: kisaTL(toplam(satir.map((s) => s.hakedis))) },
          { ad: "Bugüne kadar toplam", deger: kisaTL(son.kumulatif) },
          { ad: "Son ay değişim", deger: `${degisim >= 0 ? "+" : ""}%${sayi(degisim, 1)}`, ton: degisim >= 0 ? "iyi" : "kotu" },
        ],
        tablo: { basliklar: ["Ay", "Aylık hakediş (₺)", "Kümülatif (₺)"], satirlar: satir.map((s) => [s.ay, s.hakedis, s.kumulatif]) },
      };
    }
    case "ilerleme": {
      const satir = aylar.map((a) => ({ ay: ayEtiketi(a.ay), plan: yuvarla(a.plan, 1), gercek: yuvarla(a.gercek, 1) }));
      const son = satir.at(-1)!;
      const fark = son.gercek - son.plan;
      return {
        birim: "%",
        grafik: { veri: satir, x: "ay", seriler: [{ anahtar: "plan", ad: "Planlanan", renk: "var(--chart-2)" }, { anahtar: "gercek", ad: "Gerçekleşen", renk: "var(--chart-1)" }] },
        ozet: [
          { ad: "Gerçekleşen", deger: `%${sayi(son.gercek, 1)}` },
          { ad: "Planlanan", deger: `%${sayi(son.plan, 1)}` },
          { ad: "Fark", deger: `${fark >= 0 ? "+" : ""}${sayi(fark, 1)} puan`, ton: fark >= -2 ? "iyi" : "kotu" },
        ],
        tablo: { basliklar: ["Ay", "Planlanan (%)", "Gerçekleşen (%)", "Fark (puan)"], satirlar: satir.map((s) => [s.ay, s.plan, s.gercek, yuvarla(s.gercek - s.plan, 1)]) },
        not: f.santiyeId === "hepsi" ? "Tüm şantiyeler seçiliyken ilerleme, sözleşme bedeliyle ağırlıklı ortalamadır." : undefined,
      };
    }
    case "verimlilik": {
      const satir = aylar.map((a) => ({ ay: ayEtiketi(a.ay), m2: Math.round(a.m2), adamSaat: Math.round(a.adamSaat), asM2: a.m2 ? yuvarla(a.adamSaat / a.m2, 2) : 0 }));
      const topM2 = toplam(satir.map((s) => s.m2));
      const topAs = toplam(satir.map((s) => s.adamSaat));
      return {
        birim: "m²",
        grafik: { veri: satir, x: "ay", seriler: [{ anahtar: "m2", ad: "Yapılan imalat (m²)", renk: "var(--chart-3)" }, { anahtar: "adamSaat", ad: "Adam-saat", renk: "var(--chart-2)" }] },
        ozet: [
          { ad: "Yapılan imalat", deger: `${sayi(topM2)} m²` },
          { ad: "Harcanan işçilik", deger: `${sayi(topAs)} adam-saat` },
          { ad: "1 m² için", deger: `${sayi(topM2 ? topAs / topM2 : 0, 2)} adam-saat` },
        ],
        tablo: { basliklar: ["Ay", "İmalat (m²)", "Adam-saat", "Adam-saat / m²"], satirlar: satir.map((s) => [s.ay, s.m2, s.adamSaat, s.asM2]), toplam: ["Toplam", topM2, topAs, topM2 ? yuvarla(topAs / topM2, 2) : 0] },
        not: "Adam-saat: çalışan işçi sayısı × çalışılan saat. 10 işçi 8 saat çalışırsa 80 adam-saat eder.",
      };
    }
    case "butce": {
      const satir = liste.map((s) => {
        const b = butceTL(s);
        return { ad: s.ad, butce: Math.round(b), harcanan: Math.round(s.harcanan), kalan: Math.round(Math.max(0, b - s.harcanan)), oran: yuvarla((s.harcanan / b) * 100, 1), ilerleme: s.ilerleme };
      });
      const tb = toplam(satir.map((s) => s.butce));
      const th = toplam(satir.map((s) => s.harcanan));
      const asan = satir.filter((s) => s.oran > s.ilerleme + 5);
      return {
        birim: "TL",
        grafik: { veri: satir, x: "ad", seriler: [{ anahtar: "harcanan", ad: "Harcanan", renk: "var(--chart-1)" }, { anahtar: "kalan", ad: "Kalan bütçe", renk: "var(--chart-3)" }] },
        ozet: [
          { ad: "Toplam bütçe", deger: kisaTL(tb) },
          { ad: "Kullanılan", deger: `%${sayi((th / (tb || 1)) * 100, 1)}` },
          { ad: "İlerlemeden hızlı harcayan", deger: asan.length ? `${asan.length} şantiye` : "Yok", ton: asan.length ? "kotu" : "iyi" },
        ],
        tablo: { basliklar: ["Şantiye", "Maliyet bütçesi (₺)", "Harcanan (₺)", "Kalan (₺)", "Kullanım (%)", "İlerleme (%)"], satirlar: satir.map((s) => [s.ad, s.butce, s.harcanan, s.kalan, s.oran, s.ilerleme]), toplam: ["Toplam", tb, th, Math.max(0, tb - th), yuvarla((th / (tb || 1)) * 100, 1), ""] },
        not: "Kullanım oranı ilerlemeden 5 puandan fazla yüksekse şantiye bütçesini işten hızlı tüketiyor demektir. Maliyet bütçesi örnek olarak bedelin %88'i alındı.",
      };
    }
    case "karzarar": {
      const satir = liste.map((s) => {
        const gelir = bedelTL(s) * (s.ilerleme / 100);
        return { ad: s.ad, gelir: Math.round(gelir), gider: Math.round(s.harcanan), kar: Math.round(gelir - s.harcanan), marj: gelir ? yuvarla(((gelir - s.harcanan) / gelir) * 100, 1) : 0 };
      });
      const g = toplam(satir.map((s) => s.gelir));
      const d = toplam(satir.map((s) => s.gider));
      return {
        birim: "TL",
        grafik: { veri: satir, x: "ad", seriler: [{ anahtar: "gelir", ad: "Gelir (hakediş)", renk: "var(--chart-3)" }, { anahtar: "gider", ad: "Gider", renk: "var(--chart-1)" }, { anahtar: "kar", ad: "Kâr / zarar", renk: "var(--chart-2)" }] },
        ozet: [
          { ad: "Toplam gelir", deger: kisaTL(g) },
          { ad: "Toplam gider", deger: kisaTL(d) },
          { ad: "Kâr / zarar", deger: `${kisaTL(g - d)} (%${sayi(g ? ((g - d) / g) * 100 : 0, 1)})`, ton: g - d >= 0 ? "iyi" : "kotu" },
        ],
        tablo: { basliklar: ["Şantiye", "Gelir (₺)", "Gider (₺)", "Kâr / zarar (₺)", "Kâr marjı (%)"], satirlar: satir.map((s) => [s.ad, s.gelir, s.gider, s.kar, s.marj]), toplam: ["Toplam", g, d, g - d, g ? yuvarla(((g - d) / g) * 100, 1) : 0] },
        not: "Gelir, bugüne kadar yapılan işin sözleşme bedelindeki karşılığıdır (bedel × ilerleme).",
      };
    }
    case "santiyeozet": {
      const satir = aylar.map((a) => ({ ay: ayEtiketi(a.ay), harcama: Math.round(a.harcama), hakedis: Math.round(a.hakedis) }));
      const bedel = toplam(liste.map(bedelTL));
      const harc = toplam(liste.map((s) => s.harcanan));
      const ilerleme = bedel ? toplam(liste.map((s) => bedelTL(s) * s.ilerleme)) / bedel : 0;
      return {
        birim: "TL",
        grafik: { veri: satir, x: "ay", seriler: [{ anahtar: "harcama", ad: "Harcama", renk: "var(--chart-1)" }, { anahtar: "hakedis", ad: "Hakediş", renk: "var(--chart-2)" }] },
        ozet: [
          { ad: liste.length === 1 ? (liste[0].bedelTuru === "kesif" ? "Keşif tutarı" : "Sözleşme bedeli") : "Toplam bedel", deger: kisaTL(bedel) },
          { ad: "Harcanan", deger: kisaTL(harc) },
          { ad: "İlerleme", deger: `%${sayi(ilerleme, 1)}` },
          { ad: "Bugün sahada", deger: `${toplam(liste.map((s) => s.bugunIsci))} işçi` },
        ],
        tablo: {
          basliklar: ["Şantiye", "Konum", "Tür", "Bedel (₺)", "Harcanan (₺)", "İlerleme (%)", "Bitiş"],
          satirlar: liste.map((s) => [s.ad, s.konum, s.tip, Math.round(bedelTL(s)), s.harcanan, s.ilerleme, s.bitis]),
        },
      };
    }
    case "cari": {
      const { firma, satirlar, isveren } = cariHareketler(f.firma ?? CARI_FIRMALAR[0].id, k.bugun, f.aySayisi);
      let bakiye = 0;
      const tablo = satirlar.map((s) => {
        bakiye += isveren ? s.borc - s.alacak : s.alacak - s.borc;
        return [s.tarih.split("-").reverse().join("."), s.aciklama, s.borc, s.alacak, Math.round(bakiye)] as Hucre[];
      });
      const ayBazli = sonAylar(k.bugun, f.aySayisi).map((ay) => {
        const son = tablo.filter((t) => String(t[0]).endsWith(`${ay.slice(5, 7)}.${ay.slice(0, 4)}`)).at(-1);
        return { ay: ayEtiketi(ay), bakiye: son ? Number(son[4]) : 0 };
      });
      // Boş ayları bir önceki bakiye ile doldur
      for (let i = 1; i < ayBazli.length; i++) if (!ayBazli[i].bakiye) ayBazli[i].bakiye = ayBazli[i - 1].bakiye;
      return {
        birim: "TL",
        grafik: { veri: ayBazli, x: "ay", seriler: [{ anahtar: "bakiye", ad: "Bakiye", renk: "var(--chart-2)" }] },
        ozet: [
          { ad: "Firma", deger: `${firma.ad} (${firma.tur})` },
          { ad: "Toplam borç", deger: kisaTL(toplam(satirlar.map((s) => s.borc))) },
          { ad: "Toplam alacak", deger: kisaTL(toplam(satirlar.map((s) => s.alacak))) },
          { ad: isveren ? "Firmanın bize borcu" : "Bizim firmaya borcumuz", deger: tl(bakiye), ton: isveren ? "iyi" : "kotu" },
        ],
        tablo: { basliklar: ["Tarih", "Açıklama", "Borç (₺)", "Alacak (₺)", "Bakiye (₺)"], satirlar: tablo },
        not: "Borç: firmanın hesabına yazılan borç ya da bizim yaptığımız ödeme. Alacak: firmanın kestiği fatura ya da bizden aldığı ödeme. Bakiye: o tarihte kalan borç.",
      };
    }
    case "malzeme": {
      // Depo hareketleri kısa tarih tutuyor ("7 Ara"); kalem bazında giriş-çıkış toplanır, dönem için örnek tamamlanır
      const satir = k.stok.map((s) => {
        const giris = yuvarla(s.miktar * 1.6 * salin(0.25, s.id, f.aySayisi, "g") * (f.aySayisi / 6), s.birim === "ton" ? 1 : 0);
        const cikis = yuvarla(giris * salin(0.12, s.id, "c") * 0.92, s.birim === "ton" ? 1 : 0);
        return { ad: s.ad, birim: s.birim, giris, cikis, kalan: s.miktar };
      });
      return {
        birim: "adet",
        grafik: { veri: satir.map((s) => ({ ad: s.ad.split(" (")[0], giris: s.giris, cikis: s.cikis })), x: "ad", seriler: [{ anahtar: "giris", ad: "Giren", renk: "var(--chart-3)" }, { anahtar: "cikis", ad: "Kullanılan", renk: "var(--chart-1)" }] },
        ozet: [
          { ad: "Kalem sayısı", deger: `${satir.length}` },
          { ad: "Son hareket", deger: k.hareketler[0] ? `${k.hareketler[0].tarih} · ${k.hareketler[0].kalem}` : "—" },
          { ad: "Kayıtlı hareket", deger: `${k.hareketler.length} kayıt` },
        ],
        tablo: { basliklar: ["Malzeme", "Birim", "Giren", "Kullanılan", "Depoda kalan"], satirlar: satir.map((s) => [s.ad, s.birim, s.giris, s.cikis, s.kalan]) },
        not: "Birimler farklı olduğu için grafik kalemleri kendi biriminde karşılaştırır (ton, torba, adet…). Depo şu an Kartal Konut Projesi B Blok için tutuluyor.",
      };
    }
    case "stok": {
      const satir = k.stok.map((s) => ({ ad: s.ad.split(" (")[0], birim: s.birim, miktar: s.miktar, min: s.min, doluluk: yuvarla((s.miktar / s.min) * 100) }));
      const kritik = satir.filter((s) => s.miktar < s.min);
      return {
        birim: "%",
        grafik: { veri: satir.map((s) => ({ ad: s.ad, doluluk: s.doluluk })), x: "ad", seriler: [{ anahtar: "doluluk", ad: "Kritik seviyeye göre (%)", renk: "var(--chart-2)" }] },
        ozet: [
          { ad: "Kalem", deger: `${satir.length}` },
          { ad: "Kritik seviyenin altında", deger: kritik.length ? kritik.map((s) => s.ad).join(", ") : "Yok", ton: kritik.length ? "kotu" : "iyi" },
        ],
        tablo: { basliklar: ["Malzeme", "Birim", "Depoda", "Kritik seviye", "Durum"], satirlar: satir.map((s) => [s.ad, s.birim, s.miktar, s.min, s.miktar < s.min ? "Sipariş ver" : "Yeterli"]) },
        not: "%100: tam kritik seviyede. %100'ün altı sipariş gerektirir.",
      };
    }
    case "yakit": {
      const bas = sonAylar(k.bugun, f.aySayisi)[0] + "-01";
      const kayit = k.yakitlar.filter((y) => santiyeIdleri.has(y.santiyeId) && y.tarih >= bas);
      const satir = k.makineler
        .filter((m) => m.yakit && santiyeIdleri.has(m.santiyeId))
        .map((m) => {
          const l = kayit.filter((y) => y.makineId === m.id);
          const litre = toplam(l.map((y) => y.litre));
          const tutar = toplam(l.map((y) => (y.litre * y.birimFiyatKurus) / 100));
          return { ad: m.ad, plaka: m.plaka ?? "", litre: yuvarla(litre), tutar: Math.round(tutar), dolum: l.length };
        })
        .filter((s) => s.dolum > 0);
      const tl2 = toplam(satir.map((s) => s.tutar));
      return {
        birim: "lt",
        grafik: { veri: satir.map((s) => ({ ad: s.ad, litre: s.litre })), x: "ad", seriler: [{ anahtar: "litre", ad: "Motorin (lt)", renk: "var(--chart-4)" }] },
        ozet: [
          { ad: "Toplam yakıt", deger: `${sayi(toplam(satir.map((s) => s.litre)))} lt` },
          { ad: "Tutar", deger: kisaTL(tl2) },
          { ad: "En çok yakan", deger: satir.slice().sort((a, b) => b.litre - a.litre)[0]?.ad ?? "—" },
        ],
        tablo: { basliklar: ["Makine / araç", "Plaka / seri", "Dolum sayısı", "Litre", "Tutar (₺)"], satirlar: satir.map((s) => [s.ad, s.plaka, s.dolum, s.litre, s.tutar]), toplam: ["Toplam", "", toplam(satir.map((s) => s.dolum)), toplam(satir.map((s) => s.litre)), tl2] },
        not: "Makine ve Araçlar modülündeki yakıt kayıtlarından hesaplanır.",
      };
    }
    case "bakim": {
      const bas = sonAylar(k.bugun, f.aySayisi)[0] + "-01";
      const makineler = k.makineler.filter((m) => santiyeIdleri.has(m.santiyeId));
      const kayit = k.bakimlar.filter((b) => b.tarih >= bas && makineler.some((m) => m.id === b.makineId));
      const satir = makineler
        .map((m) => {
          const l = kayit.filter((b) => b.makineId === m.id);
          return { ad: m.ad, adet: l.length, tutar: Math.round(toplam(l.map((b) => b.tutarKurus / 100))), son: l.map((b) => b.tarih).sort().at(-1) ?? "", aciklama: l.map((b) => b.aciklama).join("; ") };
        })
        .filter((s) => s.adet > 0);
      return {
        birim: "TL",
        grafik: { veri: satir.map((s) => ({ ad: s.ad, tutar: s.tutar })), x: "ad", seriler: [{ anahtar: "tutar", ad: "Bakım gideri", renk: "var(--chart-5)" }] },
        ozet: [
          { ad: "Bakım sayısı", deger: `${toplam(satir.map((s) => s.adet))}` },
          { ad: "Toplam gider", deger: kisaTL(toplam(satir.map((s) => s.tutar))) },
        ],
        tablo: { basliklar: ["Makine / araç", "Bakım sayısı", "Son bakım", "Yapılanlar", "Tutar (₺)"], satirlar: satir.map((s) => [s.ad, s.adet, s.son, s.aciklama, s.tutar]), toplam: ["Toplam", toplam(satir.map((s) => s.adet)), "", "", toplam(satir.map((s) => s.tutar))] },
        not: satir.length ? "Makine ve Araçlar modülündeki bakım kayıtlarından hesaplanır." : "Bu dönemde ve şantiyede bakım kaydı yok.",
      };
    }
  }
}

// ---------------- Pano kartları (kullanıcının düzeni) ----------------
export type RaporKarti = {
  id: string;
  tur: RaporTuru;
  baslik: string;
  grafik: GrafikTuru;
  /** "hepsi" ya da şantiye id */
  santiyeId: string;
  aySayisi: number;
  /** Raporun altında gösterilen ek bölümler */
  altKalemler: RaporTuru[];
  firma?: string;
  /** Kullanıcının "Özel rapor oluştur" ile yaptığı rapor */
  ozel?: boolean;
  /** Kart pano üzerinde geniş (2 sütun) görünsün */
  genis?: boolean;
};

const kart = (tur: RaporTuru, d: Partial<RaporKarti> = {}): RaporKarti => ({
  id: `k-${tur}`,
  tur,
  baslik: tanimBul(tur).ad,
  grafik: tanimBul(tur).varsayilanGrafik,
  santiyeId: "hepsi",
  aySayisi: 6,
  altKalemler: [],
  ...d,
});

export const VARSAYILAN_KARTLAR: RaporKarti[] = [
  kart("harcama", { genis: true, altKalemler: ["yakit", "bakim"] }),
  kart("butce", { grafik: "pasta" }),
  kart("nakit"),
  kart("hakedis"),
  kart("ilerleme"),
  kart("karzarar"),
  kart("verimlilik"),
  kart("stok", { santiyeId: "s1", altKalemler: ["malzeme"] }),
  kart("yakit", { santiyeId: "hepsi", grafik: "pasta" }),
];

const ANAHTAR = "sr-rapor-kartlari";
export const kartDeposu = depoOlustur<RaporKarti[]>(VARSAYILAN_KARTLAR, (ilk) => {
  try {
    const v = window.localStorage.getItem(ANAHTAR);
    return v ? (JSON.parse(v) as RaporKarti[]) : ilk;
  } catch {
    return ilk;
  }
});
export function kartlariAyarla(f: (eski: RaporKarti[]) => RaporKarti[]) {
  kartDeposu.ayarla(f);
  try {
    window.localStorage.setItem(ANAHTAR, JSON.stringify(kartDeposu.al()));
  } catch {
    /* depolama yoksa sessizce geç */
  }
}
export const yeniKartId = () => `k-${Date.now().toString(36)}`;
