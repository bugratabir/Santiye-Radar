/**
 * Makine, araç ve yakıt takibi.
 * Şef akşam her makinenin sayacını (saat ya da km) girer; yakıt dolumunda litre ve sayaç yazılır.
 * Böylece: makine başına tüketim (lt/saat, lt/100 km) çıkar ve normalden sapınca uyarı verilir (yakıt kaybı, arıza);
 * kiralık makinenin kira tahakkuku hesaplanır, boşta bekleyen kiralık makine yakalanır; bakım, muayene, sigorta ve
 * periyodik kontrol süreleri takip edilir.
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type MakineTuru = "ekskavator" | "loder" | "vinc" | "kamyon" | "jenerator" | "forklift" | "arac" | "diger";
export const MAKINE_TURU_ADI: Record<MakineTuru, string> = {
  ekskavator: "Ekskavatör", loder: "Beko loder", vinc: "Vinç", kamyon: "Kamyon", jenerator: "Jeneratör", forklift: "Forklift", arac: "Araç", diger: "Diğer",
};
export type KiraTipi = "saat" | "gun" | "ay";
export const KIRA_TIPI_ADI: Record<KiraTipi, string> = { saat: "Saatlik", gun: "Günlük", ay: "Aylık" };

export type Makine = {
  id: string;
  ad: string;
  tur: MakineTuru;
  plaka?: string;
  santiyeId: string;
  operator?: string;
  /** Sayaç türü: iş makinesinde çalışma saati, araçta km */
  sayac: "saat" | "km";
  /** Hiç kayıt yokken başlangıç sayacı */
  ilkSayac: number;
  sahiplik: "oz" | "kiralik";
  kira?: { firma: string; telefon?: string; tip: KiraTipi; ucretKurus: number; operatorlu: boolean; yakitBizden: boolean; baslangic: string };
  /** Yakıtla çalışıyor mu (kule vinç elektrikli) */
  yakit: boolean;
  /** Beklenen tüketim: lt/saat veya lt/100 km */
  normTuketim?: number;
  bakimAraligi?: number;
  sonBakimSayac?: number;
  sonBakimTarih?: string;
  /** Muayene, trafik sigortası, kasko, periyodik kontrol… */
  belgeler: { ad: string; bitis: string }[];
  ariza?: { tarih: string; aciklama: string; gorevId?: string };
};

export type CalismaDurumu = "calisti" | "bekledi" | "arizali";
export const CALISMA_DURUM_ADI: Record<CalismaDurumu, string> = { calisti: "Çalıştı", bekledi: "Boşta bekledi", arizali: "Arızalı" };
export type Calisma = { id: string; makineId: string; santiyeId: string; tarih: string; durum: CalismaDurumu; bas?: number; bit?: number; is?: string; operator?: string; yapan: string };
export type YakitKaydi = {
  id: string; makineId: string; santiyeId: string; tarih: string; litre: number; sayac: number; birimFiyatKurus: number;
  kaynak: "istasyon" | "tank"; fisNo?: string; fotoUrl?: string[]; yapan: string;
};
export type BakimKaydi = { id: string; makineId: string; tarih: string; sayac: number; aciklama: string; tutarKurus: number; yapan: string };

export const MOTORIN_KURUS = 8640; // örnek: Aralık 2026 istasyon fiyatı civarı (₺/lt)
export const birimAdi = (m: Pick<Makine, "sayac">) => (m.sayac === "km" ? "km" : "saat");
export const tuketimBirimi = (m: Pick<Makine, "sayac">) => (m.sayac === "km" ? "lt/100 km" : "lt/saat");

// ---------------- Örnek veri ----------------
const haftaGunu = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).getDay();
};
/** `bitis` hariç geriye doğru Pazar olmayan `adet` gün, eskiden yeniye */
function isGunleri(bitis: string, adet: number) {
  const l: string[] = [];
  let d = bitis;
  while (l.length < adet) {
    d = gunEkle(d, -1);
    if (haftaGunu(d) !== 0) l.unshift(d);
  }
  return l;
}
const GUNLER = isGunleri(DEMO_BUGUN, 18);

