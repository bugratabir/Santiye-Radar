/**
 * SUNUCU: .xlsx dosyasını Gemini'nin okuyabileceği düz metne çevirir.
 *
 * Gemini Excel dosyasını doğrudan okuyamadığı için her sayfa ";" ayraçlı satırlar
 * hâlinde gönderilir. Excel'in kaydettiği son değerler okunur. Değeri kaydedilmemiş
 * formüller (ör. programla üretilmiş metraj tabloları) burada saf JavaScript ile
 * hesaplanır: + - * / ^, hücre ve aralık başvuruları (başka sayfa dahil), SUM, ROUND,
 * SUMIF, SUMIFS, MIN, MAX, ABS, AVERAGE, PRODUCT, IF, IFERROR. Hesaplanamayan formül
 * "=FORMÜL" olarak gönderilir. Böylece çarpım ve toplamları AI değil JS yapar.
 */
import { strFromU8, unzipSync } from "fflate";

const xmlCoz = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

/** "AB" → 27 (0 tabanlı sütun) */
function sutunNo(harf: string) {
  let n = 0;
  for (const c of harf.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}
function sutunHarf(n: number) {
  let s = "";
  for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

type Hucre = { deger?: string | number; formul?: string };
type Sayfa = { ad: string; hucreler: Map<string, Hucre>; satirlar: number[]; sutunlar: Map<number, number[]> };

// ---------------- Formül hesaplayıcı ----------------
type Deger = number | string | boolean | Deger[];
class FormulHatasi extends Error {}

type Belirtec = { t: "sayi"; v: number } | { t: "metin"; v: string } | { t: "ref"; sayfa?: string; a: string; b?: string } | { t: "ad"; v: string } | { t: "op"; v: string };

const REF = /^(?:(?:'((?:[^']|'')+)'|([A-Za-z_À-ɏ][\w.À-ɏ]*))!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?/;

function belirtecle(f: string): Belirtec[] {
  const out: Belirtec[] = [];
  let i = 0;
  while (i < f.length) {
    const c = f[i];
    if (c === " ") { i++; continue; }
    const kalan = f.slice(i);
    const sayi = kalan.match(/^\d+(\.\d+)?(E[+-]?\d+)?/i);
    if (sayi) { out.push({ t: "sayi", v: Number(sayi[0]) }); i += sayi[0].length; continue; }
    if (c === '"') {
      let j = i + 1, s = "";
      while (j < f.length) { if (f[j] === '"') { if (f[j + 1] === '"') { s += '"'; j += 2; continue; } break; } s += f[j++]; }
      out.push({ t: "metin", v: s }); i = j + 1; continue;
    }
    const ref = kalan.match(REF);
    if (ref && !/^[A-Z]{1,3}\d+\(/.test(kalan)) {
      out.push({ t: "ref", sayfa: ref[1]?.replace(/''/g, "'") ?? ref[2], a: ref[3] + ref[4], b: ref[5] ? ref[5] + ref[6] : undefined });
      i += ref[0].length; continue;
    }
    const ad = kalan.match(/^[A-Za-z_][\w.]*/);
    if (ad) { out.push({ t: "ad", v: ad[0].toUpperCase() }); i += ad[0].length; continue; }
    const op = kalan.match(/^(<>|<=|>=|[-+*/^&(),=<>%])/);
    if (op) { out.push({ t: "op", v: op[0] }); i += op[0].length; continue; }
    throw new FormulHatasi("belirteç");
  }
  return out;
}

const duz = (v: Deger): Deger[] => (Array.isArray(v) ? v.flatMap(duz) : [v]);
const sayiya = (v: Deger): number => {
  if (Array.isArray(v)) return sayiya(v[0] ?? 0);
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v === "") return 0;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new FormulHatasi("sayı değil");
  return n;
};
/** SUMIF ölçütü: "Kolon (C30)", ">5", "<>0" … */
function olcutUyar(deger: Deger, olcut: Deger): boolean {
  const o = String(olcut);
  const m = o.match(/^(<>|<=|>=|<|>|=)(.*)$/);
  const op = m?.[1] ?? "=";
  const hedef = m ? m[2] : o;
  const sayiHedef = Number(hedef);
  if (hedef !== "" && Number.isFinite(sayiHedef) && typeof deger === "number") {
    return op === "=" ? deger === sayiHedef : op === "<>" ? deger !== sayiHedef : op === "<" ? deger < sayiHedef : op === ">" ? deger > sayiHedef : op === "<=" ? deger <= sayiHedef : deger >= sayiHedef;
  }
  const esit = String(deger).toLocaleLowerCase("tr") === hedef.toLocaleLowerCase("tr");
  return op === "<>" ? !esit : esit;
}

class Hesaplayici {
  private bellek = new Map<string, Deger>();
  private yolda = new Set<string>();
  private sayfalar: Map<string, Sayfa>;
  constructor(sayfalar: Map<string, Sayfa>) { this.sayfalar = sayfalar; }

  hucre(sayfaAd: string, ref: string): Deger {
    const anahtar = sayfaAd + "!" + ref;
    if (this.bellek.has(anahtar)) return this.bellek.get(anahtar)!;
    const sayfa = this.sayfalar.get(sayfaAd);
    if (!sayfa) throw new FormulHatasi("sayfa yok");
    const h = sayfa.hucreler.get(ref);
    if (!h) return "";
    if (h.deger !== undefined && h.deger !== "") return h.deger;
    if (!h.formul) return "";
    if (this.yolda.has(anahtar)) throw new FormulHatasi("döngü");
    this.yolda.add(anahtar);
    try {
      const v = this.formul(sayfaAd, h.formul);
      this.bellek.set(anahtar, v);
      return v;
    } finally {
      this.yolda.delete(anahtar);
    }
  }

  formul(sayfaAd: string, f: string): Deger {
    const b = belirtecle(f);
    let i = 0;
    const bak = () => b[i];
    const al = () => b[i++];
    const bekle = (v: string) => { const x = al(); if (!x || x.t !== "op" || x.v !== v) throw new FormulHatasi("sözdizimi"); };

    const aralik = (s: string, a: string, son: string): Deger[] => {
      const [, ha, sa] = a.match(/([A-Z]+)(\d+)/)!;
      const [, hb, sb] = son.match(/([A-Z]+)(\d+)/)!;
      const c1 = sutunNo(ha), c2 = sutunNo(hb), r1 = Number(sa), r2 = Number(sb);
      const sayfa = this.sayfalar.get(s);
      if (!sayfa) throw new FormulHatasi("sayfa yok");
      const v: Deger[] = [];
      // Boş hücreleri de konumlu döndür (SUMIFS aralıkları hizalı kalsın)
      for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
        for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) v.push(this.hucre(s, sutunHarf(c) + r));
      }
      return v;
    };

    const birincil = (): Deger => {
      const x = al();
      if (!x) throw new FormulHatasi("eksik");
      if (x.t === "sayi" || x.t === "metin") return x.v;
      if (x.t === "ref") { const s = x.sayfa ?? sayfaAd; return x.b ? aralik(s, x.a, x.b) : this.hucre(s, x.a); }
      if (x.t === "op" && x.v === "(") { const v = karsilastir(); bekle(")"); return v; }
      if (x.t === "op" && x.v === "-") return -sayiya(us());
      if (x.t === "op" && x.v === "+") return sayiya(us());
      if (x.t === "ad") {
        if (x.v === "TRUE" || x.v === "FALSE") return x.v === "TRUE";
        bekle("(");
        const args: Deger[] = [];
        if (!(bak()?.t === "op" && (bak() as { v: string }).v === ")")) {
          for (;;) { args.push(karsilastir()); if (bak()?.t === "op" && (bak() as { v: string }).v === ",") { i++; continue; } break; }
        }
        bekle(")");
        return fonksiyon(x.v, args);
      }
      throw new FormulHatasi("sözdizimi");
    };
    const us = (): Deger => { let v = birincil(); while (bak()?.t === "op" && (bak() as { v: string }).v === "^") { i++; v = sayiya(v) ** sayiya(birincil()); } return v; };
    const carp = (): Deger => {
      let v = us();
      while (bak()?.t === "op" && ["*", "/"].includes((bak() as { v: string }).v)) {
        const op = (al() as { v: string }).v; const r = sayiya(us());
        if (op === "/" && r === 0) throw new FormulHatasi("sıfıra bölme");
        v = op === "*" ? sayiya(v) * r : sayiya(v) / r;
      }
      return v;
    };
    const topla = (): Deger => {
      let v = carp();
      while (bak()?.t === "op" && ["+", "-", "&"].includes((bak() as { v: string }).v)) {
        const op = (al() as { v: string }).v; const r = carp();
        v = op === "&" ? String(duz(v)[0]) + String(duz(r)[0]) : op === "+" ? sayiya(v) + sayiya(r) : sayiya(v) - sayiya(r);
      }
      return v;
    };
    const karsilastir = (): Deger => {
      const v = topla();
      const x = bak();
      if (x?.t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(x.v)) {
        i++; const r = topla();
        const a = Array.isArray(v) ? v[0] : v, c = Array.isArray(r) ? r[0] : r;
        switch (x.v) {
          case "=": return a === c; case "<>": return a !== c;
          case "<": return sayiya(a) < sayiya(c); case ">": return sayiya(a) > sayiya(c);
          case "<=": return sayiya(a) <= sayiya(c); default: return sayiya(a) >= sayiya(c);
        }
      }
      return v;
    };
    const sayilar = (args: Deger[]) => args.flatMap(duz).filter((v): v is number => typeof v === "number");
    const fonksiyon = (ad: string, a: Deger[]): Deger => {
      switch (ad) {
        case "SUM": return sayilar(a).reduce((t, n) => t + n, 0);
        case "PRODUCT": return sayilar(a).reduce((t, n) => t * n, 1);
        case "MIN": return Math.min(...sayilar(a));
        case "MAX": return Math.max(...sayilar(a));
        case "AVERAGE": { const s = sayilar(a); return s.length ? s.reduce((t, n) => t + n, 0) / s.length : 0; }
        case "ABS": return Math.abs(sayiya(a[0]));
        case "ROUND": { const k = 10 ** sayiya(a[1] ?? 0); return Math.round(sayiya(a[0]) * k) / k; }
        case "ROUNDUP": { const k = 10 ** sayiya(a[1] ?? 0); return Math.ceil(sayiya(a[0]) * k) / k; }
        case "ROUNDDOWN": { const k = 10 ** sayiya(a[1] ?? 0); return Math.floor(sayiya(a[0]) * k) / k; }
        case "IF": return (typeof a[0] === "boolean" ? a[0] : sayiya(a[0]) !== 0) ? (a[1] ?? true) : (a[2] ?? false);
        case "IFERROR": return a[0];
        case "SUMIF": {
          const alan = duz(a[0]), top = a[2] !== undefined ? duz(a[2]) : alan;
          return alan.reduce<number>((t, v, k) => t + (olcutUyar(v, duz(a[1])[0]) && typeof top[k] === "number" ? (top[k] as number) : 0), 0);
        }
        case "SUMIFS": {
          const top = duz(a[0]);
          let t = 0;
          for (let k = 0; k < top.length; k++) {
            let uy = true;
            for (let j = 1; j + 1 < a.length; j += 2) if (!olcutUyar(duz(a[j])[k] ?? "", duz(a[j + 1])[0])) { uy = false; break; }
            if (uy && typeof top[k] === "number") t += top[k] as number;
          }
          return t;
        }
        default: throw new FormulHatasi("desteklenmeyen fonksiyon " + ad);
      }
    };

    const v = karsilastir();
    if (i < b.length) throw new FormulHatasi("fazla belirteç");
    return v;
  }
}

