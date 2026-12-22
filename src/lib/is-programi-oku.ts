/**
 * İş programı dosyası okuma: MS Project (.xml, MSPDI), Primavera P6 (.xml PMXML ve .xer), Excel (.xlsx) ve CSV.
 * Dosya tarayıcıda okunur, sunucuya gitmez. Çıkan faaliyetler fiyat kartıyla eşleştirilir ve tutarı
 * saf JavaScript ile hesaplanır (miktar × birim fiyat × (1 + fire)). Yapay zeka burada kullanılmaz.
 */
import { unzipSync, strFromU8 } from "fflate";
import type { BirimFiyat } from "./hesap";
import type { AylikProgram, Faaliyet, ProgramTuru } from "./is-programi";
import { ayAnahtari, gunFarki, sonrakiAy } from "./is-programi";
import { faaliyetHesabi } from "./faaliyet-hesabi";

export type OkunanFaaliyet = {
  id: string;
  ad: string;
  baslangic: string;
  bitis: string;
  /** 0-100, dosyada varsa */
  ilerleme?: number;
  miktar?: number;
  birim?: string;
  /** Dosyadaki maliyet (TL), varsa */
  dosyaMaliyeti?: number;
  /** Dosyadaki kaynak (işçi) atamalarından toplam işçi-gün, varsa */
  isciGun?: number;
  /** Eşleşen fiyat kartı kalemi */
  kalemId?: string;
  /** Kullanıcı bu satırı hesaba katmak istemiyor (ör. özet satırı, kilometre taşı) */
  haric?: boolean;
};

export type OkumaSonucu = { tur: ProgramTuru; faaliyetler: OkunanFaaliyet[]; uyarilar: string[] };

const tarihAl = (v?: string | null) => {
  if (!v) return undefined;
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/); // 05.01.2027 veya 5/1/2027 (gün.ay.yıl)
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return undefined;
};
const sayiAl = (v?: string | null) => {
  if (v === undefined || v === null || v === "") return undefined;
  const t = v.trim().replace(/\s|₺|TL/gi, "");
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) ? n : undefined;
};

/** Makine, araç gibi kaynaklar işçi sayılmaz (yevmiye ile çarpılmaz) */
const MAKINE = /vinç|vinc|ekskavat|kepçe|kepce|kamyon|pompa|greyder|silindir|loder|makine|iş makinesi|excavator|crane|truck|loader|dozer/i;
/** "PT16H0M0S" → saat */
const sureSaat = (v?: string | null) => {
  const m = v?.trim().match(/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+)M)?/);
  return m ? Number(m[1] ?? 0) + Number(m[2] ?? 0) / 60 : 0;
};
const GUNLUK_SAAT = 8;

/** "2. kat duvar örümü (450 m²)" → 450 m² */
export function addanMiktar(ad: string): { miktar?: number; birim?: string } {
  const m = ad.match(/(\d+(?:[.,]\d+)?)\s*(m³|m3|m²|m2|ton|adet|mt|m)(?![a-zçğıöşü])/i);
  if (!m) return {};
  const birim = m[2].toLowerCase().replace("m3", "m³").replace("m2", "m²").replace("mt", "m");
  return { miktar: Number(m[1].replace(",", ".")), birim };
}

