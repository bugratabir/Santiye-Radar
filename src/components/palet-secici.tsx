"use client";
import * as React from "react";
import { Palette, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Yalnızca önizleme: renk paleti seçenekleri arasında geçiş.
 * <html data-palet="..."> ayarlar; stiller globals.css sonundaki "RENK PALETİ SEÇENEKLERİ" bloğunda.
 * Adres çubuğunda ?palet=c ile doğrudan açılır.
 */
export const PALETLER = [
  { id: "", harf: "0", ad: "Şu anki tasarım", ozet: "Mevcut turuncu ve lacivert", renkler: ["#f7f7f8", "#ea580c", "#2f4858", "#12263b"] },
  { id: "a", harf: "A", ad: "Buz beyazı + mercan", ozet: "#F8FAFC zemin, #FF8A5B buton, #3B82F6 mavi, beyaz menü", renkler: ["#f8fafc", "#ff8a5b", "#3b82f6", "#1e293b"] },
  { id: "b", harf: "B", ad: "Kırık beyaz + yumuşak", ozet: "#FAF9F6 zemin, #FB923C buton, #60A5FA açık mavi, kenarsız kartlar", renkler: ["#faf9f6", "#fb923c", "#60a5fa", "#1e293b"] },
  { id: "c", harf: "C", ad: "Lacivert menü", ozet: "#F8FAFC zemin, #FF8A5B buton, #1E293B koyu menü", renkler: ["#f8fafc", "#ff8a5b", "#3b82f6", "#1e293b"] },
  { id: "d", harf: "D", ad: "Mavi başlıklar", ozet: "#F8FAFC zemin, #FB923C buton, #3B82F6 başlık ve menü seçimi", renkler: ["#f8fafc", "#fb923c", "#3b82f6", "#1e293b"] },
  { id: "e", harf: "E", ad: "Güneş modu", ozet: "#FAF9F6 zemin, #FB923C buton üstünde koyu yazı", renkler: ["#faf9f6", "#fb923c", "#3b82f6", "#1e293b"] },
] as const;

type PaletId = (typeof PALETLER)[number]["id"];

function uygula(id: PaletId) {
  const html = document.documentElement;
  if (id) html.dataset.palet = id;
  else delete html.dataset.palet;
}

export function PaletSecici() {
  const [palet, setPalet] = React.useState<PaletId>("");
  const [acik, setAcik] = React.useState(true);

  React.useEffect(() => {
    const adres = new URLSearchParams(window.location.search).get("palet") ?? "";
    let kayitli = "";
    try { kayitli = localStorage.getItem("onizleme-palet") ?? ""; } catch {}
    const ilk = (PALETLER.find((p) => p.id === adres)?.id ?? PALETLER.find((p) => p.id === kayitli)?.id ?? "a") as PaletId;
    setPalet(ilk);
    uygula(ilk);
  }, []);

  const sec = (id: PaletId) => {
    setPalet(id);
    uygula(id);
    try { localStorage.setItem("onizleme-palet", id); } catch {}
  };
  const secili = PALETLER.find((p) => p.id === palet) ?? PALETLER[0];

  if (!acik) {
    return (
      <button
        data-palet-secici
        onClick={() => setAcik(true)}
        className="fixed right-3 bottom-20 z-50 flex h-11 items-center gap-2 rounded-full border border-neutral-200 bg-white px-4 text-sm font-semibold text-neutral-900 shadow-lg lg:bottom-4"
      >
        <Palette className="size-4" />Palet {secili.harf}
      </button>
    );
  }

  return (
    <div
      data-palet-secici
      role="radiogroup"
      aria-label="Renk paleti"
      className="fixed right-3 bottom-20 z-50 w-[min(340px,calc(100vw-24px))] rounded-2xl border border-neutral-200 bg-white p-3 text-neutral-900 shadow-xl lg:bottom-4"
    >
      <div className="mb-2 flex items-center gap-2">
        <Palette className="size-4" />
        <span className="text-sm font-semibold">Renk paleti</span>
        <button onClick={() => setAcik(false)} className="ml-auto grid size-8 place-items-center rounded-lg hover:bg-neutral-100" aria-label="Küçült">
          <X className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {PALETLER.map((p) => (
          <button
            key={p.harf}
            role="radio"
            aria-checked={palet === p.id}
            aria-label={`${p.harf}: ${p.ad}`}
            onClick={() => sec(p.id)}
            className={cn(
              "flex h-14 flex-col items-center justify-center gap-1 rounded-lg border-2 text-sm font-bold",
              palet === p.id ? "border-neutral-900" : "border-neutral-200 hover:border-neutral-400"
            )}
          >
            {p.harf}
            <span className="flex">
              {p.renkler.map((r) => <span key={r} className="size-2.5 rounded-full border border-black/10" style={{ background: r }} />)}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2 text-sm font-semibold">{secili.harf}. {secili.ad}</div>
      <div className="text-xs text-neutral-600">{secili.ozet}</div>
    </div>
  );
}
