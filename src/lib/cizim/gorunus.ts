/**
 * Çizimi GÖRÜNÜŞLERE (pafta içindeki planlar, kesitler, tablolar) ayırır (saf TypeScript).
 *
 * Statik çizimlerde tüm katların kalıp planları, kolon aplikasyon planları, kesitler ve tablolar
 * aynı model alanında yan yana durur. Bir görünüşü eleman etiketlerinin (S101, K101, D101 …)
 * kümelenmesiyle buluruz; başlığını ("2.BODRUM KAT TAVANI KALIP PLANI") ve başlığın altındaki kot
 * tablosunu (üst/alt kot) konumdan bağlarız. Hangi görünüşün hangi kat olduğuna dair son kararı
 * ölçüm planı verir (kod sezgisi veya AI); bu dosya yalnızca olguları çıkarır.
 */
import { kutuBul, type Geometri, type Kutu, type Yazi } from "./geometri";
import { etiketleriBul, kotOku, type Etiket, VARSAYILAN_ONEKLER, type ElemanTuru } from "./etiket";

export type GorunusTuru = "kalip" | "aplikasyon" | "temel" | "kesit" | "donati" | "detay" | "tablo" | "diger";
export type KotCifti = { ust: number; alt: number };

export type Gorunus = {
  id: string;
  baslik: string;
  tur: GorunusTuru;
  /** Görünüşün ölçüm bölgesi (çizim birimi) */
  kutu: Kutu;
  etiketler: Etiket[];
  /** Başlığın altındaki kot tablosu: her sütun bir kat (soldan sağa) */
  kotlar: KotCifti[];
  /** Başlıktan okunan kat adları (ör. ["Zemin Kat", "1. Normal Kat"]) */
  katAdlari: string[];
  sayilar: Record<ElemanTuru, number>;
  /** Etiketlerin ortanca yazı yüksekliği (ölçek için) */
  yaziBoyu: number;
};

const median = (d: number[]) => {
  if (!d.length) return 0;
  const s = [...d].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Basit birleşim-bul */
class Kume {
  ata: number[];
  constructor(n: number) { this.ata = Array.from({ length: n }, (_, i) => i); }
  bul(i: number): number { while (this.ata[i] !== i) { this.ata[i] = this.ata[this.ata[i]]; i = this.ata[i]; } return i; }
  birlestir(a: number, b: number) { const x = this.bul(a), y = this.bul(b); if (x !== y) this.ata[x] = y; }
}

/** Başlıktan kat adlarını sırasıyla çıkarır: "ZEMİN, 1.N. VE 2.N. KAT TAVANI" → Zemin, 1. Normal, 2. Normal */
export function katAdlariniAyir(baslik: string): string[] {
  const b = baslik.toLocaleUpperCase("tr").replace(/\(.*?\)/g, " ");
  const adlar: string[] = [];
  const re = /(\d+)\s*\.?\s*(BODRUM|B\.?\s?K\b\.?|NORMAL|N\.?\s?K\b\.?|N\b\.?|KAT\b)|(ZEM[İI]N|GİRİŞ|GIRIS|ASMA|ÇATI|CATI|TERAS|BODRUM|TEMEL|ÇEKME|CEKME)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(b))) {
    if (m[3]) {
      const s = m[3];
      if (/ZEM|GİR|GIR/.test(s)) adlar.push("Zemin Kat");
      else if (/ASMA/.test(s)) adlar.push("Asma Kat");
      else if (/ÇATI|CATI|TERAS/.test(s)) adlar.push("Çatı Katı");
      else if (/ÇEKME|CEKME/.test(s)) adlar.push("Çekme Kat");
      else if (/BODRUM/.test(s)) adlar.push("Bodrum Kat");
      // TEMEL kat adı değildir
      continue;
    }
    const n = Number(m[1]);
    const tur = m[2].replace(/[\s.]/g, "");
    if (/^B/.test(tur)) adlar.push(`${n}. Bodrum Kat`);
    else if (/^N/.test(tur)) adlar.push(`${n}. Normal Kat`);
    else adlar.push(`${n}. Kat`);
  }
  return [...new Set(adlar)];
}

function turBul(baslik: string, sayilar: Record<ElemanTuru, number>): GorunusTuru {
  const b = baslik.toLocaleUpperCase("tr");
  if (/TABLO|L[İI]STE|ÇİZELGE/.test(b)) return "tablo";
  if (/KES[İI]T|G[ÖO]R[ÜU]N[ÜU][ŞS]/.test(b)) return "kesit";
  if (/DETAY/.test(b)) return "detay";
  if (/RADYE|TEMEL/.test(b) && !/KAT/.test(b.replace(/TEMEL/g, ""))) return "temel";
  if (/KALIP/.test(b)) return "kalip";
  if (/APL[İI]KASYON/.test(b)) return "aplikasyon";
  if (/DONATI/.test(b)) return "donati";
  if (!b && sayilar.kiris >= 2 && sayilar.doseme >= 1) return "kalip";
  return "diger";
}