type Plan = {
  makine: Omit<Makine, "ilkSayac" | "sonBakimSayac" | "sonBakimTarih">;
  ilk: number;
  desen: number[];
  isler: string[];
  /** Yalnızca her n. gün kayıt (çağrılınca gelen makine) */
  seyrek?: number;
  sonBekledi?: number;
  sonArizali?: number;
  bugun?: number;
  yakitHer?: number;
  /** Son 5 iş gününde tüketim katsayısı (yakıt kaybını göstermek için) */
  sapma?: number;
  kaynak?: "istasyon" | "tank";
  /** Bakıma kalan (eksi: geçti) */
  bakimKalan?: number;
};

const PLANLAR: Plan[] = [
  {
    makine: {
      id: "m1", ad: "Kule vinç Potain MC 175", tur: "vinc", plaka: "Seri 71204", santiyeId: "s1", operator: "İsmail Er (firma operatörü)", sayac: "saat", sahiplik: "kiralik",
      kira: { firma: "Anadolu Vinç Kiralama", telefon: "0216 455 20 20", tip: "ay", ucretKurus: 28_500_000, operatorlu: true, yakitBizden: false, baslangic: "2026-04-01" },
      yakit: false, belgeler: [{ ad: "Periyodik kontrol raporu", bitis: "2027-03-10" }],
    },
    ilk: 3120, desen: [8.5, 9, 8, 9.5, 8, 9], isler: ["Kalıp ve donatı taşıma", "6. kat döşeme malzemesi", "Beton kovası, kolon dökümü"], bugun: 8,
  },
  {
    makine: {
      id: "m2", ad: "JCB 3CX beko loder", tur: "loder", plaka: "34 BYT 418", santiyeId: "s1", operator: "Ali Çelik", sayac: "saat", sahiplik: "oz",
      yakit: true, normTuketim: 7, bakimAraligi: 500, belgeler: [{ ad: "Trafik sigortası", bitis: "2027-02-14" }],
    },
    ilk: 4560, desen: [6, 7.5, 5, 8, 6.5, 7], isler: ["Moloz yükleme", "Çevre düzenleme kazısı", "Malzeme taşıma"], bugun: 6.5, yakitHer: 3, kaynak: "tank", bakimKalan: 24,
  },
  {
    makine: {
      id: "m3", ad: "Hyundai R210 ekskavatör", tur: "ekskavator", santiyeId: "s1", operator: "Firma operatörü", sayac: "saat", sahiplik: "kiralik",
      kira: { firma: "Yıldırım İş Makineleri", telefon: "0532 640 18 77", tip: "gun", ucretKurus: 1_450_000, operatorlu: true, yakitBizden: true, baslangic: "2026-11-02" },
      yakit: true, normTuketim: 16, belgeler: [{ ad: "Periyodik kontrol raporu", bitis: "2027-07-01" }],
    },
    ilk: 11840, desen: [8, 9, 7.5, 8.5], isler: ["Otopark rampası kazısı", "Altyapı kanal kazısı", "Hafriyat yükleme"], sonBekledi: 3, yakitHer: 2, kaynak: "tank",
  },
  {
    makine: {
      id: "m4", ad: "Ford Ranger pikap", tur: "arac", plaka: "34 KYT 552", santiyeId: "s1", operator: "Murat Kaya", sayac: "km", sahiplik: "oz",
      yakit: true, normTuketim: 9.5, bakimAraligi: 15000,
      belgeler: [{ ad: "Araç muayenesi", bitis: "2026-12-20" }, { ad: "Trafik sigortası", bitis: "2027-04-02" }, { ad: "Kasko", bitis: "2027-04-02" }],
    },
    ilk: 48120, desen: [64, 82, 45, 120, 58, 71], isler: ["Şantiye, nalbur, belediye", "Malzeme alımı", "Şantiye içi"], yakitHer: 5, kaynak: "istasyon", bakimKalan: 3800,
  },
  {
    makine: {
      id: "m5", ad: "Jeneratör 150 kVA", tur: "jenerator", plaka: "Seri G150-2291", santiyeId: "s1", sayac: "saat", sahiplik: "oz",
      yakit: true, normTuketim: 24, bakimAraligi: 250, belgeler: [],
    },
    ilk: 2210, desen: [4, 5, 3.5, 6, 4.5], isler: ["Şantiye elektriği (şebeke kesintisi)", "Kaynak ve kesme"], yakitHer: 2, sapma: 1.36, kaynak: "tank", bakimKalan: 130,
  },
  {
    makine: {
      id: "m6", ad: "Mobil vinç 50 ton", tur: "vinc", plaka: "35 AVR 907", santiyeId: "s2", operator: "Firma operatörü", sayac: "saat", sahiplik: "kiralik",
      kira: { firma: "Ege Vinç", telefon: "0232 472 11 30", tip: "saat", ucretKurus: 480_000, operatorlu: true, yakitBizden: false, baslangic: "2026-09-15" },
      yakit: false, belgeler: [{ ad: "Periyodik kontrol raporu", bitis: "2027-01-30" }],
    },
    ilk: 8730, desen: [3, 4.5, 2, 5, 3.5], isler: ["Cephe paneli montajı", "Çatı makas montajı"], seyrek: 3,
  },
  {
    makine: {
      id: "m7", ad: "Toyota Hilux pikap", tur: "arac", plaka: "35 BRN 214", santiyeId: "s2", operator: "Emre Demir", sayac: "km", sahiplik: "oz",
      yakit: true, normTuketim: 10, bakimAraligi: 10000,
      belgeler: [{ ad: "Araç muayenesi", bitis: "2026-12-02" }, { ad: "Trafik sigortası", bitis: "2027-06-11" }],
    },
    ilk: 91340, desen: [38, 55, 70, 42, 61], isler: ["Şantiye, tedarikçiler"], yakitHer: 6, kaynak: "istasyon", bakimKalan: 6200,
  },
  {
    makine: {
      id: "m8", ad: "CAT 432F beko loder", tur: "loder", plaka: "06 CYS 771", santiyeId: "s3", operator: "Kemal Öztürk", sayac: "saat", sahiplik: "oz",
      yakit: true, normTuketim: 7.5, bakimAraligi: 500, belgeler: [{ ad: "Trafik sigortası", bitis: "2027-03-08" }],
      ariza: { tarih: gunEkle(DEMO_BUGUN, -2), aciklama: "Hidrolik hortum patladı, parça bekleniyor." },
    },
    ilk: 6905, desen: [7, 8, 6.5, 7.5], isler: ["Villa temel kazısı", "Dolgu serme"], sonArizali: 2, yakitHer: 3, kaynak: "istasyon", bakimKalan: -36,
  },
  {
    makine: {
      id: "m9", ad: "Komatsu PC220 ekskavatör", tur: "ekskavator", plaka: "06 KMT 220", santiyeId: "s3", operator: "Yusuf Arslan", sayac: "saat", sahiplik: "oz",
      yakit: true, normTuketim: 15.5, bakimAraligi: 500, belgeler: [{ ad: "Periyodik kontrol raporu", bitis: "2027-05-18" }],
    },
    ilk: 9310, desen: [8, 7, 8.5, 9, 7.5], isler: ["Villa temel kazısı", "Altyapı kazısı"], yakitHer: 2, kaynak: "istasyon", bakimKalan: 460,
  },
];