// ---------------- MS Project (MSPDI XML) ----------------
function msProjectOku(doc: Document): OkunanFaaliyet[] {
  const sonuc: OkunanFaaliyet[] = [];
  // Kaynaklar (UID → işçi mi?) ve atamalar (görev → işçi-gün). Tür 1 = iş gücü; 0 = malzeme, 2 = maliyet kaynağı.
  const iscimi = new Map<string, boolean>();
  doc.querySelectorAll("Resources > Resource").forEach((r) => {
    const uid = r.querySelector(":scope > UID")?.textContent?.trim();
    const ad = r.querySelector(":scope > Name")?.textContent?.trim();
    const tur = r.querySelector(":scope > Type")?.textContent?.trim();
    if (uid && ad) iscimi.set(uid, (tur === undefined || tur === "1") && !MAKINE.test(ad));
  });
  const isciGunleri = new Map<string, number>();
  doc.querySelectorAll("Assignments > Assignment").forEach((a) => {
    const gorev = a.querySelector(":scope > TaskUID")?.textContent?.trim();
    const kaynak = a.querySelector(":scope > ResourceUID")?.textContent?.trim();
    if (!gorev || !kaynak || !iscimi.get(kaynak)) return;
    const saat = sureSaat(a.querySelector(":scope > Work")?.textContent);
    if (saat > 0) isciGunleri.set(gorev, (isciGunleri.get(gorev) ?? 0) + saat / GUNLUK_SAAT);
  });
  doc.querySelectorAll("Tasks > Task").forEach((t, i) => {
    const al = (ad: string) => t.querySelector(`:scope > ${ad}`)?.textContent ?? undefined;
    const ad = al("Name")?.trim();
    const bas = tarihAl(al("Start"));
    const bit = tarihAl(al("Finish"));
    if (!ad || !bas || !bit) return;
    if (al("Summary") === "1" || al("IsNull") === "1") return;
    const maliyet = sayiAl(al("Cost"));
    sonuc.push({
      id: "ms" + (al("UID") ?? i),
      ad,
      baslangic: bas,
      bitis: bit < bas ? bas : bit,
      ilerleme: sayiAl(al("PercentComplete")),
      // MSPDI maliyeti kuruş×100 değil, para birimi cinsindendir
      dosyaMaliyeti: maliyet && maliyet > 0 ? maliyet : undefined,
      isciGun: isciGunleri.get(al("UID") ?? "") || undefined,
      haric: al("Milestone") === "1",
      ...addanMiktar(ad),
    });
  });
  return sonuc;
}

// ---------------- Primavera P6 (PMXML) ----------------
function p6XmlOku(doc: Document): OkunanFaaliyet[] {
  const sonuc: OkunanFaaliyet[] = [];
  const metin = (e: Element, ad: string) => e.querySelector(`:scope > ${ad}`)?.textContent?.trim();
  const iscimi = new Map<string, boolean>();
  doc.querySelectorAll("Resource").forEach((r) => {
    const id = metin(r, "ObjectId");
    if (id) iscimi.set(id, /labor/i.test(metin(r, "ResourceType") ?? "") && !/non/i.test(metin(r, "ResourceType") ?? "") && !MAKINE.test(metin(r, "Name") ?? ""));
  });
  const isciGunleri = new Map<string, number>();
  doc.querySelectorAll("ResourceAssignment").forEach((a) => {
    const faal = metin(a, "ActivityObjectId");
    const kaynak = metin(a, "ResourceObjectId");
    const saat = sayiAl(metin(a, "PlannedUnits")) ?? 0;
    if (faal && kaynak && iscimi.get(kaynak) && saat > 0) isciGunleri.set(faal, (isciGunleri.get(faal) ?? 0) + saat / GUNLUK_SAAT);
  });
  doc.querySelectorAll("Activity").forEach((a, i) => {
    const al = (...adlar: string[]) => {
      for (const ad of adlar) {
        const v = a.querySelector(`:scope > ${ad}`)?.textContent;
        if (v) return v;
      }
      return undefined;
    };
    const ad = al("Name")?.trim();
    const bas = tarihAl(al("PlannedStartDate", "StartDate", "RemainingEarlyStartDate"));
    const bit = tarihAl(al("PlannedFinishDate", "FinishDate", "RemainingEarlyFinishDate"));
    if (!ad || !bas || !bit) return;
    const tip = al("Type") ?? "";
    const maliyet = sayiAl(al("AtCompletionTotalCost", "PlannedTotalCost"));
    sonuc.push({
      id: "p6" + (al("ObjectId", "Id") ?? i),
      ad,
      baslangic: bas,
      bitis: bit < bas ? bas : bit,
      ilerleme: sayiAl(al("PercentComplete", "PhysicalPercentComplete")),
      dosyaMaliyeti: maliyet && maliyet > 0 ? maliyet : undefined,
      isciGun: isciGunleri.get(al("ObjectId") ?? "") || undefined,
      haric: /Milestone|WBS Summary|Level of Effort/i.test(tip),
      ...addanMiktar(ad),
    });
  });
  return sonuc;
}

