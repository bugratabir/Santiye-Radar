"use client";
import * as React from "react";
import { CheckCircle2, FileSpreadsheet, Info } from "lucide-react";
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
  ONCEKI_DONEM, PROGRAM_TURU_ADLARI, ayAdi, ayAnahtari, kisaTarih, programdanHarcanan, programlariBul, santiyeIlerlemesi, sonrakiAy, tamamlanmaOrani,
} from "@/lib/is-programi";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";
import { GunGunListe, IsListesi } from "./ay-plani";
import { ProgramYukleyici } from "./is-programi-aktar";
import { TahminAciklamaButonu } from "./tahmin-aciklama";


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
      <Card className="mb-4 border-border bg-card">
        <CardContent>
          <div className="mb-2 text-sm font-semibold text-foreground">Yüklenen aylar</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {aylar.map((a) => {
              const p = yuklu.find((x) => x.ay === a);
              const secili = a === ay;
              return (
                <button key={a} onClick={() => setSecAy(a)} aria-pressed={secili}
                  className={cn("rounded-xl border-2 p-3 text-left", secili ? "border-celik/25 bg-celik-soft text-info-text" : "border-transparent bg-card")}>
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
              <Card className="border-border bg-card">
                <CardHeader><CardTitle>İşler{finans && " ve maliyet"}</CardTitle></CardHeader>
                <CardContent><IsListesi faaliyetler={program.faaliyetler} bugun={bugun} maliyetGoster={finans} /></CardContent>
              </Card>
            </>
          ) : (
            <Card className="border-2 border-dashed border-border bg-card">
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
            <CardHeader><CardTitle>Program yükle</CardTitle><CardDescription>Dosyadaki işler tarihlerine göre aylara bölünür, fiyat kartınızla eşleştirilip maliyeti hesaplanır ve ödeme vadesiyle nakit akışına düşer. Aynı aya yeni dosya yüklerseniz eskisinin yerine geçer.</CardDescription></CardHeader>
            <CardContent>
              <ProgramYukleyici santiyeId={santiyeId} onAktarildi={(ilkAy) => setSecAy(ilkAy)} />
              {finans && <TahminAciklamaButonu santiyeId={santiyeId} className="mt-3 w-full" />}
            </CardContent>
          </Card>

          {ilerleme && (
            <Card className="border-border bg-card">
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
