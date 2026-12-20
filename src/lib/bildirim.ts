"use client";
/**
 * Bildirimler: uygulamadaki gerçek kayıtlardan üretilir (sabit liste değil).
 *  - Patron / muhasebe: yeni saha raporu, bütçe %90'ı geçen şantiye, vadesi yaklaşan / geçen ödeme, gelecek ay planı eksik
 *  - Şef: bugünkü rapor girilmedi, puantajı girilmemiş günler, Şantiye-M'e geçirilmemiş raporlar, geciken görevler
 * Okundu bilgisi cihaza kaydedilir. Telefon bildirimi (push) sunucu bağlantısıyla (Aşama 2) gelecek;
 * şimdilik uygulama açıkken tarayıcı bildirimi gösterilebilir.
 */
import * as React from "react";
import { depoOlustur, useDepo } from "./depo";
import { useBugun, useDurum } from "./uygulama";
import { DEMO_SEF_ID, gunEkle, gunFarki, kullaniciBul, type Rol } from "./ornek-veri";
import { santiyeIlerlemesi, bedelTL } from "./is-programi";
import { eksikPuantajGunleri, puantajDeposu } from "./puantaj";
import { personelDeposu, puantajListesi } from "./personel";
import { planAl, planDeposu, TAHMIN_AY_ANAHTARLARI } from "./plan";
import { kasaDeposu, ORNEK_YAKLASAN } from "./kasa";
import { useKesinOdemeler } from "./odemeler";

export type BildirimTuru = "rapor" | "butce" | "hatirlatma" | "odeme";
export type UretilenBildirim = { id: string; tur: BildirimTuru; baslik: string; metin: string; zaman: string; hedef?: string; sira: string };

export const okunduDeposu = depoOlustur<string[]>([], undefined, "sr-bildirim-okundu");
export const bildirimAyarDeposu = depoOlustur<Record<string, boolean | string>>({ aksamSaat: "18:30" }, undefined, "sr-bildirim-ayar");

const goreli = (t: string, bugun: string) => (t === bugun ? "Bugün" : t === gunEkle(bugun, -1) ? "Dün" : `${gunFarki(t, bugun)} gün önce`);

