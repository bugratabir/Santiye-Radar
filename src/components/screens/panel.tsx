"use client";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { ArrowRight, Camera, FolderOpen, Landmark, ListChecks, ShieldCheck, Sparkles, Tractor, Users } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { nakitTahmini } from "@/lib/tahmin";
import { fmtMilyon, fmtTL } from "@/lib/hesap";
import { AI_UYARILARI, AYLIK_HARCAMA, GELECEK_AY, SANTIYELER, TAHMIN_AYLARI, goreliGun, kullaniciBul, santiyeBul } from "@/lib/ornek-veri";
import { DurumRozeti, HAVA_IKON, OrnekVeriNotu, SANTIYE_RENK, SeviyeIkonu } from "./ortak";
import { SantiyeMSeridi, useEksikGun } from "./santiye-m";
import { useGorevOzeti } from "./gorevler";
import { useIsgOzeti } from "./isg";
import { useMakineOzeti } from "./makineler";
import { useKesinOdemeler } from "@/lib/odemeler";
import { donemAdi, sonrakiDonem } from "@/lib/hakedis";
import { useDepo } from "@/lib/depo";
import { dokumanDeposu, takipListesi } from "@/lib/dokuman";

const kasimToplam = (() => {
  const k = AYLIK_HARCAMA[AYLIK_HARCAMA.length - 1];
  return (k.beton + k.demir + k.iscilik + k.diger) * 1_000_000;
})();