// ---------------- Primavera P6 (XER, sekmeyle ayrılmış) ----------------
function xerTablolari(metin: string) {
  const tablolar: Record<string, Record<string, string>[]> = {};
  let ad = "";
  let alanlar: string[] = [];
  for (const satir of metin.split(/\r?\n/)) {
    const p = satir.split("\t");
    if (p[0] === "%T") { ad = p[1]; tablolar[ad] = []; }
    else if (p[0] === "%F") alanlar = p.slice(1);
    else if (p[0] === "%R" && ad) tablolar[ad].push(Object.fromEntries(alanlar.map((f, i) => [f, p[i + 1] ?? ""])));
  }
  return tablolar;
}
function xerOku(metin: string): OkunanFaaliyet[] {
  const t = xerTablolari(metin);
  const maliyet: Record<string, number> = {};
  const iscilik = new Set((t.RSRC ?? []).filter((r) => /labor/i.test(r.rsrc_type) && !MAKINE.test(r.rsrc_name ?? "")).map((r) => r.rsrc_id));
  const isciGunleri: Record<string, number> = {};
  for (const r of t.TASKRSRC ?? []) {
    if (iscilik.has(r.rsrc_id)) isciGunleri[r.task_id] = (isciGunleri[r.task_id] ?? 0) + (sayiAl(r.target_qty) ?? 0) / GUNLUK_SAAT;
    else maliyet[r.task_id] = (maliyet[r.task_id] ?? 0) + (sayiAl(r.target_cost) ?? 0);
  }
  for (const r of t.PROJCOST ?? []) maliyet[r.task_id] = (maliyet[r.task_id] ?? 0) + (sayiAl(r.target_cost) ?? 0);
  return (t.TASK ?? []).flatMap((r) => {
    const bas = tarihAl(r.target_start_date || r.early_start_date || r.act_start_date);
    const bit = tarihAl(r.target_end_date || r.early_end_date || r.act_end_date);
    if (!r.task_name || !bas || !bit) return [];
    return [{
      id: "xer" + r.task_id,
      ad: r.task_name.trim(),
      baslangic: bas,
      bitis: bit < bas ? bas : bit,
      ilerleme: sayiAl(r.phys_complete_pct),
      dosyaMaliyeti: maliyet[r.task_id] || undefined,
      isciGun: isciGunleri[r.task_id] || undefined,
      haric: /TT_Mile|TT_FinMile|TT_WBS|TT_LOE/.test(r.task_type ?? ""),
      ...addanMiktar(r.task_name),
    }];
  });
}

