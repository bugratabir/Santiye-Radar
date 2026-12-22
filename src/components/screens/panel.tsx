"use client";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend, Cell, Area, AreaChart } from "recharts";
import { ArrowRight, Building2, Wallet, CalendarRange, HardHat, BarChart3, TrendingUp, ChevronDown, Camera, FolderOpen, Landmark, ListChecks, ShieldCheck, Sparkles, Tractor, Users } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { santiyeIlerlemesi } from "@/lib/is-programi";
import { nakitTahmini } from "@/lib/tahmin";
import { planDeposu } from "@/lib/plan";
import { fmtMilyon, fmtTL } from "@/lib/hesap";
import { AI_UYARILARI, AYLIK_HARCAMA, GELECEK_AY, TAHMIN_AYLARI, goreliGun, kullaniciBul, santiyeBul } from "@/lib/ornek-veri";
import { TahminAciklamaButonu } from "./tahmin-aciklama";
import { DurumRozeti, HAVA_IKON, OrnekVeriNotu, santiyeRengi, SeviyeIkonu } from "./ortak";
import { SantiyeMSeridi, useEksikGun } from "./santiye-m";
import { useGorevOzeti } from "./gorevler";
import { useSorunOzeti } from "./kalite";
import { useMakineOzeti } from "./makineler";
import { useKesinOdemeler } from "@/lib/odemeler";
import { NakitOzetKarti } from "./nakit";
import { donemAdi, sonrakiDonem } from "@/lib/hakedis";
import { useDepo } from "@/lib/depo";
import { dokumanDeposu, takipListesi } from "@/lib/dokuman";
import { Blok, DuzenDugmesi, PanelIzgara, usePanelDuzeni } from "./panel-duzen";

const kasimToplam = (() => {
  const k = AYLIK_HARCAMA[AYLIK_HARCAMA.length - 1];
  return (k.beton + k.demir + k.iscilik + k.diger) * 1_000_000;
})();

