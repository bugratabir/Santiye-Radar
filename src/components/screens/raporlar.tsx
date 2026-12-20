"use client";
import * as React from "react";
import { Camera, FileText, Landmark, MapPin, Plus, Users } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/select";
import { TarihFiltresi, TUM_TARIHLER, tarihUyar, type TarihFiltresiDegeri } from "@/components/tarih-filtresi";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { DEMO_SEF_ID, HAVA_ADLARI, SANTIYELER, kullaniciBul, santiyeBul, tarihMetni, type GunlukRapor } from "@/lib/ornek-veri";
import { acilEksik, eksikGunSayisi, santiyeMDurumu, uyumSeridi } from "@/lib/santiye-m";
import { HAVA_IKON, OrnekVeriNotu } from "./ortak";
import { AylikDefterPenceresi, SantiyeMAktarPenceresi, SantiyeMRozeti, SantiyeMSeridi, SeritAciklamasi } from "./santiye-m";

export function RaporlarEkrani() {
  const { rol, raporlar, calisilmayan } = useDurum();
  const bugun = useBugun();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId;
  const [filtre, setFiltre] = React.useState("hepsi");
  const [tarih, setTarih] = React.useState<TarihFiltresiDegeri>(TUM_TARIHLER);
  const [aktar, setAktar] = React.useState<GunlukRapor | null>(null);
  const [defter, setDefter] = React.useState<string | null>(null);
  const liste = raporlar.filter((r) => (rol === "sef" ? r.santiyeId === sefSantiye : filtre === "hepsi" || r.santiyeId === filtre) && tarihUyar(r.tarih, tarih, bugun));
  const uyumSantiyeleri = rol === "sef" ? SANTIYELER.filter((s) => s.id === sefSantiye) : SANTIYELER.filter((s) => filtre === "hepsi" || s.id === filtre);
  const defterSantiye = rol === "sef" ? sefSantiye : filtre === "hepsi" ? SANTIYELER[0].id : filtre;

  return (
    <>
      <EkranBasligi
        baslik={rol === "sef" ? "Raporlarım" : "Saha raporları"}
        aciklama="Şeflerin akşam gönderdiği günlük raporlar"
        sag={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDefter(defterSantiye ?? null)}><FileText />Aylık defter</Button>
            {rol !== "muhasebe" && <Button asChild><AppLink to="rapor"><Plus />Yeni rapor</AppLink></Button>}
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {rol !== "sef" && (
          <NativeSelect value={filtre} onChange={(e) => setFiltre(e.target.value)} aria-label="Şantiye filtresi" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler</option>
            {SANTIYELER.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        )}
        <TarihFiltresi deger={tarih} onChange={setTarih} />
      </div>

      {/* Şantiye-M uyumu: son 7 gün */}
      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Landmark className="size-5 text-primary" />Şantiye-M uyumu</CardTitle>
          <CardDescription>
            Bakanlığın elektronik şantiye defteri 1 Ocak 2026’dan beri zorunlu. En fazla 7 gün geriye kayıt girilebiliyor.
            {rol !== "muhasebe" && " Raporlu güne basınca Şantiye-M’e geçirirsiniz; raporsuz güne basınca çalışılmadı olarak işaretlenir."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {uyumSantiyeleri.map((s) => {
            const serit = uyumSeridi(s.id, raporlar, calisilmayan[s.id] ?? [], bugun);
            const eksik = eksikGunSayisi(serit);
            return (
              <div key={s.id}>
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0">
                    <span className="font-semibold">{s.ad}</span>
                    <span className="ml-2 text-xs text-muted-foreground">Ruhsat {s.ruhsatNo ?? "—"}</span>
                  </div>
                  {eksik === 0 ? <Badge variant="success">Eksik gün yok</Badge> : <Badge variant={acilEksik(serit) ? "danger" : "warning"}>{eksik} gün eksik{acilEksik(serit) ? " · süre doluyor" : ""}</Badge>}
                </div>
                <SantiyeMSeridi santiyeId={s.id} onRaporSec={rol === "muhasebe" ? undefined : setAktar} />
              </div>
            );
          })}
          <SeritAciklamasi />
        </CardContent>
      </Card>

      <div className="space-y-3">
        {liste.length === 0 && <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">Bu filtrelere uyan rapor yok.</p>}
        {liste.map((r) => {
          const H = HAVA_IKON[r.hava];
          const bekliyor = santiyeMDurumu(r, bugun).tur === "bekliyor";
          return (
            <Card key={r.id} className="border-border bg-card">
              <CardContent>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 className="text-lg font-semibold">{santiyeBul(r.santiyeId)?.ad}</h2>
                  <span className="text-sm text-muted-foreground">{tarihMetni(r.tarih)} · {r.saat}</span>
                </div>
                {r.mahal && <div className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground"><MapPin className="size-4" />{r.mahal}</div>}
                <p className="mt-2">{r.not}</p>
                {r.engel && !/^yok$/i.test(r.engel) && <p className="mt-1 text-sm"><span className="font-semibold">Engel:</span> {r.engel}</p>}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><Users className="size-4" />{r.isci} işçi</span>
                  <span className="inline-flex items-center gap-1.5"><H className="size-4" />{HAVA_ADLARI[r.hava]}{r.sicaklik !== undefined ? `, ${r.sicaklik} °C` : ""}</span>
                  <span className="inline-flex items-center gap-1.5"><Camera className="size-4" />{r.fotoSayisi} fotoğraf</span>
                  {!!r.dosyalar?.length && <span className="inline-flex items-center gap-1.5"><FileText className="size-4" />{r.dosyalar.length} rapor dosyası</span>}
                  <span>{kullaniciBul(r.sefId)?.ad}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <SantiyeMRozeti rapor={r} />
                  {bekliyor && rol !== "muhasebe" && <Button size="sm" onClick={() => setAktar(r)}><Landmark />Şantiye-M’e geçir</Button>}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <OrnekVeriNotu className="mt-6" />

      <SantiyeMAktarPenceresi rapor={aktar} acik={!!aktar} onKapat={() => setAktar(null)} />
      {defter && <AylikDefterPenceresi santiyeId={defter} acik={!!defter} onKapat={() => setDefter(null)} />}
    </>
  );
}
