"use client";
import * as React from "react";
import { CalendarDays, MapPin, Plus, Users } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { AppLink, useDurum } from "@/lib/uygulama";
import { fmtMilyon, planHesapla } from "@/lib/hesap";
import { DEMO_SEF_ID, PLANLAR, SANTIYELER, kullaniciBul, tarihMetni } from "@/lib/ornek-veri";
import { DurumRozeti } from "./ortak";

export function SantiyelerEkrani() {
  const { rol, fiyatlar } = useDurum();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const liste = rol === "sef" ? SANTIYELER.filter((s) => s.id === sefSantiye) : SANTIYELER;
  const finansGorur = rol !== "sef";

  return (
    <>
      <EkranBasligi
        baslik={rol === "sef" ? "Şantiyem" : "Şantiyeler"}
        aciklama={rol === "sef" ? "Size atanan şantiye" : `${liste.length} aktif şantiye`}
        sag={rol === "patron" && <Button><Plus />Yeni şantiye</Button>}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {liste.map((s) => {
          const ocak = planHesapla(PLANLAR[s.id] ?? [], fiyatlar).genelToplamKurus / 100;
          return (
            <Card key={s.id}>
              <CardContent className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-xl leading-tight font-semibold">{s.ad}</h2>
                    <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4" />{s.konum} · {s.tip}</div>
                  </div>
                  <DurumRozeti durum={s.durum} />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-sm"><span className="text-muted-foreground">İlerleme</span><span className="font-semibold">%{s.ilerleme}</span></div>
                  <Progress value={s.ilerleme} barClassName="bg-success" />
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {finansGorur && <Bilgi etiket="Sözleşme bedeli" deger={fmtMilyon(s.sozlesmeBedeli)} />}
                  {finansGorur && <Bilgi etiket="Harcanan" deger={`${fmtMilyon(s.harcanan)} (%${Math.round((s.harcanan / s.sozlesmeBedeli) * 100)})`} />}
                  {finansGorur && <Bilgi etiket="Ocak tahmini" deger={fmtMilyon(ocak)} vurgu />}
                  <Bilgi etiket="Şantiye şefi" deger={kullaniciBul(s.sefId)?.ad ?? "—"} />
                  <Bilgi etiket="Bugün sahada" deger={`${s.bugunIsci} işçi`} ikon={<Users className="size-4" />} />
                  <Bilgi etiket="Teslim" deger={tarihMetni(s.bitis).split(" ").slice(0, 2).join(" ") + " " + s.bitis.slice(0, 4)} ikon={<CalendarDays className="size-4" />} />
                </dl>
                <div className="grid grid-cols-2 gap-2">
                  <Button asChild variant="outline"><AppLink to="raporlar">Raporlar</AppLink></Button>
                  <Button asChild variant="outline"><AppLink to="plan">Ocak planı</AppLink></Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}

function Bilgi({ etiket, deger, vurgu, ikon }: { etiket: string; deger: string; vurgu?: boolean; ikon?: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{etiket}</dt>
      <dd className={vurgu ? "flex items-center gap-1.5 font-semibold text-primary" : "flex items-center gap-1.5 font-semibold"}>{ikon}{deger}</dd>
    </div>
  );
}
