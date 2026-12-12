/**
 * POST /api/ai/cizim — çizim katmanları için AI eşleştirme önerisi (SUNUCU TARAFI).
 *
 * Gemini'ye çizim dosyası DEĞİL, sunucunun çıkardığı birkaç KB'lık katman özeti
 * (lib/cizim/eslestirme.ts → aiOzeti) gönderilir. Gemini yalnızca hangi katmanın
 * hangi kaleme, hangi ölçüyle ve hangi yükseklik/kalınlıkla gideceğini önerir;
 * miktarı ve tutarı tarayıcıdaki saf JS hesaplar.
 */
import { METRAJ_KALEMLERI, SERBEST_KALEM } from "@/lib/metraj";
import { ANAHTAR_YOK, GEMINI_MODEL, geminiAnahtari, geminiJson, hataYaniti } from "@/lib/ai/gemini-sunucu";

export const runtime = "nodejs";
export const maxDuration = 60;

const KATALOG = METRAJ_KALEMLERI.filter((k) => k.id !== SERBEST_KALEM)
  .map((k) => `- ${k.id}: ${k.ad} [birim: ${k.birim}]`)
  .join("\n");

const OLCULER = ["alan", "uzunluk", "cevre", "tarama", "adet"];

const SISTEM = `Sen Türkiye'de çalışan deneyimli bir metraj mühendisisin. Sana bir AutoCAD çiziminin (mimari veya statik plan) KATMAN ÖZETİ veriliyor. Ölçüler kod tarafından kesin hesaplandı ve metre cinsindendir. Görevin her katmanın metraja nasıl gireceğini önermek.

Her katman için:
- kalemId: aşağıdaki katalogdan bir id, katalogda yoksa "${SERBEST_KALEM}" (ozelAd ve birim yaz), metraja girmeyecekse "yok". Yazı, ölçü, aks, mobilya, tefriş, pafta/antet, tarama deseni, kot gibi katmanlar metraja GİRMEZ.
${KATALOG}
- olcu: hangi ölçü kullanılacak: "alan" (kapalı şekil alanı, m²), "uzunluk" (açık çizgi uzunluğu, m), "cevre" (kapalı şekil çevresi, m), "tarama" (tarama alanı, m²), "adet" (blok veya şekil sayısı). Katmanda hangi ölçü doluysa onu seç.
- carpan: m³ kalemlerde alan × KALINLIK/YÜKSEKLİK (m) için çarpan; m² duvar kaleminde uzunluk × duvar YÜKSEKLİĞİ (m). Gerekmiyorsa 0 yaz. Kolon ve perdede kat yüksekliğini, döşemede yazılarda geçen kalınlığı (ör. "d=12" → 0,12), yoksa makul değeri kullan.
- ciftCizgi: duvar gibi iki paralel çizgiyle çizilen elemanlarda uzunluk iki kez sayılır; öyleyse true.
- yer: kısa Türkçe yer/eleman adı (ör. "Kolonlar", "Dış duvarlar").
- gerekce: tek cümle (ör. "Katman adı KOLON, 18 adet 30x60 dikdörtgen var").
- guven: "yuksek" (adı ve ölçüleri açıkça uyuşuyor), "orta", "dusuk".

Kurallar:
1. ASLA miktar veya tutar hesaplama. Yalnızca eşleştirme ve çarpan öner; çarpımı uygulama yapar.
2. Yalnızca metraja girecek katmanları listele (en fazla 40). Emin olmadığın katmanı dusuk güvenle ekle.
3. Aynı elemanı iki katmandan sayma riski varsa (ör. kolon hem çizgi hem tarama olarak çizilmiş) bunu uyarılara yaz ve birini seç.
4. "uyarilar": en fazla 5 kısa risk notu: birim şüphesi, çift sayım, eksik katman, kapı-pencere boşluklarının düşülmesi gerektiği, fire vb.
5. "ozet": patron için 1-2 cümlelik Türkçe özet: çizimin ne olduğu, hangi kalemlerin çıkarıldığı.`;