const yuvarla = (x: number, adim: number) => Math.round(x / adim) * adim;
const ORNEK_YAPAN: Record<string, string> = { s1: "Murat Kaya", s2: "Emre Demir", s3: "Hasan Yılmaz", s4: "Serkan Aydın" };

function ornekUret() {
  const makineler: Makine[] = [];
  const calismalar: Calisma[] = [];
  const yakitlar: YakitKaydi[] = [];
  const bakimlar: BakimKaydi[] = [];
  PLANLAR.forEach((p) => {
    const m = p.makine;
    const yapan = ORNEK_YAPAN[m.santiyeId] ?? "";
    let sayac = p.ilk;
    let sonDolum = p.ilk;
    let dolumdanBeri = 0;
    const gunler = p.bugun !== undefined ? [...GUNLER, DEMO_BUGUN] : GUNLER;
    const n = GUNLER.length;
    if (m.yakit && p.yakitHer) {
      const fiyat = p.kaynak === "tank" ? 8490 : MOTORIN_KURUS;
      yakitlar.push({ id: `y-${m.id}-0`, makineId: m.id, santiyeId: m.santiyeId, tarih: gunEkle(GUNLER[0], -1), litre: 120, sayac, birimFiyatKurus: fiyat, kaynak: p.kaynak ?? "istasyon", yapan });
    }
    gunler.forEach((tarih, i) => {
      if (p.seyrek && i % p.seyrek !== 0) return;
      const bugunMu = tarih === DEMO_BUGUN;
      const durum: CalismaDurumu = !bugunMu && p.sonArizali && i >= n - p.sonArizali ? "arizali" : !bugunMu && p.sonBekledi && i >= n - p.sonBekledi ? "bekledi" : "calisti";
      const id = `c-${m.id}-${i}`;
      if (durum !== "calisti") {
        calismalar.push({ id, makineId: m.id, santiyeId: m.santiyeId, tarih, durum, is: durum === "bekledi" ? "Kazı bitti, iş bekleniyor" : m.ariza?.aciklama, operator: m.operator, yapan });
        return;
      }
      const h = bugunMu ? p.bugun! : p.desen[i % p.desen.length];
      calismalar.push({ id, makineId: m.id, santiyeId: m.santiyeId, tarih, durum, bas: sayac, bit: +(sayac + h).toFixed(1), is: p.isler[i % p.isler.length], operator: m.operator, yapan });
      sayac = +(sayac + h).toFixed(1);
      dolumdanBeri++;
      if (m.yakit && p.yakitHer && dolumdanBeri >= p.yakitHer && !bugunMu) {
        const katsayi = (p.sapma && i >= n - 5 ? p.sapma : 1) * (1 + (((i * 37) % 7) - 3) / 100);
        const fark = sayac - sonDolum;
        const litre = yuvarla((m.sayac === "km" ? fark / 100 : fark) * (m.normTuketim ?? 0) * katsayi, 5);
        const fiyat = p.kaynak === "tank" ? 8490 : MOTORIN_KURUS;
        yakitlar.push({
          id: `y-${m.id}-${i}`, makineId: m.id, santiyeId: m.santiyeId, tarih, litre, sayac, birimFiyatKurus: fiyat, kaynak: p.kaynak ?? "istasyon",
          fisNo: p.kaynak === "istasyon" ? `F-${(40210 + i * 7).toString()}` : undefined, yapan,
        });
        sonDolum = sayac;
        dolumdanBeri = 0;
      }
    });
    const ek: Partial<Makine> = {};
    if (m.bakimAraligi && p.bakimKalan !== undefined) {
      ek.sonBakimSayac = +(sayac - (m.bakimAraligi - p.bakimKalan)).toFixed(1);
      const gecen = m.bakimAraligi - p.bakimKalan;
      const gunluk = (sayac - p.ilk) / gunler.length || 1;
      ek.sonBakimTarih = gunEkle(DEMO_BUGUN, -Math.max(3, Math.round(gecen / gunluk)));
    }
    makineler.push({ ...m, ilkSayac: p.ilk, ...ek });
  });
  const BAKIM_ORNEGI: Record<string, { aciklama: string; tutarKurus: number }> = {
    m9: { aciklama: "500 saat bakımı: motor yağı, yağ ve yakıt filtreleri", tutarKurus: 2_375_000 },
    m2: { aciklama: "Periyodik bakım, filtreler ve gres", tutarKurus: 1_640_000 },
    m5: { aciklama: "250 saat bakımı: yağ ve filtre", tutarKurus: 690_000 },
  };
  makineler.forEach((m) => {
    const o = BAKIM_ORNEGI[m.id];
    if (o && m.sonBakimSayac !== undefined && m.sonBakimTarih)
      bakimlar.push({ id: `b-${m.id}`, makineId: m.id, tarih: m.sonBakimTarih, sayac: m.sonBakimSayac, ...o, yapan: ORNEK_YAPAN[m.santiyeId] ?? "" });
  });
  return { makineler, calismalar, yakitlar, bakimlar };
}

