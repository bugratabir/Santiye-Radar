"use client";
import * as React from "react";
import { Camera, FileText, Plus, Users } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/select";
import { AppLink, useDurum } from "@/lib/uygulama";
import { DEMO_SEF_ID, HAVA_ADLARI, SANTIYELER, kullaniciBul, santiyeBul, tarihMetni } from "@/lib/ornek-veri";
import { HAVA_IKON, OrnekVeriNotu } from "./ortak";

export function RaporlarEkrani() {
  const { rol, raporlar } = useDurum();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const [filtre, setFiltre] = React.useState("hepsi");
  const liste = raporlar.filter((r) => (rol === "sef" ? r.santiyeId === sefSantiye : filtre === "hepsi" || r.santiyeId === filtre));

  return (
    <>
      <EkranBasligi
        baslik={rol === "sef" ? "Raporlarım" : "Saha raporları"}
        aciklama="Şeflerin akşam gönderdiği günlük raporlar"
        sag={rol !== "muhasebe" && <Button asChild><AppLink to="rapor"><Plus />Yeni rapor</AppLink></Button>}
      />
      {rol !== "sef" && (
        <div className="mb-4 max-w-xs">
          <NativeSelect value={filtre} onChange={(e) => setFiltre(e.target.value)} aria-label="Şantiye filtresi">
            <option value="hepsi">Tüm şantiyeler</option>
            {SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        </div>
      )}
      <div className="space-y-3">
        {liste.length === 0 && <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">Bu şantiye için rapor yok.</p>}
        {liste.map((r) => {
          const H = HAVA_IKON[r.hava];
          return (
            <Card key={r.id} className="border-turuncu-cizgi bg-turuncu-yuzey">
              <CardContent>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 className="text-lg font-semibold">{santiyeBul(r.santiyeId)?.ad}</h2>
                  <span className="text-sm text-muted-foreground">{tarihMetni(r.tarih)} · {r.saat}</span>
                </div>
                <p className="mt-2">{r.not}</p>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-accent-foreground/80">
                  <span className="inline-flex items-center gap-1.5"><Users className="size-4" />{r.isci} işçi</span>
                  <span className="inline-flex items-center gap-1.5"><H className="size-4" />{HAVA_ADLARI[r.hava]}</span>
                  <span className="inline-flex items-center gap-1.5"><Camera className="size-4" />{r.fotoSayisi} fotoğraf</span>
                  {!!r.dosyalar?.length && <span className="inline-flex items-center gap-1.5"><FileText className="size-4" />{r.dosyalar.length} rapor dosyası</span>}
                  <span>{kullaniciBul(r.sefId)?.ad}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}