const SEMA = {
  type: "OBJECT",
  properties: {
    eslesmeler: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          katman: { type: "STRING" },
          kalemId: { type: "STRING", enum: ["yok", ...METRAJ_KALEMLERI.map((k) => k.id)] },
          ozelAd: { type: "STRING" },
          birim: { type: "STRING" },
          olcu: { type: "STRING", enum: OLCULER },
          carpan: { type: "NUMBER" },
          ciftCizgi: { type: "BOOLEAN" },
          yer: { type: "STRING" },
          gerekce: { type: "STRING" },
          guven: { type: "STRING", enum: ["yuksek", "orta", "dusuk"] },
        },
        required: ["katman", "kalemId", "olcu", "carpan", "ciftCizgi", "yer", "gerekce", "guven"],
        propertyOrdering: ["katman", "kalemId", "ozelAd", "birim", "olcu", "carpan", "ciftCizgi", "yer", "gerekce", "guven"],
      },
    },
    uyarilar: { type: "ARRAY", items: { type: "STRING" } },
    ozet: { type: "STRING" },
  },
  required: ["eslesmeler", "uyarilar", "ozet"],
  propertyOrdering: ["eslesmeler", "uyarilar", "ozet"],
};

const kisalt = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function POST(istek: Request) {
  const anahtar = geminiAnahtari();
  if (!anahtar) return ANAHTAR_YOK();

  let govde: { ozet?: { katmanlar?: { ad?: string }[] } & Record<string, unknown>; not?: string };
  try {
    govde = await istek.json();
  } catch {
    return hataYaniti(400, "istek", "İstek okunamadı. Sayfayı yenileyip tekrar deneyin.");
  }
  const ozet = govde.ozet;
  if (!ozet || !Array.isArray(ozet.katmanlar) || !ozet.katmanlar.length) return hataYaniti(400, "ozet-yok", "Önce çizimi yükleyin.");
  const metin = JSON.stringify(ozet);
  if (metin.length > 200_000) return hataYaniti(413, "ozet-buyuk", "Çizim özeti çok büyük. Gereksiz katmanları silip (LAYDEL / PURGE) tekrar deneyin.");
  const not = kisalt(govde.not, 2000);

  const sonuc = await geminiJson<{ eslesmeler?: unknown[]; uyarilar?: unknown[]; ozet?: unknown }>({
    anahtar,
    sistem: SISTEM,
    parcalar: [{ text: `ÇİZİM KATMAN ÖZETİ (JSON):\n${metin}${not ? `\n\nKULLANICININ NOTU:\n${not}` : ""}` }],
    sema: SEMA,
    zamanAsimiMs: 45_000,
  });
  if (!sonuc.ok) return sonuc.yanit;

  const katmanlar = new Set(ozet.katmanlar.map((k) => String(k.ad ?? "")));
  const gecerli = new Set(["", ...METRAJ_KALEMLERI.map((k) => k.id)]);
  const eslesmeler = [];
  for (const o of Array.isArray(sonuc.veri.eslesmeler) ? sonuc.veri.eslesmeler : []) {
    if (!o || typeof o !== "object") continue;
    const r = o as Record<string, unknown>;
    const katman = String(r.katman ?? "");
    const kalemId = r.kalemId === "yok" ? "" : String(r.kalemId ?? "");
    if (!katmanlar.has(katman) || !gecerli.has(kalemId)) continue;
    const olcu = OLCULER.includes(String(r.olcu)) ? String(r.olcu) : "alan";
    const carpan = typeof r.carpan === "number" && Number.isFinite(r.carpan) && r.carpan > 0 && r.carpan < 100 ? r.carpan : 0;
    eslesmeler.push({
      katman, kalemId, olcu, carpan, ciftCizgi: r.ciftCizgi === true,
      yer: kisalt(r.yer, 80), gerekce: kisalt(r.gerekce, 240),
      guven: r.guven === "yuksek" || r.guven === "dusuk" ? r.guven : "orta",
      ...(kalemId === SERBEST_KALEM ? { ozelAd: kisalt(r.ozelAd, 80) || katman, birim: kisalt(r.birim, 16) } : {}),
    });
    if (eslesmeler.length >= 60) break;
  }

  return Response.json({
    eslesmeler,
    uyarilar: (Array.isArray(sonuc.veri.uyarilar) ? sonuc.veri.uyarilar : []).map((u) => kisalt(u, 240)).filter(Boolean).slice(0, 6),
    ozet: kisalt(sonuc.veri.ozet, 600),
    model: GEMINI_MODEL,
  });
}
