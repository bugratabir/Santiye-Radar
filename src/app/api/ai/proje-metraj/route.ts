/**
 * POST /api/ai/proje-metraj — birden fazla çizimden (mimari, statik, geoteknik) PROJE METRAJI.
 *
 * Gemini'ye çizim dosyası değil, sunucunun çıkardığı özet gider:
 *  - katman özetleri (kesin hesaplanmış uzunluk/alan/adet, metre cinsinden)
 *  - seçilmiş yazılar ve konumları (kat başlıkları, kotlar, "S101 (35/60)" gibi eleman etiketleri,
 *    "d=12cm" gibi kalınlıklar, donatı notları, mahal adları)
 * Gemini her kalem için ÖLÇÜ SATIRLARI (adet × en × boy × yükseklik) döner. Çarpımı ve toplamı
 * uygulama (lib/metraj.ts) yapar; tutarı birim fiyat kartı hesaplar. Fiyatlar AI'ya gitmez.
 */
import { METRAJ_KALEMLERI, SERBEST_KALEM } from "@/lib/metraj";
import { tarifleriOku } from "@/lib/cizim/tarif-deposu";
import { tarifMetni } from "@/lib/cizim/tarifler";
import { ANAHTAR_YOK, GEMINI_MODEL, geminiAnahtari, geminiJson, hataYaniti } from "@/lib/ai/gemini-sunucu";

export const runtime = "nodejs";
export const maxDuration = 300;

const KATALOG = METRAJ_KALEMLERI.filter((k) => k.id !== SERBEST_KALEM)
  .map((k) => `- ${k.id}: ${k.ad} [${k.birim}]${k.ipucu ? ` — ${k.ipucu}` : ""}`)
  .join("\n");

const SISTEM = `Sen Türkiye'de konut projelerinde çalışan, çok deneyimli bir metraj (keşif) mühendisisin. Aynı yapıya ait birden fazla AutoCAD çiziminin (mimari, statik/betonarme, geoteknik/iksa) ÖZETİ veriliyor:
- KATMANLAR: kodla kesin hesaplanmış ölçüler (metre). Bir katman birçok paftayı (plan, kesit, detay) birlikte içerebilir; toplamları körü körüne kullanma.
- Birim kullanıcı tarafından onaylanmıştır ama yazılardaki ölçülerle (ör. kolon 35/60 cm) çelişki görürsen uyarılara yaz.
- YAZILAR: "x;y;katman;metin" satırları. x,y metre cinsinden konumdur. Aynı paftadaki yazılar birbirine yakındır. Kat başlıkları (ör. "ZEMİN KAT KALIP PLANI", "1.BK KAT KOLON APLIKASYON PLANI") planın altında veya üstünde durur; o planın eleman etiketleri ("S101 (35/60)" kolon 35×60 cm, "P118 (30/471)" perde 30 cm kalınlık 471 cm boy, "K101 (30/40)" kiriş 30 cm genişlik 40 cm yükseklik, "D101 d=12cm" döşeme) o başlığın çevresindedir. Kotlar (+3.88, -4.40) kat yüksekliklerini verir. Donatı notları "12Ø16 l=425" = 12 adet Ø16, boy 4,25 m.

GÖREVİN: Bu projenin KALEM KALEM metrajını çıkarmak. Hedef 25-35 kalem; yapının gerçekten içerdiği işleri kapsa:
kazı, iksa (kuyu temel/keson kazık, ankraj, püskürtme beton), grobeton, radye/temel betonu, her kat için kolon, perde, kiriş, döşeme, merdiven betonu (ayrı kalemler), kalıp, donatı, su yalıtımı, duvarlar, iç/dış sıva, şap, seramik, parke, boya, dış cephe, çatı, kapı, pencere, korkuluk, vitrifiye vb.

Katalog (kalemId: ad [birim] — nasıl ölçülür):
${KATALOG}
Katalogda olmayan iş için kalemId="${SERBEST_KALEM}", ozelAd ve birim yaz.

ÇOK ÖNEMLİ KURALLAR:
1. ASLA toplam miktar veya tutar hesaplama. Her kalem için "satirlar" ver: her satır adet × en × boy × yukseklik çarpımıdır (metre, kalemin birimini verecek şekilde). Kullanılmayan çarpana 0 yaz (çarpıma girmez). Uygulama çarpar ve toplar.
   Örnekler: kolon S101 35/60, net yükseklik 2,48 → {aciklama:"S101 (35/60)", adet:1, en:0.35, boy:0.60, yukseklik:2.48}. Aynı kesitli 4 kolon → adet:4. Döşeme 90,09 m², d=12 → {adet:1, en:90.09, boy:0, yukseklik:0.12}. Donatı ton: {aciklama:"12Ø16 l=4,25", adet:12, en:4.25, boy:1.578 (kg/m), yukseklik:0.001 (kg→ton)}.
2. Ölçüleri çizimdeki yazılardan ve katman ölçülerinden AL. Çizimde olmayan bir değeri tahmin ediyorsan (ör. sıva için duvar yüksekliği, demir için kg/m³ oranı) bunu gerekce'de açıkça yaz ve guven="dusuk" ver.
3. Çift sayma: kolon ve perde yüksekliği = kat yüksekliği − döşeme kalınlığı; kiriş yüksekliği = kiriş yüksekliği − döşeme kalınlığı. Aynı elemanı hem mimari hem statik çizimden sayma: betonarmeyi STATİK, ince işleri MİMARİ, iksayı GEOTEKNİK çizimden al.
4. Her kat ayrı satır veya ayrı kalem olsun; "yer" alanına kat ve eleman grubunu yaz (ör. "Zemin kat kolonları", "2. bodrum perdeler").
5. Detay paftalarındaki ve tablolardaki tekrar eden etiketleri (kolon detayları, donatı tabloları) PLAN gibi sayma; eleman sayısını plan paftalarından al.
6. Kolon ve kiriş DONATI KESİTLERİ (detay paftalarındaki kesit çizimleri): kesit ölçüsünü ve donatıyı, kesit çiziminin HEMEN ALTINDAKİ yazıdan al (ör. "S101 35/60", "K105 30/50", "8Ø16", "Ø8/10"). Yazılarda y yukarı doğru artar; kesidin altındaki yazı aynı x civarında, biraz daha küçük y'dedir. Dimension (ölçü çizgisi) değerlerini ve çizgi uzunluklarını kesit ölçüsü olarak KULLANMA. Altındaki yazı ile plandaki etiket çelişirse altındaki yazıyı esas al ve uyarilar'a yaz.
7. Bir kalemde en fazla 40 satır; aynı ölçülü elemanları adet ile birleştir.
8. "katlar": bulduğun katların adı, alt ve üst kotu, kat yüksekliği (m).
9. "uyarilar": en fazla 8 kısa not (eksik bilgi, varsayım, kontrol edilmesi gerekenler). "ozet": patron için 2-3 cümle.`;