// ---------------- Excel / CSV (ŞantiyeRadar şablonu ya da benzeri) ----------------
const BASLIK_ESLERI: Record<string, RegExp> = {
  ad: /^(iş|is|faaliyet|görev|gorev|ad|aktivite|imalat|activity|task)/i,
  baslangic: /^(başla|basla|start)/i,
  bitis: /^(bitiş|bitis|bitis|finish|end|son)/i,
  miktar: /^(miktar|metraj|qty|quantity)/i,
  birim: /^(birim$|unit)/i,
  maliyet: /^(maliyet|tutar|bütçe|butce|cost)/i,
  ilerleme: /^(ilerleme|%|tamamlanma|complete)/i,
};
function tablodanOku(satirlar: string[][]): OkunanFaaliyet[] {
  const bi = satirlar.findIndex((s) => s.some((h) => BASLIK_ESLERI.ad.test(h.trim())) && s.some((h) => BASLIK_ESLERI.baslangic.test(h.trim())));
  if (bi < 0) return [];
  const basliklar = satirlar[bi].map((h) => h.trim());
  const sutun = (k: string) => basliklar.findIndex((h) => BASLIK_ESLERI[k].test(h));
  const c = Object.fromEntries(Object.keys(BASLIK_ESLERI).map((k) => [k, sutun(k)])) as Record<string, number>;
  return satirlar.slice(bi + 1).flatMap((s, i) => {
    const ad = s[c.ad]?.trim();
    const bas = tarihAl(s[c.baslangic]);
    const bit = tarihAl(s[c.bitis]) ?? bas;
    if (!ad || !bas || !bit) return [];
    const ad_m = addanMiktar(ad);
    return [{
      id: "x" + i,
      ad,
      baslangic: bas,
      bitis: bit < bas ? bas : bit,
      miktar: c.miktar >= 0 ? sayiAl(s[c.miktar]) ?? ad_m.miktar : ad_m.miktar,
      birim: (c.birim >= 0 ? s[c.birim]?.trim() : undefined) || ad_m.birim,
      dosyaMaliyeti: c.maliyet >= 0 ? sayiAl(s[c.maliyet]) : undefined,
      ilerleme: c.ilerleme >= 0 ? sayiAl(s[c.ilerleme]) : undefined,
    }];
  });
}
export function csvSatirlari(metin: string) {
  const ayrac = (metin.split("\n")[0].match(/;/g)?.length ?? 0) >= (metin.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  return metin.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean).map((s) => s.split(ayrac).map((h) => h.replace(/^"|"$/g, "")));
}

/** Basit .xlsx okuyucu: ilk sayfanın hücre metinlerini satır satır döndürür (Excel tarih sayıları ISO'ya çevrilir). */
export function xlsxSatirlari(veri: Uint8Array): string[][] {
  const z = unzipSync(veri);
  const paylasilan: string[] = [];
  const ss = z["xl/sharedStrings.xml"];
  const xml = (u?: Uint8Array) => (u ? new DOMParser().parseFromString(strFromU8(u), "application/xml") : null);
  xml(ss)?.querySelectorAll("si").forEach((si) => paylasilan.push(Array.from(si.querySelectorAll("t")).map((t) => t.textContent ?? "").join("")));
  const sayfaAdi = Object.keys(z).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  const doc = xml(z[sayfaAdi]);
  if (!doc) return [];
  const sutunNo = (ref: string) => ref.replace(/\d+/g, "").split("").reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const satirlar: string[][] = [];
  doc.querySelectorAll("sheetData > row").forEach((r) => {
    const s: string[] = [];
    r.querySelectorAll("c").forEach((c) => {
      const tip = c.getAttribute("t");
      const v = c.querySelector("v")?.textContent ?? c.querySelector("is t")?.textContent ?? "";
      let deger = tip === "s" ? paylasilan[Number(v)] ?? "" : v;
      // Tarih biçimli sayı olabilir: 40000-60000 arası tam sayılar Excel seri tarihi sayılır
      if (tip !== "s" && /^\d{5}(\.\d+)?$/.test(v) && Number(v) > 40000 && Number(v) < 60000) {
        const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 86_400_000);
        deger = d.toISOString().slice(0, 10);
      }
      s[sutunNo(c.getAttribute("r") ?? "A")] = deger;
    });
    satirlar.push(Array.from(s, (x) => x ?? ""));
  });
  return satirlar;
}

