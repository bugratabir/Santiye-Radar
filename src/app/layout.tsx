import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DurumSaglayici, NextNavSaglayici } from "@/lib/uygulama";
import { PwaKayit } from "@/components/pwa-kayit";
import { OturumSaglayici } from "@/lib/oturum";
import { KaliciKapi } from "@/components/kalici-kapi";

export const metadata: Metadata = {
  title: "ŞantiyeRadar",
  description: "Küçük ve orta ölçekli müteahhitler için şantiye yönetimi ve gelecek ay nakit tahmini.",
  applicationName: "ŞantiyeRadar",
  appleWebApp: { capable: true, title: "ŞantiyeRadar", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#ea580c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr">
      <body>
        <KaliciKapi>
          <DurumSaglayici>
            <NextNavSaglayici><OturumSaglayici>{children}</OturumSaglayici></NextNavSaglayici>
          </DurumSaglayici>
        </KaliciKapi>
        <PwaKayit />
      </body>
    </html>
  );
}