export function useBildirimler(rol: Rol): UretilenBildirim[] {
  const { raporlar, santiyeler, programlar, gorevler } = useDurum();
  const bugun = useBugun();
  const yoklamalar = useDepo(puantajDeposu);
  const personel = useDepo(personelDeposu);
  const planlar = useDepo(planDeposu);
  const kasa = useDepo(kasaDeposu);
  const kesin = useKesinOdemeler();
  const ayar = useDepo(bildirimAyarDeposu);
  const acik = (k: string) => ayar[k] !== false;

  return React.useMemo(() => {
    const l: UretilenBildirim[] = [];
    const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
    const benim = (id: string) => rol !== "sef" || id === sefSantiye;
    const aktif = santiyeler.filter((s) => benim(s.id));

    if (rol !== "sef" && acik("rapor")) {
      for (const r of raporlar.filter((r) => r.tarih >= gunEkle(bugun, -1)).slice(0, 8)) {
        const s = santiyeler.find((x) => x.id === r.santiyeId);
        if (!s) continue;
        l.push({ id: `rapor-${r.id}`, tur: "rapor", baslik: "Yeni günlük rapor", metin: `${kullaniciBul(r.sefId)?.ad ?? "Şef"}, ${s.ad} için raporunu gönderdi (${r.isci} işçi${r.fotoSayisi ? `, ${r.fotoSayisi} fotoğraf` : ""}).`, zaman: `${goreli(r.tarih, bugun)} ${r.saat}`, hedef: "raporlar", sira: `${r.tarih}T${r.saat}` });
      }
    }
    if (rol !== "sef" && acik("butce")) {
      for (const s of aktif) {
        const bedel = bedelTL(s);
        const d = santiyeIlerlemesi(s, programlar, bugun);
        const oran = bedel > 0 ? d.harcanan / bedel : 0;
        if (oran >= 0.9) l.push({ id: `butce-${s.id}-${Math.floor(oran * 100)}`, tur: "butce", baslik: "Bütçe aşımı uyarısı", metin: `${s.ad}: bütçenin %${Math.round(oran * 100)} kadarı harcandı, iş ilerlemesi %${s.ilerleme}.`, zaman: "Bugün", hedef: "santiyeler", sira: `${bugun}T09:00` });
      }
    }
    if (rol !== "sef" && acik("odeme")) {
      const odenen = new Set(kasa.hareketler.map((h) => h.kaynakId));
      const yaklasan = [...ORNEK_YAKLASAN, ...kesin].filter((o) => !odenen.has(o.id) && o.tarih <= gunEkle(bugun, 3));
      for (const o of yaklasan) {
        const gecti = o.tarih < bugun;
        l.push({ id: `odeme-${o.id}-${gecti ? "g" : "y"}`, tur: "odeme", baslik: gecti ? "Vadesi geçen ödeme" : "Vadesi yaklaşan ödeme", metin: `${o.ad}: ${Math.round(o.tutarKurus / 100).toLocaleString("tr-TR")} ₺ (${o.tarih === bugun ? "bugün" : gecti ? `${gunFarki(o.tarih, bugun)} gün gecikti` : `${gunFarki(bugun, o.tarih)} gün kaldı`}).`, zaman: goreli(o.tarih < bugun ? o.tarih : bugun, bugun), hedef: "kasa", sira: `${bugun}T08:00` });
      }
    }
    if (acik("plan") && Number(bugun.slice(8)) >= 15) {
      const ay = TAHMIN_AY_ANAHTARLARI.find((a) => a > bugun.slice(0, 7));
      if (ay) for (const s of aktif) {
        if (planAl(s.id, ay, planlar).length) continue;
        l.push({ id: `plan-${s.id}-${ay}`, tur: "hatirlatma", baslik: "Gelecek ay planı girilmedi", metin: `${s.ad} için gelecek ayın işlerini girin; nakit tahmini buna göre çıkar.`, zaman: "Bugün", hedef: "plan", sira: `${bugun}T10:00` });
      }
    }
    if (rol !== "muhasebe") {
      for (const s of aktif) {
        if (rol === "sef" && acik("aksam") && !raporlar.some((r) => r.santiyeId === s.id && r.tarih === bugun)) {
          l.push({ id: `aksam-${s.id}-${bugun}`, tur: "hatirlatma", baslik: "Akşam raporu hatırlatması", metin: `${s.ad}: bugünkü saha raporunu henüz göndermediniz. 60 saniye sürer.`, zaman: `Bugün ${ayar.aksamSaat ?? "18:30"}`, hedef: "rapor", sira: `${bugun}T${ayar.aksamSaat ?? "18:30"}` });
        }
        const sm = raporlar.filter((r) => r.santiyeId === s.id && r.santiyeM && !r.santiyeM.girildi && gunFarki(r.tarih, bugun) <= 7);
        if (sm.length && acik("santiyem")) l.push({ id: `sm-${s.id}-${sm.map((r) => r.id).join("")}`, tur: "hatirlatma", baslik: "Şantiye-M’e girilmemiş rapor", metin: `${s.ad}: ${sm.length} rapor Şantiye-M’e girilmedi. Bakanlık 7 günden eski kayıt kabul etmiyor.`, zaman: "Bugün", hedef: "raporlar", sira: `${bugun}T09:00` });
        const ekip = puantajListesi(personel, s.id);
        const ilk = ekip.reduce((m, x) => (x.iseGiris < m ? x.iseGiris : m), "9999-12-31");
        const eksik = ekip.length ? eksikPuantajGunleri(s.id, bugun, yoklamalar, ilk) : [];
        if (eksik.length && acik("puantaj")) l.push({ id: `pt-${s.id}-${eksik.join("")}`, tur: "hatirlatma", baslik: "Puantajı girilmemiş gün", metin: `${s.ad}: bu ay ${eksik.length} iş gününün puantajı girilmedi.`, zaman: "Bugün", hedef: "puantaj", sira: `${bugun}T08:30` });
        const geciken = gorevler.filter((g) => g.santiyeId === s.id && g.durum !== "kapandi" && g.sonTarih < bugun);
        if (geciken.length && acik("gorev")) l.push({ id: `gorev-${s.id}-${geciken.map((g) => g.id).join("")}`, tur: "hatirlatma", baslik: "Geciken görev / eksik", metin: `${s.ad}: ${geciken.length} işin son tarihi geçti (${geciken.slice(0, 2).map((g) => g.baslik).join(", ")}${geciken.length > 2 ? "…" : ""}).`, zaman: "Bugün", hedef: "gorevler", sira: `${bugun}T08:00` });
      }
    }
    return l.sort((a, b) => b.sira.localeCompare(a.sira));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, raporlar, santiyeler, programlar, gorevler, bugun, yoklamalar, personel, planlar, kasa, kesin, ayar]);
}

export function useOkunmamisSayisi(rol: Rol) {
  const l = useBildirimler(rol);
  const okundu = useDepo(okunduDeposu);
  return l.filter((b) => !okundu.includes(b.id)).length;
}

export function okunduSay(idler: string[]) {
  // Liste sınırsız büyümesin: son 500 kimlik yeter
  okunduDeposu.ayarla((o) => [...new Set([...o, ...idler])].slice(-500));
}