const SATIR = {
  type: "OBJECT",
  properties: {
    aciklama: { type: "STRING" },
    adet: { type: "NUMBER" },
    en: { type: "NUMBER" },
    boy: { type: "NUMBER" },
    yukseklik: { type: "NUMBER" },
  },
  required: ["aciklama", "adet", "en", "boy", "yukseklik"],
  propertyOrdering: ["aciklama", "adet", "en", "boy", "yukseklik"],
};

const SEMA = {
  type: "OBJECT",
  properties: {
    katlar: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { ad: { type: "STRING" }, altKot: { type: "NUMBER" }, ustKot: { type: "NUMBER" }, yukseklik: { type: "NUMBER" } },
        required: ["ad", "yukseklik"],
        propertyOrdering: ["ad", "altKot", "ustKot", "yukseklik"],
      },
    },
    kalemler: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          kalemId: { type: "STRING", enum: METRAJ_KALEMLERI.map((k) => k.id) },
          ozelAd: { type: "STRING" },
          birim: { type: "STRING" },
          yer: { type: "STRING" },
          kaynak: { type: "STRING" },
          satirlar: { type: "ARRAY", items: SATIR },
          gerekce: { type: "STRING" },
          guven: { type: "STRING", enum: ["yuksek", "orta", "dusuk"] },
        },
        required: ["kalemId", "yer", "kaynak", "satirlar", "gerekce", "guven"],
        propertyOrdering: ["kalemId", "ozelAd", "birim", "yer", "kaynak", "satirlar", "gerekce", "guven"],
      },
    },
    uyarilar: { type: "ARRAY", items: { type: "STRING" } },
    ozet: { type: "STRING" },
  },
  required: ["katlar", "kalemler", "uyarilar", "ozet"],
  propertyOrdering: ["katlar", "kalemler", "uyarilar", "ozet"],
};

type GelenCizim = { dosya?: string; tur?: string; birim?: string; boyutM?: string; katmanlar?: unknown[]; yazilar?: string; sekiller?: string };
const kisalt = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const sayi = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e6 ? Math.round(v * 10000) / 10000 : 0);