const ORNEK = ornekUret();
const kaydir = <T extends Record<string, unknown>>(l: T[], alanlar: string[]) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  if (!k) return l;
  return l.map((x) => {
    const y: Record<string, unknown> = { ...x };
    alanlar.forEach((a) => {
      if (typeof y[a] === "string") y[a] = gunEkle(y[a] as string, k);
    });
    return y as T;
  });
};

export const makineDeposu = depoOlustur<Makine[]>(ORNEK.makineler, (l) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  if (!k) return l;
  return l.map((m) => ({
    ...m,
    ...(m.sonBakimTarih ? { sonBakimTarih: gunEkle(m.sonBakimTarih, k) } : {}),
    ...(m.ariza ? { ariza: { ...m.ariza, tarih: gunEkle(m.ariza.tarih, k) } } : {}),
  }));
}, "sr-makine");
export const calismaDeposu = depoOlustur<Calisma[]>(ORNEK.calismalar, (l) => kaydir(l, ["tarih"]), "sr-calisma");
export const yakitDeposu = depoOlustur<YakitKaydi[]>(ORNEK.yakitlar, (l) => kaydir(l, ["tarih"]), "sr-yakit");
export const bakimDeposu = depoOlustur<BakimKaydi[]>(ORNEK.bakimlar, (l) => kaydir(l, ["tarih"]), "sr-bakim");

