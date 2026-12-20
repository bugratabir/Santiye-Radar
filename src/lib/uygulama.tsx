"use client";
/**
 * Uygulama durumu + gezinme soyutlaması.
 * - Gerçek uygulamada Next.js yönlendirmesi (/panel, /rapor ...) kullanılır.
 * - Tarayıcı önizlemesinde (tek dosya) aynı ekranlar #panel, #rapor gibi
 *   adreslerle gezilir. Ekranlar bu farkı bilmez: <AppLink to="panel" />.
 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { BirimFiyat } from "./hesap";
import { BIRIM_FIYATLAR, DEMO_BUGUN, GOREVLER, RAPORLAR, aktifSantiyeler, santiyeDeposu, bugunISO, gunEkle, gunFarki, type Gorev, type GunlukRapor, type Rol, type Santiye } from "./ornek-veri";
import { IS_PROGRAMLARI, type AylikProgram } from "./is-programi";
import { depoOlustur, useDepo } from "./depo";

// ---------- Gezinme ----------
export type Ekran =
  | "giris"
  | "kurulum"
  | "panel"
  | "santiyeler"
  | "raporlar"
  | "analiz"
  | "rapor"
  | "plan"
  | "isprogrami"
  | "ayarlar"
  | "tercihler"
  | "bildirimler"
  | "puantaj"
  | "personel"
  | "puantajlistesi"
  | "puantajkayit"
  | "hakedis"
  | "stok"
  | "kasa"
  | "metraj"
  | "gorevler"
  | "satinalma"
  | "kalite"
  | "dokumanlar"
  | "makineler"
  | "portallar"
  | "nakit"
  | "cekler"
  | "teklifler"
  | "satislar"
  | "devameden"
  | "menu";

type NavDegeri = { ekran: Ekran; git: (e: Ekran) => void; mod: "next" | "hash" };
const NavCtx = React.createContext<NavDegeri | null>(null);

export function NextNavSaglayici({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const ekran = ((pathname || "/").split("/")[1] || "giris") as Ekran;
  const deger = React.useMemo<NavDegeri>(() => ({ ekran, git: (e) => router.push("/" + e), mod: "next" }), [ekran, router]);
  return <NavCtx.Provider value={deger}>{children}</NavCtx.Provider>;
}

export function HashNavSaglayici({ children }: { children: React.ReactNode }) {
  const [ekran, setEkran] = React.useState<Ekran>("giris");
  React.useEffect(() => {
    const oku = () => {
      setEkran(((window.location.hash.slice(1) || "giris") as Ekran));
      window.scrollTo(0, 0);
    };
    oku();
    window.addEventListener("hashchange", oku);
    return () => window.removeEventListener("hashchange", oku);
  }, []);
  const deger = React.useMemo<NavDegeri>(() => ({ ekran, git: (e) => { window.location.hash = e; }, mod: "hash" }), [ekran]);
  return <NavCtx.Provider value={deger}>{children}</NavCtx.Provider>;
}

export function useNav() {
  const v = React.useContext(NavCtx);
  if (!v) throw new Error("useNav bir NavSaglayici içinde kullanılmalı");
  return v;
}

export function AppLink({ to, ...props }: { to: Ekran } & Omit<React.ComponentProps<"a">, "href">) {
  const { mod } = useNav();
  if (mod === "hash") return <a href={"#" + to} {...props} />;
  return <Link href={"/" + to} {...props} />;
}

// ---------- Uygulama durumu (Aşama 2'de Supabase'e taşınacak) ----------
type Durum = {
  rol: Rol;
  setRol: (r: Rol) => void;
  fiyatlar: BirimFiyat[];
  setFiyatlar: (f: BirimFiyat[]) => void;
  raporlar: GunlukRapor[];
  raporEkle: (r: GunlukRapor) => void;
  raporGuncelle: (id: string, degisen: Partial<GunlukRapor>) => void;
  /** Şantiye bazlı çalışılmayan günler (Şantiye-M'deki "Çalışılmayan Günleri Seç" ile aynı) */
  calisilmayan: Record<string, string[]>;
  calisilmayanDegistir: (santiyeId: string, tarih: string) => void;
  gorevler: Gorev[];
  gorevEkle: (g: Gorev) => void;
  gorevGuncelle: (id: string, degisen: Partial<Gorev>) => void;
  santiyeler: Santiye[];
  santiyeEkle: (s: Santiye) => void;
  santiyeGuncelle: (id: string, degisen: Partial<Santiye>) => void;
  programlar: AylikProgram[];
  programEkle: (p: AylikProgram) => void;
};
const DurumCtx = React.createContext<Durum | null>(null);

