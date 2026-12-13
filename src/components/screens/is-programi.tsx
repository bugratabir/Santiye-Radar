"use client";
import * as React from "react";
import { CheckCircle2, FileSpreadsheet, FileUp, Info, Loader2, Upload } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { useBugun, useDurum } from "@/lib/uygulama";
import { fmtMilyon, fmtTL } from "@/lib/hesap";
import { DEMO_SEF_ID, kullaniciBul } from "@/lib/ornek-veri";
import {
  ONCEKI_DONEM, PROGRAM_TURU_ADLARI, ayAdi, ayAnahtari, kisaTarih, ornekProgramUret, programdanHarcanan, programlariBul, santiyeIlerlemesi, sonrakiAy, tamamlanmaOrani,
  type ProgramTuru,
} from "@/lib/is-programi";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";
import { GunGunListe, IsListesi } from "./ay-plani";

const UZANTI: Record<ProgramTuru, string> = { excel: ".xlsx,.xls,.csv", primavera: ".xml,.xer", msproject: ".xml,.mpp" };

export function IsProgramiEkrani() {
  const { rol, santiyeler, programlar, programEkle } = useDurum();
  const bugun = useBugun();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const liste = rol === "sef" ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;
  const [santiyeId, setSantiyeId] = React.useState(rol === "sef" ? sefSantiye : "s1");
  React.useEffect(() => { if (rol === "sef") setSantiyeId(sefSantiye); }, [rol, sefSantiye]);

  const santiye = santiyeler.find((s) => s.id === santiyeId);
  const yuklu = programlariBul(programlar, santiyeId);
  const buAy = ayAnahtari(bugun);
  // Görünen ay şeridi: geçen ay, bu ay ve sonraki 2 ay
  const aylar = [-1, 0, 1, 2].map((n) => sonrakiAy(buAy, n));
  const [secAy, setSecAy] = React.useState<string | null>(null);
  const ay = secAy ?? (yuklu.find((p) => p.ay === buAy)?.ay ?? yuklu[0]?.ay ?? buAy);
  const program = yuklu.find((p) => p.ay === ay);

  // Yükleme formu
  const [tur, setTur] = React.useState<ProgramTuru>("excel");
  const [yukAy, setYukAy] = React.useState(buAy);
  const [durum, setDurum] = React.useState<"bos" | "okunuyor">("bos");
  const dosyaRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => setYukAy(buAy), [buAy]);

  const yukle = (dosyaAdi: string) => {
    setDurum("okunuyor");
    window.setTimeout(() => {
      programEkle(ornekProgramUret(santiyeId, yukAy, tur, dosyaAdi, bugun));
      setSecAy(yukAy);
      setDurum("bos");
    }, 1200);
  };

  const finans = rol !== "sef";
  const ilerleme = santiye ? santiyeIlerlemesi(santiye, programlar, bugun) : null;
  const programHarcanan = programdanHarcanan(programlar, santiyeId, bugun);
  const ayIlerleme = program ? Math.round((program.faaliyetler.reduce((a, f) => a + tamamlanmaOrani(f, bugun), 0) / Math.max(1, program.faaliyetler.length)) * 100) : 0;

  return (
    <>
      <EkranBasligi baslik="İş programı" aciklama="Aylık iş programını yükleyin; ilerleme gün gün hesaplansın" />

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="space-y-2">
          <Label htmlFor="ip-santiye">Şantiye</Label>
          <NativeSelect id="ip-santiye" value={santiyeId} onChange={(e) => { setSantiyeId(e.target.value); setSecAy(null); }} disabled={rol === "sef"}>
            {liste.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        </div>
      </div>

      {/* Hangi aylar yüklü */}
      <Card className="mb-4 border-turuncu-cizgi bg-turuncu-yuzey">
        <CardContent>
          <div className="mb-2 text-sm font-semibold text-accent-foreground">Yüklenen aylar</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {aylar.map((a) => {
              const p = yuklu.find((x) => x.ay === a);
              const secili = a === ay;
              return (
                <button key={a} onClick={() => setSecAy(a)} aria-pressed={secili}
                  className={cn("rounded-xl border-2 p-3 text-left", secili ? "border-celik bg-celik text-celik-foreground" : "border-transparent bg-card")}>
                  <div className="font-semibold">{ayAdi(a)}</div>
                  <div className={cn("mt-0.5 flex items-center gap-1 text-xs", secili ? "text-celik-foreground/85" : p ? "text-success" : "text-muted-foreground")}>
                    {p ? <><CheckCircle2 className="size-3.5" />{PROGRAM_TURU_ADLARI[p.tur]}</> : "Yüklenmedi"}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          {program ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>{ayAdi(ay)} · gün gün</CardTitle>
                  <CardDescription className="flex items-center gap-1.5"><FileSpreadsheet className="size-4 text-primary" />{program.dosyaAdi} · {kisaTarih(program.yuklenme)} tarihinde yüklendi</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <div className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">Bu ayın planlı işleri</span><span className="font-semibold">%{ayIlerleme} tamamlandı</span></div>
                    <Progress value={ayIlerleme} barClassName="bg-success" />
                  </div>
                  <GunGunListe program={program} bugun={bugun} />
                </CardContent>
              </Card>
              <Card className="border-turuncu-cizgi bg-turuncu-yuzey">
                <CardHeader><CardTitle>İşler{finans && " ve maliyet"}</CardTitle></CardHeader>
                <CardContent><IsListesi faaliyetler={program.faaliyetler} bugun={bugun} maliyetGoster={finans} /></CardContent>
              </Card>
            </>
          ) : (
            <Card className="border-2 border-dashed border-turuncu-cizgi bg-turuncu-yuzey">
              <CardContent className="py-6 text-center">
                <FileSpreadsheet className="mx-auto size-10 text-primary" />
                <p className="mt-2 text-lg font-semibold">{ayAdi(ay)} için program yüklenmedi</p>
                <p className="mt-1 text-sm text-muted-foreground">Sağdaki alandan bu ayın dosyasını yükleyin.</p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Program yükle</CardTitle><CardDescription>Her ay için ayrı dosya yükleyebilirsiniz. Aynı aya yeni dosya yüklerseniz eskisinin yerine geçer.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1" role="radiogroup" aria-label="Dosya türü">
                {(Object.keys(PROGRAM_TURU_ADLARI) as ProgramTuru[]).map((t) => (
                  <button key={t} role="radio" aria-checked={tur === t} onClick={() => setTur(t)}
                    className={cn("h-11 rounded-lg px-1 text-xs font-semibold text-muted-foreground sm:text-sm", tur === t && "bg-celik text-celik-foreground shadow-sm")}>
                    {PROGRAM_TURU_ADLARI[t]}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                <Label htmlFor="ip-ay">Hangi ayın programı?</Label>
                <NativeSelect id="ip-ay" value={yukAy} onChange={(e) => setYukAy(e.target.value)}>
                  {aylar.map((a) => <option key={a} value={a}>{ayAdi(a)}{yuklu.some((p) => p.ay === a) ? " (yüklü, yenilenir)" : ""}</option>)}
                </NativeSelect>
              </div>
              <input ref={dosyaRef} type="file" accept={UZANTI[tur]} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) yukle(f.name); e.target.value = ""; }} />
              <Button size="xl" className="w-full" onClick={() => dosyaRef.current?.click()} disabled={durum === "okunuyor"}>
                {durum === "okunuyor" ? <Loader2 className="animate-spin" /> : <Upload />}
                {durum === "okunuyor" ? "Dosya okunuyor…" : "Dosya seç ve yükle"}
              </Button>
              <Button variant="link" className="h-auto w-full p-0" onClick={() => yukle(tur === "excel" ? `ornek-${yukAy}.xlsx` : `ornek-${yukAy}.xml`)}>Örnek dosyayla dene</Button>
              <p className="flex gap-2 text-xs text-muted-foreground"><FileUp className="size-4 shrink-0" />Desteklenen: Excel (.xlsx), Primavera P6 (.xml, .xer), MS Project (.xml). Aşama 1’de dosya okunmaz, örnek işler eklenir.</p>
            </CardContent>
          </Card>

          {ilerleme && (
            <Card className="border-turuncu-cizgi bg-turuncu-yuzey">
              <CardHeader><CardTitle>Şantiye ilerlemesi</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <div className="mb-1 flex justify-between"><span className="text-muted-foreground">Genel ilerleme</span><span className="font-display text-2xl font-bold">%{ilerleme.ilerleme}</span></div>
                  <Progress value={ilerleme.ilerleme} barClassName="bg-success" />
                </div>
                {finans && santiye && (
                  <dl className="space-y-1.5">
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{santiye.bedelTuru === "sozlesme" ? "Sözleşme bedeli" : "Keşif tutarı"}</dt><dd className="font-semibold tabular">{fmtMilyon(santiye.sozlesmeBedeli, santiye.paraBirimi)}</dd></div>
                    {ONCEKI_DONEM[santiyeId] && <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{ONCEKI_DONEM[santiyeId].aciklama}</dt><dd className="font-semibold tabular">{fmtMilyon(ONCEKI_DONEM[santiyeId].tutar)}</dd></div>}
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Programa göre bugüne kadar</dt><dd className="font-semibold tabular">{fmtTL(Math.round(programHarcanan))}</dd></div>
                  </dl>
                )}
                <p className="flex gap-2 text-xs text-muted-foreground">
                  <Info className="size-4 shrink-0" />
                  {santiye?.harcamaKaynagi === "is-programi"
                    ? "Bu şantiyede harcama iş programından alınıyor: her işin bugüne kadar geçen günleri oranında tutarı harcanmış sayılır."
                    : "Bu şantiyede harcama elle giriliyor. Program yalnızca gün gün takip için kullanılır."}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}
