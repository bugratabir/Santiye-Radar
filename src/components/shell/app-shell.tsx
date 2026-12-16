"use client";
import * as React from "react";
import {
  Bell, Boxes, FolderOpen, Share2, Tractor, ChartGantt, Handshake, Landmark, ListChecks, Menu as MenuIkon, Ruler, UserCheck, Building2, CalendarRange, ClipboardList, HardHat, LayoutDashboard, LogOut, Settings, ShieldAlert, ShieldCheck, ShoppingCart, SquarePen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AppLink, EKRAN_YETKI, useDurum, useNav, type Ekran } from "@/lib/uygulama";
import { BILDIRIMLER, DEMO_SEF_ID, ROL_ADLARI, SIRKET, kullaniciBul, santiyeBul, type Rol } from "@/lib/ornek-veri";
import { Button } from "@/components/ui/button";
import { CevrimdisiSeridi, CevrimdisiYonetici } from "@/components/cevrimdisi";

type Oge = { ekran: Ekran; ad: string; kisa?: string; ikon: React.ComponentType<{ className?: string }>; grup: "ana" | "saha" | "finans" | "ayar" };

/** Tüm modüller. Rol bazlı görünürlük EKRAN_YETKI'den gelir. */
export const MODULLER: Oge[] = [
  { ekran: "panel", ad: "Ana Panel", kisa: "Panel", ikon: LayoutDashboard, grup: "ana" },
  { ekran: "rapor", ad: "Rapor Gir", ikon: SquarePen, grup: "ana" },
  { ekran: "plan", ad: "Gelecek Ay Planı", kisa: "Plan", ikon: CalendarRange, grup: "ana" },
  { ekran: "metraj", ad: "Metraj", ikon: Ruler, grup: "ana" },
  { ekran: "santiyeler", ad: "Şantiyeler", ikon: Building2, grup: "saha" },
  { ekran: "isprogrami", ad: "İş Programı", kisa: "Program", ikon: ChartGantt, grup: "saha" },
  { ekran: "raporlar", ad: "Saha Raporları", kisa: "Raporlar", ikon: ClipboardList, grup: "saha" },
  { ekran: "gorevler", ad: "Görevler ve Eksikler", kisa: "Görevler", ikon: ListChecks, grup: "saha" },
  { ekran: "puantaj", ad: "Puantaj", ikon: UserCheck, grup: "saha" },
  { ekran: "stok", ad: "Malzeme ve Stok", kisa: "Stok", ikon: Boxes, grup: "saha" },
  { ekran: "satinalma", ad: "Satın Alma", ikon: ShoppingCart, grup: "saha" },
  { ekran: "isg", ad: "İSG ve Kalite", kisa: "İSG", ikon: ShieldCheck, grup: "saha" },
  { ekran: "dokumanlar", ad: "Doküman Arşivi", kisa: "Dokümanlar", ikon: FolderOpen, grup: "saha" },
  { ekran: "makineler", ad: "Makine ve Araçlar", kisa: "Makineler", ikon: Tractor, grup: "saha" },
  { ekran: "hakedis", ad: "Hakediş ve Sözleşme", kisa: "Hakediş", ikon: Handshake, grup: "finans" },
  { ekran: "kasa", ad: "Kasa ve Cari", kisa: "Kasa", ikon: Landmark, grup: "finans" },
  { ekran: "ayarlar", ad: "Fiyatlar ve Ekip", kisa: "Ayarlar", ikon: Settings, grup: "ayar" },
  { ekran: "portallar", ad: "İşveren Portalı", kisa: "Portal", ikon: Share2, grup: "ayar" },
  { ekran: "bildirimler", ad: "Bildirimler", ikon: Bell, grup: "ayar" },
];
export const GRUP_ADLARI = { ana: "Öne çıkan", saha: "Saha", finans: "Finans", ayar: "Ayarlar" } as const;

/** Mobil alt menü: en sık 4 iş + Menü */
const ALT_MENU: Record<Rol, Ekran[]> = {
  patron: ["panel", "santiyeler", "plan", "metraj"],
  muhasebe: ["panel", "kasa", "hakedis", "plan"],
  sef: ["rapor", "puantaj", "gorevler", "stok"],
};

