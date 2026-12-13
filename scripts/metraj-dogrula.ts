/**
 * Betonarme metraj doğrulama düzeneği.
 *
 *   npm run metraj:dogrula -- <statik.dwg|.dxf> <referans.json> [--tolerans 1] [--ayrinti]
 *
 * DWG'yi uygulamanın kullandığı ölçüm motoruyla (lib/cizim/betonarme-metraj.ts) ölçer ve elle (veya
 * güvenilir başka bir yolla) çıkarılmış referans metrajla kat kat, eleman grubu bazında karşılaştırır.
 * Sapması toleransı (%) aşan satır varsa çıkış kodu 1 olur.
 *
 * Referans dosyası (müşteri projesi verisidir; depoya KONMAZ):
 * {
 *   "proje": "…",
 *   "temel": { "radye": 54.054, "grobeton": 18.018 },
 *   "katlar": { "2. Bodrum Kat": { "kolon": 7.034, "perde": 24.477, "kiris": 1.796, "doseme": 10.312, "merdiven": 1.018 }, … }
 * }
 * Tüm değerler m³. Kat adları uygulamanın kat adlarıyla aynı yazılmalı ("Zemin Kat", "1. Normal Kat" …).
 */
import { readFileSync } from "node:fs";
import { cizimVeritabaniOku, turBul } from "../src/lib/cizim/dwg-oku";
import { geometriCikar } from "../src/lib/cizim/geometri";
import { betonarmeMetrajiCikar } from "../src/lib/cizim/betonarme-metraj";

type Referans = {
  proje?: string;
  kaynak?: string;
  temel?: { radye?: number; grobeton?: number };
  katlar?: Record<string, Partial<Record<"kolon" | "perde" | "kiris" | "doseme" | "merdiven", number>>>;
};

async function main() {
  const arg = process.argv.slice(2);
  const dosyalar = arg.filter((a) => !a.startsWith("--") && !/^\d+(\.\d+)?$/.test(a));
  const tolerans = Number(arg[arg.indexOf("--tolerans") + 1]) || 1;
  const ayrinti = arg.includes("--ayrinti");
  if (dosyalar.length < 2) {
    console.error("Kullanım: npm run metraj:dogrula -- <statik.dwg> <referans.json> [--tolerans 1] [--ayrinti]");
    process.exit(2);
  }
  const [cizimYolu, refYolu] = dosyalar;
  const ref = JSON.parse(readFileSync(refYolu, "utf8")) as Referans;
  const veri = new Uint8Array(readFileSync(cizimYolu));
  const tur = turBul(veri, cizimYolu);
  if (tur !== "dwg" && tur !== "dxf") throw new Error("Yalnızca .dwg veya ASCII .dxf okunur.");

  const t0 = Date.now();
  const { db } = await cizimVeritabaniOku(veri, tur);
  const g = geometriCikar(db);
  const sonuc = betonarmeMetrajiCikar(g);
  if (!sonuc) { console.error("Çizimde kalıp planı bulunamadı."); process.exit(1); }
  console.log(`${ref.proje ?? refYolu} — ${((Date.now() - t0) / 1000).toFixed(1)} sn`);
  if (ref.kaynak) console.log(`Referans: ${ref.kaynak}`);
  console.log(sonuc.ozet + "\n");

  type Satir = { yer: string; grup: string; olculen: number | null; referans: number };
  const satirlar: Satir[] = [];
  const r = sonuc.ham.radye;
  if (ref.temel?.radye !== undefined) satirlar.push({ yer: "Temel", grup: "Radye", olculen: r?.kalinlik ? r.alan * (r.kalinlik / 100) : null, referans: ref.temel.radye });
  if (ref.temel?.grobeton !== undefined) {
    const gb = r ? sonuc.ham.grobeton.reduce((t, k) => t + r.alan * (k.ust - k.alt), 0) : 0;
    satirlar.push({ yer: "Temel", grup: "Grobeton", olculen: sonuc.ham.grobeton.length ? gb : null, referans: ref.temel.grobeton });
  }
  const gruplar = [["kolon", "Kolon"], ["perde", "Perde"], ["kiris", "Kiriş"], ["doseme", "Döşeme"], ["merdiven", "Merdiven"]] as const;
  for (const [kat, deger] of Object.entries(ref.katlar ?? {})) {
    const k = sonuc.ham.katlar.find((x) => x.ad.toLocaleLowerCase("tr") === kat.toLocaleLowerCase("tr"));
    for (const [anahtar, ad] of gruplar) {
      const rv = deger[anahtar];
      if (rv === undefined) continue;
      const olculen = anahtar === "merdiven" ? null : k?.hacim ? k.hacim[anahtar] : null;
      satirlar.push({ yer: kat, grup: ad, olculen, referans: rv });
    }
  }

  const yuzde = (o: number, r: number) => (r === 0 ? (Math.abs(o) < 1e-6 ? 0 : Infinity) : ((o - r) / r) * 100);
  let asan = 0;
  const pad = (s: string, n: number) => s.padEnd(n);
  const say = (n: number) => n.toFixed(3).padStart(9);
  console.log(`${pad("Yer", 16)}${pad("Grup", 10)}${"Ölçülen".padStart(9)}${"Referans".padStart(10)}  Sapma`);
  for (const s of satirlar) {
    if (s.olculen === null) { console.log(`${pad(s.yer, 16)}${pad(s.grup, 10)}${"—".padStart(9)} ${say(s.referans)}  ölçülmedi`); continue; }
    const p = yuzde(s.olculen, s.referans);
    const isaret = Math.abs(p) > tolerans ? "  ✗" : "";
    if (Math.abs(p) > tolerans && s.referans > 0.05) asan++;
    console.log(`${pad(s.yer, 16)}${pad(s.grup, 10)}${say(s.olculen)} ${say(s.referans)}  ${Number.isFinite(p) ? `${p >= 0 ? "+" : ""}${p.toFixed(2)}%` : "—"}${isaret}`);
  }
  const olculenler = satirlar.filter((s) => s.olculen !== null);
  const top = (l: Satir[], f: (s: Satir) => number) => l.reduce((t, s) => t + f(s), 0);
  const to = top(olculenler, (s) => s.olculen!), tr = top(olculenler, (s) => s.referans);
  const olculmeyen = top(satirlar.filter((s) => s.olculen === null), (s) => s.referans);
  console.log(`\nÖlçülen kalemlerin toplamı: ${to.toFixed(3)} m³ / referans ${tr.toFixed(3)} m³ → ${yuzde(to, tr) >= 0 ? "+" : ""}${yuzde(to, tr).toFixed(2)}%`);
  if (olculmeyen > 0) console.log(`Ölçülmeyen (referansta olan) kalemler: ${olculmeyen.toFixed(3)} m³`);
  if (sonuc.uyarilar.length) console.log("\nUyarılar:\n" + sonuc.uyarilar.map((u) => "  - " + u).join("\n"));
  if (ayrinti) {
    for (const k of sonuc.ham.katlar) console.log(`\n${k.ad}: H=${k.yukseklik} d=${k.dosemeKalinligi} kolon ${k.kolonSayisi} (${k.kolonAlani.toFixed(4)} m²), perde ${k.perdeSayisi} (${k.perdeAlani.toFixed(4)} m²), kiriş ${k.kirisSayisi}, döşeme ${k.dosemeAlani.toFixed(3)} m², boşluklar ${k.bosluklar.map((b) => b.toFixed(2)).join(", ")}, kalıp ${k.kalip?.toFixed(1)} m²`);
  }
  process.exit(asan ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
