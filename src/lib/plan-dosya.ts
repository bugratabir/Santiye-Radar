/**
 * Gelecek Ay Planı'na dosyadan aktarım (tarayıcıda, AI kullanmadan):
 * - Plan şablonu (Excel / CSV): Kalem · Miktar · Birim · İşçi · Gün sütunları. Kalem adı fiyat kartıyla eşleştirilir.
 * - İş programı (MS Project / Primavera / tarihli Excel): seçilen aya düşen işler gün oranında bölünür,
 *   miktarı ve fiyat kartı kalemi bulunan işler plana metraj satırı olarak gelir.
 */
import type { BirimFiyat, PlanSatiri } from "./hesap";
import { aylaraBol, csvSatirlari, kalemOner, programDosyasiOku, xlsxSatirlari } from "./is-programi-oku";
import { csvMetni } from "./csv";

export type PlanAktarimi = { satirlar: PlanSatiri[]; atlananlar: string[]; kaynak: "sablon" | "is-programi"; bilgi: string };

const yeniId = () => "x" + Math.random().toString(36).slice(2, 8);
const norm = (v: string) => v.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
const sayi = (v?: string) => {
  if (!v) return 0;
  const t = v.trim().replace(/\s/g, "");
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) ? n : 0;
};

export function sablonCsvMetni(fiyatlar: BirimFiyat[]) {
  const ornek = fiyatlar.filter((f) => f.birim !== "gün").slice(0, 4);
  return csvMetni(
    ["Kalem", "Miktar", "Birim", "İşçi", "Gün"],
    [
      ...ornek.map((f) => [f.ad, "", f.birim, "", ""]),
      ["Ortalama İşçi Yevmiyesi", "", "gün", "40", "22"],
    ],
  );
}

/** Kalem adını fiyat kartında bulur: birebir ad, sonra kural tabanlı öneri */
function kalemBul(ad: string, fiyatlar: BirimFiyat[]) {
  const n = norm(ad);
  return fiyatlar.find((f) => norm(f.ad) === n || f.id === n)?.id ?? kalemOner(ad, fiyatlar)
    ?? (/yevmiye|işçilik|iscilik|işçi|isci/i.test(ad) ? (/usta/i.test(ad) ? "usta-yevmiye" : "yevmiye") : undefined);
}

function sablondanOku(tablo: string[][], fiyatlar: BirimFiyat[]): PlanAktarimi | null {
  const bi = tablo.findIndex((s) => s.some((h) => /^(kalem|iş|is|imalat|poz)/i.test(h.trim())) && s.some((h) => /miktar|işçi|isci/i.test(h.trim())));
  if (bi < 0) return null;
  const b = tablo[bi].map((h) => h.trim().toLocaleLowerCase("tr"));
  const c = {
    ad: b.findIndex((h) => /^(kalem|iş|is|imalat|poz)/.test(h)),
    miktar: b.findIndex((h) => h.startsWith("miktar")),
    isci: b.findIndex((h) => /işçi|isci/.test(h)),
    gun: b.findIndex((h) => /^gün|^gun/.test(h)),
  };
  if (b.some((h) => /başlangıç|baslangic|start/.test(h))) return null; // tarihli: iş programıdır
  const satirlar: PlanSatiri[] = [];
  const atlananlar: string[] = [];
  for (const s of tablo.slice(bi + 1)) {
    const ad = s[c.ad]?.trim();
    if (!ad) continue;
    const kalemId = kalemBul(ad, fiyatlar);
    const birim = fiyatlar.find((f) => f.id === kalemId)?.birim;
    if (!kalemId) { atlananlar.push(`${ad}: fiyat kartında karşılığı yok`); continue; }
    if (birim === "gün") {
      const isci = Math.round(sayi(s[c.isci]));
      const gun = Math.round(sayi(s[c.gun]));
      const miktar = sayi(s[c.miktar]);
      if (isci > 0 && gun > 0) satirlar.push({ id: yeniId(), tip: "iscilik", isci, gun, yevmiyeKalemId: kalemId });
      else if (miktar > 0) satirlar.push({ id: yeniId(), tip: "iscilik", isci: Math.round(miktar), gun: 1, yevmiyeKalemId: kalemId });
      else atlananlar.push(`${ad}: işçi ve gün yazılmamış`);
      continue;
    }
    const miktar = sayi(s[c.miktar]);
    if (miktar <= 0) { if (s[c.miktar]?.trim()) atlananlar.push(`${ad}: miktar okunamadı`); continue; }
    satirlar.push({ id: yeniId(), tip: "metraj", kalemId, miktar });
  }
  return { satirlar, atlananlar, kaynak: "sablon", bilgi: `${satirlar.length} satır okundu` };
}

export async function planDosyasiOku(dosya: File, ay: string, santiyeId: string, fiyatlar: BirimFiyat[]): Promise<PlanAktarimi> {
  const ad = dosya.name.toLowerCase();
  if (ad.endsWith(".xls")) throw new Error("Eski Excel (.xls) okunamıyor. Excel'de 'Farklı kaydet' ile .xlsx veya .csv olarak kaydedin.");
  if (ad.endsWith(".xlsx") || ad.endsWith(".csv") || ad.endsWith(".txt")) {
    const tablo = ad.endsWith(".xlsx") ? xlsxSatirlari(new Uint8Array(await dosya.arrayBuffer())) : csvSatirlari(await dosya.text());
    const s = sablondanOku(tablo, fiyatlar);
    if (s) return s;
  }
  // İş programı (tarihli işler)
  const r = await programDosyasiOku(dosya);
  const okunan = r.faaliyetler.map((f) => ({ ...f, kalemId: kalemOner(f.ad, fiyatlar) }));
  const program = aylaraBol(okunan, fiyatlar, santiyeId, dosya.name, r.tur, ay).find((p) => p.ay === ay);
  if (!program) {
    const aylar = [...new Set(okunan.map((f) => f.baslangic.slice(0, 7)))].sort();
    throw new Error(`Dosyada bu aya düşen iş yok. Dosyadaki işler ${aylar[0] ?? "?"} – ${aylar[aylar.length - 1] ?? "?"} arasında.`);
  }
  const satirlar: PlanSatiri[] = [];
  const atlananlar: string[] = [];
  for (const f of program.faaliyetler) {
    const kalem = fiyatlar.find((x) => x.id === f.kalemId);
    if (!kalem) { atlananlar.push(`${f.ad}: fiyat kartı kalemi bulunamadı`); continue; }
    if (!f.miktar) { atlananlar.push(`${f.ad}: miktar yok`); continue; }
    if (kalem.birim === "gün") satirlar.push({ id: yeniId(), tip: "iscilik", isci: Math.round(f.miktar), gun: 1, yevmiyeKalemId: kalem.id, not: f.ad });
    else satirlar.push({ id: yeniId(), tip: "metraj", kalemId: kalem.id, miktar: f.miktar, not: f.ad });
  }
  return { satirlar, atlananlar, kaynak: "is-programi", bilgi: `${program.faaliyetler.length} iş bu aya düşüyor, ${satirlar.length} tanesi kaleme dönüştü` };
}