/** Soft orange active navigation, shared by desktop and mobile. */
const SECILI = "border-[var(--nav-active-border)] bg-[var(--nav-active)] text-[var(--nav-active-text)] hover:bg-[var(--nav-active)] hover:text-[var(--nav-active-text)]";

export const ROL_ANA_EKRAN: Record<Rol, Ekran> = { patron: "panel", muhasebe: "panel", sef: "rapor" };

function RolDegistirici({ className }: { className?: string }) {
  const { rol, setRol } = useDurum();
  const { git } = useNav();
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const { rol } = useDurum();
  const { ekran } = useNav();
  const yan = MODULLER.filter((o) => EKRAN_YETKI[o.ekran].includes(rol) && !(rol === "patron" && o.ekran === "rapor"));
  const alt: Oge[] = [...ALT_MENU[rol].map((e) => MODULLER.find((m) => m.ekran === e)!), { ekran: "menu", ad: "Menü", ikon: MenuIkon, grup: "ayar" }];
  const okunmamis = BILDIRIMLER.filter((b) => !b.okundu && b.rol.includes(rol)).length;
  const yetkili = EKRAN_YETKI[ekran]?.includes(rol) ?? true;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <CevrimdisiYonetici />
      {/* Kenar menüsü (masaüstü) */}
      <aside className="soft-nav sticky top-0 hidden h-dvh flex-col border-r bg-sidebar lg:flex">
        <div className="flex items-center gap-2.5 px-6 pt-7 pb-4">
          <div className="leading-tight">
            <div className="font-display text-xl font-bold">ŞantiyeRadar</div>
            <div className="text-xs text-muted-foreground">{SIRKET.kisaAd}</div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-3">
          {(Object.keys(GRUP_ADLARI) as (keyof typeof GRUP_ADLARI)[]).map((g) => {
            const ogeler = yan.filter((o) => o.grup === g);
            if (!ogeler.length) return null;
            return (
              <React.Fragment key={g}>
                <div className="px-3 pt-4 pb-1 text-xs font-semibold text-muted-foreground">{GRUP_ADLARI[g]}</div>
                {ogeler.map((o) => (
                  <AppLink
                    key={o.ekran}
                    to={o.ekran}
                    aria-current={ekran === o.ekran ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-xl border border-transparent px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                      ekran === o.ekran && SECILI
                    )}
                  >
                    <o.ikon className="size-5" />
                    {o.ad}
                    {o.ekran === "bildirimler" && okunmamis > 0 && <span className={cn("ml-auto rounded-full px-2 text-xs", ekran === o.ekran ? "bg-white text-primary" : "bg-primary text-primary-foreground")}>{okunmamis}</span>}
                    {o.ekran === "metraj" && <span className={cn("ml-auto rounded px-1.5 text-[10px] font-bold", ekran === o.ekran ? "bg-white text-primary" : "bg-accent text-accent-foreground")}>YENİ</span>}
                  </AppLink>
                ))}
              </React.Fragment>
            );
          })}
        </nav>
        <div className="space-y-3 border-t p-4">
          <div className="text-xs font-medium text-muted-foreground">Prototip: rol değiştir</div>
          <RolDegistirici />
          <div className="flex items-center justify-between gap-2">
            <Kullanici />
            <AppLink to="giris" className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted" aria-label="Çıkış yap">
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
            <AppLink to="giris" className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted" aria-label="Çıkış yap">
              <LogOut className="size-5" />
            </AppLink>
          </div>
          <div className="px-4 pb-2.5">
            <RolDegistirici />
          </div>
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

/** Ekran başlığı */
export function EkranBasligi({ baslik, aciklama, sag }: { baslik: string; aciklama?: React.ReactNode; sag?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[28px] leading-tight font-bold text-balance sm:text-[32px]">{baslik}</h1>
        {aciklama && <p className="mt-1 text-[15px] text-muted-foreground">{aciklama}</p>}
      </div>
      {sag}
    </div>
  );
}
