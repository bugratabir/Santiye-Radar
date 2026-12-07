/**
 * PROTOTİP ayrıştırıcı. Aşama 3'te bu iş AI'ya (Gemini/OpenAI) devredilecek:
 * AI serbest metni yapılandırılmış JSON'a çevirir, tutarları yine hesap.ts hesaplar.
 * Burada yalnızca "450 m² duvar", "600 m³ beton", "100 işçi" gibi kalıpları yakalıyoruz.
 */
import type { PlanSatiri } from "./hesap";

const sayi = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));

export function metniAyristir(metin: string): PlanSatiri[] {
  const t = metin.toLocaleLowerCase("tr-TR");
  const satirlar: PlanSatiri[] = [];
  const id = () => "m" + Math.random().toString(36).slice(2, 8);

  const beton = t.match(/(\d[\d.,]*)\s*(m³|m3|metreküp)\s*(c\d{2}\s*)?beton/) ?? t.match(/beton[^\d]{0,20}(\d[\d.,]*)\s*(m³|m3|metreküp)/);
  if (beton) satirlar.push({ id: id(), tip: "metraj", kalemId: /c25/.test(t) ? "beton-c25" : "beton-c30", miktar: sayi(beton[1]) });

  const demir = t.match(/(\d[\d.,]*)\s*ton\s*demir/) ?? t.match(/demir[^\d]{0,20}(\d[\d.,]*)\s*ton/);
  if (demir) {
    satirlar.push({ id: id(), tip: "metraj", kalemId: "demir", miktar: sayi(demir[1]) });
    satirlar.push({ id: id(), tip: "metraj", kalemId: "demir-isc", miktar: sayi(demir[1]) });
  }

  const duvar = t.match(/duvar[^\d]{0,30}(\d[\d.,]*)\s*(m²|m2|metrekare)/) ?? t.match(/(\d[\d.,]*)\s*(m²|m2|metrekare)\s*duvar/);
  if (duvar) {
    const m2 = sayi(duvar[1]);
    satirlar.push({ id: id(), tip: "metraj", kalemId: "duvar-isc", miktar: m2 });
    satirlar.push({ id: id(), tip: "metraj", kalemId: "tugla", miktar: Math.round(m2 * 33) }); // ~33 adet/m²
  }

  const siva = t.match(/sıva[^\d]{0,30}(\d[\d.,]*)\s*(m²|m2)/) ?? t.match(/(\d[\d.,]*)\s*(m²|m2)\s*sıva/);
  if (siva) satirlar.push({ id: id(), tip: "metraj", kalemId: "siva-isc", miktar: sayi(siva[1]) });

  const isci = t.match(/(\d[\d.,]*)\s*işçi/);
  const gun = t.match(/(\d{1,2})\s*gün/);
  if (isci) satirlar.push({ id: id(), tip: "iscilik", isci: sayi(isci[1]), gun: gun ? sayi(gun[1]) : 22, yevmiyeKalemId: "yevmiye" });

  return satirlar;
}
