/**
 * Puantaj kayıtları: kişi + gün başına bir kayıt.
 * Yoklama ekranı tüm ekibi tek seferde yazar; "Yeni puantaj" tek kişiye saat, mesai, izin, rapor girer.
 * Puantaj listesi bu kayıtlardan aylık çizelgeyi ve ücret toplamını çıkarır.
 * Aşama 2'de Supabase'te `puantaj` tablosu olur (personel_id + tarih tekil).
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";
import { ORNEK_PERSONEL, type Personel } from "./personel";

export type PuantajDurumu = "geldi" | "yarim" | "gelmedi" | "izinli" | "hastalik" | "tatil";

export type PuantajKaydi = {
  id: string;
  personelId: string;
  santiyeId: string;
  tarih: string;
  durum: PuantajDurumu;
  baslangic?: string;
  bitis?: string;
  /** dakika */
  mola?: number;
  /** Normal çalışma saati */
  saat: number;
  /** Fazla mesai saati */
  mesai: number;
  not?: string;
};

export const DURUM_ADI: Record<PuantajDurumu, string> = {
  geldi: "Geldi",
  yarim: "Yarım gün",
  gelmedi: "Gelmedi",
  izinli: "İzinli",
  hastalik: "Hastalık",
  tatil: "Tatil",
};
/** Çizelgede hücreye yazılan tek harf */
export const DURUM_HARF: Record<PuantajDurumu, string> = { geldi: "✓", yarim: "½", gelmedi: "X", izinli: "İ", hastalik: "R", tatil: "T" };
export const DURUM_SIRASI: PuantajDurumu[] = ["geldi", "yarim", "gelmedi", "izinli", "hastalik", "tatil"];

export const GUNLUK_SAAT = 8;
/** İş Kanunu md. 41: fazla mesai saat ücreti %50 zamlı */
export const MESAI_CARPANI = 1.5;

/** Kaydın kaç günlük yevmiyeye denk geldiği */
export const gunDegeri = (d: PuantajDurumu) => (d === "geldi" ? 1 : d === "yarim" ? 0.5 : 0);

/** "08:00" - "18:00", 60 dk mola → 9 saat; 8'i normal, 1'i mesai */
export function saatHesapla(baslangic: string, bitis: string, molaDk: number) {
  const dk = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  let fark = dk(bitis) - dk(baslangic);
  if (fark < 0) fark += 24 * 60; // gece vardiyası
  const toplam = Math.max(0, (fark - molaDk) / 60);
  return { saat: Math.min(toplam, GUNLUK_SAAT), mesai: +Math.max(0, toplam - GUNLUK_SAAT).toFixed(2) };
}

export function kayitTutari(k: PuantajKaydi, p?: Personel) {
  if (!p || p.ucretTipi !== "gunluk" || p.grup === "taseron") return 0;
  return p.ucret * gunDegeri(k.durum) + (p.ucret / GUNLUK_SAAT) * MESAI_CARPANI * k.mesai;
}

// ---------- Örnek veri: ayın başından bugüne, pazarları tatil ----------
function ornekUret(bugun: string): PuantajKaydi[] {
  const l: PuantajKaydi[] = [];
  const ayBasi = bugun.slice(0, 8) + "01";
  const gunSayisi = gunFarki(ayBasi, bugun); // bugün hariç: bugünü yoklama ekranı yazar
  // Personel işe giriş tarihleri de bugüne kaydırıldığı için aynı kaymayla karşılaştırılır
  const kayma = gunFarki(DEMO_BUGUN, bugun);
  const saha = ORNEK_PERSONEL.filter((p) => p.aktif && p.grup === "saha" && p.santiyeId);
  saha.forEach((p, pi) => {
    for (let g = 0; g < gunSayisi; g++) {
      const tarih = gunEkle(ayBasi, g);
      if (tarih < gunEkle(p.iseGiris, kayma)) continue;
      const [y, m, d] = tarih.split("-").map(Number);
      const pazar = new Date(y, m - 1, d).getDay() === 0;
      const r = (pi * 7 + g * 13) % 29;
      const durum: PuantajDurumu = pazar ? "tatil" : r === 3 ? "gelmedi" : r === 11 ? "izinli" : r === 19 && pi % 3 === 0 ? "hastalik" : r === 7 ? "yarim" : "geldi";
      const mesai = durum === "geldi" && (g + pi) % 5 === 0 ? 2 : 0;
      l.push({
        id: `pk-${p.id}-${tarih}`, personelId: p.id, santiyeId: p.santiyeId!, tarih, durum,
        saat: durum === "geldi" ? GUNLUK_SAAT : durum === "yarim" ? 4 : 0, mesai,
        ...(mesai ? { baslangic: "08:00", bitis: "19:00", mola: 60, not: "Beton dökümü nedeniyle mesai" } : {}),
        ...(durum === "hastalik" ? { not: "Sağlık raporu getirdi" } : {}),
      });
    }
  });
  return l;
}

// Tarayıcıda ayın başından bugüne yeniden üretilir; böylece çizelge hangi gün açılırsa açılsın dolu görünür
// İlk açılışta ayın başından bugüne örnek üretilir; sonra cihaza kaydedilir (lib/kalici.ts)
export const puantajDeposu = depoOlustur<PuantajKaydi[]>(ornekUret(DEMO_BUGUN), () => ornekUret(bugunISO()), "sr-puantaj-kayit");

/** Aynı kişi + gün için tek kayıt: varsa üzerine yazar */
export function puantajKaydet(kayitlar: Omit<PuantajKaydi, "id">[]) {
  puantajDeposu.ayarla((l) => {
    const anahtar = (k: { personelId: string; tarih: string }) => k.personelId + "|" + k.tarih;
    const yeni = new Map(kayitlar.map((k) => [anahtar(k), { ...k, id: `pk-${k.personelId}-${k.tarih}` }]));
    return [...l.filter((x) => !yeni.has(anahtar(x))), ...yeni.values()];
  });
}

export const kayitBul = (l: PuantajKaydi[], personelId: string, tarih: string) => l.find((x) => x.personelId === personelId && x.tarih === tarih);

/** Ayın günleri (YYYY-MM-DD), ay = "YYYY-MM" */
export function ayinGunleri(ay: string) {
  const [y, m] = ay.split("-").map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${ay}-${String(i + 1).padStart(2, "0")}`);
}

/** O gün şantiyede sahada olan kişi sayısı (o gün için kayıt yoksa undefined) */
export function gunSahada(santiyeId: string, tarih: string, kayitlar: PuantajKaydi[]) {
  const l = kayitlar.filter((k) => k.santiyeId === santiyeId && k.tarih === tarih);
  if (!l.length) return undefined;
  return l.filter((k) => k.durum === "geldi" || k.durum === "yarim").length;
}

const pazarMi = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d).getDay() === 0; };

/** Bu ay, bugünden önceki pazar dışı günlerden şantiye için hiç puantaj girilmemiş olanlar */
export function eksikPuantajGunleri(santiyeId: string, bugun: string, kayitlar: PuantajKaydi[], ilkGun?: string) {
  const girilen = new Set(kayitlar.filter((k) => k.santiyeId === santiyeId).map((k) => k.tarih));
  return ayinGunleri(bugun.slice(0, 7)).filter((t) => t < bugun && (!ilkGun || t >= ilkGun) && !pazarMi(t) && !girilen.has(t));
}
