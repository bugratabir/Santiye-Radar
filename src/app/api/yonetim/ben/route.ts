/** GET /api/yonetim/ben — giriş yapan kişi ürün yöneticisi mi? */
import { cagiran, platformYoneticisiMi } from "@/lib/sunucu/yonetici-supabase";

export const runtime = "nodejs";

export async function GET(istek: Request) {
  const c = await cagiran(istek);
  if ("hata" in c) return c.hata;
  return Response.json({ yonetici: await platformYoneticisiMi(c.db, c.kullanici.id) });
}
