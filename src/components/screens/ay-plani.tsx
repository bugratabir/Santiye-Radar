"use client";
/**
 * Yüklenen iş programından bir ayın planı: gün gün liste + işler ve maliyet.
 * Bugünden önceki günler soluk ve "bitti" işaretli görünür.
 */
import * as React from "react";
import { CalendarRange, CheckCircle2, CircleDot, FileSpreadsheet } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { fmtKurus, fmtSayi, fmtTL, planHesapla } from "@/lib/hesap";
import { santiyeBul } from "@/lib/ornek-veri";
import { useDepo } from "@/lib/depo";
import { planAl, planDeposu } from "@/lib/plan";
import {
  PROGRAM_TURU_ADLARI, ayAdi, ayAnahtari, ayinGunleri, gunDurumu, gundekiIsler, kisaTarih, programlariBul, tamamlanmaOrani,
  type AylikProgram, type Faaliyet,
} from "@/lib/is-programi";
import { cn } from "@/lib/utils";

/** Ayın günleri alt alta: geçmiş günler soluk + "bitti", bugün turuncu çerçeveli. */
export function GunGunListe({ program, bugun, sadeceIsGunleri = true, bugunuOrtala = false }: { program: AylikProgram; bugun: string; sadeceIsGunleri?: boolean; bugunuOrtala?: boolean }) {
  const bugunRef = React.useRef<HTMLLIElement>(null);
  // Pencerede açılınca bugünün satırına kaydır; geçmiş günler yukarıda soluk kalır
  React.useEffect(() => {
    if (!bugunuOrtala) return;
    const t = window.setTimeout(() => bugunRef.current?.scrollIntoView({ block: "center" }), 120);
    return () => window.clearTimeout(t);
  }, [bugunuOrtala, program.id, bugun]);
  const gunler = ayinGunleri(program.ay).map((g) => ({ ...g, isler: gundekiIsler(program.faaliyetler, g.iso) }));
  const gosterilen = sadeceIsGunleri ? gunler.filter((g) => g.isler.length > 0 || g.iso === bugun) : gunler;
  return (
    <ol className="space-y-1.5">
      {gosterilen.map((g) => {
        const d = gunDurumu(g.iso, bugun);
        return (
          <li
            key={g.iso}
            ref={d === "bugun" ? bugunRef : undefined}
            className={cn(
              "flex gap-3 rounded-xl border px-3 py-2.5",
              d === "bitti" && "border-transparent bg-muted/70 opacity-55",
              d === "bugun" && "border border-turuncu-cizgi bg-turuncu-yuzey",
              d === "gelecek" && "border-border bg-card"
            )}
          >
            <div className="w-12 shrink-0 text-center leading-tight">
              <div className={cn("font-display text-xl font-bold tabular", d === "bugun" && "text-primary")}>{g.gun}</div>
              <div className="text-[11px] text-muted-foreground">{g.haftaGunu.slice(0, 3)}</div>
            </div>
            <div className="min-w-0 flex-1 space-y-0.5 text-sm">
              {d === "bugun" && <div className="text-xs font-bold text-primary">BUGÜN</div>}
              {g.isler.length === 0 && <div className="text-muted-foreground">Planlı iş yok</div>}
              {g.isler.map((f) => (
                <div key={f.id} className={cn("flex items-start gap-1.5", d === "bitti" && "line-through decoration-muted-foreground/50")}>
                  {d === "bitti" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <CircleDot className={cn("mt-0.5 size-4 shrink-0", d === "bugun" ? "text-primary" : "text-celik")} />}
                  <span className="font-medium">{f.ad}</span>
                </div>
              ))}
            </div>
            {d === "bitti" && <span className="self-center text-xs font-semibold text-success">Bitti</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** İş listesi: her işin tarih aralığı, miktarı, bugüne kadarki oranı ve (varsa) maliyeti */
export function IsListesi({ faaliyetler, bugun, maliyetGoster = true }: { faaliyetler: Faaliyet[]; bugun: string; maliyetGoster?: boolean }) {
  return (
    <ul className="divide-y divide-turuncu-cizgi">
      {faaliyetler.map((f) => {
        const oran = Math.round(tamamlanmaOrani(f, bugun) * 100);
        return (
          <li key={f.id} className={cn("py-2.5", oran === 100 && "opacity-55")}>
            <div className="flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <div className="font-medium">{f.ad}</div>
                <div className="text-xs text-muted-foreground">
                  {kisaTarih(f.baslangic)}{f.bitis !== f.baslangic && ` – ${kisaTarih(f.bitis)}`}
                  {f.miktar ? ` · ${fmtSayi(f.miktar)} ${f.birim}` : ""}
                </div>
              </div>
              <div className="shrink-0 text-right">
                {maliyetGoster && <div className="font-semibold tabular">{f.maliyet ? fmtTL(f.maliyet) : "—"}</div>}
                <div className={cn("text-xs font-semibold", oran === 100 ? "text-success" : oran > 0 ? "text-primary" : "text-muted-foreground")}>
                  {oran === 100 ? "Bitti" : oran > 0 ? `%${oran}` : "Başlamadı"}
                </div>
              </div>
            </div>
            <Progress value={oran} className="mt-1.5 h-1.5 bg-secondary" barClassName={oran === 100 ? "bg-success" : "bg-chart-1"} />
          </li>
        );
      })}
    </ul>
  );
}

/** Şantiye kartındaki "{Ay} planı" butonunun açtığı pencere */
export function AyPlaniPenceresi({ santiyeId, acik, onKapat }: { santiyeId: string; acik: boolean; onKapat: () => void }) {
  const { programlar, fiyatlar, rol } = useDurum();
  const bugun = useBugun();
  const liste = programlariBul(programlar, santiyeId);
  const buAy = ayAnahtari(bugun);
  const varsayilan = liste.find((p) => p.ay === buAy)?.ay ?? liste.find((p) => p.ay > buAy)?.ay ?? liste[0]?.ay ?? buAy;
  const [ay, setAy] = React.useState(varsayilan);
  React.useEffect(() => { if (acik) setAy(varsayilan); }, [acik, varsayilan]);

  const program = liste.find((p) => p.ay === ay);
  const finans = rol !== "sef";
  const programMaliyeti = program?.faaliyetler.reduce((a, f) => a + (f.maliyet ?? 0), 0) ?? 0;
  const planlar = useDepo(planDeposu);
  const planSatirlari = planAl(santiyeId, ay, planlar);
  const planOzeti = planSatirlari.length ? planHesapla(planSatirlari, fiyatlar) : null;

  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-xl bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-celik-soft text-info-text"><CalendarRange className="size-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">{ayAdi(ay)} planı</DialogTitle>
            <DialogDescription>{santiyeBul(santiyeId)?.ad ?? "Şantiye"} · yüklenen iş programından</DialogDescription>
          </div>
        </div>

        <div className="space-y-4 px-5 py-4">
          {liste.length > 0 && (
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ay seçimi">
              {liste.map((p) => (
                <button
                  key={p.ay}
                  role="tab"
                  aria-selected={p.ay === ay}
                  onClick={() => setAy(p.ay)}
                  className={cn("h-10 rounded-lg border px-3.5 text-sm font-semibold", p.ay === ay ? "border-celik/20 bg-celik-soft text-info-text" : "border-yuzey-border bg-card")}
                >
                  {ayAdi(p.ay)}
                </button>
              ))}
            </div>
          )}

          {!program ? (
            <div className="rounded-xl border-2 border-dashed border-turuncu-cizgi bg-turuncu-yuzey p-5 text-center">
              <FileSpreadsheet className="mx-auto size-8 text-primary" />
              <p className="mt-2 font-semibold">Bu ay için iş programı yüklenmemiş</p>
              <p className="mt-1 text-sm text-muted-foreground">Excel, Primavera P6 veya MS Project dosyasını İş Programı ekranından yükleyin.</p>
              <AppLink to="isprogrami" className="mt-3 inline-flex h-11 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground" onClick={onKapat}>İş programı yükle</AppLink>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-xs text-muted-foreground">
                <FileSpreadsheet className="size-4 shrink-0 text-primary" />
                <span className="truncate">{program.dosyaAdi} · {PROGRAM_TURU_ADLARI[program.tur]} · {kisaTarih(program.yuklenme)} tarihinde yüklendi</span>
              </div>

              {finans && (programMaliyeti > 0 || planOzeti) && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {programMaliyeti > 0 && (
                    <div className="rounded-xl bg-celik-soft px-4 py-3 text-info-text">
                      <div className="text-xs opacity-80">İş programındaki maliyet</div>
                      <div className="font-display text-2xl font-bold tabular">{fmtTL(programMaliyeti)}</div>
                    </div>
                  )}
                  {planOzeti && (
                    <div className="rounded-xl bg-accent px-4 py-3 text-accent-foreground">
                      <div className="text-xs opacity-90">Gelecek ay planına göre ödenecek</div>
                      <div className="font-display text-2xl font-bold tabular">{fmtKurus(planOzeti.genelToplamKurus)}</div>
                      <div className="text-xs opacity-90">Malzeme {fmtKurus(planOzeti.malzemeKurus)} · İşçilik {fmtKurus(planOzeti.iscilikKurus)}</div>
                    </div>
                  )}
                </div>
              )}

              <section>
                <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Gün gün</h3>
                <GunGunListe program={program} bugun={bugun} bugunuOrtala />
              </section>

              <section className="rounded-xl border border-border bg-card px-4 py-2">
                <h3 className="pt-1 text-sm font-semibold text-foreground">İşler{finans && " ve maliyet"}</h3>
                <IsListesi faaliyetler={program.faaliyetler} bugun={bugun} maliyetGoster={finans} />
              </section>
              <p className="text-xs text-muted-foreground">Soluk günler bugünden öncedir ve bitmiş sayılır. İlerleme bu günlere göre hesaplanır.</p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