// ---------------- Hesaplar ----------------
export function guncelSayac(m: Makine, calismalar: Calisma[], yakitlar: YakitKaydi[]) {
  let s = m.ilkSayac;
  calismalar.forEach((c) => { if (c.makineId === m.id && c.bit !== undefined && c.bit > s) s = c.bit; });
  yakitlar.forEach((y) => { if (y.makineId === m.id && y.sayac > s) s = y.sayac; });
  return s;
}

/** Dolumdan dolum hesabı: her dolumda depo doldurulduğu varsayılır; iki dolum arası litre / sayaç farkı */
export function tuketimAraliklari(m: Makine, yakitlar: YakitKaydi[]) {
  const l = yakitlar.filter((y) => y.makineId === m.id).sort((a, b) => a.sayac - b.sayac || a.tarih.localeCompare(b.tarih));
  const sonuc: { kayit: YakitKaydi; fark: number; deger: number }[] = [];
  for (let i = 1; i < l.length; i++) {
    const fark = l[i].sayac - l[i - 1].sayac;
    if (fark <= 0) continue;
    sonuc.push({ kayit: l[i], fark, deger: m.sayac === "km" ? (l[i].litre / fark) * 100 : l[i].litre / fark });
  }
  return sonuc;
}
export const SAPMA_ESIGI = 1.2;
/** Son iki dolumun ortalaması ve normdan sapma */
export function tuketimDurumu(m: Makine, yakitlar: YakitKaydi[]) {
  const a = tuketimAraliklari(m, yakitlar);
  if (!a.length || !m.normTuketim) return null;
  const son = a.slice(-2);
  const litre = son.reduce((t, x) => t + x.kayit.litre, 0);
  const fark = son.reduce((t, x) => t + x.fark, 0);
  const ort = m.sayac === "km" ? (litre / fark) * 100 : litre / fark;
  return { ort, oran: ort / m.normTuketim, fazla: ort > m.normTuketim * SAPMA_ESIGI };
}
/** Yeni dolum girilirken önizleme */
export function dolumOnizleme(m: Makine, yakitlar: YakitKaydi[], sayac: number, litre: number) {
  const onceki = yakitlar.filter((y) => y.makineId === m.id && y.sayac < sayac).sort((a, b) => b.sayac - a.sayac)[0];
  if (!onceki || !litre || !m.normTuketim) return null;
  const fark = sayac - onceki.sayac;
  const deger = m.sayac === "km" ? (litre / fark) * 100 : litre / fark;
  return { onceki, fark, deger, oran: deger / m.normTuketim, fazla: deger > m.normTuketim * SAPMA_ESIGI };
}

