/**
 * GET/PUT /api/metraj-tarifleri — tüm müşterilere ortak metraj tarifleri (ürün yöneticisi düzenler).
 * Yazma yetkisi: .env.local'daki TARIF_YONETICI_SIFRESI istek başlığıyla (x-yonetici-sifresi) eşleşmeli.
 * Şifre tanımlı değilse yalnızca geliştirme ortamında (npm run dev) yazılabilir.
 */
import { tarifleriOku, tarifleriYaz, TarifYazilamadi } from "@/lib/cizim/tarif-deposu";
import { VARSAYILAN_TARIFLER, type MetrajTarifi } from "@/lib/cizim/tarifler";

export const runtime = "nodejs";

export async function GET() {
  return Response.json({ tarifler: await tarifleriOku(), varsayilan: VARSAYILAN_TARIFLER });
}

export async function PUT(istek: Request) {
  const sifre = process.env.TARIF_YONETICI_SIFRESI?.trim();
  const gelen = istek.headers.get("x-yonetici-sifresi") ?? "";
  if (sifre ? gelen !== sifre : process.env.NODE_ENV !== "development")
    return Response.json({ hata: "Tarifleri yalnızca ürün yöneticisi değiştirebilir. Yönetici şifresini kontrol edin." }, { status: 403 });

  let govde: { tarifler?: MetrajTarifi[] };
  try {
    govde = await istek.json();
  } catch {
    return Response.json({ hata: "İstek okunamadı." }, { status: 400 });
  }
  const tarifler = (govde.tarifler ?? [])
    .filter((t) => t && typeof t.kalemId === "string" && t.kalemId.trim())
    .slice(0, 200)
    .map((t) => ({
      kalemId: t.kalemId.trim().slice(0, 40),
      baslik: String(t.baslik ?? t.kalemId).trim().slice(0, 80),
      tarif: String(t.tarif ?? "").slice(0, 4000),
      aktif: t.aktif !== false,
    }));
  try {
    await tarifleriYaz(tarifler);
  } catch (e) {
    if (e instanceof TarifYazilamadi)
      return Response.json(
        { hata: "Canlı sunucuda tarifler henüz kaydedilemiyor (veritabanına taşınacak). Şimdilik tarifleri kendi bilgisayarınızda düzenleyip projeye ekleyin." },
        { status: 503 },
      );
    throw e;
  }
  return Response.json({ tarifler });
}
