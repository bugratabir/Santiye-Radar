/**
 * Nakit akışı motoru: "gelecek ay kasadan ne çıkacak, ne girecek?"
 *
 * Kaynaklar (her biri kendi modülünden otomatik gelir):
 * - Gelecek Ay Planı ve iş programı → TAHMİNİ çıkış. İşin yapıldığı gün değil, ödeme vadesinin dolduğu gün yazılır
 *   (beton peşin, demir 30 gün çek, işçilik haftalık… kurallar elle değiştirilebilir).
 * - Onaylı satın alma siparişleri, ödeme onayındaki taşeron hakedişleri, verilen çekler → KESİN çıkış.
 * - İşverene gönderilen hakedişler, portföydeki çekler, daire satış taksitleri, onaylı değişiklik talepleri → giriş.
 * - Elle eklenen kalemler.
 *
 * Her kalemin tarihi, tutarı ve durumu elle düzeltilebilir; ödenince "gerçekleşen" tutar girilir.
 * Böylece tahmin edilen ile gerçekleşen ayrı tutulur ve karşılaştırılır.
 * Hesaplar kuruş cinsinden tam sayıyla, saf JavaScript ile yapılır.
 */
import { depoOlustur, useDepo } from "./depo";
import { satirHesapla, type BirimFiyat } from "./hesap";
import { DEMO_BUGUN, bugunISO, gunEkle, gunFarki } from "./ornek-veri";
import { planDeposu } from "./plan";
import { acikHakedisler, ekIsDeposu, hakedisDeposu, sonrakiDonem, sozlesmeDeposu } from "./hakedis";
import { ODEME_SEKLI_ADI, odemeBilgisi, satinAlmaDeposu } from "./satin-alma";
import { cekDeposu, DURUM_ADI } from "./cek";
import { satisDeposu, talepDeposu, daireAdi, ODEME_ARACI_ADI } from "./satis";
import { ayAnahtari, sonrakiAy, type AylikProgram } from "./is-programi";
import { programSatirlari } from "./tahmin-motoru";
import { useBugun, useDurum } from "./uygulama";

export type NakitYon = "giris" | "cikis";
export type NakitGrup = "iscilik" | "beton" | "demir" | "malzeme" | "taseron" | "makine" | "genel" | "isveren" | "satis" | "diger";
export type NakitDurum = "tahmin" | "kesin" | "gerceklesti";
export type NakitKaynak = "plan" | "is-programi" | "siparis" | "hakedis" | "cek" | "satis" | "degisiklik" | "elle";

export const GRUP_ADI: Record<NakitGrup, string> = {
  iscilik: "İşçilik ve yevmiye",
  beton: "Hazır beton",
  demir: "Demir",
  malzeme: "Diğer malzeme",
  taseron: "Taşeron",
  makine: "Makine ve kira",
  genel: "Genel gider",
  isveren: "İşveren hakedişi",
  satis: "Daire satışı",
  diger: "Diğer",
};
export const KAYNAK_ADI: Record<NakitKaynak, string> = {
  plan: "Gelecek ay planı",
  "is-programi": "İş programı",
  siparis: "Satın alma",
  hakedis: "Hakediş",
  cek: "Çek / senet",
  satis: "Daire satışı",
  degisiklik: "Değişiklik talebi",
  elle: "Elle eklendi",
};
export const DURUM_ADI_NAKIT: Record<NakitDurum, string> = { tahmin: "Tahmin", kesin: "Kesinleşti", gerceklesti: "Gerçekleşti" };

export type NakitKalemi = {
  id: string;
  santiyeId?: string;
  ad: string;
  yon: NakitYon;
  grup: NakitGrup;
  kaynak: NakitKaynak;
  durum: NakitDurum;
  /** İşin yapıldığı / borcun doğduğu gün (vade buna eklenir) */
  isTarihi?: string;
  vadeGun?: number;
  /** Paranın kasadan çıkacağı / gireceği gün */
  tarih: string;
  tutarKurus: number;
  /** Motorun ilk hesapladığı tutar (elle değiştirilse de saklanır: tahmin ↔ gerçekleşen kıyası için) */
  ilkTutarKurus: number;
  gerceklesenKurus?: number;
  gerceklesenTarih?: string;
  arac?: string;
  /** Kullanıcı tarih, tutar ya da durumu elle değiştirdi */
  elle?: boolean;
  not?: string;
};