const sayiYaz = (n: number) => String(Math.round(n * 1000) / 1000);

export function xlsxMetne(veri: Uint8Array, sinir = 60_000): string {
  const dosyalar = unzipSync(veri, { filter: (f) => f.name.startsWith("xl/") && /\.(xml|rels)$/.test(f.name) && !f.name.includes("/media/") });
  const oku = (ad: string) => (dosyalar[ad] ? strFromU8(dosyalar[ad]) : "");

  const paylasilan: string[] = [];
  for (const si of oku("xl/sharedStrings.xml").match(/<si>[\s\S]*?<\/si>/g) ?? []) {
    paylasilan.push(xmlCoz((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) ?? []).map((t) => t.replace(/<[^>]+>/g, "")).join("")));
  }

  // Sayfa adları (workbook.xml sırasıyla) ve dosya yolları
  const iliskiler = new Map<string, string>();
  for (const r of oku("xl/_rels/workbook.xml.rels").match(/<Relationship [^>]+>/g) ?? []) {
    const id = r.match(/Id="([^"]+)"/)?.[1];
    const hedef = r.match(/Target="([^"]+)"/)?.[1];
    if (id && hedef) iliskiler.set(id, "xl/" + hedef.replace(/^\/?xl\//, "").replace(/^\//, ""));
  }
  const tanimlar = (oku("xl/workbook.xml").match(/<sheet [^>]+>/g) ?? []).map((s) => ({
    ad: xmlCoz(s.match(/name="([^"]+)"/)?.[1] ?? "Sayfa"),
    yol: iliskiler.get(s.match(/r:id="([^"]+)"/)?.[1] ?? "") ?? "",
  }));

  // 1) Tüm sayfaları hücre hücre oku
  const sayfalar = new Map<string, Sayfa>();
  for (const t of tanimlar) {
    const xml = oku(t.yol);
    if (!xml) continue;
    const sayfa: Sayfa = { ad: t.ad, hucreler: new Map(), satirlar: [], sutunlar: new Map() };
    for (const satir of xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) ?? []) {
      const satirNo = Number(satir.match(/<row[^>]*\br="(\d+)"/)?.[1] ?? sayfa.satirlar.length + 1);
      const sutunlar: number[] = [];
      for (const c of satir.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) ?? []) {
        const ref = c.match(/r="([A-Z]+)(\d+)"/);
        if (!ref) continue;
        const tip = c.match(/\bt="([^"]+)"/)?.[1];
        const ham = c.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
        const formul = c.match(/<f[^>]*>([\s\S]*?)<\/f>/)?.[1];
        let deger: string | number | undefined;
        if (tip === "s") deger = paylasilan[Number(ham)] ?? "";
        else if (tip === "inlineStr") deger = xmlCoz(c.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? "");
        else if (tip === "str" || tip === "e") deger = xmlCoz(ham);
        else if (tip === "b") deger = ham === "1" ? "DOĞRU" : ham === "0" ? "YANLIŞ" : "";
        else if (ham !== "") deger = Number(ham);
        if (deger === undefined && !formul) continue;
        sayfa.hucreler.set(ref[1] + ref[2], { deger, formul: formul ? xmlCoz(formul) : undefined });
        sutunlar.push(sutunNo(ref[1]));
      }
      if (sutunlar.length) { sayfa.satirlar.push(satirNo); sayfa.sutunlar.set(satirNo, sutunlar); }
    }
    sayfalar.set(t.ad, sayfa);
  }

  // 2) Değeri olmayan formülleri hesapla, sayfaları metne çevir
  const hesap = new Hesaplayici(sayfalar);
  const parcalar: string[] = [];
  let uzunluk = 0;
  for (const sayfa of sayfalar.values()) {
    const satirlar: string[] = [];
    for (const r of sayfa.satirlar) {
      const hucreler: string[] = [];
      for (const c of sayfa.sutunlar.get(r) ?? []) {
        const ref = sutunHarf(c) + r;
        const h = sayfa.hucreler.get(ref)!;
        let metin: string;
        if (h.deger !== undefined && h.deger !== "") metin = typeof h.deger === "number" ? sayiYaz(h.deger) : h.deger;
        else if (h.formul) {
          try {
            const v = hesap.hucre(sayfa.ad, ref);
            const tek = Array.isArray(v) ? v[0] : v;
            metin = typeof tek === "number" ? sayiYaz(tek) : String(tek ?? "");
          } catch {
            metin = "=" + h.formul;
          }
        } else metin = "";
        hucreler[c] = metin.replace(/\s+/g, " ").trim();
      }
      if (hucreler.some(Boolean)) satirlar.push(Array.from(hucreler, (h) => h ?? "").join(";"));
    }
    if (!satirlar.length) continue;
    const blok = `### Sayfa: ${sayfa.ad}\n${satirlar.join("\n")}`;
    parcalar.push(blok);
    uzunluk += blok.length;
    if (uzunluk > sinir) break;
  }
  const metin = parcalar.join("\n\n");
  return metin.length > sinir ? metin.slice(0, sinir) + "\n…(dosyanın devamı kesildi)" : metin;
}