/** Dosyayı türüne göre okur. Tür içerikten anlaşılır; uzantı yalnızca ipucudur. */
export async function programDosyasiOku(dosya: File): Promise<OkumaSonucu> {
  const ad = dosya.name.toLowerCase();
  const uyarilar: string[] = [];
  let tur: ProgramTuru = "excel";
  let faaliyetler: OkunanFaaliyet[] = [];
  if (ad.endsWith(".xlsx")) {
    faaliyetler = tablodanOku(xlsxSatirlari(new Uint8Array(await dosya.arrayBuffer())));
  } else {
    const metin = await dosya.text();
    if (ad.endsWith(".xer") || metin.startsWith("ERMHDR")) {
      tur = "primavera";
      faaliyetler = xerOku(metin);
    } else if (metin.trimStart().startsWith("<")) {
      const doc = new DOMParser().parseFromString(metin, "application/xml");
      if (doc.querySelector("parsererror")) throw new Error("XML dosyası okunamadı; dosya bozuk olabilir.");
      if (doc.querySelector("APIBusinessObjects, Activity")) { tur = "primavera"; faaliyetler = p6XmlOku(doc); }
      else { tur = "msproject"; faaliyetler = msProjectOku(doc); }
    } else {
      faaliyetler = tablodanOku(csvSatirlari(metin));
    }
  }
  if (!faaliyetler.length) throw new Error("Dosyada tarihli iş bulunamadı. Sütun başlıkları: İş adı, Başlangıç, Bitiş (isteğe bağlı Miktar, Birim, Maliyet).");
  if (faaliyetler.length > 1500) { uyarilar.push(`${faaliyetler.length} iş bulundu; ilk 1500 tanesi alındı.`); faaliyetler = faaliyetler.slice(0, 1500); }
  const maliyetli = faaliyetler.filter((f) => f.dosyaMaliyeti).length;
  const iscili = faaliyetler.filter((f) => f.isciGun).length;
  if (!maliyetli) uyarilar.push("Dosyada maliyet yok: tutarlar fiyat kartındaki birim fiyatla hesaplanacak. Miktarı olmayan işlere miktar girin.");
  if (iscili) uyarilar.push(`${iscili} işte işçi ataması bulundu: işçilik, işçi-gün × fiyat kartındaki yevmiye ile hesaplanacak.`);
  return { tur, faaliyetler, uyarilar };
}

// ---------------- Fiyat kartı eşleştirmesi (kural tabanlı, kullanıcı değiştirebilir) ----------------
const KURALLAR: [RegExp, string | ((ad: string) => string)][] = [
  [/grobeton|c16/i, "beton-c16"],
  [/püskürtme|puskurtme|shotcrete/i, "puskurtme"],
  [/beton|döküm|dokum/i, (ad) => (/c25/i.test(ad) ? "beton-c25" : "beton-c30")],
  [/demir bağla|demir bagla|donatı bağ/i, "demir-isc"],
  [/demir|donatı|donati|nervürlü/i, "demir"],
  [/kal[ıi][pb]/i, "kalip-isc"],
  [/gazbeton|ytong/i, "gazbeton"],
  [/duvar|tuğla|tugla/i, "duvar-isc"],
  [/dış sıva|dis siva|dış cephe sıva/i, "dis-siva"],
  [/sıva|siva/i, "siva-isc"],
  [/dış cephe boya|dis cephe boya/i, "dis-boya"],
  [/boya/i, "boya-isc"],
  [/mantolama|ısı yalıtım|isi yalitim/i, "mantolama"],
  [/su yalıtım|su yalitim|membran/i, "su-yalitim"],
  [/şap|sap\b/i, "sap"],
  [/seramik|fayans/i, "seramik"],
  [/parke/i, "parke"],
  [/asma tavan|alçıpan|alcipan/i, "asma-tavan"],
  [/mermer|denizlik/i, "mermer"],
  [/çelik kapı|celik kapi/i, "celik-kapi"],
  [/kapı|kapi/i, "ic-kapi"],
  [/pencere|doğrama|dograma/i, "pencere"],
  [/korkuluk/i, "korkuluk"],
  [/vitrifiye|klozet|lavabo/i, "vitrifiye"],
  [/çatı|cati|kiremit/i, "cati"],
  [/ankraj/i, "ankraj"],
  [/kazık|kazik|keson/i, "kuyu-temel"],
  [/dolgu/i, "dolgu"],
  [/kazı|kazi|hafriyat/i, "kazi"],
];