export function gorunusleriBul(g: Geometri, onekler: Record<string, ElemanTuru> = VARSAYILAN_ONEKLER): Gorunus[] {
  const etiketler = etiketleriBul(g.yazilar, onekler);
  if (!etiketler.length) return [];
  const h = median(etiketler.map((e) => e.boy)) || 1;

  // 1) Etiketleri tek bağlantılı kümeleme ile grupla (eşik: ~25 yazı boyu ≈ 1/50 ölçekte 3 m)
  const esik = 25 * h;
  const kume = new Kume(etiketler.length);
  const izgara = new Map<string, number[]>();
  const anahtar = (x: number, y: number) => `${Math.floor(x / esik)}|${Math.floor(y / esik)}`;
  etiketler.forEach((e, i) => {
    const gx = Math.floor(e.x / esik), gy = Math.floor(e.y / esik);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of izgara.get(`${gx + dx}|${gy + dy}`) ?? []) {
        const f = etiketler[j];
        if (Math.hypot(f.x - e.x, f.y - e.y) <= esik) kume.birlestir(i, j);
      }
    }
    const a = anahtar(e.x, e.y);
    const l = izgara.get(a);
    if (l) l.push(i); else izgara.set(a, [i]);
  });
  const gruplar = new Map<number, Etiket[]>();
  etiketler.forEach((e, i) => {
    const r = kume.bul(i);
    const l = gruplar.get(r);
    if (l) l.push(e); else gruplar.set(r, [e]);
  });

  // 2) Başlık adayları: etiketlerden büyük, harf içeren yazılar
  const etiketYazilari = new Set(etiketler.flatMap((e) => e.yazilar));
  const basliklar = g.yazilar.filter((y) => !etiketYazilari.has(y) && y.boy >= 1.25 * h && (y.t.match(/[A-Za-zÇĞİÖŞÜçğıöşü]/g)?.length ?? 0) >= 6);
  const kotYazilari = g.yazilar.map((y) => ({ y, kot: kotOku(y.t) })).filter((x): x is { y: Yazi; kot: number } => x.kot !== null);

  const adaylar: Gorunus[] = [];
  for (const grup of gruplar.values()) {
    if (grup.length < 3) continue;
    const ek = kutuBul(grup.map((e) => ({ x: e.x, y: e.y })));
    const pay = Math.max(12 * h, 0.03 * Math.max(ek.x1 - ek.x0, ek.y1 - ek.y0));
    const sayilar: Record<ElemanTuru, number> = { kolon: 0, perde: 0, kiris: 0, doseme: 0 };
    for (const e of grup) sayilar[e.tur]++;
    adaylar.push({
      id: "", baslik: "", tur: "diger",
      kutu: { x0: ek.x0 - pay, y0: ek.y0 - pay, x1: ek.x1 + pay, y1: ek.y1 + pay },
      etiketler: grup, kotlar: [], katAdlari: [], sayilar,
      yaziBoyu: median(grup.map((e) => e.boy)),
    });
  }

  // 3) Başlık bağlama: görünüşün altındaki (yoksa üstündeki) en yakın büyük yazı
  type Esles = { gi: number; bi: number; puan: number };
  const eslesmeler: Esles[] = [];
  adaylar.forEach((v, gi) => {
    const W = v.kutu.x1 - v.kutu.x0, H = v.kutu.y1 - v.kutu.y0;
    basliklar.forEach((b, bi) => {
      if (b.mx < v.kutu.x0 - 0.15 * W || b.mx > v.kutu.x1 + 0.15 * W) return;
      let dikey: number;
      if (b.my <= v.kutu.y0 + 0.05 * H && b.my >= v.kutu.y0 - 0.6 * H) dikey = v.kutu.y0 - b.my;
      else if (b.my >= v.kutu.y1 - 0.05 * H && b.my <= v.kutu.y1 + 0.4 * H) dikey = (b.my - v.kutu.y1) * 1.5; // üstteki başlığa daha az öncelik
      else return;
      const anlamli = /PLAN|KES[İI]T|DETAY|TABLO|G[ÖO]R[ÜU]N/i.test(b.t) ? 0 : 0.5;
      eslesmeler.push({ gi, bi, puan: Math.max(0, dikey) / H + Math.abs(b.mx - (v.kutu.x0 + v.kutu.x1) / 2) / W + anlamli });
    });
  });
  eslesmeler.sort((a, b) => a.puan - b.puan);
  const gAlindi = new Set<number>(), bAlindi = new Set<number>();
  for (const e of eslesmeler) {
    if (gAlindi.has(e.gi) || bAlindi.has(e.bi)) continue;
    gAlindi.add(e.gi); bAlindi.add(e.bi);
    const v = adaylar[e.gi], b = basliklar[e.bi];
    v.baslik = b.t;
    // Başlığın altındaki kot tablosu (STA4CAD vb.: her sütunda üst kot / alt kot)
    const kotlar = kotYazilari.filter(({ y }) => y.mx >= b.x - 2 * b.boy && y.mx <= b.x + b.en + 2 * b.boy && y.my <= b.my + 0.5 * b.boy && y.my >= b.my - 6 * b.boy);
    const sutunlar: { x: number; k: { kot: number; y: number }[] }[] = [];
    for (const { y, kot } of kotlar.sort((p, q) => p.y.mx - q.y.mx)) {
      const s = sutunlar.find((c) => Math.abs(c.x - y.mx) < 2 * y.boy);
      if (s) s.k.push({ kot, y: y.my }); else sutunlar.push({ x: y.mx, k: [{ kot, y: y.my }] });
    }
    v.kotlar = sutunlar
      .map((s) => s.k.sort((p, q) => q.y - p.y))
      .filter((k) => k.length >= 2 && k[0].kot > k[1].kot)
      .map((k) => ({ ust: k[0].kot, alt: k[1].kot }));
  }

  // 4) Başlıksız parçayı aynı kata ait başlıklı görünüşe kat: planın bir bölümü etiketsiz geniş bir
  //    alanla (büyük döşeme, boşluk) ayrılınca kümeleme planı ikiye böler. Etiket numaralarının kat
  //    serisi (K601, S611, D604 → 6) aynı ve görünüşler yan yana/üst üste ise birleştirilir.
  const seri = (v: Gorunus) => {
    const say = new Map<number, number>();
    for (const e of v.etiketler) {
      const n = Number(/(\d{3,4})$/.exec(e.ad)?.[1]);
      if (n >= 100) say.set(Math.floor(n / 100), (say.get(Math.floor(n / 100)) ?? 0) + 1);
    }
    const en = [...say.entries()].sort((a, b) => b[1] - a[1])[0];
    return en && en[1] >= 0.6 * v.etiketler.length ? en[0] : null;
  };
  for (const parca of adaylar.filter((v) => !v.baslik)) {
    const s = seri(parca);
    if (s === null) continue;
    const P = parca.kutu;
    const hedef = adaylar
      .filter((v) => v !== parca && v.baslik && /KALIP/i.test(v.baslik) && seri(v) === s)
      .map((v) => {
        const K = v.kutu;
        const ortakX = Math.min(K.x1, P.x1) - Math.max(K.x0, P.x0), ortakY = Math.min(K.y1, P.y1) - Math.max(K.y0, P.y0);
        const boslukX = Math.max(0, -ortakX), boslukY = Math.max(0, -ortakY);
        const yanYana = ortakY > 0.5 * Math.min(K.y1 - K.y0, P.y1 - P.y0) && boslukX < 0.5 * (K.x1 - K.x0);
        const ustUste = ortakX > 0.5 * Math.min(K.x1 - K.x0, P.x1 - P.x0) && boslukY < 0.5 * (K.y1 - K.y0);
        return { v, uygun: yanYana || ustUste, bosluk: boslukX + boslukY };
      })
      .filter((x) => x.uygun)
      .sort((a, b) => a.bosluk - b.bosluk)[0]?.v;
    if (!hedef) continue;
    const K = hedef.kutu;
    hedef.kutu = { x0: Math.min(K.x0, P.x0), y0: Math.min(K.y0, P.y0), x1: Math.max(K.x1, P.x1), y1: Math.max(K.y1, P.y1) };
    hedef.etiketler = [...hedef.etiketler, ...parca.etiketler];
    for (const t of Object.keys(hedef.sayilar) as ElemanTuru[]) hedef.sayilar[t] += parca.sayilar[t];
    adaylar.splice(adaylar.indexOf(parca), 1);
  }

  adaylar.sort((a, b) => a.kutu.x0 - b.kutu.x0 || b.kutu.y1 - a.kutu.y1);
  adaylar.forEach((v, i) => {
    v.id = `g${i + 1}`;
    v.katAdlari = katAdlariniAyir(v.baslik);
    v.tur = turBul(v.baslik, v.sayilar);
  });
  return adaylar;
}