export async function POST(istek: Request) {
  const anahtar = geminiAnahtari();
  if (!anahtar) return ANAHTAR_YOK();

  let govde: { cizimler?: GelenCizim[]; not?: string };
  try {
    govde = await istek.json();
  } catch {
    return hataYaniti(400, "istek", "İstek okunamadı. Sayfayı yenileyip tekrar deneyin.");
  }
  const cizimler = (govde.cizimler ?? []).slice(0, 6);
  if (!cizimler.length) return hataYaniti(400, "cizim-yok", "Önce en az bir çizim yükleyin.");

  const metin = cizimler.map((c, i) => [
    `=== ÇİZİM ${i + 1}: ${kisalt(c.dosya, 160)} (tahmini tür: ${kisalt(c.tur, 20)}; birim ${kisalt(c.birim, 8)}, kapladığı alan ${kisalt(c.boyutM, 40)} m) ===`,
    `KATMANLAR (JSON):\n${JSON.stringify(c.katmanlar ?? []).slice(0, 60_000)}`,
    `YAZILAR (x;y;katman;metin):\n${String(c.yazilar ?? "").slice(0, 140_000)}`,
    `DİK DÖRTGEN ŞEKİLLER (x;y;katman;kısa kenar x uzun kenar cm) — kolon ve perde kesitleri; etiketle eşleştirmek ve plan başına adet saymak için konumlarını kullan:\n${String(c.sekiller ?? "").slice(0, 80_000)}`,
  ].join("\n")).join("\n\n");
  const not = kisalt(govde.not, 2000);

  // Ürünün ortak metraj tarifleri (tüm müşteriler için aynı, projeye özel sayı içermez)
  const tarifler = tarifMetni(await tarifleriOku());
  const sistem = tarifler
    ? `${SISTEM}\n\nMETRAJ TARİFLERİ (bunlar firmanın standart ölçüm yöntemleridir; ÇAKIŞIRSA YUKARIDAKİ GENEL TALİMATLARDAN ÖNCE BUNLARA UY, sayıları her zaman bu projenin çiziminden al):\n${tarifler}`
    : SISTEM;

  const sonuc = await geminiJson<{ katlar?: unknown[]; kalemler?: unknown[]; uyarilar?: unknown[]; ozet?: unknown }>({
    anahtar,
    sistem,
    parcalar: [{ text: `${metin}${not ? `\n\nKULLANICININ NOTU:\n${not}` : ""}` }],
    sema: SEMA,
    zamanAsimiMs: 280_000,
    azamiCikti: 60_000,
  });
  if (!sonuc.ok) return sonuc.yanit;

  const gecerli = new Set(METRAJ_KALEMLERI.map((k) => k.id));
  const kalemler = [];
  for (const o of Array.isArray(sonuc.veri.kalemler) ? sonuc.veri.kalemler : []) {
    if (!o || typeof o !== "object") continue;
    const r = o as Record<string, unknown>;
    const kalemId = String(r.kalemId ?? "");
    if (!gecerli.has(kalemId)) continue;
    const satirlar = (Array.isArray(r.satirlar) ? r.satirlar : []).slice(0, 60).map((s) => {
      const x = (s ?? {}) as Record<string, unknown>;
      return { aciklama: kisalt(x.aciklama, 80), adet: sayi(x.adet), en: sayi(x.en), boy: sayi(x.boy), yukseklik: sayi(x.yukseklik) };
    }).filter((s) => s.adet > 0 && (s.en > 0 || s.boy > 0 || s.yukseklik > 0 || s.adet > 0));
    if (!satirlar.length) continue;
    kalemler.push({
      kalemId,
      ...(kalemId === SERBEST_KALEM ? { ozelAd: kisalt(r.ozelAd, 80) || "Adsız kalem", birim: kisalt(r.birim, 16) || "birim" } : {}),
      yer: kisalt(r.yer, 100) || "Genel",
      kaynak: kisalt(r.kaynak, 160),
      satirlar,
      gerekce: kisalt(r.gerekce, 400),
      guven: r.guven === "yuksek" || r.guven === "dusuk" ? r.guven : "orta",
    });
    if (kalemler.length >= 60) break;
  }

  const katlar = (Array.isArray(sonuc.veri.katlar) ? sonuc.veri.katlar : []).slice(0, 30).map((k) => {
    const r = (k ?? {}) as Record<string, unknown>;
    const kot = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
    return { ad: kisalt(r.ad, 60), altKot: kot(r.altKot), ustKot: kot(r.ustKot), yukseklik: sayi(r.yukseklik) };
  }).filter((k) => k.ad);

  return Response.json({
    katlar,
    kalemler,
    uyarilar: [...(sonuc.kesik ? ["Gemini'nin cevabı yarıda kesildi; bazı kalemler eksik olabilir. Tekrar çalıştırmayı deneyin."] : []), ...(Array.isArray(sonuc.veri.uyarilar) ? sonuc.veri.uyarilar : []).map((u) => kisalt(u, 300)).filter(Boolean).slice(0, 10)],
    ozet: kisalt(sonuc.veri.ozet, 800),
    model: GEMINI_MODEL,
  });
}
