"use client";
import { AppShell } from "@/components/shell/app-shell";
import { HashNavSaglayici, useNav, type Ekran } from "@/lib/uygulama";
import { GirisEkrani } from "./screens/giris";
import { KurulumEkrani } from "./screens/kurulum";
import { PanelEkrani } from "./screens/panel";
import { SantiyelerEkrani } from "./screens/santiyeler";
import { RaporlarEkrani } from "./screens/raporlar";
import { RaporEkrani } from "./screens/rapor";
import { AnalizEkrani } from "./screens/analiz";
import { PlanEkrani } from "./screens/plan";
import { IsProgramiEkrani } from "./screens/is-programi";
import { TercihlerEkrani } from "./screens/tercihler";
import { AyarlarEkrani } from "./screens/ayarlar";
import { BildirimlerEkrani } from "./screens/bildirimler";
import { GorevlerEkrani } from "./screens/gorevler";
import { SatinAlmaEkrani } from "./screens/satinalma";
import { KaliteEkrani } from "./screens/kalite";
import { DokumanlarEkrani } from "./screens/dokumanlar";
import { MakinelerEkrani } from "./screens/makineler";
import { PortallarEkrani } from "./screens/portallar";
import { PortalSayfasi } from "./portal";
import { NakitEkrani } from "./screens/nakit";
import { CeklerEkrani } from "./screens/cekler";
import { TekliflerEkrani } from "./screens/teklifler";
import { SatislarEkrani } from "./screens/satislar";
import { DevamEdenEkrani } from "./screens/devam-eden";
import { PersonelEkrani } from "./screens/personel";
import { PuantajListesiEkrani } from "./screens/puantaj-listesi";
import { PuantajKayitEkrani } from "./screens/puantaj-kayit";
import { HakedisEkrani, KasaEkrani, MenuEkrani, MetrajEkrani, PuantajEkrani, StokEkrani } from "./screens/moduller";

const UYGULAMA: Partial<Record<Ekran, () => React.ReactElement>> = {
  panel: PanelEkrani,
  santiyeler: SantiyelerEkrani,
  raporlar: RaporlarEkrani,
  rapor: RaporEkrani,
  analiz: AnalizEkrani,
  plan: PlanEkrani,
  isprogrami: IsProgramiEkrani,
  ayarlar: AyarlarEkrani,
  tercihler: TercihlerEkrani,
  bildirimler: BildirimlerEkrani,
  puantaj: PuantajEkrani,
  personel: PersonelEkrani,
  puantajlistesi: PuantajListesiEkrani,
  puantajkayit: PuantajKayitEkrani,
  hakedis: HakedisEkrani,
  stok: StokEkrani,
  kasa: KasaEkrani,
  metraj: MetrajEkrani,
  gorevler: GorevlerEkrani,
  satinalma: SatinAlmaEkrani,
  kalite: KaliteEkrani,
  dokumanlar: DokumanlarEkrani,
  makineler: MakinelerEkrani,
  portallar: PortallarEkrani,
  menu: MenuEkrani,
  nakit: NakitEkrani,
  cekler: CeklerEkrani,
  teklifler: TekliflerEkrani,
  satislar: SatislarEkrani,
  devameden: DevamEdenEkrani,
};

function Yonlendirici() {
  const { ekran } = useNav();
  if (ekran === "kurulum") return <KurulumEkrani />;
  // İşveren / arsa sahibinin açtığı salt okunur sayfa: #portal=KOD
  if (ekran.startsWith("portal=")) return <PortalSayfasi key={ekran} kod={ekran.slice(7)} />;
  const E = UYGULAMA[ekran];
  if (!E) return <GirisEkrani />;
  return <AppShell><E /></AppShell>;
}

export function Onizleme() {
  return (
    <HashNavSaglayici>
      <Yonlendirici />
    </HashNavSaglayici>
  );
}
