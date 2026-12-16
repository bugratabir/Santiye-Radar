"use client";
import { useEffect } from "react";

/** Service worker kaydı (yalnızca üretimde, HTTPS): uygulamayı çevrimdışı açılabilir yapar. Push bildirimleri de buraya bağlanacak. */
export function PwaKayit() {
  useEffect(() => {
    // Statik önizleme paketinde sw.js yok (tek sayfa, hash ile gezinir)
    if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ONIZLEME === "1") return;
    try {
      if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("/sw.js").catch(() => {});
    } catch {
      /* izin verilmeyen ortam (ör. önizleme çerçevesi) */
    }
  }, []);
  return null;
}