export type VadeKurali = { grup: NakitGrup; gun: number; arac: string; aciklama: string };
export const VARSAYILAN_KURALLAR: VadeKurali[] = [
  { grup: "iscilik", gun: 7, arac: "Havale / elden", aciklama: "Yevmiyeler haftalık ödenir" },
  { grup: "beton", gun: 0, arac: "Havale", aciklama: "Hazır beton çoğunlukla peşin" },
  { grup: "demir", gun: 30, arac: "Çek", aciklama: "Demir bayisine 30 gün vadeli çek" },
  { grup: "malzeme", gun: 45, arac: "Çek", aciklama: "Diğer malzemeler 45 gün vadeli" },
  { grup: "taseron", gun: 30, arac: "Havale", aciklama: "Taşeron hakedişi onaydan 30 gün sonra" },
  { grup: "makine", gun: 30, arac: "Havale", aciklama: "Makine kirası ay sonunda" },
  { grup: "genel", gun: 0, arac: "Havale", aciklama: "Kira, SGK, vergi: ödeme günü" },
  { grup: "isveren", gun: 45, arac: "Havale / çek", aciklama: "İşveren hakedişi gönderimden sonra tahsil" },
  { grup: "diger", gun: 30, arac: "Havale", aciklama: "Eşleşmeyen işler" },
];

export type Duzeltme = Partial<Pick<NakitKalemi, "tarih" | "tutarKurus" | "gerceklesenKurus" | "gerceklesenTarih" | "durum" | "not">> & { gizli?: boolean };
type NakitVerisi = {
  duzeltmeler: Record<string, Duzeltme>;
  elle: NakitKalemi[];
  kurallar: VadeKurali[];
  /** Bugünkü kasa + banka toplamı (TL kuruş) */
  acilisBakiyeKurus: number;
};

export const nakitDeposu = depoOlustur<NakitVerisi>({
  duzeltmeler: {},
  elle: [
    { id: "e1", ad: "SGK primleri (tüm şantiyeler)", yon: "cikis", grup: "genel", kaynak: "elle", durum: "kesin", tarih: "2027-01-26", tutarKurus: 61_000_000, ilkTutarKurus: 61_000_000 },
    { id: "e2", ad: "Merkez ofis kirası", yon: "cikis", grup: "genel", kaynak: "elle", durum: "kesin", tarih: "2027-01-05", tutarKurus: 8_500_000, ilkTutarKurus: 8_500_000 },
  ],
  kurallar: VARSAYILAN_KURALLAR,
  acilisBakiyeKurus: 1_250_000_000,
}, (ilk) => {
  const k = gunFarki(DEMO_BUGUN, bugunISO());
  return k ? { ...ilk, elle: ilk.elle.map((x) => ({ ...x, tarih: gunEkle(x.tarih, k) })) } : ilk;
}, "sr-nakit");

export const duzelt = (id: string, d: Duzeltme) =>
  nakitDeposu.ayarla((v) => ({ ...v, duzeltmeler: { ...v.duzeltmeler, [id]: { ...v.duzeltmeler[id], ...d } } }));
export const duzeltmeyiGeriAl = (id: string) =>
  nakitDeposu.ayarla((v) => { const d = { ...v.duzeltmeler }; delete d[id]; return { ...v, duzeltmeler: d }; });
export const elleKalemEkle = (k: NakitKalemi) => nakitDeposu.ayarla((v) => ({ ...v, elle: [k, ...v.elle] }));
export const elleKalemSil = (id: string) => nakitDeposu.ayarla((v) => ({ ...v, elle: v.elle.filter((k) => k.id !== id) }));
export const kuralDegistir = (grup: NakitGrup, d: Partial<VadeKurali>) =>
  nakitDeposu.ayarla((v) => ({ ...v, kurallar: v.kurallar.map((k) => (k.grup === grup ? { ...k, ...d } : k)) }));
export const acilisBakiyesiAyarla = (kurus: number) => nakitDeposu.ayarla((v) => ({ ...v, acilisBakiyeKurus: kurus }));

