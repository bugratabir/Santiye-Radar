"use client";
import * as React from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type ComboSecenek = { id: string; ad: string; ek?: string };

const kucuk = (s: string) => s.toLocaleLowerCase("tr").trim();

/**
 * Aranabilir seçim kutusu. Yazdıkça liste süzülür; yazılan metin listedeki
 * bir kalemle birebir eşleşmezse en altta "“…” ekle" seçeneği çıkar.
 * Liste, pencere içinde kesilmesin diye kutunun hemen altında akışta açılır.
 */
export function Combobox({
  id,
  secenekler,
  deger,
  onSec,
  onYeni,
  placeholder = "Ara veya yazın…",
  yeniEtiketi = "ekle",
  yeniMetin,
}: {
  id?: string;
  secenekler: ComboSecenek[];
  deger: string | null;
  onSec: (id: string) => void;
  onYeni?: (metin: string) => void;
  placeholder?: string;
  yeniEtiketi?: string;
  /** Listede olmayan, yeni eklenen kalemin adı (seçili gibi gösterilir). */
  yeniMetin?: string;
}) {
  const secili = secenekler.find((s) => s.id === deger) ?? null;
  const [acik, setAcik] = React.useState(false);
  const [arama, setArama] = React.useState("");
  const [aktif, setAktif] = React.useState(0);
  const kutuRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listeId = React.useId();

  const q = kucuk(arama);
  const sonuc = q ? secenekler.filter((s) => kucuk(s.ad).includes(q) || kucuk(s.ek ?? "").includes(q)) : secenekler;
  const tamEslesme = q ? secenekler.some((s) => kucuk(s.ad) === q) : true;
  const yeniGoster = !!onYeni && !!q && !tamEslesme;
  const toplam = sonuc.length + (yeniGoster ? 1 : 0);

  React.useEffect(() => {
    if (!acik) return;
    const kapat = (e: PointerEvent) => {
      if (!kutuRef.current?.contains(e.target as Node)) setAcik(false);
    };
    document.addEventListener("pointerdown", kapat);
    return () => document.removeEventListener("pointerdown", kapat);
  }, [acik]);

  const sec = (i: number) => {
    if (i < sonuc.length) {
      onSec(sonuc[i].id);
    } else if (yeniGoster) {
      onYeni?.(arama.trim());
    }
    setArama("");
    setAcik(false);
  };

  const tus = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAcik(true); setAktif((a) => Math.min(a + 1, toplam - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAktif((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { if (acik && toplam > 0) { e.preventDefault(); sec(aktif); } }
    else if (e.key === "Escape") { if (acik) { e.preventDefault(); e.stopPropagation(); setAcik(false); setArama(""); } }
  };

  return (
    <div ref={kutuRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={acik}
          aria-controls={listeId}
          aria-autocomplete="list"
          autoComplete="off"
          value={acik ? arama : secili?.ad ?? yeniMetin ?? ""}
          placeholder={secili && acik ? secili.ad : placeholder}
          onChange={(e) => { setArama(e.target.value); setAktif(0); setAcik(true); }}
          onFocus={() => setAcik(true)}
          onClick={() => setAcik(true)}
          onKeyDown={tus}
          className="h-14 w-full rounded-xl border-2 border-input bg-card pr-11 pl-11 text-base font-medium shadow-xs outline-none placeholder:font-normal placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Listeyi aç"
          onClick={() => { setAcik((a) => !a); inputRef.current?.focus(); }}
          className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground"
        >
          <ChevronDown className={cn("size-5 transition-transform", acik && "rotate-180")} />
        </button>
      </div>

      {acik && (
        <ul
          id={listeId}
          role="listbox"
          className="mt-2 max-h-64 overflow-y-auto rounded-xl border-2 border-yuzey-border bg-card p-1 shadow-sm"
        >
          {sonuc.map((s, i) => (
            <li
              key={s.id}
              role="option"
              aria-selected={s.id === deger}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => sec(i)}
              onMouseEnter={() => setAktif(i)}
              className={cn(
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-base",
                i === aktif && "bg-accent text-accent-foreground"
              )}
            >
              <Check className={cn("size-5 shrink-0 text-primary", s.id === deger ? "opacity-100" : "opacity-0")} />
              <span className="min-w-0 flex-1 truncate">{s.ad}</span>
              {s.ek && <span className="shrink-0 text-sm text-muted-foreground tabular">{s.ek}</span>}
            </li>
          ))}
          {sonuc.length === 0 && !yeniGoster && <li className="px-3 py-3 text-sm text-muted-foreground">Sonuç yok.</li>}
          {yeniGoster && (
            <li
              role="option"
              aria-selected={false}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => sec(sonuc.length)}
              onMouseEnter={() => setAktif(sonuc.length)}
              className={cn(
                "mt-1 flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-primary/50 px-3 py-2 text-base font-semibold text-accent-foreground",
                aktif === sonuc.length && "bg-accent"
              )}
            >
              <Plus className="size-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate">“{arama.trim()}” {yeniEtiketi}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