function oku<T>(anahtar: string, varsayilan: T): T {
  try {
    const v = window.localStorage.getItem(anahtar);
    return v ? (JSON.parse(v) as T) : varsayilan;
  } catch {
    return varsayilan;
  }
}
function yaz(anahtar: string, deger: unknown) {
  try {
    window.localStorage.setItem(anahtar, JSON.stringify(deger));
  } catch {
    /* depolama yoksa sessizce geç */
  }
}

// Kalıcı depolar: sayfa yenilense de girilen raporlar, görevler, şantiyeler kaybolmaz (lib/kalici.ts).
// Örnek rapor ve görev tarihleri DEMO_BUGUN'e göre yazıldı; ilk açılışta bir kez bugüne kaydırılıp öyle saklanır.
const kayma = () => gunFarki(DEMO_BUGUN, bugunISO());
const raporDeposu = depoOlustur<GunlukRapor[]>(RAPORLAR, (l) => { const k = kayma(); return k ? l.map((r) => ({ ...r, tarih: gunEkle(r.tarih, k) })) : l; }, "sr-raporlar");
const gorevDeposu = depoOlustur<Gorev[]>(GOREVLER, (l) => { const k = kayma(); return k ? l.map((g) => ({ ...g, sonTarih: gunEkle(g.sonTarih, k), olusturma: gunEkle(g.olusturma, k) })) : l; }, "sr-gorevler");
const programDeposu = depoOlustur<AylikProgram[]>(IS_PROGRAMLARI, undefined, "sr-programlar");
const calisilmayanDeposu = depoOlustur<Record<string, string[]>>({}, undefined, "sr-calisilmayan");