/** Fiyat kartı kalemi → ödeme grubu */
export function kalemGrubu(kalemId: string | undefined, fiyatlar: BirimFiyat[]): NakitGrup {
  if (!kalemId) return "diger";
  if (kalemId.startsWith("beton")) return "beton";
  if (kalemId === "demir") return "demir";
  const k = fiyatlar.find((f) => f.id === kalemId);
  if (!k) return "diger";
  return k.kategori === "iscilik" ? "iscilik" : "malzeme";
}

const kuralBul = (kurallar: VadeKurali[], g: NakitGrup) => kurallar.find((k) => k.grup === g) ?? VARSAYILAN_KURALLAR.find((k) => k.grup === g)!;

/** Programdaki işin ayın içindeki orta günü */
const ortaGun = (bas: string, bit: string) => gunEkle(bas, Math.floor(gunFarki(bas, bit) / 2));

/** Saf hesap: tüm modüllerden nakit kalemlerini üretir (React'siz, test edilebilir) */
export function nakitKalemleriUret(girdi: {
  bugun: string;
  fiyatlar: BirimFiyat[];
  programlar: AylikProgram[];
  santiyeIdleri: string[];
  veri: NakitVerisi;
  sozlesmeler: ReturnType<typeof sozlesmeDeposu.al>;
  hakedisler: ReturnType<typeof hakedisDeposu.al>;
  ekIsler: ReturnType<typeof ekIsDeposu.al>;
  satinAlmalar: ReturnType<typeof satinAlmaDeposu.al>;
  cekler: ReturnType<typeof cekDeposu.al>;
  satislar: ReturnType<typeof satisDeposu.al>;
  talepler: ReturnType<typeof talepDeposu.al>;
}): NakitKalemi[] {
  const { bugun, fiyatlar, programlar, veri } = girdi;
  const buAy = ayAnahtari(bugun);
  const l: NakitKalemi[] = [];
  const vadeli = (k: Omit<NakitKalemi, "tarih" | "vadeGun" | "ilkTutarKurus">): NakitKalemi => {
    const kural = kuralBul(veri.kurallar, k.grup);
    const tarih = gunEkle(k.isTarihi ?? bugun, kural.gun);
    return { ...k, vadeGun: kural.gun, tarih, arac: k.arac ?? kural.arac, ilkTutarKurus: k.tutarKurus };
  };

  // 1) Gelecek Ay Planı (tahmin)
  const planliAylar = new Set<string>();
  const planlar = planDeposu.al();
  for (const [anahtar, satirlar] of Object.entries(planlar)) {
    const [santiyeId, planAyi] = anahtar.split("|");
    if (!satirlar?.length || !girdi.santiyeIdleri.includes(santiyeId) || planAyi < buAy) continue;
    planliAylar.add(`${santiyeId}|${planAyi}`);
    for (const s of satirlar) {
      const r = satirHesapla(s, fiyatlar);
      if (!r.toplamKurus) continue;
      const kalemId = s.tip === "metraj" ? s.kalemId : s.yevmiyeKalemId;
      const grup = s.tip === "iscilik" ? "iscilik" : kalemGrubu(kalemId, fiyatlar);
      l.push(vadeli({ santiyeId, ad: `${r.aciklama} (${r.miktarMetni})`, yon: "cikis", grup, kaynak: "plan", durum: "tahmin", id: `plan-${santiyeId}-${planAyi}-${s.id}`, isTarihi: `${planAyi}-15`, tutarKurus: r.toplamKurus }));
    }
  }

  // 2) İş programı (plan girilmemiş aylar için; geçmiş aylar harcanmış sayılır).
  // Tutarlar tahmin motoruyla, güncel fiyat kartından hesaplanır: miktar × birim fiyat, işçi-gün × yevmiye.
  for (const p of programlar) {
    if (p.ay < buAy || planliAylar.has(`${p.santiyeId}|${p.ay}`) || !girdi.santiyeIdleri.includes(p.santiyeId)) continue;
    for (const s of programSatirlari(p, fiyatlar).satirlar) {
      if (!s.baslangic || !s.bitis || s.bitis < bugun) continue;
      l.push(vadeli({
        id: s.id, santiyeId: p.santiyeId, ad: s.tur === "iscilik" ? `${s.ad} · işçilik` : s.ad,
        yon: "cikis", grup: s.tur === "iscilik" ? "iscilik" : kalemGrubu(s.kalemId, fiyatlar), kaynak: "is-programi", durum: "tahmin",
        isTarihi: ortaGun(s.baslangic > bugun ? s.baslangic : bugun, s.bitis), tutarKurus: s.tutarKurus,
      }));
    }
  }

  // 3) Satın alma: onaylı siparişler (kesin)
  for (const sa of girdi.satinAlmalar) {
    const o = odemeBilgisi(sa);
    if (!o) continue;
    l.push({
      id: `sip-${sa.id}`, santiyeId: sa.santiyeId, ad: `${o.tedarikci}: ${sa.malzeme} (${sa.no})`, yon: "cikis", grup: kalemGrubu(sa.fiyatKartiId, fiyatlar), kaynak: "siparis",
      durum: o.tarih < bugun ? "gerceklesti" : "kesin", tarih: o.tarih, tutarKurus: o.tutarKurus, ilkTutarKurus: o.tutarKurus, arac: ODEME_SEKLI_ADI[o.odemeSekli],
      gerceklesenKurus: o.tarih < bugun ? o.tutarKurus : undefined, gerceklesenTarih: o.tarih < bugun ? o.tarih : undefined,
    });
  }

  // 4) Hakedişler: taşeron (çıkış), işveren (giriş)
  for (const x of acikHakedisler(girdi.sozlesmeler, girdi.hakedisler, girdi.ekIsler)) {
    if (x.h.durum !== "onay") continue;
    const taseron = x.s.taraf === "taseron";
    const donemSonu = gunEkle(`${sonrakiDonem(x.h.donem)}-01`, -1);
    l.push(vadeli({
      id: `hak-${x.h.id}`, santiyeId: x.s.santiyeId, ad: `${x.s.firma} hakediş #${x.h.no}`, yon: taseron ? "cikis" : "giris", grup: taseron ? "taseron" : "isveren",
      kaynak: "hakedis", durum: "kesin", isTarihi: taseron ? bugun : donemSonu, tutarKurus: x.sonuc.net,
    }));
  }

  // 5) Çek ve senetler
  for (const c of girdi.cekler) {
    const verilen = c.yon === "verilen";
    const ad = `${c.tur === "cek" ? "Çek" : "Senet"} ${c.no} · ${c.karsiTaraf}`;
    const temel = { id: `cek-${c.id}`, santiyeId: c.santiyeId, ad, yon: verilen ? ("cikis" as const) : ("giris" as const), grup: "diger" as NakitGrup, kaynak: "cek" as const, tarih: c.vade, tutarKurus: c.tutarKurus, ilkTutarKurus: c.tutarKurus, arac: c.tur === "cek" ? "Çek" : "Senet", not: DURUM_ADI[c.durum] };
    if (c.durum === "bekliyor" || c.durum === "portfoyde" || c.durum === "tahsilde") l.push({ ...temel, durum: "kesin" });
    else if (c.durum === "odendi" || c.durum === "tahsil") l.push({ ...temel, durum: "gerceklesti", gerceklesenKurus: c.tutarKurus, gerceklesenTarih: c.vade });
  }

  // 6) Daire satış taksitleri
  for (const s of girdi.satislar) {
    if (s.durum === "iptal") continue;
    for (const t of s.taksitler) {
      l.push({
        id: `sat-${s.id}-${t.id}`, santiyeId: s.santiyeId, ad: `${s.alici} · ${daireAdi(s.santiyeId, s.daireNo).split(" · ")[0]}${t.not ? ` · ${t.not}` : ""}`,
        yon: "giris", grup: "satis", kaynak: "satis", durum: t.odendi ? "gerceklesti" : s.durum === "opsiyon" ? "tahmin" : "kesin",
        tarih: t.tarih, tutarKurus: t.tutarKurus, ilkTutarKurus: t.tutarKurus, arac: ODEME_ARACI_ADI[t.arac],
        gerceklesenKurus: t.odendi ? t.odenenKurus ?? t.tutarKurus : undefined, gerceklesenTarih: t.odendi,
      });
    }
  }

  // 7) Onaylı değişiklik talepleri: alıcıdan tahsil edilecek fark
  for (const d of girdi.talepler) {
    if (d.durum !== "onaylandi" || !d.bedelKurus) continue;
    const s = girdi.satislar.find((x) => x.id === d.satisId);
    l.push({ id: `dt-${d.id}`, santiyeId: s?.santiyeId, ad: `Değişiklik: ${d.aciklama}`, yon: "giris", grup: "satis", kaynak: "degisiklik", durum: "kesin", tarih: gunEkle(d.tarih, 30), tutarKurus: d.bedelKurus, ilkTutarKurus: d.bedelKurus });
  }

  // 8) Elle eklenenler
  l.push(...veri.elle.filter((k) => !k.santiyeId || girdi.santiyeIdleri.includes(k.santiyeId)));

  // Kullanıcı düzeltmeleri
  return l
    .map((k) => {
      const d = veri.duzeltmeler[k.id];
      if (!d) return k;
      if (d.gizli) return null;
      return { ...k, ...d, elle: true };
    })
    .filter((k): k is NakitKalemi => k !== null)
    .sort((a, b) => a.tarih.localeCompare(b.tarih));
}

