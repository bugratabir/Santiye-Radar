"use client";
/** Para ekranlarının ortak parçaları: tutar girişi, şantiye seçici, kısa tarih, kutu. */
import * as React from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { sayiOku } from "@/lib/depo";
import { useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";

const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
export const kisaTarih = (iso?: string) => (iso ? `${Number(iso.slice(8, 10))} ${AYLAR[Number(iso.slice(5, 7)) - 1]} ${iso.slice(2, 4)}` : "");
export const tlMetni = (kurus: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(Math.round(kurus / 100));
export const kisaTL = (kurus: number) => {
  const tl = Math.abs(kurus / 100);
  const isaret = kurus < 0 ? "−" : "";
  const f = (n: number, k: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: k }).format(n);
  if (tl >= 999_950) return `${isaret}₺${f(tl / 1_000_000, 1)} Mn`;
  if (tl >= 1_000) return `${isaret}₺${f(tl / 1_000, 0)} B`;
  return `${isaret}₺${f(tl, 0)}`;
};

/** TL tutar girişi; değer kuruş olarak tutulur. Odak dışında biçimli görünür. */
export function TutarGirdisi({ kurus, onChange, className, ...props }: { kurus: number | undefined; onChange: (kurus: number) => void } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const [metin, setMetin] = React.useState<string | null>(null);
  const gorunen = metin ?? (kurus ? new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 2 }).format(kurus / 100) : "");
  return (
    <div className={cn("relative", className)}>
      <Input
        inputMode="decimal"
        value={gorunen}
        onFocus={() => setMetin(gorunen)}
        onChange={(e) => { setMetin(e.target.value); onChange(Math.round(sayiOku(e.target.value) * 100)); }}
        onBlur={() => setMetin(null)}
        className="pr-9 text-right tabular"
        {...props}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">₺</span>
    </div>
  );
}

/** Şantiye seçici: "Tüm şantiyeler" seçeneği isteğe bağlı */
export function SantiyeSecici({ deger, onChange, tumu = true, id }: { deger: string; onChange: (v: string) => void; tumu?: boolean; id?: string }) {
  const { santiyeler } = useDurum();
  return (
    <NativeSelect id={id} value={deger} onChange={(e) => onChange(e.target.value)} aria-label="Şantiye">
      {tumu && <option value="">Tüm şantiyeler</option>}
      {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
    </NativeSelect>
  );
}

export function useSantiyeAdi() {
  const { santiyeler } = useDurum();
  return (id?: string) => (id ? santiyeler.find((s) => s.id === id)?.ad ?? "" : "Genel");
}

/** Küçük rakam kutusu */
export function Kutu({ etiket, deger, alt, vurgu, className }: { etiket: string; deger: React.ReactNode; alt?: React.ReactNode; vurgu?: "iyi" | "kotu" | "uyari"; className?: string }) {
  return (
    <div className={cn("rounded-xl border bg-card p-4", className)}>
      <div className="text-sm text-muted-foreground">{etiket}</div>
      <div className={cn("mt-1 font-display text-2xl font-bold tabular", vurgu === "iyi" && "text-success", vurgu === "kotu" && "text-destructive", vurgu === "uyari" && "text-warning")}>{deger}</div>
      {alt && <div className="mt-0.5 text-xs text-muted-foreground">{alt}</div>}
    </div>
  );
}
