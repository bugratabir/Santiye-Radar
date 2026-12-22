"use client";
import * as React from "react";
import {
  Bell, ChevronDown, LayoutDashboard, Menu as MenuIkon, LogOut, ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AppLink, EKRAN_YETKI, useDurum, useNav, type Ekran } from "@/lib/uygulama";
import { useDepo } from "@/lib/depo";
import { useOkunmamisSayisi } from "@/lib/bildirim";
import { useOturum } from "@/lib/oturum";
import { DEMO_SEF_ID, ROL_ADLARI, sirketDeposu, kullaniciBul, santiyeBul, type Rol } from "@/lib/ornek-veri";
import { Button } from "@/components/ui/button";
import { MENU, TUM_OGELER, type MenuKategorisi, type MenuOgesi } from "./menu";
import { CevrimdisiSeridi, CevrimdisiYonetici } from "@/components/cevrimdisi";

type Oge = MenuOgesi;

/** Geriye uyumluluk: düz modül listesi (menü yapısı ./menu.ts içinde) */
export const MODULLER: Oge[] = TUM_OGELER;

/** Mobil alt menü: en sık 4 iş + Menü */
const ALT_MENU: Record<Rol, Ekran[]> = {
  patron: ["panel", "santiyeler", "nakit", "plan"],
  muhasebe: ["panel", "nakit", "cekler", "hakedis"],
  sef: ["rapor", "puantaj", "gorevler", "stok"],
};

/** Soft orange active navigation, shared by desktop and mobile. */
const SECILI = "border-[var(--nav-active-border)] bg-[var(--nav-active)] text-[var(--nav-active-text)] hover:bg-[var(--nav-active)] hover:text-[var(--nav-active-text)]";

export const ROL_ANA_EKRAN: Record<Rol, Ekran> = { patron: "panel", muhasebe: "panel", sef: "rapor" };

function RolDegistirici({ className }: { className?: string }) {
  const { rol, setRol } = useDurum();
  const { git } = useNav();
  const { bagli } = useOturum();
  if (bagli) return null; // Gerçek hesapta rol sunucudan gelir, değiştirilemez
  return (
    <div className={cn("flex items-center gap-1 rounded-lg bg-secondary p-1", className)} role="radiogroup" aria-label="Rol (prototip)">
      {(Object.keys(ROL_ADLARI) as Rol[]).map((r) => (
        <button
          key={r}
          role="radio"
          aria-checked={rol === r}
          onClick={() => { setRol(r); git(ROL_ANA_EKRAN[r]); }}
          className={cn(
            "h-9 flex-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap text-muted-foreground transition-colors",
            rol === r && "bg-card text-foreground shadow-sm"
          )}
        >
          {r === "sef" ? "Şef" : ROL_ADLARI[r]}
        </button>
      ))}
    </div>
  );
}

function Kullanici() {
  const { rol } = useDurum();
  const { bagli, profil } = useOturum();
  if (bagli && profil) {
    return (
      <div className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground">
          {profil.adSoyad.split(" ").map((p) => p[0]).join("").slice(0, 2).toLocaleUpperCase("tr-TR")}
        </div>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold">{profil.adSoyad}</div>
          <div className="truncate text-xs text-muted-foreground">{rol === "patron" ? "Yönetici" : ROL_ADLARI[rol]}</div>
        </div>
      </div>
    );
  }
  const k = rol === "sef" ? kullaniciBul(DEMO_SEF_ID) : rol === "muhasebe" ? kullaniciBul("u2") : kullaniciBul("u1");
  const s = rol === "sef" ? santiyeBul(k?.santiyeId) : undefined;
  return (
    <div className="flex items-center gap-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground">
        {k?.ad.split(" ").map((p) => p[0]).join("")}
      </div>
      <div className="min-w-0 leading-tight">
        <div className="truncate text-sm font-semibold">{k?.ad}</div>
        <div className="truncate text-xs text-muted-foreground">{s ? s.ad : ROL_ADLARI[rol]}</div>
      </div>
    </div>
  );
}