export function useNakitKalemleri() {
  const { fiyatlar, programlar, santiyeler } = useDurum();
  const bugun = useBugun();
  const veri = useDepo(nakitDeposu);
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  const satinAlmalar = useDepo(satinAlmaDeposu);
  const cekler = useDepo(cekDeposu);
  const satislar = useDepo(satisDeposu);
  const talepler = useDepo(talepDeposu);
  useDepo(planDeposu); // plan değişince yeniden hesaplansın
  const santiyeIdleri = santiyeler.map((s) => s.id);
  const kalemler = nakitKalemleriUret({ bugun, fiyatlar, programlar, santiyeIdleri, veri, sozlesmeler, hakedisler, ekIsler, satinAlmalar, cekler, satislar, talepler });
  return { kalemler, veri, bugun };
}

export type AyOzeti = {
  ay: string;
  giris: Record<NakitDurum, number>;
  cikis: Record<NakitDurum, number>;
  /** Bu ay net (giriş − çıkış), gerçekleşenler için gerçekleşen tutar kullanılır */
  net: number;
  /** Ay sonu tahmini bakiye */
  bakiye: number;
  gecikmis: number;
};

const bos = (): Record<NakitDurum, number> => ({ tahmin: 0, kesin: 0, gerceklesti: 0 });