export function DurumSaglayici({ children }: { children: React.ReactNode }) {
  const [rol, setRolS] = React.useState<Rol>("patron");
  const [fiyatlar, setFiyatlarS] = React.useState<BirimFiyat[]>(BIRIM_FIYATLAR);
  const raporlar = useDepo(raporDeposu);
  const santiyeler = aktifSantiyeler(useDepo(santiyeDeposu));
  const programlar = useDepo(programDeposu);
  const calisilmayan = useDepo(calisilmayanDeposu);
  const gorevler = useDepo(gorevDeposu);

  React.useEffect(() => {
    setRolS(oku<Rol>("sr-rol", "patron"));
    // Kayıtlı kart eskiyse, sonradan eklenen örnek kalemler (boya, seramik, kazı…) eksik kalmasın
    const kayitli = oku<BirimFiyat[]>("sr-fiyatlar", BIRIM_FIYATLAR);
    setFiyatlarS([...kayitli, ...BIRIM_FIYATLAR.filter((f) => !kayitli.some((k) => k.id === f.id))]);
  }, []);

  const deger = React.useMemo<Durum>(
    () => ({
      rol,
      setRol: (r) => { setRolS(r); yaz("sr-rol", r); },
      fiyatlar,
      setFiyatlar: (f) => { setFiyatlarS(f); yaz("sr-fiyatlar", f); },
      raporlar,
      raporEkle: (r) => raporDeposu.ayarla((eski) => [r, ...eski]),
      raporGuncelle: (id, degisen) => raporDeposu.ayarla((eski) => eski.map((r) => (r.id === id ? { ...r, ...degisen } : r))),
      calisilmayan,
      calisilmayanDegistir: (santiyeId, tarih) =>
        calisilmayanDeposu.ayarla((eski) => {
          const l = eski[santiyeId] ?? [];
          return { ...eski, [santiyeId]: l.includes(tarih) ? l.filter((t) => t !== tarih) : [...l, tarih] };
        }),
      gorevler,
      gorevEkle: (g) => gorevDeposu.ayarla((eski) => [g, ...eski]),
      gorevGuncelle: (id, degisen) => gorevDeposu.ayarla((eski) => eski.map((g) => (g.id === id ? { ...g, ...degisen } : g))),
      santiyeler,
      santiyeEkle: (yeni) => santiyeDeposu.ayarla((eski) => [...eski, yeni]),
      santiyeGuncelle: (id, degisen) => santiyeDeposu.ayarla((eski) => eski.map((s) => (s.id === id ? { ...s, ...degisen } : s))),
      programlar,
      // Aynı şantiye + ay için yeni dosya eskisinin yerine geçer
      programEkle: (p) => programDeposu.ayarla((eski) => [...eski.filter((x) => !(x.santiyeId === p.santiyeId && x.ay === p.ay)), p]),
    }),
    [rol, fiyatlar, raporlar, santiyeler, programlar, calisilmayan, gorevler]
  );
  return <DurumCtx.Provider value={deger}>{children}</DurumCtx.Provider>;
}

export function useDurum() {
  const v = React.useContext(DurumCtx);
  if (!v) throw new Error("useDurum DurumSaglayici içinde kullanılmalı");
  return v;
}

/** Bugünün tarihi: ilk çizimde sabit örnek tarih, tarayıcıda gerçek tarih. */
export function useBugun() {
  const [bugun, setBugun] = React.useState(DEMO_BUGUN);
  React.useEffect(() => setBugun(bugunISO()), []);
  return bugun;
}

/** Hangi rol hangi ekranı görebilir (Aşama 2'de RLS ile sunucuda da zorlanacak). */
export const EKRAN_YETKI: Record<Ekran, Rol[]> = {
  giris: ["patron", "muhasebe", "sef"],
  kurulum: ["patron"],
  panel: ["patron", "muhasebe"],
  santiyeler: ["patron", "muhasebe", "sef"],
  raporlar: ["patron", "muhasebe", "sef"],
  analiz: ["patron", "muhasebe"],
  rapor: ["sef", "patron"],
  plan: ["patron", "muhasebe", "sef"],
  isprogrami: ["patron", "muhasebe", "sef"],
  ayarlar: ["patron", "muhasebe"],
  tercihler: ["patron", "muhasebe", "sef"],
  bildirimler: ["patron", "muhasebe", "sef"],
  puantaj: ["patron", "muhasebe", "sef"],
  personel: ["patron", "muhasebe", "sef"],
  puantajlistesi: ["patron", "muhasebe", "sef"],
  puantajkayit: ["patron", "sef"],
  hakedis: ["patron", "muhasebe"],
  stok: ["patron", "muhasebe", "sef"],
  kasa: ["patron", "muhasebe"],
  metraj: ["patron", "sef"],
  gorevler: ["patron", "sef"],
  satinalma: ["patron", "muhasebe", "sef"],
  kalite: ["patron", "sef"],
  dokumanlar: ["patron", "muhasebe", "sef"],
  makineler: ["patron", "muhasebe", "sef"],
  portallar: ["patron"],
  nakit: ["patron", "muhasebe"],
  cekler: ["patron", "muhasebe"],
  teklifler: ["patron", "muhasebe"],
  satislar: ["patron", "muhasebe"],
  devameden: ["patron"],
  menu: ["patron", "muhasebe", "sef"],
};