export function bakimDurumu(m: Makine, sayac: number) {
  if (!m.bakimAraligi || m.sonBakimSayac === undefined) return null;
  const sonraki = m.sonBakimSayac + m.bakimAraligi;
  const kalan = +(sonraki - sayac).toFixed(1);
  return { sonraki, kalan, oran: Math.min(1, Math.max(0, (sayac - m.sonBakimSayac) / m.bakimAraligi)), tur: kalan < 0 ? "gecti" as const : kalan <= m.bakimAraligi * 0.1 ? "yaklasti" as const : "normal" as const };
}

export function belgeDurumlari(m: Makine, bugun: string) {
  return m.belgeler.map((b) => {
    const gun = gunFarki(bugun, b.bitis);
    return { ...b, gun, tur: gun < 0 ? "doldu" as const : gun <= 30 ? "yaklasti" as const : "gecerli" as const };
  });
}

const ayi = (iso: string) => iso.slice(0, 7);
export function ayCalismasi(m: Makine, calismalar: Calisma[], bugun: string) {
  const l = calismalar.filter((c) => c.makineId === m.id && ayi(c.tarih) === ayi(bugun) && c.tarih <= bugun);
  const saat = l.reduce((t, c) => t + (c.durum === "calisti" && c.bit !== undefined && c.bas !== undefined ? c.bit - c.bas : 0), 0);
  return {
    saat: +saat.toFixed(1),
    calisilanGun: l.filter((c) => c.durum === "calisti").length,
    bostaGun: l.filter((c) => c.durum === "bekledi").length,
    arizaGun: l.filter((c) => c.durum === "arizali").length,
  };
}
/**
 * Bu ayın kira tahakkuku (KDV hariç). Saatlik: çalışılan saat; günlük: şantiyede olduğu gün (boşta beklenen gün dahil,
 * arızalı gün hariç); aylık: ay içinde geçen güne oranlanır.
 */
export function kiraTahakkuku(m: Makine, calismalar: Calisma[], bugun: string) {
  if (!m.kira) return 0;
  const a = ayCalismasi(m, calismalar, bugun);
  if (m.kira.tip === "saat") return Math.round(a.saat * m.kira.ucretKurus);
  if (m.kira.tip === "gun") return (a.calisilanGun + a.bostaGun) * m.kira.ucretKurus;
  const [y, ay, g] = bugun.split("-").map(Number);
  const ayGun = new Date(y, ay, 0).getDate();
  const bas = ayi(m.kira.baslangic) === ayi(bugun) ? Number(m.kira.baslangic.slice(8)) : 1;
  return Math.round((m.kira.ucretKurus * Math.max(0, g - bas + 1)) / ayGun);
}
export function ayYakiti(m: Makine, yakitlar: YakitKaydi[], bugun: string) {
  const l = yakitlar.filter((y) => y.makineId === m.id && ayi(y.tarih) === ayi(bugun));
  return { litre: l.reduce((t, y) => t + y.litre, 0), tutarKurus: l.reduce((t, y) => t + Math.round(y.litre * y.birimFiyatKurus), 0) };
}
export function ayBakimi(m: Makine, bakimlar: BakimKaydi[], bugun: string) {
  return bakimlar.filter((b) => b.makineId === m.id && ayi(b.tarih) === ayi(bugun)).reduce((t, b) => t + b.tutarKurus, 0);
}
/** Son kayıtlardan geriye: arka arkaya kaç gün boşta beklendi */
export function bostaGunSayisi(m: Makine, calismalar: Calisma[], bugun: string) {
  const l = calismalar.filter((c) => c.makineId === m.id && c.tarih <= bugun).sort((a, b) => b.tarih.localeCompare(a.tarih));
  let n = 0;
  for (const c of l) {
    if (c.durum !== "bekledi") break;
    n++;
  }
  return n;
}
export const bugununKaydi = (m: Makine, calismalar: Calisma[], bugun: string) => calismalar.find((c) => c.makineId === m.id && c.tarih === bugun);