export function PanelEkrani() {
  const { fiyatlar, raporlar, santiyeler, programlar } = useDurum();
  const bugun = useBugun();
  const planlar = useDepo(planDeposu);
  const t = React.useMemo(() => nakitTahmini(fiyatlar, santiyeler, planlar, programlar), [fiyatlar, santiyeler, planlar, programlar]);
  const ocak = t.toplam[0];
  const fark = ((ocak - kasimToplam) / kasimToplam) * 100;
  const projeDurumlari = santiyeler.map((s) => ({ s, d: santiyeIlerlemesi(s, programlar, bugun) }));
  const toplamHarcama = projeDurumlari.reduce((a, { d }) => a + d.harcanan, 0);
  const ortalama = projeDurumlari.length ? Math.round(projeDurumlari.reduce((a, { d }) => a + d.ilerleme, 0) / projeDurumlari.length) : 0;
  const duzeni = usePanelDuzeni();
  const [grafikTuru, setGrafikTuru] = React.useState<"sutun" | "cizgi">("sutun");
  const harcamaTrend = AYLIK_HARCAMA.map((a) => ({ ay: a.ay, toplam: Math.round((a.beton + a.demir + a.iscilik + a.diger) * 100) / 100 }));
  const metrikler = [
    { ad: "Toplam proje", deger: String(santiyeler.length), not: "Kayıtlı şantiyeler", ikon: Building2 },
    { ad: "Toplam harcama", deger: fmtMilyon(toplamHarcama), not: "Tüm şantiyeler · TL", ikon: Wallet },
    { ad: "Gelecek ay planlanan harcama", deger: fmtMilyon(ocak), not: GELECEK_AY + " · KDV hariç", ikon: CalendarRange },
    { ad: "Ortalama proje ilerlemesi", deger: "%" + ortalama, not: "Harcama bazlı · fiziki ilerleme değil", ikon: HardHat },
  ];

  return (
    <>
      <EkranBasligi
        baslik="Genel bakış"
        aciklama="Harcamalarınızı, şantiyelerinizi ve dikkat gerektiren işleri takip edin."
        sag={<div className="flex flex-wrap gap-2"><DuzenDugmesi duzeni={duzeni} /><Button asChild><AppLink to="plan">Gelecek ay planı <ArrowRight /></AppLink></Button></div>}
      />

      <div className="mt-5" />
      <PanelIzgara duzeni={duzeni}>
      <Blok id="metrik" ad="Özet kartları" span={12}>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrikler.map(({ ad, deger, not, ikon: Ikon }) => (
          <Card key={ad} className="gap-0 py-4">
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Ikon className="size-5" /></span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-muted-foreground">{ad}</div>
                <div className="mt-1 text-[clamp(20px,2vw,28px)] leading-tight font-bold tracking-tight tabular">{deger}</div>
                <div className="mt-2 text-xs text-muted-foreground">{not}</div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      </Blok>

      <Blok id="trend" ad="Aylık harcama trendi" span={7}>
        <Card>
          <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Aylık harcama trendi</CardTitle>
              <CardDescription>Son 6 kayıtlı ay · gerçekleşen örnek harcama (milyon ₺)</CardDescription>
            </div>
            <div className="flex gap-1 rounded-xl bg-muted p-1" role="group" aria-label="Grafik türü">
              <Button size="sm" variant={grafikTuru === "cizgi" ? "default" : "ghost"} aria-pressed={grafikTuru === "cizgi"} onClick={() => setGrafikTuru("cizgi")}><TrendingUp />Çizgi</Button>
              <Button size="sm" variant={grafikTuru === "sutun" ? "default" : "ghost"} aria-pressed={grafikTuru === "sutun"} onClick={() => setGrafikTuru("sutun")}><BarChart3 />Sütun</Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64 sm:h-72" role="img" aria-label={harcamaTrend.map((a) => a.ay + ": " + a.toplam + " milyon TL").join(", ")}>
              <ResponsiveContainer width="100%" height="100%">
                {grafikTuru === "sutun" ? (
                  <BarChart data={harcamaTrend} margin={{ left: -12, right: 8, top: 12 }}>
                    <defs>
                      <linearGradient id="harcamaSoft" gradientUnits="objectBoundingBox" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="var(--chart-bar-top)" />
                        <stop offset="55%" stopColor="var(--chart-bar-mid)" />
                        <stop offset="100%" stopColor="var(--chart-bar-bottom)" />
                      </linearGradient>
                      <linearGradient id="harcamaSon" gradientUnits="objectBoundingBox" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="var(--chart-last-top)" />
                        <stop offset="55%" stopColor="var(--chart-last-mid)" />
                        <stop offset="100%" stopColor="var(--chart-last-bottom)" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                    <XAxis dataKey="ay" tickLine={false} axisLine={false} fontSize={12} tick={{ fill: "var(--muted-foreground)" }} />
                    <YAxis domain={[0, "auto"]} tickLine={false} axisLine={false} fontSize={12} tick={{ fill: "var(--muted-foreground)" }} tickFormatter={(v: number) => v + " Mn"} />
                    <Tooltip formatter={(v) => fmtMilyon(Number(v) * 1e6)} contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)" }} cursor={{ fill: "var(--muted)" }} />
                    <Bar dataKey="toplam" name="Harcama" radius={[8, 8, 0, 0]} maxBarSize={64} isAnimationActive={false}>
                      {harcamaTrend.map((a, i) => <Cell key={a.ay} fill={i === harcamaTrend.length - 1 ? "url(#harcamaSon)" : "url(#harcamaSoft)"} />)}
                    </Bar>
                  </BarChart>
                ) : (
                  <AreaChart data={harcamaTrend} margin={{ left: -12, right: 12, top: 12 }}>
                    <defs><linearGradient id="harcamaAlan" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stopColor="var(--chart-area)" stopOpacity={0.24} /><stop offset="100%" stopColor="var(--chart-area)" stopOpacity={0.035} /></linearGradient></defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                    <XAxis dataKey="ay" tickLine={false} axisLine={false} fontSize={12} tick={{ fill: "var(--muted-foreground)" }} />
                    <YAxis tickLine={false} axisLine={false} fontSize={12} tick={{ fill: "var(--muted-foreground)" }} tickFormatter={(v: number) => v + " Mn"} />
                    <Tooltip formatter={(v) => fmtMilyon(Number(v) * 1e6)} contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)" }} />
                    <Area type="monotone" dataKey="toplam" name="Harcama" fill="url(#harcamaAlan)" baseValue={0} stroke="var(--chart-1)" strokeWidth={3} dot={{ r: 4, fill: "var(--card)" }} isAnimationActive={false} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </Blok>
      <Blok id="ilerleme" ad="Projelerin ilerleme durumu" span={5}>
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-2">
            <div><CardTitle>Projelerin ilerleme durumu</CardTitle><CardDescription>Harcama / sözleşme veya keşif bedeli</CardDescription></div>
            <Button asChild variant="ghost" size="sm" className="text-primary"><AppLink to="santiyeler">Tümü <ArrowRight /></AppLink></Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {projeDurumlari.map(({ s, d }) => (
                <li key={s.id} className="py-4 first:pt-1 last:pb-1">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-sm font-semibold">{s.ad}</span>
                    <span className="shrink-0 text-sm font-semibold tabular">%{d.ilerleme}</span>
                  </div>
                  <Progress value={d.ilerleme} className="mt-3 h-2.5" barClassName="bg-chart-1" />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </Blok>

      <Blok id="nakit3" ad="Gelecek 3 ay nakit ihtiyacı" span={7}>
        <Card>
          <CardHeader>
            <CardTitle>Gelecek 3 ay nakit ihtiyacı</CardTitle>
            <CardDescription>İş planı ve iş programı × birim fiyat · KDV hariç</CardDescription>
            <p className="mt-1 text-sm text-muted-foreground">{GELECEK_AY} tahmini, Kasım harcamasından %{Math.abs(fark).toFixed(0)} {fark >= 0 ? "fazla" : "az"}.</p>
            <TahminAciklamaButonu className="mt-2 w-fit" />
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={t.grafik} margin={{ left: -10, right: 4, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="ay" tickLine={false} axisLine={false} fontSize={13} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v: number) => `${(v / 1e6).toFixed(0)} Mn`} />
                  <Tooltip formatter={(v, n) => [fmtTL(Number(v)), santiyeler.find((s) => s.id === String(n))?.ad ?? String(n)]} contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", background: "var(--card)" }} cursor={{ fill: "var(--muted)" }} />
                  {t.santiyeler.map(({ santiye: s }, i) => (
                    <Bar isAnimationActive={false} key={s.id} dataKey={s.id} stackId="a" fill={santiyeRengi(s.id)} radius={i === t.santiyeler.length - 1 ? [6, 6, 0, 0] : 0} maxBarSize={72} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[360px] text-left text-sm">
                <caption className="sr-only">Şantiye bazında üç aylık nakit tahmini</caption>
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="pb-2 font-medium">Şantiye</th>
                    {TAHMIN_AYLARI.map((ay) => <th key={ay} scope="col" className="pb-2 pl-3 text-right font-medium whitespace-nowrap">{ay.split(" ")[0]}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {t.santiyeler.map(({ santiye, aylar }) => (
                    <tr key={santiye.id} className="border-t">
                      <th scope="row" className="py-2.5 font-medium">
                        <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: santiyeRengi(santiye.id) }} />{santiye.ad}</span>
                      </th>
                      {aylar.map((tutar, i) => <td key={i} className={i === 0 ? "py-2.5 pl-3 text-right font-semibold tabular whitespace-nowrap" : "py-2.5 pl-3 text-right text-muted-foreground tabular whitespace-nowrap"}>{fmtMilyon(tutar)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </Blok>

      <Blok id="ai" ad="AI maliyet uyarıları" span={5}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles className="size-5 text-primary" />AI maliyet uyarıları</CardTitle>
            <CardDescription>Örnek uyarılar · öncelik sırasına göre</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {[...AI_UYARILARI].sort((a, b) => ({ risk: 0, dikkat: 1, bilgi: 2 }[a.seviye] - { risk: 0, dikkat: 1, bilgi: 2 }[b.seviye])).map((u) => (
                <li key={u.id} className={u.seviye === "risk" ? "rounded-xl border border-destructive/25 bg-destructive/5 p-3" : "rounded-xl border p-3"}>
                  <div className="flex gap-2.5">
                    <SeviyeIkonu seviye={u.seviye} className="mt-0.5" />
                    <div className="min-w-0">
                      <div className="mb-1 text-xs font-semibold text-muted-foreground">{u.seviye === "risk" ? "Kritik" : u.seviye === "dikkat" ? "Dikkat" : "Bilgi"}</div>
                      <div className="text-sm font-semibold">{u.baslik}</div>
                      {u.santiyeId && <div className="text-xs text-muted-foreground">{santiyeBul(u.santiyeId)?.ad}</div>}
                      {u.seviye === "risk" ? (
                        <><p className="mt-1.5 text-sm text-muted-foreground">{u.detay}</p><p className="mt-1.5 text-sm font-medium">Öneri: {u.oneri}</p></>
                      ) : (
                        <details className="group mt-2">
                          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">Detay ve öneri <ChevronDown className="size-4 transition-transform group-open:rotate-180" /></summary>
                          <p className="mt-2 text-sm text-muted-foreground">{u.detay}</p>
                          <p className="mt-1.5 text-sm font-medium">Öneri: {u.oneri}</p>
                        </details>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </Blok>
      <Blok id="nakitozet" ad="Nakit özeti" span={5}><NakitOzetKarti /></Blok>
      <Blok id="kesin" ad="Kesinleşen ödemeler" span={5}><KesinOdemelerKarti /></Blok>

      <Blok id="santiyeler" ad="Aktif şantiyeler" span={12}>
      <h2 className="mb-3 text-xl font-semibold">Aktif şantiyeler</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {projeDurumlari.map(({ s, d }) => {
          const bedel = s.sozlesmeBedeli * (s.paraBirimi === "TRY" ? 1 : (s.kur ?? 0));
          const butce = bedel > 0 ? Math.round((d.harcanan / bedel) * 100) : 0;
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
                <Satir etiket="Harcama bazlı ilerleme" deger={d.ilerleme} />
                <p className={butce > 100 ? "text-sm font-semibold text-destructive" : "text-sm text-muted-foreground"}>Bütçe kullanımı: %{butce}{butce > 100 && " · Bütçe aşıldı"}</p>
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
      </Blok>

      <Blok id="dagilim" ad="Aylık harcama dağılımı" span={6}>
        <Card>
          <CardHeader>
            <CardTitle>Aylık harcama dağılımı</CardTitle>
            <CardDescription>Beton, demir, işçilik ve diğer giderler · milyon ₺</CardDescription>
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
      </Blok>

      <Blok id="raporlar" ad="Son saha raporları" span={6}>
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
      </Blok>
      </PanelIzgara>
      <OrnekVeriNotu className="mt-6" />
    </>
  );
}

/** Şantiye kartında: Şantiye-M’in son 7 günü ve açık eksikler */
function SahaUyumu({ santiyeId }: { santiyeId: string }) {
  const eksikGun = useEksikGun(santiyeId);
  const g = useGorevOzeti(santiyeId);
  const sorun = useSorunOzeti(santiyeId);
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
      <AppLink to="kalite" className="flex items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground"><ShieldCheck className="size-4" />Kalite ve güvenlik</span>
        <span className="font-semibold">
          {sorun.acik ? <span className={sorun.acil ? "text-destructive" : "text-warning"}>{sorun.acik} açık sorun{sorun.acil > 0 && ` · ${sorun.acil} acil/yüksek`}</span> : <span className="text-success">Açık sorun yok</span>}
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
      <Progress value={deger} barClassName={uyari ? "bg-destructive" : etiket === "Harcama bazlı ilerleme" ? "bg-chart-1" : undefined} />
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