export function kalemOner(ad: string, fiyatlar: BirimFiyat[]): string | undefined {
  for (const [re, hedef] of KURALLAR) {
    if (!re.test(ad)) continue;
    const id = typeof hedef === "function" ? hedef(ad) : hedef;
    if (fiyatlar.some((f) => f.id === id)) return id;
  }
  // Fiyat kartındaki adın ilk kelimesi geçiyorsa
  const k = ad.toLocaleLowerCase("tr");
  return fiyatlar.find((f) => k.includes(f.ad.split(/[\s(]/)[0].toLocaleLowerCase("tr")))?.id;
}

/** Faaliyetin tutarı (TL): dosyada maliyet varsa o, yoksa miktar × birim fiyat × (1 + fire) + işçi-gün × yevmiye */
export function faaliyetTutari(f: Pick<OkunanFaaliyet, "baslangic" | "bitis" | "dosyaMaliyeti" | "kalemId" | "miktar" | "isciGun">, fiyatlar: BirimFiyat[]) {
  return faaliyetHesabi(f, fiyatlar).toplamKurus / 100;
}

/**
 * Okunan işleri aylara böler: ay sınırını aşan iş, o aya düşen gün oranında miktar ve tutarla her aya yazılır.
 * Böylece "gelecek ay ne yapılacak, maliyeti ne" doğrudan çıkar.
 */
export function aylaraBol(okunan: OkunanFaaliyet[], fiyatlar: BirimFiyat[], santiyeId: string, dosyaAdi: string, tur: ProgramTuru, yuklenme: string): AylikProgram[] {
  const aylar = new Map<string, Faaliyet[]>();
  for (const f of okunan) {
    if (f.haric) continue;
    const toplamGun = gunFarki(f.baslangic, f.bitis) + 1;
    const tutar = faaliyetTutari(f, fiyatlar);
    let ay = ayAnahtari(f.baslangic);
    const sonAy = ayAnahtari(f.bitis);
    while (ay <= sonAy) {
      const ayBas = `${ay}-01`;
      const ayBit = `${sonrakiAy(ay)}-01`;
      const bas = f.baslangic > ayBas ? f.baslangic : ayBas;
      const bitSiniri = f.bitis < ayBit ? f.bitis : gunEkleIso(ayBit, -1);
      const gun = gunFarki(bas, bitSiniri) + 1;
      const oran = gun / toplamGun;
      const parcali = oran < 1;
      const l = aylar.get(ay) ?? [];
      l.push({
        id: `${f.id}-${ay}`,
        ad: parcali ? `${f.ad} (%${Math.round(oran * 100)})` : f.ad,
        baslangic: bas,
        bitis: bitSiniri,
        miktar: f.miktar ? Math.round(f.miktar * oran * 100) / 100 : undefined,
        birim: f.birim,
        maliyet: tutar ? Math.round(tutar * oran) : undefined,
        maliyetKaynak: f.dosyaMaliyeti ? "dosya" : "fiyat-karti",
        isciGun: f.isciGun ? Math.round(f.isciGun * oran * 100) / 100 : undefined,
        kalemId: f.kalemId,
      });
      aylar.set(ay, l);
      ay = sonrakiAy(ay);
    }
  }
  return [...aylar.entries()].map(([ay, faaliyetler]) => ({ id: `ip-${santiyeId}-${ay}-${Date.now()}`, santiyeId, ay, dosyaAdi, tur, yuklenme, faaliyetler }));
}

function gunEkleIso(iso: string, gun: number) {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, g + gun)).toISOString().slice(0, 10);
}
