/**
 * Puantaj: şantiye bazında işçi listesi ve gün gün yoklama (geldi / yarım gün / gelmedi).
 *
 * Her yoklama bir güne bağlıdır (`santiyeId|YYYY-MM-DD`). Geçmiş bir gün seçilip görülebilir ve düzeltilebilir;
 * ileri tarihe yoklama girilmez. Aylık özet ve kişi kişi gün çizelgesi kayıtlardan hesaplanır (saf JavaScript).
 * Veriler cihaza kaydedilir (lib/kalici.ts); Aşama 2'de Supabase `puantaj` tablosuna taşınacak.
 */
import { depoOlustur } from "./depo";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";

export type Isci = {
  id: string;
  ad: string;
  is: string;
  telefon?: string;
  /** Kişiye özel günlük yevmiye (TL). Boşsa fiyat kartındaki ortalama / usta yevmiyesi kullanılır. */
  yevmiye?: number;
  /** Puantaja girdiği gün; daha önceki günlerde listede görünmez */
  baslangic: string;
  /** İşten ayrıldığı gün; bu günden itibaren listede görünmez */
  ayrilis?: string;
};
export type Yoklama = "tam" | "yarim" | "yok";
export type GunKaydi = { durum: Record<string, Yoklama>; kayit: string; kaydeden: string; duzeltme?: string };

export const YOKLAMA_ADI: Record<Yoklama, string> = { tam: "Geldi", yarim: "Yarım gün", yok: "Gelmedi" };
export const YOKLAMA_KATSAYI: Record<Yoklama, number> = { tam: 1, yarim: 0.5, yok: 0 };

export const MESLEKLER = ["Düz işçi", "Kalıpçı", "Kalıpçı ustası", "Demirci", "Demirci ustası", "Duvarcı", "Sıvacı", "Şapçı", "Boyacı", "Operatör", "Elektrikçi", "Tesisatçı"];

const ILK = "2026-11-02";
const ORNEK_ISCILER: Record<string, Isci[]> = {
  s1: [
    { id: "i1", ad: "Mehmet Öztürk", is: "Kalıpçı ustası", baslangic: ILK },
    { id: "i2", ad: "Ali Çelik", is: "Kalıpçı", baslangic: ILK },
    { id: "i3", ad: "Hüseyin Koç", is: "Demirci ustası", baslangic: ILK },
    { id: "i4", ad: "İbrahim Kurt", is: "Demirci", baslangic: ILK },
    { id: "i5", ad: "Mustafa Şimşek", is: "Duvarcı", baslangic: ILK },
    { id: "i6", ad: "Ramazan Polat", is: "Düz işçi", baslangic: ILK },
    { id: "i7", ad: "Yusuf Erdoğan", is: "Düz işçi", baslangic: ILK },
    { id: "i8", ad: "Osman Aksoy", is: "Operatör", baslangic: ILK, yevmiye: 3200 },
  ],
  s2: [
    { id: "i1", ad: "Cem Arslan", is: "Duvarcı ustası", baslangic: ILK },
    { id: "i2", ad: "Kadir Yıldırım", is: "Duvarcı", baslangic: ILK },
    { id: "i3", ad: "Selim Tekin", is: "Sıvacı", baslangic: ILK },
    { id: "i4", ad: "Burak Güneş", is: "Düz işçi", baslangic: ILK },
  ],
  s3: [
    { id: "i1", ad: "Erkan Doğan", is: "Kalıpçı ustası", baslangic: ILK },
    { id: "i2", ad: "Volkan Şen", is: "Demirci", baslangic: ILK },
    { id: "i3", ad: "Tuncay Kılıç", is: "Operatör", baslangic: ILK, yevmiye: 3200 },
  ],
  s4: [
    { id: "i1", ad: "Fatih Keskin", is: "Boyacı", baslangic: ILK },
    { id: "i2", ad: "Halil Uçar", is: "Şapçı", baslangic: ILK },
  ],
};

export const gunAnahtari = (santiyeId: string, tarih: string) => `${santiyeId}|${tarih}`;
const pazarMi = (iso: string) => { const [y, m, g] = iso.split("-").map(Number); return new Date(y, m - 1, g).getDay() === 0; };

/** Örnek geçmiş: ILK'ten dünkü güne kadar pazar hariç her gün kayıtlı; arada birkaç gelmeyen ve yarım gün */
function ornekYoklamalar(bugun: string, ilk: string): Record<string, GunKaydi> {
  const k: Record<string, GunKaydi> = {};
  for (const [sid, liste] of Object.entries(ORNEK_ISCILER)) {
    for (let t = ilk, n = 0; t < bugun; t = gunEkle(t, 1), n++) {
      if (pazarMi(t)) continue;
      // Şantiye-M'deki gibi şef birkaç gün geç kalmış olsun: son 3 günün biri boş
      if (sid === "s4" && gunFarki(t, bugun) === 2) continue;
      const durum: Record<string, Yoklama> = {};
      liste.forEach((w, i) => {
        const r = (n * 7 + i * 13 + sid.charCodeAt(1)) % 23;
        durum[w.id] = r === 0 || r === 11 ? "yok" : r === 5 ? "yarim" : "tam";
      });
      k[gunAnahtari(sid, t)] = { durum, kayit: `${t}T18:${String(10 + (n % 40)).padStart(2, "0")}:00`, kaydeden: "Şantiye şefi" };
    }
  }
  return k;
}

