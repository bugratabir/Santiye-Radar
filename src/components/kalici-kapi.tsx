"use client";
import * as React from "react";
import { kaliciBosalt, kaliciYukle, kayitHatasiniDinle } from "@/lib/kalici";

/**
 * Uygulama açılırken cihazdaki kayıtları (IndexedDB) okur, sonra ekranları çizer.
 * Böylece hiçbir ekran bir an örnek veriyle açılıp sonra kayıtlı veriye zıplamaz.
 */
export function KaliciKapi({ children }: { children: React.ReactNode }) {
  const [hazir, setHazir] = React.useState(false);
  const [hata, setHata] = React.useState<string | null>(null);

  React.useEffect(() => {
    let iptal = false;
    void kaliciYukle().then(() => { if (!iptal) setHazir(true); });
    const kapat = () => { void kaliciBosalt(); };
    window.addEventListener("pagehide", kapat);
    const gizlenince = () => { if (document.visibilityState === "hidden") kapat(); };
    document.addEventListener("visibilitychange", gizlenince);
    const birak = kayitHatasiniDinle(setHata);
    return () => {
      iptal = true;
      window.removeEventListener("pagehide", kapat);
      document.removeEventListener("visibilitychange", gizlenince);
      birak();
    };
  }, []);

  if (!hazir) {
    return (
      <div className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground" aria-busy="true">
        Kayıtlar yükleniyor…
      </div>
    );
  }
  return (
    <>
      {children}
      {hata && (
        <div role="alert" className="fixed inset-x-3 bottom-24 z-[100] mx-auto flex max-w-md items-start gap-3 rounded-xl border border-destructive/40 bg-card p-4 text-sm shadow-lg lg:bottom-6">
          <span className="flex-1">{hata}</span>
          <button className="font-semibold text-primary" onClick={() => setHata(null)}>Tamam</button>
        </div>
      )}
    </>
  );
}
