/**
 * Nakit tahmin motoru: "gelecek aylarda her şantiyede ne kadar para lazım ve neden?"
 *
 * Bir şantiyenin bir ayı için sırayla şu kaynaklara bakılır:
 *  1) Gelecek Ay Planı (elle girilen metraj ve işçi satırları),
 *  2) yüklenen iş programı (MS Project / Primavera / Excel),
 *  3) ikisi de yoksa o ay "veri yok" sayılır: tahmin uydurulmaz.
 *
 * Tutarlar saf JavaScript ile, kuruş cinsinden tam sayı hesaplanır:
 *   imalat  = metraj × birim fiyat (+ fire),   işçilik = işçi-gün × yevmiye.
 * Her satır, nasıl hesaplandığını Türkçe bir cümleyle birlikte taşır; ekranda "Bu tutar nasıl çıktı?" bunu gösterir.
 */
import { fmtSayi, fmtTL, satirHesapla, type BirimFiyat } from "./hesap";
import { faaliyetHesabi } from "./faaliyet-hesabi";
import type { AylikProgram } from "./is-programi";
import { TAHMIN_AY_ANAHTARLARI, planAl } from "./plan";
import type { PlanSatiri } from "./hesap";
import type { Santiye } from "./ornek-veri";

export type HesapKaynagi = "plan" | "is-programi" | "yok";

export type HesapSatiri = {
  id: string;
  /** Hangi iş / plan satırı */
  ad: string;
  /** Hangi fiyat kartı kalemi (ya da "Dosyadaki maliyet", "Yevmiye") */
  kalem: string;
  /** Hesabın okunur hali: "450 m² × 480 ₺" */
  formul: string;
  tur: "imalat" | "iscilik";
  kalemId?: string;
  tutarKurus: number;
  /** Bu işin ay içindeki tarihleri (iş programından gelenlerde) */
  baslangic?: string;
  bitis?: string;
};

export type EksikIs = { id: string; ad: string; neden: string };

export type AyHesabi = {
  ay: string;
  kaynak: HesapKaynagi;
  satirlar: HesapSatiri[];
  eksikler: EksikIs[];
  toplamKurus: number;
  /** Plan esas alındı ama aynı ay için iş programı da yüklü (kullanılmadı) */
  programDaVar: boolean;
  dosyaAdi?: string;
};

export type SantiyeHesabi = { santiye: Santiye; aylar: AyHesabi[] };

/** Gelecek Ay Planı satırlarının hesabı */
export function planSatirlari(santiyeId: string, ay: string, satirlar: PlanSatiri[], fiyatlar: BirimFiyat[]): HesapSatiri[] {
  return satirlar.flatMap((s) => {
    const r = satirHesapla(s, fiyatlar);
    if (!r.toplamKurus) return [];
    const formul = s.tip === "iscilik"
      ? `${r.miktarMetni} × ${fmtTL(r.birimFiyat)} yevmiye`
      : `${r.miktarMetni} × ${fmtTL(r.birimFiyat)}${r.fireOrani ? ` + %${fmtSayi(r.fireOrani)} fire` : ""}`;
    return [{
      id: `plan-${santiyeId}-${ay}-${s.id}`,
      ad: s.not ? `${r.aciklama} · ${s.not}` : r.aciklama,
      kalem: r.aciklama,
      formul,
      tur: s.tip === "iscilik" ? ("iscilik" as const) : ("imalat" as const),
      kalemId: s.tip === "metraj" ? s.kalemId : s.yevmiyeKalemId,
      tutarKurus: r.toplamKurus,
    }];
  });
}

/** Aylık iş programındaki her işin hesabı (tutarı olanlar satır, olmayanlar eksik listesine gider) */
export function programSatirlari(p: AylikProgram, fiyatlar: BirimFiyat[]): { satirlar: HesapSatiri[]; eksikler: EksikIs[] } {
  const satirlar: HesapSatiri[] = [];
  const eksikler: EksikIs[] = [];
  for (const f of p.faaliyetler) {
    // Fiyat kartından hesaplanan tutarlar her seferinde güncel fiyatla yeniden hesaplanır; dosya maliyeti olduğu gibi kalır.
    const dosyaMaliyeti = f.maliyet && f.maliyetKaynak !== "fiyat-karti" ? f.maliyet : undefined;
    const h = faaliyetHesabi({ baslangic: f.baslangic, bitis: f.bitis, miktar: f.miktar, kalemId: f.kalemId, dosyaMaliyeti, isciGun: f.isciGun }, fiyatlar);
    const temel = { baslangic: f.baslangic, bitis: f.bitis, kalemId: f.kalemId };
    if (h.imalatKurus) {
      satirlar.push({ ...temel, id: `prog-${p.id}-${f.id}-imalat`, ad: f.ad, kalem: h.kalem?.ad ?? "Dosyadaki maliyet", formul: h.imalatFormul ?? "", tur: "imalat", tutarKurus: h.imalatKurus });
    }
    if (h.iscilikKurus) {
      satirlar.push({ ...temel, id: `prog-${p.id}-${f.id}-iscilik`, ad: f.ad, kalem: "Ortalama işçi yevmiyesi", formul: h.iscilikFormul ?? "", tur: "iscilik", kalemId: undefined, tutarKurus: h.iscilikKurus });
    }
    if (!h.toplamKurus || h.uyarilar.length) eksikler.push({ id: `prog-${p.id}-${f.id}`, ad: f.ad, neden: h.uyarilar.join(". ") || "Tutar hesaplanamadı" });
  }
  return { satirlar, eksikler };
}

const topla = (l: HesapSatiri[]) => l.reduce((a, s) => a + s.tutarKurus, 0);

/** Şantiye ve ay bazında tahmin dökümü */
export function tahminDokumu(
  fiyatlar: BirimFiyat[],
  santiyeler: Santiye[],
  planlar: Record<string, PlanSatiri[]>,
  programlar: AylikProgram[],
  aylar: string[] = TAHMIN_AY_ANAHTARLARI,
): SantiyeHesabi[] {
  return santiyeler.map((santiye) => ({
    santiye,
    aylar: aylar.map((ay): AyHesabi => {
      const plan = planAl(santiye.id, ay, planlar);
      const program = programlar.find((p) => p.santiyeId === santiye.id && p.ay === ay);
      if (plan.length) {
        const satirlar = planSatirlari(santiye.id, ay, plan, fiyatlar);
        return { ay, kaynak: "plan", satirlar, eksikler: [], toplamKurus: topla(satirlar), programDaVar: !!program };
      }
      if (program) {
        const { satirlar, eksikler } = programSatirlari(program, fiyatlar);
        return { ay, kaynak: "is-programi", satirlar, eksikler, toplamKurus: topla(satirlar), programDaVar: true, dosyaAdi: program.dosyaAdi };
      }
      return { ay, kaynak: "yok", satirlar: [], eksikler: [], toplamKurus: 0, programDaVar: false };
    }),
  }));
}
