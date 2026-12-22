"use client";
/**
 * Oturum (Supabase Auth) + profil (şirket ve rol).
 * Supabase anahtarları yoksa `bagli` false olur: uygulama örnek veriyle, giriş istemeden çalışır.
 */
import * as React from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, supabaseHazir } from "./supabase";
import { useDurum, useNav } from "./uygulama";
import { sirketDeposu, type Rol } from "./ornek-veri";

export type Profil = { id: string; sirketId: string; sirketAd: string; rol: Rol; adSoyad: string; santiyeIdleri: string[] };

type OturumDegeri = {
  /** Supabase anahtarları tanımlı mı? false ise prototip (örnek veri) modu */
  bagli: boolean;
  /** İlk oturum kontrolü bitti mi */
  hazir: boolean;
  kullanici: User | null;
  profil: Profil | null;
  yenile: () => Promise<void>;
  cikisYap: () => Promise<void>;
};
const OturumCtx = React.createContext<OturumDegeri>({
  bagli: false, hazir: true, kullanici: null, profil: null, yenile: async () => {}, cikisYap: async () => {},
});

export function useOturum() {
  return React.useContext(OturumCtx);
}

/** Kayıt sonrası ilk girişte şirketi kurar (veya davete katar). Zaten profil varsa bir şey yapmaz. */
export async function hesabiHazirla(u: User) {
  if (!supabase) return;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const { error } = await supabase.rpc("hesabi_hazirla", {
    p_sirket_adi: typeof meta.sirket_adi === "string" ? meta.sirket_adi : null,
    p_ad_soyad: typeof meta.ad_soyad === "string" ? meta.ad_soyad : null,
    p_telefon: typeof meta.telefon === "string" ? meta.telefon : null,
  });
  if (error) throw error;
}

async function profilYukle(u: User): Promise<Profil | null> {
  if (!supabase) return null;
  const oku = () => supabase!.from("profiller").select("id, sirket_id, rol, ad_soyad").eq("id", u.id).maybeSingle();
  let { data, error } = await oku();
  if (error) throw error;
  if (!data) {
    await hesabiHazirla(u);
    ({ data, error } = await oku());
    if (error) throw error;
  }
  if (!data) return null;
  const [sirket, atamalar] = await Promise.all([
    supabase.from("sirketler").select("ad, kisa_ad").eq("id", data.sirket_id).maybeSingle(),
    supabase.from("sef_atamalari").select("santiye_id").eq("profil_id", u.id),
  ]);
  return {
    id: data.id,
    sirketId: data.sirket_id,
    sirketAd: sirket.data?.ad ?? "",
    rol: data.rol as Rol,
    adSoyad: data.ad_soyad,
    santiyeIdleri: (atamalar.data ?? []).map((a) => a.santiye_id as string),
  };
}

export function OturumSaglayici({ children }: { children: React.ReactNode }) {
  const { setRol } = useDurum();
  const [hazir, setHazir] = React.useState(!supabaseHazir);
  const [kullanici, setKullanici] = React.useState<User | null>(null);
  const [profil, setProfil] = React.useState<Profil | null>(null);

  const yukle = React.useCallback(async (u: User | null) => {
    setKullanici(u);
    if (!u) { setProfil(null); setHazir(true); return; }
    try {
      const p = await profilYukle(u);
      setProfil(p);
      if (p) {
        setRol(p.rol);
        if (p.sirketAd) sirketDeposu.ayarla((s) => ({ ...s, ad: p.sirketAd, kisaAd: p.sirketAd.length > 24 ? p.sirketAd.split(" ").slice(0, 2).join(" ") : p.sirketAd }));
      }
    } catch {
      setProfil(null);
    }
    setHazir(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!supabase) return;
    let iptal = false;
    void supabase.auth.getSession().then(({ data }) => { if (!iptal) void yukle(data.session?.user ?? null); });
    const { data: abonelik } = supabase.auth.onAuthStateChange((olay, oturum) => {
      if (olay === "INITIAL_SESSION") return;
      // Supabase'in kilidi içinde başka istek atmamak için bir sonraki ana bırakıyoruz
      setTimeout(() => { if (!iptal) void yukle(oturum?.user ?? null); }, 0);
    });
    return () => { iptal = true; abonelik.subscription.unsubscribe(); };
  }, [yukle]);

  const deger = React.useMemo<OturumDegeri>(() => ({
    bagli: supabaseHazir,
    hazir,
    kullanici,
    profil,
    yenile: async () => { if (supabase) { const { data } = await supabase.auth.getSession(); await yukle(data.session?.user ?? null); } },
    cikisYap: async () => { if (supabase) await supabase.auth.signOut(); setProfil(null); setKullanici(null); },
  }), [hazir, kullanici, profil, yukle]);

  return <OturumCtx.Provider value={deger}>{children}</OturumCtx.Provider>;
}

/** Uygulama ekranlarını korur: Supabase bağlıysa ve giriş yapılmamışsa giriş ekranına gönderir. */
export function OturumKorumasi({ children }: { children: React.ReactNode }) {
  const { bagli, hazir, kullanici, profil } = useOturum();
  const { git } = useNav();
  React.useEffect(() => { if (bagli && hazir && !kullanici) git("giris"); }, [bagli, hazir, kullanici, git]);
  if (!bagli) return <>{children}</>;
  if (!hazir || !kullanici) return <div className="grid min-h-dvh place-items-center text-sm text-muted-foreground" aria-busy="true">Oturum açılıyor…</div>;
  if (!profil) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-center text-sm">
        <div className="max-w-sm space-y-3">
          <p className="font-semibold">Hesabınız bir şirkete bağlanamadı.</p>
          <p className="text-muted-foreground">Veritabanı kurulumu (SQL dosyaları) tamamlanmamış olabilir. Kurulumu bitirip çıkış yapın ve tekrar giriş yapın.</p>
          <CikisDugmesi />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function CikisDugmesi() {
  const { cikisYap } = useOturum();
  const { git } = useNav();
  return <button className="font-semibold text-primary" onClick={() => { void cikisYap().then(() => git("giris")); }}>Çıkış yap</button>;
}
