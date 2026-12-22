"use client";
import * as React from "react";
import { Eye, EyeOff, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Ana panel düzeni: her kart (blok) tutulup çekilerek boyutlandırılabilir, gizlenebilir.
 * Izgara 12 sütundur; satırlar 8 px'lik birimlerdir. Bloklar kendi yüksekliği kadar yer kaplar ve
 * birbirinin altındaki boşluğa kayar. Böylece bir kartın altında boşluk kalmaz.
 * Düzen bu cihazın tarayıcısında saklanır.
 */
type Ayar = { span?: number; h?: number; gizli?: boolean };
type Duzen = Record<string, Ayar>;
const ANAHTAR = "santiyeradar-panel-duzeni";
const SATIR = 8;
const ARALIK = 16;

type Baglam = { duzenle: boolean; duzen: Duzen; guncelle: (id: string, p: Partial<Ayar>) => void; izgara: React.RefObject<HTMLDivElement | null> };
const Ctx = React.createContext<Baglam | null>(null);

export function usePanelDuzeni() {
  const [duzenle, setDuzenle] = React.useState(false);
  const [duzen, setDuzen] = React.useState<Duzen>({});
  React.useEffect(() => {
    try {
      const k = localStorage.getItem(ANAHTAR);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (k) setDuzen(JSON.parse(k) as Duzen);
    } catch { /* kayıt okunamadı: varsayılan düzen */ }
  }, []);
  const yaz = React.useCallback((d: Duzen) => {
    try { localStorage.setItem(ANAHTAR, JSON.stringify(d)); } catch { /* depolama dolu */ }
  }, []);
  const guncelle = React.useCallback((id: string, p: Partial<Ayar>) => {
    setDuzen((onceki) => {
      const yeni = { ...onceki, [id]: { ...onceki[id], ...p } };
      yaz(yeni);
      return yeni;
    });
  }, [yaz]);
  const sifirla = React.useCallback(() => { setDuzen({}); yaz({}); }, [yaz]);
  return { duzenle, setDuzenle, duzen, guncelle, sifirla };
}

export function PanelIzgara({ duzeni, children }: { duzeni: ReturnType<typeof usePanelDuzeni>; children: React.ReactNode }) {
  const izgara = React.useRef<HTMLDivElement>(null);
  const { duzenle, duzen, guncelle } = duzeni;
  const deger = React.useMemo(() => ({ duzenle, duzen, guncelle, izgara }), [duzenle, duzen, guncelle]);
  return (
    <Ctx.Provider value={deger}>
      <div ref={izgara} className="mt-5 grid grid-flow-dense grid-cols-12 gap-x-4" style={{ gridAutoRows: SATIR }}>{children}</div>
    </Ctx.Provider>
  );
}

export function DuzenDugmesi({ duzeni }: { duzeni: ReturnType<typeof usePanelDuzeni> }) {
  const { duzenle, setDuzenle, sifirla } = duzeni;
  return (
    <>
      {duzenle && <Button variant="ghost" onClick={sifirla}><RotateCcw />Varsayılana dön</Button>}
      <Button variant={duzenle ? "default" : "outline"} aria-pressed={duzenle} onClick={() => setDuzenle(!duzenle)}>{duzenle ? "Düzenlemeyi bitir" : "Paneli düzenle"}</Button>
    </>
  );
}

export function Blok({ id, ad, span, children }: { id: string; ad: string; span: number; children: React.ReactNode }) {
  const c = React.useContext(Ctx)!;
  const a = c.duzen[id] ?? {};
  const genislik = a.span ?? span;
  const dis = React.useRef<HTMLDivElement>(null);
  const kutu = React.useRef<HTMLDivElement>(null);
  const [satir, setSatir] = React.useState(24);
  React.useLayoutEffect(() => {
    const el = dis.current;
    if (!el) return;
    const olc = () => setSatir(Math.max(1, Math.ceil(el.getBoundingClientRect().height / SATIR)));
    olc();
    const ro = new ResizeObserver(olc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [a.gizli, c.duzenle]);

  if (a.gizli && !c.duzenle) return null;

  const cek = (e: React.PointerEvent) => {
    e.preventDefault();
    const kb = kutu.current!.getBoundingClientRect();
    const gw = c.izgara.current!.getBoundingClientRect().width;
    const sutun = (gw - 11 * ARALIK) / 12;
    const genis = window.matchMedia("(min-width: 1280px)").matches;
    const x0 = e.clientX, y0 = e.clientY;
    const tasi = (ev: PointerEvent) => {
      const p: Partial<Ayar> = { h: Math.max(96, Math.round(kb.height + ev.clientY - y0)) };
      if (genis) p.span = Math.max(3, Math.min(12, Math.round((kb.width + ev.clientX - x0 + ARALIK) / (sutun + ARALIK))));
      c.guncelle(id, p);
    };
    document.body.style.userSelect = "none";
    const birak = () => { document.body.style.userSelect = ""; window.removeEventListener("pointermove", tasi); window.removeEventListener("pointerup", birak); };
    window.addEventListener("pointermove", tasi);
    window.addEventListener("pointerup", birak);
  };
  const tus = (e: React.KeyboardEvent) => {
    const h = a.h ?? Math.round(kutu.current!.getBoundingClientRect().height);
    if (e.key === "ArrowDown") c.guncelle(id, { h: h + 24 });
    else if (e.key === "ArrowUp") c.guncelle(id, { h: Math.max(96, h - 24) });
    else if (e.key === "ArrowRight") c.guncelle(id, { span: Math.min(12, genislik + 1) });
    else if (e.key === "ArrowLeft") c.guncelle(id, { span: Math.max(3, genislik - 1) });
    else return;
    e.preventDefault();
  };

  return (
    <div
      className="col-span-12 self-start xl:[grid-column:span_var(--k)]"
      style={{ gridRow: `span ${satir}`, ["--k" as string]: genislik }}
    >
      <div ref={dis} className="pb-4">
        {a.gizli ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-dashed p-3 text-sm text-muted-foreground">
            <span>{ad} gizli</span>
            <Button size="sm" variant="outline" onClick={() => c.guncelle(id, { gizli: false })}><Eye />Göster</Button>
          </div>
        ) : (
          <div ref={kutu} className={c.duzenle ? "relative rounded-xl outline-2 outline-offset-2 outline-dashed outline-primary/50" : "relative"} style={a.h ? { height: a.h } : undefined}>
            <div className={a.h ? "h-full overflow-auto rounded-xl [&>*]:min-h-full" : ""}>{children}</div>
            {c.duzenle && (
              <>
                <div className="absolute -top-3 right-3 z-10 flex gap-1 rounded-lg border bg-card p-0.5 shadow-sm">
                  {a.h !== undefined && <Button size="sm" variant="ghost" onClick={() => c.guncelle(id, { h: undefined })} aria-label={ad + " yüksekliğini otomatik yap"}>Otomatik boy</Button>}
                  <Button size="sm" variant="ghost" onClick={() => c.guncelle(id, { gizli: true })} aria-label={ad + " kartını gizle"}><EyeOff />Gizle</Button>
                </div>
                <div
                  role="button" tabIndex={0} aria-label={ad + " kartını boyutlandır (çek veya ok tuşları)"}
                  onPointerDown={cek} onMouseDown={(e) => e.preventDefault()} onKeyDown={tus}
                  className="absolute -right-2 -bottom-2 z-10 grid size-8 cursor-nwse-resize touch-none place-items-center rounded-full border bg-card text-primary shadow-md focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M13 5 5 13M13 10l-3 3" /></svg>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
