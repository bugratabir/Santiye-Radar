/**
 * POST /api/ai/proje-metraj — birden fazla çizimden (mimari, statik, geoteknik) PROJE METRAJI.
 *
 * Gemini'ye çizim dosyası değil, sunucunun çıkardığı özet gider:
 *  - katman özetleri (kesin hesaplanmış uzunluk/alan/adet, metre cinsinden)
 *  - seçilmiş yazılar ve konumları (kat başlıkları, kotlar, "S101 (35/60)" gibi eleman etiketleri,
 *    "d=12cm" gibi kalınlıklar, donatı notları, mahal adları)
 * Gemini her kalem için ÖLÇÜ SATIRLARI (adet × en × boy × yükseklik) döner. Çarpımı ve toplamı
 * uygulama (lib/metraj.ts) yapar; tutarı birim fiyat kartı hesaplar. Fiyatlar AI'ya gitmez.
 *
 * Statik çizimden betonarme KODLA ölçüldüyse (istekte "olculen"), o kalemler AI'ya yazdırılmaz; AI
 * yalnızca "Betonarme kontrolü" adımında ölçümü gözden geçirip uyarı yazar (sayı üretmez).
 */
import { METRAJ_KALEMLERI, SERBEST_KALEM } from "@/lib/metraj";
import { tarifleriOku } from "@/lib/cizim/tarif-deposu";
import { GENEL_TARIF, tarifMetni } from "@/lib/cizim/tarifler";
import { ANAHTAR_YOK, GEMINI_MODEL, geminiAnahtari, geminiJson, hataYaniti, type GeminiIzi } from "@/lib/ai/gemini-sunucu";

export const runtime = "nodejs";
export const maxDuration = 300;

const KATALOG = METRAJ_KALEMLERI.filter((k) => k.id !== SERBEST_KALEM)
  .map((k) => `- ${k.id}: ${k.ad} [${k.birim}]${k.ipucu ? ` — ${k.ipucu}` : ""}`)
  .join("\n");