export const isciDeposu = depoOlustur<Record<string, Isci[]>>(ORNEK_ISCILER, (ilk) => {
  // Örnek işçiler bugünden ~5 hafta önce başlamış olsun
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  return k ? Object.fromEntries(Object.entries(ilk).map(([s, l]) => [s, l.map((w) => ({ ...w, baslangic: gunEkle(w.baslangic, k) }))])) : ilk;
}, "sr-isciler");

export const yoklamaDeposu = depoOlustur<Record<string, GunKaydi>>({}, () => {
  // Örnek geçmiş bugüne göre üretilir (pazar günleri doğru gün düşsün diye kaydırılmaz)
  const bugun = bugunISO();
  return ornekYoklamalar(bugun, gunEkle(ILK, gunFarki(DEMO_BUGUN, bugun)));
}, "sr-puantaj");

/** O gün listede olan işçiler */
export const gunIscileri = (liste: Isci[], tarih: string) => liste.filter((w) => w.baslangic <= tarih && (!w.ayrilis || w.ayrilis > tarih));

/** İşçinin günlük ücreti: kişiye özel yevmiye, yoksa usta / ortalama yevmiye */
export function isciYevmiyesi(w: Isci, ortalama: number, usta: number) {
  if (w.yevmiye) return w.yevmiye;
  return /usta|operatör/i.test(w.is) ? usta : ortalama;
}

export function ayGunleri(ay: string) {
  const [y, m] = ay.split("-").map(Number);
  const son = new Date(y, m, 0).getDate();
  return Array.from({ length: son }, (_, i) => `${ay}-${String(i + 1).padStart(2, "0")}`);
}

export type AyOzeti = {
  kayitliGun: number;
  adamGun: number;
  ortalamaIsci: number;
  /** Bugüne kadarki pazar dışı günlerden kaydı olmayanlar */
  eksikGunler: string[];
  /** Kişi kişi: gün gün durum, toplam gün, ücret (TL) */
  kisiler: { isci: Isci; gunler: Record<string, Yoklama | undefined>; toplam: number; tutar: number }[];
  tutar: number;
};

export function ayOzeti(santiyeId: string, ay: string, liste: Isci[], kayitlar: Record<string, GunKaydi>, bugun: string, ortalama: number, usta: number): AyOzeti {
  const gunler = ayGunleri(ay);
  const kayitliGunler = gunler.filter((t) => kayitlar[gunAnahtari(santiyeId, t)]);
  const ayIscileri = liste.filter((w) => w.baslangic <= gunler[gunler.length - 1] && (!w.ayrilis || w.ayrilis > gunler[0]));
  const kisiler = ayIscileri.map((w) => {
    const g: Record<string, Yoklama | undefined> = {};
    let toplam = 0;
    for (const t of kayitliGunler) {
      const d = kayitlar[gunAnahtari(santiyeId, t)].durum[w.id];
      g[t] = d;
      if (d) toplam += YOKLAMA_KATSAYI[d];
    }
    return { isci: w, gunler: g, toplam, tutar: toplam * isciYevmiyesi(w, ortalama, usta) };
  });
  const adamGun = kisiler.reduce((a, k) => a + k.toplam, 0);
  const geldi = kayitliGunler.map((t) => Object.values(kayitlar[gunAnahtari(santiyeId, t)].durum).filter((d) => d !== "yok").length);
  const ilkGun = liste.reduce((m, w) => (w.baslangic < m ? w.baslangic : m), "9999-12-31");
  return {
    kayitliGun: kayitliGunler.length,
    adamGun,
    ortalamaIsci: geldi.length ? Math.round(geldi.reduce((a, b) => a + b, 0) / geldi.length) : 0,
    eksikGunler: gunler.filter((t) => t < bugun && t >= ilkGun && !pazarMi(t) && !kayitlar[gunAnahtari(santiyeId, t)]),
    kisiler,
    tutar: kisiler.reduce((a, k) => a + k.tutar, 0),
  };
}

/** O gün sahada olan kişi sayısı (kayıt yoksa undefined) */
export function gunSahada(santiyeId: string, tarih: string, kayitlar: Record<string, GunKaydi>) {
  const k = kayitlar[gunAnahtari(santiyeId, tarih)];
  if (!k) return undefined;
  return Object.values(k.durum).filter((d) => d !== "yok").length;
}

export { pazarMi };
