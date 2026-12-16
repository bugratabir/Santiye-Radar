import type { Metadata } from "next";
import { PortalSayfasi } from "@/components/portal";

// İşveren / arsa sahibinin açtığı salt okunur sayfa: /portal?k=KOD (giriş istemez, arama motorlarına kapalı)
export const metadata: Metadata = {
  title: "Proje durumu",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PortalSayfasi />;
}