const SISTEM = `Sen Türkiye'de konut projelerinde çalışan, çok deneyimli bir metraj (keşif) mühendisisin. Aynı yapıya ait birden fazla AutoCAD çiziminin (mimari, statik/betonarme, geoteknik/iksa) ÖZETİ veriliyor:
- KATMANLAR: kodla kesin hesaplanmış ölçüler (metre). Bir katman birçok paftayı (plan, kesit, detay) birlikte içerebilir; toplamları körü körüne kullanma.
- Birim kullanıcı tarafından onaylanmıştır ama yazılardaki ölçülerle (ör. kolon 35/60 cm) çelişki görürsen uyarılara yaz.
- YAZILAR: "x;y;katman;metin" satırları. x,y metre cinsinden konumdur. Aynı paftadaki yazılar birbirine yakındır. Kat başlıkları (ör. "ZEMİN KAT KALIP PLANI", "1.BK KAT KOLON APLIKASYON PLANI") planın altında veya üstünde durur; o planın eleman etiketleri ("S101 (35/60)" kolon 35×60 cm, "P118 (30/471)" perde 30 cm kalınlık 471 cm boy, "K101 (30/40)" kiriş 30 cm genişlik 40 cm yükseklik, "D101 d=12cm" döşeme) o başlığın çevresindedir. Kotlar (+3.88, -4.40) kat yüksekliklerini verir. Donatı notları "12Ø16 l=425" = 12 adet Ø16, boy 4,25 m.

GÖREVİN: Bu projenin KALEM KALEM metrajını çıkarmak. Proje toplamda 25-35 kalem içerir; iş adımlara bölündü, sana aşağıda verilen ADIMIN kalemlerini eksiksiz ve ayrıntılı çıkar. Tüm proje şu işleri kapsar:
kazı, iksa (kuyu temel/keson kazık, ankraj, püskürtme beton), grobeton, radye/temel betonu, her kat için kolon, perde, kiriş, döşeme, merdiven betonu (ayrı kalemler), kalıp, donatı, su yalıtımı, duvarlar, iç/dış sıva, şap, seramik, parke, boya, dış cephe, çatı, kapı, pencere, korkuluk, vitrifiye vb.

Katalog (kalemId: ad [birim] — nasıl ölçülür):
${KATALOG}
Katalogda olmayan iş için kalemId="${SERBEST_KALEM}", ozelAd ve birim yaz.

ÇOK ÖNEMLİ KURALLAR:
1. ASLA toplam miktar veya tutar hesaplama. Her kalem için "satirlar" ver: her satır adet × en × boy × yukseklik çarpımıdır (metre, kalemin birimini verecek şekilde). Kullanılmayan çarpana 0 yaz (çarpıma girmez). Uygulama çarpar ve toplar.
   Örnekler: kolon S101 35/60, net yükseklik 2,48 → {aciklama:"S101 (35/60)", adet:1, en:0.35, boy:0.60, yukseklik:2.48}. Aynı kesitli 4 kolon → adet:4. Döşeme 90,09 m², d=12 → {adet:1, en:90.09, boy:0, yukseklik:0.12}. Donatı ton: {aciklama:"12Ø16 l=4,25", adet:12, en:4.25, boy:1.578 (kg/m), yukseklik:0.001 (kg→ton)}.
   Düşülen boşluklar (minha: kapı, pencere, şaft) ayrı satırdır ve adet EKSİ yazılır: 3 pencere 120/150 → {aciklama:"Minha: P1 pencere 120/150", adet:-3, en:1.20, boy:0, yukseklik:1.50}.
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

const semaYap = (kalemIdleri: string[]) => ({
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
          kalemId: { type: "STRING", enum: kalemIdleri },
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
});

/*
 * Analiz tek dev istek yerine 4 kısa PARÇAYA bölünür ve paralel çalışır:
 *  - her parça yalnızca kendi kalemlerini ve ilgili çizimleri görür → daha az girdi, daha kısa cevap
 *  - tek istek 1,5-3 dk sürüyor ve bazı ağlarda (modem/İSS) uzun bekleyen bağlantılar kopuyordu;
 *    parçalar genelde 30-60 sn'de biter, biri koparsa yalnızca o parça yeniden denenir
 *  - bir parça yine de başarısız olursa diğerlerinin sonucu gösterilir, eksik grup uyarıda yazar
 */
type Parca = { ad: string; kalemler: string[]; turler: string[]; katlar?: boolean; kontrol?: boolean };

/** Kodla ölçülmüş betonarmeyi gözden geçirme adımı: AI sayı üretmez, yalnızca kontrol notu yazar. */
const KONTROL = "Betonarme kontrolü";
const KONTROL_TALIMATI = `BU ADIMDA METRAJ ÇIKARMIYORSUN. Betonarme (beton, kalıp, grobeton) bu projenin statik çiziminden KODLA ölçüldü; özeti aşağıda "KODLA ÖLÇÜLEN BETONARME" başlığında. Görevin bu ölçümü çizimdeki yazılarla karşılaştırıp bir mühendisin kontrol etmesi gereken noktaları bulmak:
- Çizimde olup ölçülmemiş görünen kat veya plan (çatı/çekme kat, asansör kuyusu, perde duvarlı bodrum, saçak, konsol, merdiven, rampa, istinat duvarı …)
- Kat adları, kotlar ve kat yükseklikleri tutarlı mı; başlıktaki kat sayısı ile ölçülen kat sayısı aynı mı
- Beton sınıfı, radye kalınlığı, grobeton katmanları hakkında çizimdeki notlarla çelişki
- Kodun kendi uyarılarından hangilerinin önemli olduğu
KURALLAR: Sayı üretme, miktar düzeltme önerme, kalem yazma. En fazla 6 kısa uyarı yaz (her biri tek cümle, neyin kontrol edileceğini söylesin). Sorun yoksa boş dizi ver. "ozet": tek cümle.`;
const KONTROL_SEMA = {
  type: "OBJECT",
  properties: { uyarilar: { type: "ARRAY", items: { type: "STRING" } }, ozet: { type: "STRING" } },
  required: ["uyarilar", "ozet"],
  propertyOrdering: ["uyarilar", "ozet"],
};
const PARCALAR: Parca[] = [
  { ad: "Toprak, iksa ve temel", kalemler: ["kazi", "dolgu", "kuyu-temel", "ankraj", "puskurtme", "grobeton", "su-yalitim"], turler: ["geoteknik", "statik"] },
  { ad: "Betonarme beton ve kalıp", kalemler: ["beton-c30", "beton-c25", "kalip"], turler: ["statik"], katlar: true },
  // Geoteknik de gider: müellifin METRAJ ÖZETİ kodla okunamadıysa kuyu temel / iksa donatısı oradaki donatı listesinden hesaplanır
  { ad: "Donatı", kalemler: ["demir"], turler: ["statik", "geoteknik"] },
  {
    ad: "Mimari işler",
    kalemler: ["duvar", "gazbeton", "siva", "dis-siva", "sap", "seramik", "parke", "boya", "dis-boya", "asma-tavan", "mermer", "mantolama", "cati", "ic-kapi", "celik-kapi", "pencere", "korkuluk", "vitrifiye", SERBEST_KALEM],
    turler: ["mimari"],
  },
];

type GelenCizim = { dosya?: string; tur?: string; birim?: string; boyutM?: string; katmanlar?: unknown[]; yazilar?: string; sekiller?: string };
const kisalt = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const sayi = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e6 ? Math.round(v * 10000) / 10000 : 0);
/** Adet eksi olabilir: düşülen boşluk (minha) satırları */
const adetSayisi = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e6 ? Math.round(v * 10000) / 10000 : 0);

export async function POST(istek: Request) {
  const anahtar = geminiAnahtari();
  if (!anahtar) return ANAHTAR_YOK();

  let govde: { cizimler?: GelenCizim[]; not?: string; parcalar?: unknown; olculen?: { kalemler?: unknown; katlar?: unknown; ozet?: unknown } };
  try {
    govde = await istek.json();
  } catch {
    return hataYaniti(400, "istek", "İstek okunamadı. Sayfayı yenileyip tekrar deneyin.");
  }
  const cizimler = (govde.cizimler ?? []).slice(0, 6);
  if (!cizimler.length) return hataYaniti(400, "cizim-yok", "Önce en az bir çizim yükleyin.");

  const cizimMetni = (c: GelenCizim, i: number) => [
    `=== ÇİZİM ${i + 1}: ${kisalt(c.dosya, 160)} (tahmini tür: ${kisalt(c.tur, 20)}; birim ${kisalt(c.birim, 8)}, kapladığı alan ${kisalt(c.boyutM, 40)} m) ===`,
    `KATMANLAR (JSON):\n${JSON.stringify(c.katmanlar ?? []).slice(0, 60_000)}`,
    `YAZILAR (x;y;katman;metin):\n${String(c.yazilar ?? "").slice(0, 140_000)}`,
    `DİK DÖRTGEN ŞEKİLLER (x;y;katman;kısa kenar x uzun kenar cm) — kolon ve perde kesitleri; etiketle eşleştirmek ve plan başına adet saymak için konumlarını kullan:\n${String(c.sekiller ?? "").slice(0, 80_000)}`,
  ].join("\n");
  const not = kisalt(govde.not, 2000);
  const tumTarifler = await tarifleriOku();
  const katalogSatiri = new Map(METRAJ_KALEMLERI.map((k) => [k.id, `- ${k.id}: ${k.ad} [${k.birim}]${k.ipucu ? ` — ${k.ipucu}` : ""}`]));

  // Kodla ölçülen kalemler (statik çizimden betonarme): AI bunları yazmaz; kat bilgisi ve özet bağlam olarak verilir
  const olculenKalemler = new Set(Array.isArray(govde.olculen?.kalemler) ? govde.olculen.kalemler.map(String).filter((id) => METRAJ_KALEMLERI.some((k) => k.id === id) && id !== SERBEST_KALEM) : []);
  const olculenOzet = kisalt(govde.olculen?.ozet, 24_000);
  const olculenKatlar = Array.isArray(govde.olculen?.katlar) ? JSON.stringify(govde.olculen.katlar).slice(0, 4000) : "";
  const olculenMetni = olculenKalemler.size
    ? `KODLA ÖLÇÜLEN KALEMLER (bu kalemler zaten çizimden ölçüldü veya çizimdeki tablolardan okundu, SEN YAZMA: ${[...olculenKalemler].join(", ")}). Kat adlarını ve kat yüksekliklerini buradan al:\nKATLAR: ${olculenKatlar}\n${olculenOzet}`
    : "";
  const parcalarListesi: Parca[] = [
    ...PARCALAR.map((p) => ({ ...p, kalemler: p.kalemler.filter((id) => !olculenKalemler.has(id)) })).filter((p) => p.kalemler.length),
    ...(olculenKalemler.has("beton-c30") || olculenKalemler.has("beton-c25") ? [{ ad: KONTROL, kalemler: [], turler: ["statik"], kontrol: true }] : []),
  ];

  type Ham = { katlar?: unknown[]; kalemler?: unknown[]; uyarilar?: unknown[]; ozet?: unknown };
  // Analiz kaydı: her adıma ne gönderildi (sistem talimatı + hangi çizimler) ve ne döndü
  const cizimMetinleri = cizimler.map((c, i) => cizimMetni(c, i));
  type ParcaIzi = { ad: string; kalemler: string[]; cizimler: number[]; sistem: string; gemini: GeminiIzi; sureMs: number; basarili: boolean; hata?: string };
  const calistir = async (p: Parca) => {
    // İlgili çizimler; türü bilinmeyenler her parçaya gider. Hiç eşleşen yoksa hepsi gönderilir.
    let secili = cizimler.map((c, i) => ({ c, i })).filter(({ c }) => p.turler.includes(String(c.tur)) || !["mimari", "statik", "geoteknik"].includes(String(c.tur)));
    if (!secili.length) secili = cizimler.map((c, i) => ({ c, i }));
    const metin = secili.map(({ i }) => cizimMetinleri[i]).join("\n\n");
    const tarifler = tarifMetni(tumTarifler.filter((t) => t.kalemId === GENEL_TARIF || p.kalemler.includes(t.kalemId) || (p.kontrol && olculenKalemler.has(t.kalemId))));
    const sistem = [
      SISTEM,
      p.kontrol
        ? KONTROL_TALIMATI
        : `BU ADIMDA YALNIZCA ŞU KALEMLERİ ÇIKAR (${p.ad}); diğer kalemleri başka adımlar hesaplıyor, onları yazma:\n${p.kalemler.map((id) => katalogSatiri.get(id)).filter(Boolean).join("\n")}`,
      p.katlar || p.kontrol ? "" : `"katlar" alanını boş dizi bırakabilirsin; kat yüksekliklerini kendi hesabın için yine çizimden bul.`,
      olculenMetni,
      tarifler ? `METRAJ TARİFLERİ (bunlar firmanın standart ölçüm yöntemleridir; ÇAKIŞIRSA YUKARIDAKİ GENEL TALİMATLARDAN ÖNCE BUNLARA UY, sayıları her zaman bu projenin çiziminden al):\n${tarifler}` : "",
    ].filter(Boolean).join("\n\n");
    const t0 = Date.now();
    const gemini: GeminiIzi = { model: GEMINI_MODEL, denemeler: [] };
    const r = await geminiJson<Ham>({
      anahtar,
      sistem,
      parcalar: [{ text: `${metin}${not ? `\n\nKULLANICININ NOTU:\n${not}` : ""}` }],
      sema: p.kontrol ? KONTROL_SEMA : semaYap(p.kalemler),
      zamanAsimiMs: 290_000,
      azamiCikti: 32_000,
      iz: gemini,
    });
    console.info(`[proje-metraj] ${p.ad}: ${r.ok ? "tamam" : "başarısız"} (${Math.round((Date.now() - t0) / 1000)} sn)`);
    const iz: ParcaIzi = { ad: p.ad, kalemler: p.kalemler, cizimler: secili.map(({ i }) => i), sistem, gemini, sureMs: Date.now() - t0, basarili: r.ok };
    return { p, r, iz };
  };
  // Aynı anda en çok PARALEL parça Gemini'ye gider (varsayılan 2): beş büyük isteğin birden gitmesi
  // bazı ağlarda (antivirüs HTTPS taraması, modem) bağlantıların koparılmasına yol açıyor.
  // Ücretli katmanda .env.local'a GEMINI_PARALEL=5 yazılarak hepsi birlikte çalıştırılabilir.
  // "Eksikleri tamamla": yalnızca istenen parçalar çalışır
  const istenen = Array.isArray(govde.parcalar) ? new Set(govde.parcalar.map(String)) : null;
  const calisacak = istenen ? parcalarListesi.filter((p) => istenen.has(p.ad)) : parcalarListesi;
  if (!calisacak.length) return hataYaniti(400, "parca", "Tamamlanacak kalem grubu bulunamadı. Metrajı yeniden çıkarın.");
  const PARALEL = Math.max(1, Math.min(6, Number(process.env.GEMINI_PARALEL) || 2));
  const sonuclar: Awaited<ReturnType<typeof calistir>>[] = new Array(calisacak.length);
  let sirada = 0;
  await Promise.all(Array.from({ length: Math.min(PARALEL, calisacak.length) }, async (_, k) => {
    await new Promise((ok) => setTimeout(ok, k * 1500));
    for (let i = sirada++; i < calisacak.length; i = sirada++) sonuclar[i] = await calistir(calisacak[i]);
  }));

  const basarili = sonuclar.filter((x) => x.r.ok);
  // Başarısız parçaların asıl sebebi (kota, bağlantı vb.) kullanıcıya aynen gösterilir
  const sebepler = new Map<string, string>();
  // Google tarafındaki geçici hatalar: tarayıcı bu grupları bir kez kendiliğinden yeniden ister
  const gecici = new Set(["servis", "zaman-asimi", "kopma", "cevap", "baglanti"]);
  const geciciEksik: string[] = [];
  for (const x of sonuclar) if (!x.r.ok) {
    const j = (await x.r.yanit.clone().json().catch(() => ({}))) as { hata?: string; kod?: string };
    sebepler.set(x.p.ad, j.hata ?? "Gemini cevap vermedi.");
    if (gecici.has(String(j.kod))) geciciEksik.push(x.p.ad);
  }
  const izGovdesi = (elenenler: { kalemId: string; yer: string; neden: string }[]) => ({
    model: GEMINI_MODEL,
    girdi: { cizimMetinleri, not },
    parcalar: sonuclar.map((x) => ({ ...x.iz, hata: sebepler.get(x.p.ad) })),
    elenenler,
  });
  if (!basarili.length) {
    // Hiçbir adım cevap alamadı: hata mesajı aynen, analiz kaydı için iz de eklenir
    const ilk = sonuclar[0].r as { ok: false; yanit: Response };
    const j = (await ilk.yanit.clone().json().catch(() => ({}))) as Record<string, unknown>;
    return Response.json({ ...j, iz: izGovdesi([]) }, { status: ilk.yanit.status });
  }
  const parcaVeri = (x: (typeof sonuclar)[number]) => (x.r.ok ? x.r.veri : {}) as Ham;
  const sonuc = {
    veri: {
      kalemler: basarili.flatMap((x) => (Array.isArray(parcaVeri(x).kalemler) ? parcaVeri(x).kalemler! : [])),
      katlar: (() => {
        const sirali = [...basarili].sort((x, y) => Number(!!y.p.katlar) - Number(!!x.p.katlar));
        return sirali.map((x) => parcaVeri(x).katlar).find((k) => Array.isArray(k) && k.length) ?? [];
      })(),
      uyarilar: basarili.flatMap((x) => (Array.isArray(parcaVeri(x).uyarilar)
        ? parcaVeri(x).uyarilar!.slice(0, x.p.kontrol ? 6 : 3).map((u) => (x.p.kontrol ? `AI kontrolü: ${String(u)}` : u))
        : [])),
      ozet: basarili.map((x) => kisalt(parcaVeri(x).ozet, 300)).filter(Boolean).join(" "),
    },
  };
  const ekUyarilar = [
    ...sonuclar.filter((x) => !x.r.ok).map((x) => `"${x.p.ad}" kalemleri alınamadı: ${sebepler.get(x.p.ad)} "Eksikleri tamamla" ile yalnızca bu grup tekrar çalıştırılır.`),
    ...basarili.filter((x) => x.r.ok && x.r.kesik).map((x) => `"${x.p.ad}" cevabı yarıda kesildi; bazı kalemler eksik olabilir.`),
  ];

  const gecerli = new Set(METRAJ_KALEMLERI.map((k) => k.id));
  const kalemler = [];
  // AI'nın yazıp bizim almadığımız kalemler, nedeniyle (analiz kaydı)
  const elenenler: { kalemId: string; yer: string; neden: string }[] = [];
  for (const o of Array.isArray(sonuc.veri.kalemler) ? sonuc.veri.kalemler : []) {
    if (!o || typeof o !== "object") continue;
    const r = o as Record<string, unknown>;
    const kalemId = String(r.kalemId ?? "");
    const yer = kisalt(r.yer, 100);
    if (!gecerli.has(kalemId)) { elenenler.push({ kalemId, yer, neden: "Katalogda olmayan kalem kodu." }); continue; }
    if (olculenKalemler.has(kalemId)) { elenenler.push({ kalemId, yer, neden: "Bu kalem kodla ölçüldü; AI'nın yazdığı alınmadı." }); continue; }
    if (kalemler.length >= 80) { elenenler.push({ kalemId, yer, neden: "Kalem sınırı (80) aşıldı." }); continue; }
    const satirlar = (Array.isArray(r.satirlar) ? r.satirlar : []).slice(0, 60).map((s) => {
      const x = (s ?? {}) as Record<string, unknown>;
      return { aciklama: kisalt(x.aciklama, 80), adet: adetSayisi(x.adet), en: sayi(x.en), boy: sayi(x.boy), yukseklik: sayi(x.yukseklik) };
    }).filter((s) => s.adet !== 0 && (s.adet > 0 || s.en > 0 || s.boy > 0 || s.yukseklik > 0));
    if (!satirlar.length) { elenenler.push({ kalemId, yer, neden: "Geçerli ölçü satırı yok (adet 0 ya da ölçüler boş)." }); continue; }
    kalemler.push({
      kalemId,
      ...(kalemId === SERBEST_KALEM ? { ozelAd: kisalt(r.ozelAd, 80) || "Adsız kalem", birim: kisalt(r.birim, 16) || "birim" } : {}),
      yer: kisalt(r.yer, 100) || "Genel",
      kaynak: kisalt(r.kaynak, 160),
      satirlar,
      gerekce: kisalt(r.gerekce, 400),
      guven: r.guven === "yuksek" || r.guven === "dusuk" ? r.guven : "orta",
    });
  }

  const katlar = (Array.isArray(sonuc.veri.katlar) ? sonuc.veri.katlar : []).slice(0, 30).map((k) => {
    const r = (k ?? {}) as Record<string, unknown>;
    const kot = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
    return { ad: kisalt(r.ad, 60), altKot: kot(r.altKot), ustKot: kot(r.ustKot), yukseklik: sayi(r.yukseklik) };
  }).filter((k) => k.ad);

  return Response.json({
    katlar,
    kalemler,
    uyarilar: [...ekUyarilar, ...sonuc.veri.uyarilar.map((u) => kisalt(u, 300)).filter(Boolean).slice(0, 18)],
    ozet: kisalt(sonuc.veri.ozet, 800),
    model: GEMINI_MODEL,
    eksikParcalar: sonuclar.filter((x) => !x.r.ok).map((x) => x.p.ad),
    geciciEksik,
    iz: izGovdesi(elenenler),
  });
}
