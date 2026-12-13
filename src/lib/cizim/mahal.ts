/**
 * MİMARİ MAHAL DAMGALARI (saf TypeScript, yapay zeka yok).
 *
 * Mimari kat planlarında her odanın içinde bir damga bulunur:
 *   Salon
 *   Döşeme: Ahşap parke
 *   Duvar: Plastik Boya
 *   Tavan: Plastik Boya
 *   Alan: 15.40 m²
 * Elle metrajda ince işler bu damgalardan toplanır (parke = döşemesi parke olan odaların alanı, zemin
 * seramiği = döşemesi seramik olan odalar + balkonlar, tavan boyası = tavanı boya olan odalar …).
 * Kod damgaları okur, her damgayı altındaki "… KAT PLANI" başlığına göre kata bağlar ve kaplama
 * türüne göre kat kat toplar. Duvar kaplamaları (fayans, boya) oda çevresi gerektirdiği için burada
 * yalnızca oda listesi olarak verilir; çevreyi AI/kullanıcı tamamlar.
 */
import type { Geometri, Yazi } from "./geometri";
import type { AiProjeKalemi } from "./eslestirme";
import { katAdlariniAyir } from "./gorunus";
import { katSirasi } from "./kat-sirasi";

export type Mahal = {
  ad: string;
  kat: string;
  alan: number;
  doseme: string | null;
  duvar: string | null;
  tavan: string | null;
};

export type MahalMetraji = {
  mahaller: Mahal[];
  kalemler: AiProjeKalemi[];
  uyarilar: string[];
  /** AI'ya bağlam: kat kat oda listesi (ad, alan, kaplamalar) */
  ozet: string;
};

const ALAN = /^\s*(?:NET\s+)?ALAN\s*[:=]\s*([\d.,]+)\s*m/i;
const DOSEME = /^\s*(?:DÖŞEME|DÖŞ\.?|DOSEME|DOS\.?|ZEM[İI]N)\s*:\s*(.+)$/i;
const DUVAR = /^\s*(?:DUVAR|DUV\.?)\s*:\s*(.+)$/i;
const TAVAN = /^\s*(?:TAVAN|TAV\.?)\s*:?\s*:\s*(.+)$|^\s*(?:TAVAN|TAV\.?)\s+:\s*(.+)$/i;
const KOD = /^[KPD]\d{1,2}\b|^\d+$/;