export const TEMALAR = [
  { id: "orange", ad: "Turuncu", renk: "#E58A4D" },
  { id: "blue", ad: "Mavi", renk: "#729DC9" },
  { id: "red", ad: "Kırmızı", renk: "#CF7C83" },
  { id: "yellow", ad: "Sarı", renk: "#C7A047" },
  { id: "green", ad: "Yeşil", renk: "#80AA8B" },
  { id: "purple", ad: "Mor", renk: "#AD91C9" },
] as const;
type Tema = typeof TEMALAR[number]["id"];

const TemaCtx = React.createContext<{ tema: Tema; sec: (t: Tema) => void } | null>(null);
export function useTema() {
  const v = React.useContext(TemaCtx);
  if (!v) throw new Error("Tema sağlayıcısı bulunamadı");
  return v;
}
export function AppShell({ children }: { children: React.ReactNode }) {
  const { bagli, cikisYap } = useOturum();
  // Çıkış: gerçek hesapta oturum kapanır (bağlantı sonra giriş ekranına götürür); prototipte yalnızca giriş ekranına gidilir
  const cikis = () => { if (bagli) void cikisYap(); };
  const [tema, setTema] = React.useState<Tema>("orange");
  React.useEffect(() => {
    try {
      const kayit = localStorage.getItem("sr-renk-temasi");
      const secili = TEMALAR.find((t) => t.id === kayit)?.id ?? "orange";
      setTema(secili);
      document.documentElement.dataset.accent = secili;
    } catch { /* depolama yoksa varsayılan tema */ }
  }, []);
  const temaSec = (t: Tema) => {
    setTema(t);
    document.documentElement.dataset.accent = t;
    try { localStorage.setItem("sr-renk-temasi", t); } catch { /* tema bu oturumda geçerli */ }
  };
  const { rol } = useDurum();
  const { ekran } = useNav();
  const alt: Oge[] = [...ALT_MENU[rol].map((e) => MODULLER.find((m) => m.ekran === e)!), { ekran: "menu", ad: "Menü", ikon: MenuIkon }];
  const okunmamis = useOkunmamisSayisi(rol);
  const yetkili = EKRAN_YETKI[ekran]?.includes(rol) ?? true;
  const sirket = useDepo(sirketDeposu);

  return (
    <TemaCtx.Provider value={{ tema, sec: temaSec }}>
    <AcikKategoriSaglayici>
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <CevrimdisiYonetici />
      {/* Kenar menüsü (masaüstü) */}
      <aside className="soft-nav sticky top-0 hidden h-dvh flex-col border-r bg-sidebar lg:flex">
        <div className="flex items-center gap-2.5 px-6 pt-7 pb-4">
          <div className="leading-tight">
            <div className="font-display text-xl font-bold">ŞantiyeRadar</div>
            <div className="text-xs text-muted-foreground">{sirket.kisaAd}</div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-3 pt-3">
          {menuKategorileri(rol).map((k) => (
            <KenarKategori key={k.id} kategori={k} ekran={ekran} okunmamis={okunmamis} />
          ))}
        </nav>
        <div className="space-y-3 border-t p-4">
          {!bagli && <div className="text-xs font-medium text-muted-foreground">Prototip: rol değiştir</div>}
          <RolDegistirici />
          <div className="flex items-center justify-between gap-2">
            <Kullanici />
            <AppLink to="giris" className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted" onClick={cikis} aria-label="Çıkış yap">
              <LogOut className="size-5" />
            </AppLink>
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="hidden items-center justify-between gap-4 border-b bg-sidebar px-7 py-3 lg:flex">
          <div className="text-sm font-medium text-muted-foreground">{MODULLER.find((m) => m.ekran === ekran)?.ad ?? "ŞantiyeRadar"}</div>
          <div className="flex items-center gap-4">
            <AppLink to="bildirimler" className="relative grid size-10 place-items-center rounded-xl border bg-card hover:bg-accent" aria-label="Bildirimler">
              <Bell className="size-5" />
              {okunmamis > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-primary" />}
            </AppLink>
            <Kullanici />
          </div>
        </header>
        {/* Üst bar (mobil) */}
        <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center gap-2 px-4">
            <div className="font-display text-lg font-bold">ŞantiyeRadar</div>
            <AppLink to="bildirimler" className="relative ml-auto grid size-11 place-items-center rounded-lg hover:bg-muted" aria-label="Bildirimler">
              <Bell className="size-5" />
              {okunmamis > 0 && <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{okunmamis}</span>}
            </AppLink>
            <AppLink to="giris" className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted" onClick={cikis} aria-label="Çıkış yap">
              <LogOut className="size-5" />
            </AppLink>
          </div>
          {!bagli && <div className="px-4 pb-2.5"><RolDegistirici /></div>}
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-5 pb-28 sm:px-6 lg:px-7 lg:pt-7 lg:pb-12">
          <CevrimdisiSeridi />
          {yetkili ? children : <YetkiYok />}
        </main>

        {/* Alt navigasyon (mobil) */}
        <nav className="soft-nav pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-sidebar lg:hidden" aria-label="Alt menü">
          <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${alt.length}, minmax(0, 1fr))` }}>
            {alt.map((o) => {
              const aktif = ekran === o.ekran;
              return (
                <AppLink
                  key={o.ekran}
                  to={o.ekran}
                  className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-muted-foreground", aktif && "text-accent-foreground")}
                >
                  <span className={cn("grid h-8 w-14 place-items-center rounded-full border-2 border-transparent", aktif && SECILI)}>
                    <o.ikon className="size-5" />
                  </span>
                  {o.kisa ?? o.ad}
                </AppLink>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
    </AcikKategoriSaglayici>
    </TemaCtx.Provider>
  );
}

/** Rolün görebildiği kategoriler ve öğeler (boş kategori gizlenir) */
export function menuKategorileri(rol: Rol): MenuKategorisi[] {
  return MENU.map((k) => ({ ...k, ogeler: k.ogeler.filter((o) => EKRAN_YETKI[o.ekran].includes(rol) && !(rol === "patron" && o.ekran === "rapor")) })).filter((k) => k.ogeler.length);
}

/** Açık kategoriler tarayıcıda hatırlanır; içinde bulunulan sayfanın kategorisi her zaman açılır. */
function useAcikKategoriler() {
  const [acik, setAcik] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => {
    try { setAcik(JSON.parse(localStorage.getItem("sr-menu-acik") || "{}")); } catch { /* yok say */ }
  }, []);
  const degistir = (id: string, deger: boolean) =>
    setAcik((e) => {
      const y = { ...e, [id]: deger };
      try { localStorage.setItem("sr-menu-acik", JSON.stringify(y)); } catch { /* yok say */ }
      return y;
    });
  return [acik, degistir] as const;
}
const AcikCtx = React.createContext<ReturnType<typeof useAcikKategoriler> | null>(null);
function AcikKategoriSaglayici({ children }: { children: React.ReactNode }) {
  const v = useAcikKategoriler();
  return <AcikCtx.Provider value={v}>{children}</AcikCtx.Provider>;
}

function KenarKategori({ kategori, ekran, okunmamis }: { kategori: MenuKategorisi; ekran: Ekran; okunmamis: number }) {
  const ctx = React.useContext(AcikCtx);
  const icinde = kategori.ogeler.some((o) => o.ekran === ekran);
  // Tek öğeli kategori: başlık yerine doğrudan bağlantı
  const kayitli = ctx?.[0][kategori.id];
  const acik = kayitli ?? (icinde || kategori.id === "genel" || kategori.id === "para");
  const id = `menu-${kategori.id}`;
  if (kategori.id === "ayar" && kategori.ogeler.length === 1) {
    const o = kategori.ogeler[0];
    return <AppLink to={o.ekran} aria-current={ekran === o.ekran ? "page" : undefined} className={cn("flex min-h-11 items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground", ekran === o.ekran && SECILI)}><o.ikon className="size-[18px]" />{o.ad}</AppLink>;
  }
  return (
    <div>
      <button
        type="button"
        aria-expanded={acik}
        aria-controls={id}
        onClick={() => ctx?.[1](kategori.id, !acik)}
        className={cn(
          "flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase hover:bg-muted hover:text-foreground",
          icinde && !acik && "text-foreground"
        )}
      >
        <kategori.ikon className="size-4" />
        <span className="flex-1">{kategori.ad}</span>
        {!acik && icinde && <span className="size-2 rounded-full bg-primary" aria-hidden />}
        <ChevronDown className={cn("size-4 transition-transform", acik && "rotate-180")} />
      </button>
      {acik && (
        <div id={id} className="mb-1 ml-3 flex flex-col gap-0.5 border-l pl-2">
          {kategori.ogeler.map((o) => (
            <AppLink
              key={o.ekran}
              to={o.ekran}
              aria-current={ekran === o.ekran ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-sm leading-tight font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                ekran === o.ekran && SECILI
              )}
            >
              <o.ikon className="size-[18px]" />
              <span>{o.ad}</span>
              {o.ekran === "bildirimler" && okunmamis > 0 && <span className={cn("ml-auto rounded-full px-2 text-xs", ekran === o.ekran ? "bg-white text-primary" : "bg-primary text-primary-foreground")}>{okunmamis}</span>}
              {o.yeni && <span className={cn("ml-auto shrink-0 rounded px-1.5 text-[10px] font-bold", ekran === o.ekran ? "bg-white text-primary" : "bg-accent text-accent-foreground")}>YENİ</span>}
            </AppLink>
          ))}
        </div>
      )}
    </div>
  );
}

function YetkiYok() {
  const { rol } = useDurum();
  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border bg-card p-6 text-center">
      <ShieldAlert className="mx-auto size-10 text-primary" />
      <h1 className="mt-3 text-xl font-semibold">Bu ekran {ROL_ADLARI[rol]} rolüne kapalı</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Şantiye şefleri yalnızca atandıkları şantiyeyi görür; şirket kasası ve diğer şantiyelerin finansı gizlidir.
      </p>
      <Button asChild className="mt-5 w-full" size="lg">
        <AppLink to={ROL_ANA_EKRAN[rol]}>Ana ekranıma dön</AppLink>
      </Button>
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-9 shrink-0", className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
      <path d="M7 22a9 9 0 0 1 18 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M11.5 22a4.5 4.5 0 0 1 9 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".75" />
      <circle cx="16" cy="22" r="1.9" fill="#fff" />
    </svg>
  );
}

/** Ekran başlığı: modülün ikonu filigran olarak arkada duran, vurgu renginin açık tonundaki bant */
export function EkranBasligi({ baslik, aciklama, sag }: { baslik: string; aciklama?: React.ReactNode; sag?: React.ReactNode }) {
  const { ekran } = useNav();
  const kategori = MENU.find((k) => k.ogeler.some((o) => o.ekran === ekran));
  const Ikon = TUM_OGELER.find((o) => o.ekran === ekran)?.ikon ?? kategori?.ikon ?? LayoutDashboard;
  return (
    <div className="ekran-bandi relative mb-5 overflow-hidden rounded-2xl px-5 py-5 text-white sm:px-7 sm:py-6">
      <Ikon aria-hidden className="pointer-events-none absolute top-1/2 right-[-24px] size-36 -translate-y-1/2 -rotate-12 opacity-[.2] [stroke-width:1.4] sm:right-[-12px] sm:size-48" />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          {kategori && kategori.id !== "ayar" && <p className="mb-1 text-[13px] font-semibold text-white/95">{kategori.ad}</p>}
          <h1 className="text-[26px] leading-tight font-bold text-balance sm:text-[30px]">{baslik}</h1>
          {aciklama && <p className="mt-1 max-w-[70ch] text-[15px] text-white/95">{aciklama}</p>}
        </div>
        {sag && <div className="ekran-bandi-sag">{sag}</div>}
      </div>
    </div>
  );
}