export function PanelEkrani() {
  const { fiyatlar, raporlar } = useDurum();
  const bugun = useBugun();
  const t = React.useMemo(() => nakitTahmini(fiyatlar), [fiyatlar]);
  const ocak = t.toplam[0];
  const fark = ((ocak - kasimToplam) / kasimToplam) * 100;

  return (
    <>
      <EkranBasligi
        baslik={`${GELECEK_AY.split(" ")[0]} ayında ${fmtMilyon(ocak)} nakit gerekecek`}
        aciklama={`4 aktif şantiyenin iş planı × birim fiyat kartınız. Kasım harcamasından %${Math.abs(fark).toFixed(0)} ${fark >= 0 ? "fazla" : "az"}.`}
        sag={<Button asChild variant="outline"><AppLink to="plan">Planı düzenle <ArrowRight /></AppLink></Button>}
      />

      {/* Büyük rakamlar */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TAHMIN_AYLARI.map((ay, i) => (
          <Card key={ay} className={i === 0 ? "border-primary bg-primary text-primary-foreground" : ""}>
            <CardContent>
              <div className={i === 0 ? "text-sm font-medium opacity-90" : "text-sm font-medium text-muted-foreground"}>{ay} tahmini</div>
              <div className="mt-1 font-display text-[clamp(24px,4vw,34px)] leading-none font-bold tabular whitespace-nowrap">{fmtMilyon(t.toplam[i])}</div>
              <div className={i === 0 ? "mt-2 text-xs opacity-90" : "mt-2 text-xs text-muted-foreground"}>{i === 0 ? "Plan girildi" : "Plan eğilimine göre"}</div>
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardContent>
            <div className="text-sm font-medium text-muted-foreground">Kasım gerçekleşen</div>
            <div className="mt-1 font-display text-[clamp(24px,4vw,34px)] leading-none font-bold tabular whitespace-nowrap">{fmtMilyon(kasimToplam)}</div>
            <div className="mt-2 text-xs text-muted-foreground">Raporlar + faturalar</div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Gelecek 3 ay nakit ihtiyacı</CardTitle>
            <CardDescription>Şantiye bazlı, KDV hariç</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={t.grafik} margin={{ left: -10, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="ay" tickLine={false} axisLine={false} fontSize={13} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v: number) => `${(v / 1e6).toFixed(0)} Mn`} />
                  <Tooltip formatter={(v, n) => [fmtTL(Number(v)), santiyeBul(String(n))?.ad ?? String(n)]} contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--card)" }} cursor={{ fill: "var(--muted)" }} />
                  {SANTIYELER.map((s, i) => (
                    <Bar isAnimationActive={false} key={s.id} dataKey={s.id} stackId="a" fill={SANTIYE_RENK[s.id]} radius={i === SANTIYELER.length - 1 ? [6, 6, 0, 0] : 0} maxBarSize={72} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-4 divide-y">
              {t.santiyeler.map(({ santiye, aylar }) => (
                <li key={santiye.id} className="flex items-center gap-3 py-2.5">
                  <span className="size-3 shrink-0 rounded-sm" style={{ background: SANTIYE_RENK[santiye.id] }} />
                  <span className="flex-1 truncate text-sm font-medium">{santiye.ad}</span>
                  <span className="hidden w-24 text-right text-sm text-muted-foreground tabular sm:block">{fmtMilyon(aylar[1])}</span>
                  <span className="hidden w-24 text-right text-sm text-muted-foreground tabular sm:block">{fmtMilyon(aylar[2])}</span>
                  <span className="w-24 text-right text-sm font-semibold tabular whitespace-nowrap">{fmtMilyon(aylar[0])}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <div className="space-y-4">
        <KesinOdemelerKarti />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-primary" />AI maliyet uyarıları</CardTitle>
            <CardDescription>Raporlar ve planlar her akşam taranır</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {AI_UYARILARI.map((u) => (
                <li key={u.id} className="rounded-lg border p-3">
                  <div className="flex gap-2.5">
                    <SeviyeIkonu seviye={u.seviye} className="mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">{u.baslik}</div>
                      {u.santiyeId && <div className="text-xs text-muted-foreground">{santiyeBul(u.santiyeId)?.ad}</div>}
                      <p className="mt-1.5 text-sm text-muted-foreground">{u.detay}</p>
                      <p className="mt-1.5 text-sm font-medium">Öneri: {u.oneri}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        </div>
      </div>

      <h2 className="mt-8 mb-3 text-xl font-semibold">Aktif şantiyeler</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {SANTIYELER.map((s) => {
          const butce = Math.round((s.harcanan / s.sozlesmeBedeli) * 100);
          return (
            <Card key={s.id}>
              <CardContent className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-lg leading-tight font-semibold">{s.ad}</div>
                    <div className="text-sm text-muted-foreground">{s.konum} · {s.tip}</div>
                  </div>
                  <DurumRozeti durum={s.durum} />
                </div>
                <Satir etiket="İş ilerlemesi" deger={s.ilerleme} />
                <Satir etiket="Bütçe kullanımı" deger={butce} uyari={butce - s.ilerleme > 3} />
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5"><Users className="size-4" />Bugün {s.bugunIsci} işçi</span>
                  <span>Şef: {kullaniciBul(s.sefId)?.ad}</span>
                  <span>Son rapor: {s.sonRapor}</span>
                </div>
                <SahaUyumu santiyeId={s.id} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Aylık gerçekleşen harcama</CardTitle>
            <CardDescription>Tüm şantiyeler, milyon ₺</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={AYLIK_HARCAMA} margin={{ left: -20, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="ay" tickLine={false} axisLine={false} fontSize={13} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} />
                  <Tooltip formatter={(v) => `₺${String(v).replace(".", ",")} Mn`} contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--card)" }} cursor={{ fill: "var(--muted)" }} />
                  <Legend iconType="square" wrapperStyle={{ fontSize: 13 }} />
                  <Bar isAnimationActive={false} dataKey="beton" name="Beton" stackId="a" fill="var(--chart-1)" />
                  <Bar isAnimationActive={false} dataKey="demir" name="Demir" stackId="a" fill="var(--chart-2)" />
                  <Bar isAnimationActive={false} dataKey="iscilik" name="İşçilik" stackId="a" fill="var(--chart-4)" />
                  <Bar isAnimationActive={false} dataKey="diger" name="Diğer" stackId="a" fill="var(--chart-5)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Son saha raporları</CardTitle>
              <CardDescription>Şeflerin akşam gönderdikleri</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm"><AppLink to="raporlar">Tümü</AppLink></Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {raporlar.slice(0, 4).map((r) => {
                const H = HAVA_IKON[r.hava];
                return (
                  <li key={r.id} className="py-3">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-semibold">{santiyeBul(r.santiyeId)?.ad}</span>
                      <span className="ml-auto shrink-0 text-xs text-muted-foreground">{goreliGun(r.tarih, bugun)} {r.saat}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.not}</p>
                    <div className="mt-1.5 flex gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Users className="size-3.5" />{r.isci} işçi</span>
                      <span className="inline-flex items-center gap-1"><H className="size-3.5" /></span>
                      <span className="inline-flex items-center gap-1"><Camera className="size-3.5" />{r.fotoSayisi}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}

/** Şantiye kartında: Şantiye-M’in son 7 günü ve açık eksikler */
function SahaUyumu({ santiyeId }: { santiyeId: string }) {
  const eksikGun = useEksikGun(santiyeId);
  const g = useGorevOzeti(santiyeId);
  const isg = useIsgOzeti(santiyeId);
  const makine = useMakineOzeti(santiyeId);
  const makineRisk = makine.uyarilar.filter((u) => u.seviye === "risk");
  const makineEtiketleri = [...new Set((makineRisk.length ? makineRisk : makine.uyarilar).map((u) => u.kisa))].slice(0, 2);
  const bugun = useBugun();
  const belgeler = takipListesi(useDepo(dokumanDeposu).filter((d) => d.santiyeId === santiyeId), bugun);
  const dolan = belgeler.filter((t) => t.tur === "sure" && t.gun < 0).length;
  const yaklasan = belgeler.filter((t) => t.tur === "sure" && t.gun >= 0).length;
  const cevap = belgeler.filter((t) => t.tur === "cevap");
  const belgeParcalari = [
    dolan > 0 && <span key="d" className="text-destructive">{dolan} belgenin süresi doldu</span>,
    yaklasan > 0 && <span key="y" className="text-warning">{yaklasan} belge 30 günde doluyor</span>,
    cevap.length > 0 && <span key="c" className={cevap.some((t) => t.gun < 0) ? "text-destructive" : "text-warning"}>{cevap.length} yazı cevap bekliyor</span>,
  ].filter(Boolean);
  return (
    <div className="space-y-2 border-t pt-3">
      <AppLink to="raporlar" className="flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Landmark className="size-4" />Şantiye-M, son 7 gün</span>
        <span className={eksikGun ? "font-semibold text-destructive" : "font-semibold text-success"}>{eksikGun ? `${eksikGun} gün eksik` : "Tam"}</span>
      </AppLink>
      <SantiyeMSeridi santiyeId={santiyeId} kucuk />
      <AppLink to="gorevler" className="flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground"><ListChecks className="size-4" />Görevler ve eksikler</span>
        <span className="font-semibold">{g.acikEksik} açık eksik{g.gecikmis > 0 && <span className="text-destructive"> · {g.gecikmis} gecikmiş iş</span>}</span>
      </AppLink>
      <AppLink to="isg" className="flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground"><ShieldCheck className="size-4" />İSG kontrolü bugün</span>
        <span className="font-semibold">
          {isg.bugunYapildi ? <span className="text-success">Yapıldı</span> : <span className="text-warning">Yapılmadı</span>}
          {isg.sgkBekleyen > 0 && <span className="text-destructive"> · {isg.sgkBekleyen} kaza SGK’ya bildirilmedi</span>}
        </span>
      </AppLink>
      <AppLink to="dokumanlar" className="flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground"><FolderOpen className="size-4" />Belgeler</span>
        <span className="text-right font-semibold">
          {belgeParcalari.length ? belgeParcalari.flatMap((p, i) => (i ? [" · ", p] : [p])) : <span className="text-success">Güncel</span>}
        </span>
      </AppLink>
      {makine.sayi > 0 && (
        <AppLink to="makineler" className="flex items-center justify-between gap-2 text-sm">
          <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground"><Tractor className="size-4" />Makineler</span>
          <span className="text-right font-semibold">
            {makine.uyarilar.length
              ? <span className={makineRisk.length ? "text-destructive" : "text-warning"}>{makineEtiketleri.join(" · ")}{makine.uyarilar.length > makineEtiketleri.length && ` · ${makine.uyarilar.length - makineEtiketleri.length} uyarı daha`}</span>
              : <span className="text-success">{makine.sayi} makine, sorun yok</span>}
          </span>
        </AppLink>
      )}
    </div>
  );
}

function Satir({ etiket, deger, uyari }: { etiket: string; deger: number; uyari?: boolean }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-muted-foreground">{etiket}</span>
        <span className={uyari ? "font-semibold text-destructive tabular" : "font-semibold tabular"}>%{deger}</span>
      </div>
      <Progress value={deger} barClassName={uyari ? "bg-destructive" : etiket === "İş ilerlemesi" ? "bg-success" : undefined} />
    </div>
  );
}

/** Onaylı sipariş ve taşeron hakedişlerinden kesinleşen ödemeler: tahminin ne kadarı artık kesin */
function KesinOdemelerKarti() {
  const odemeler = useKesinOdemeler();
  const bugun = useBugun();
  const buAy = bugun.slice(0, 7);
  const gelecek = sonrakiDonem(buAy);
  const ay = (d: string) => donemAdi(d).split(" ")[0];
  const gruplar = [
    { ad: `${ay(buAy)} (kalan günler)`, l: odemeler.filter((o) => o.tarih.slice(0, 7) <= buAy) },
    { ad: ay(gelecek), l: odemeler.filter((o) => o.tarih.slice(0, 7) === gelecek) },
    { ad: "Daha sonra", l: odemeler.filter((o) => o.tarih.slice(0, 7) > gelecek) },
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Landmark className="size-5 text-primary" />Kesinleşen ödemeler</CardTitle>
        <CardDescription>Onaylı siparişler (teslim + vade) ve ödeme onayındaki taşeron hakedişleri, KDV dahil</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {gruplar.map((g) => (
            <li key={g.ad} className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-sm font-medium">{g.ad}<span className="ml-1.5 text-xs text-muted-foreground">{g.l.length} ödeme</span></span>
              <span className="font-semibold tabular whitespace-nowrap">{fmtMilyon(g.l.reduce((a, o) => a + o.tutarKurus, 0) / 100)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline"><AppLink to="satinalma">Satın alma</AppLink></Button>
          <Button asChild size="sm" variant="outline"><AppLink to="hakedis">Hakediş</AppLink></Button>
          <Button asChild size="sm" variant="ghost"><AppLink to="kasa">Kasa <ArrowRight /></AppLink></Button>
        </div>
      </CardContent>
    </Card>
  );
}