const sayi = (t: string) => Number(t.replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
const tavanOku = (t: string) => { const m = TAVAN.exec(t); return m ? (m[1] ?? m[2]).trim() : null; };

/** Kat planı başlığı: "1. NORMAL KAT PLANI", "ZEMİN KAT PLANI" (vaziyet ve çatı planı hariç) */
const KAT_PLANI = /KAT\s+PLANI/i;

function katBasliklari(g: Geometri) {
  return g.yazilar
    .filter((y) => KAT_PLANI.test(y.t) && !/VAZ[İI]YET|ÇATI\s+PLANI|KES[İI]T/i.test(y.t) && y.t.length < 60)
    .map((y) => ({ y, kat: katAdlariniAyir(y.t)[0] }))
    .filter((b): b is { y: Yazi; kat: string } => !!b.kat);
}

export function mahalleriBul(g: Geometri): { mahaller: Mahal[]; atanamayan: number; ciftKat: string[] } {
  const basliklar = katBasliklari(g);
  // Aynı satırdaki başlıklar arası yatay mesafe: damga hangi planın üstünde, bununla anlaşılır
  const araliklar: number[] = [];
  for (const a of basliklar) {
    const komsu = basliklar.filter((b) => b !== a && Math.abs(b.y.my - a.y.my) < 2 * a.y.boy).map((b) => Math.abs(b.y.mx - a.y.mx));
    if (komsu.length) araliklar.push(Math.min(...komsu));
  }
  araliklar.sort((a, b) => a - b);
  const aralik = araliklar.length ? araliklar[Math.floor(araliklar.length / 2)] : Infinity;

  const mahaller: (Mahal & { baslik: Yazi })[] = [];
  let atanamayan = 0;
  for (const a of g.yazilar) {
    const m = ALAN.exec(a.t);
    if (!m) continue;
    const alan = sayi(m[1]);
    if (!(alan > 0)) continue;
    const h = a.boy || 1;
    const yigin = g.yazilar.filter((y) => y !== a && Math.abs(y.mx - a.mx) < 8 * h && y.my > a.my - 0.5 * h && y.my < a.my + 9 * h);
    const bul = (re: (t: string) => string | null) => {
      const x = yigin.filter((y) => re(y.t)).sort((p, q) => (p.my - a.my) - (q.my - a.my))[0];
      return x ? { y: x, v: re(x.t)! } : null;
    };
    const doseme = bul((t) => DOSEME.exec(t)?.[1].trim() ?? null);
    const duvar = bul((t) => DUVAR.exec(t)?.[1].trim() ?? null);
    const tavan = bul(tavanOku);
    const ust = Math.max(a.my, ...[doseme, duvar, tavan].filter(Boolean).map((x) => x!.y.my));
    const ad = yigin
      .filter((y) => y.my > ust + 0.3 * h && y.my < ust + 4 * h && /[A-Za-zÇĞİÖŞÜçğıöşü]{2,}/.test(y.t) && !y.t.includes(":") && !KOD.test(y.t.trim()))
      .sort((p, q) => p.my - q.my)[0];
    // Kat: damganın altındaki, yatayda en yakın kat planı başlığı
    const baslik = basliklar
      .filter((b) => b.y.my < a.my && Math.abs(b.y.mx - a.mx) < 0.6 * aralik)
      .sort((p, q) => Math.abs(p.y.mx - a.mx) - Math.abs(q.y.mx - a.mx) || (a.my - p.y.my) - (a.my - q.y.my))[0];
    if (!baslik) { atanamayan++; continue; }
    mahaller.push({ ad: ad?.t.trim() ?? "Oda", kat: baslik.kat, alan, doseme: doseme?.v ?? null, duvar: duvar?.v ?? null, tavan: tavan?.v ?? null, baslik: baslik.y });
  }
  // Aynı kat adı birden fazla başlıkta (ör. eski/yeni proje kopyası): en çok damgalı başlık kalır
  const ciftKat: string[] = [];
  const secilen = new Map<string, Yazi>();
  for (const kat of new Set(mahaller.map((x) => x.kat))) {
    const say = new Map<Yazi, number>();
    for (const x of mahaller.filter((x) => x.kat === kat)) say.set(x.baslik, (say.get(x.baslik) ?? 0) + 1);
    if (say.size > 1) ciftKat.push(kat);
    secilen.set(kat, [...say.entries()].sort((p, q) => q[1] - p[1])[0][0]);
  }
  return {
    mahaller: mahaller.filter((x) => secilen.get(x.kat) === x.baslik).map(({ baslik: _b, ...x }) => { void _b; return x; }),
    atanamayan, ciftKat,
  };
}

type Tur = "parke" | "seramik" | "mermer" | "boya" | "asma-tavan";
const dosemeTuru = (m: Mahal): Tur | null => {
  const d = (m.doseme ?? "").toLocaleLowerCase("tr");
  if (/parke|lamin/.test(d)) return "parke"; // "Laminant P." gibi yazım farkları
  if (/seramik|ser\.?$|granit|porselen|karo|fayans/.test(d)) return "seramik";
  if (/mermer|traverten/.test(d)) return "mermer";
  if (!d && /balkon|teras/i.test(m.ad)) return "seramik";
  return null;
};
const tavanTuru = (m: Mahal): Tur | null => {
  const t = (m.tavan ?? "").toLocaleLowerCase("tr");
  if (/asma|alçıpan|alcipan|metal|taşyünü|tasyunu|ahşap/.test(t)) return "asma-tavan";
  if (/boya|plast|saten|badana/.test(t)) return "boya";
  return null;
};

export function mahalMetrajiCikar(g: Geometri): MahalMetraji | null {
  const { mahaller, atanamayan, ciftKat } = mahalleriBul(g);
  if (mahaller.length < 3) return null;
  const uyarilar: string[] = [];
  if (atanamayan) uyarilar.push(`${atanamayan} oda damgası bir kat planı başlığına bağlanamadı (kat planı dışındaki çizimler olabilir); sayılmadı.`);
  if (ciftKat.length) uyarilar.push(`Aynı kat için birden fazla plan var (${ciftKat.join(", ")}); en çok oda damgası olan plan alındı.`);
  const kalemler: AiProjeKalemi[] = [];
  const katlar = [...new Set(mahaller.map((m) => m.kat))].sort((a, b) => katSirasi(a) - katSirasi(b));
  const varsayimliBalkon = mahaller.filter((m) => !m.doseme && dosemeTuru(m) === "seramik");
  for (const kat of katlar) {
    const odalar = mahaller.filter((m) => m.kat === kat);
    const kaynak = "Mimari çizim: oda damgaları (Alan + Döşeme/Duvar/Tavan)";
    const ekle = (kalemId: Tur, liste: Mahal[], baslik: string, gerekce: string, guven: "yuksek" | "orta" = "yuksek") => {
      if (!liste.length) return;
      kalemler.push({
        kalemId: kalemId === "boya" ? "boya" : kalemId, yer: kat, katSira: katSirasi(kat), olculdu: true, kaynak, guven,
        ...(kalemId === "boya" ? { ozelAd: "Tavan boyası" } : {}),
        satirlar: liste.map((m) => ({ aciklama: `${m.ad}${baslik}`, adet: 1, en: m.alan, boy: 0, yukseklik: 0 })),
        gerekce,
      });
    };
    ekle("parke", odalar.filter((m) => dosemeTuru(m) === "parke"), " (döşeme: parke)", "Döşemesi parke yazan odaların damgadaki alanları toplandı.");
    const seramik = odalar.filter((m) => dosemeTuru(m) === "seramik");
    ekle("seramik", seramik, " — zemin seramiği", `Döşemesi seramik yazan odalar${seramik.some((m) => !m.doseme) ? " ve kaplaması yazılmamış balkonlar (seramik varsayıldı)" : ""}; damgadaki alanlar. Duvar fayansı ayrı (oda çevresi × kaplama yüksekliği).`, seramik.some((m) => !m.doseme) ? "orta" : "yuksek");
    ekle("mermer", odalar.filter((m) => dosemeTuru(m) === "mermer"), " — zemin mermeri", "Döşemesi mermer yazan odaların alanları.");
    ekle("boya", odalar.filter((m) => tavanTuru(m) === "boya"), " — tavan", "Tavanı boya yazan odaların alanı = tavan boyası alanı (tavan sıvası da aynı alan).");
    ekle("asma-tavan", odalar.filter((m) => tavanTuru(m) === "asma-tavan"), " — asma tavan", "Tavanı asma tavan yazan odaların alanları.");
  }
  if (varsayimliBalkon.length) uyarilar.push(`${varsayimliBalkon.length} balkon/teras damgasında döşeme kaplaması yazmıyor; zemin seramiği varsayıldı.`);
  const tr = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  const ozet = katlar.map((kat) => `${kat}: ${mahaller.filter((m) => m.kat === kat).map((m) => `${m.ad} ${tr(m.alan)} m² [döşeme ${m.doseme ?? "-"}, duvar ${m.duvar ?? "-"}, tavan ${m.tavan ?? "-"}]`).join("; ")}`).join("\n");
  return { mahaller, kalemler, uyarilar, ozet };
}