/**
 * Ay ay özet. Bugünden önceki tarihi olup hâlâ ödenmemiş kalemler "gecikmiş" sayılır ve bu aya yazılır.
 * Açılış bakiyesi bugünkü kasa + banka: bu yüzden bugünden önce gerçekleşenler bakiyeye tekrar eklenmez.
 */
export function aylikOzet(kalemler: NakitKalemi[], bugun: string, acilisKurus: number, aySayisi = 6, santiyeId?: string): AyOzeti[] {
  const buAy = ayAnahtari(bugun);
  const aylar = Array.from({ length: aySayisi }, (_, i) => sonrakiAy(buAy, i));
  let bakiye = acilisKurus;
  return aylar.map((ay) => {
    const o: AyOzeti = { ay, giris: bos(), cikis: bos(), net: 0, bakiye: 0, gecikmis: 0 };
    for (const k of kalemler) {
      if (santiyeId && k.santiyeId !== santiyeId) continue;
      const gerceklesti = k.durum === "gerceklesti";
      const tarih = gerceklesti ? k.gerceklesenTarih ?? k.tarih : k.tarih;
      let kAy = ayAnahtari(tarih);
      if (!gerceklesti && tarih < bugun) { kAy = buAy; if (ay === buAy) o.gecikmis += k.tutarKurus; }
      if (kAy !== ay) continue;
      const tutar = gerceklesti ? k.gerceklesenKurus ?? k.tutarKurus : k.tutarKurus;
      (k.yon === "giris" ? o.giris : o.cikis)[k.durum] += tutar;
      // Bakiye: bugünden önce gerçekleşen zaten açılış bakiyesinin içinde
      if (!(gerceklesti && tarih < bugun)) bakiye += k.yon === "giris" ? tutar : -tutar;
    }
    const gir = o.giris.tahmin + o.giris.kesin + o.giris.gerceklesti;
    const cik = o.cikis.tahmin + o.cikis.kesin + o.cikis.gerceklesti;
    o.net = gir - cik;
    o.bakiye = bakiye;
    return o;
  });
}