export type MakineUyarisi = { makine: Makine; seviye: "risk" | "dikkat"; kisa: string; metin: string };
export function makineUyarilari(makineler: Makine[], calismalar: Calisma[], yakitlar: YakitKaydi[], bugun: string): MakineUyarisi[] {
  const l: MakineUyarisi[] = [];
  makineler.forEach((m) => {
    if (m.ariza) {
      const g = gunFarki(m.ariza.tarih, bugun);
      l.push({ makine: m, seviye: "risk", kisa: "Arızalı", metin: `Arızalı${g > 0 ? ` (${g} gündür)` : ""}: ${m.ariza.aciklama}` });
    }
    const bos = bostaGunSayisi(m, calismalar, bugun);
    if (m.kira && m.kira.tip !== "saat" && bos >= 2)
      l.push({ makine: m, seviye: "risk", kisa: "Kiralık boşta", metin: `${bos} gündür boşta bekliyor; ${m.kira.tip === "gun" ? "günlük" : "aylık"} kira yazmaya devam ediyor. İade etmeyi veya başka şantiyeye göndermeyi düşünün.` });
    const t = tuketimDurumu(m, yakitlar);
    if (t?.fazla)
      l.push({ makine: m, seviye: "risk", kisa: "Yakıt fazla", metin: `Son iki dolumda ${t.ort.toFixed(1).replace(".", ",")} ${tuketimBirimi(m)} yaktı; normali ${String(m.normTuketim).replace(".", ",")}. %${Math.round((t.oran - 1) * 100)} fazla: depo, kaçak ve dolum fişlerini kontrol edin.` });
    const b = bakimDurumu(m, guncelSayac(m, calismalar, yakitlar));
    if (b?.tur === "gecti") l.push({ makine: m, seviye: "risk", kisa: "Bakım geçti", metin: `Periyodik bakım ${Math.abs(b.kalan).toLocaleString("tr-TR")} ${birimAdi(m)} geçti.` });
    else if (b?.tur === "yaklasti") l.push({ makine: m, seviye: "dikkat", kisa: "Bakım yaklaştı", metin: `Periyodik bakıma ${b.kalan.toLocaleString("tr-TR")} ${birimAdi(m)} kaldı.` });
    belgeDurumlari(m, bugun).forEach((d) => {
      if (d.tur === "doldu") l.push({ makine: m, seviye: "risk", kisa: `${d.ad} doldu`, metin: `${d.ad} ${-d.gun} gün önce doldu. Yenilenene kadar kullanılmamalı.` });
      else if (d.tur === "yaklasti") l.push({ makine: m, seviye: "dikkat", kisa: `${d.ad} yaklaştı`, metin: `${d.ad} ${d.gun === 0 ? "bugün" : `${d.gun} gün sonra`} doluyor.` });
    });
  });
  return l.sort((a, b) => (a.seviye === b.seviye ? 0 : a.seviye === "risk" ? -1 : 1));
}

/** Şefin "bugün" girmesi gereken makineler (arızalı olanlar da girilir: arızalı gün kiradan düşer) */
export const girisBekleyenler = (makineler: Makine[], calismalar: Calisma[], bugun: string) => makineler.filter((m) => !bugununKaydi(m, calismalar, bugun));

/** Aynı makine ve gün için tek kayıt: varsa değiştirir */
export function calismaKaydet(c: Calisma) {
  calismaDeposu.ayarla((l) => [c, ...l.filter((x) => !(x.makineId === c.makineId && x.tarih === c.tarih))]);
}
export const sonFiyat = (yakitlar: YakitKaydi[]) =>
  [...yakitlar].sort((a, b) => b.tarih.localeCompare(a.tarih))[0]?.birimFiyatKurus ?? MOTORIN_KURUS;
