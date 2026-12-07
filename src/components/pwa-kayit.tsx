"use client";
import { useEffect } from "react";

/** Service worker kaydı (yalnızca üretimde). Aşama 5'te push bildirimleri buraya bağlanacak. */
export function PwaKayit() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    try {
      if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
    } catch {
      /* izin verilmeyen ortam (ör. önizleme çerçevesi) */
    }
  }, []);
  return null;
}
