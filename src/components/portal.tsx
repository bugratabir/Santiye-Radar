"use client";
/**
 * İşveren / arsa sahibinin gördüğü salt okunur proje sayfası. Giriş istemez; yalnızca bağlantıda seçilen bölümler görünür.
 * Maliyet, kasa, taşeron fiyatları, stok ve iç uyarılar bu bileşene hiç gelmez.
 */
import * as React from "react";
import { Building2, CalendarDays, Camera, CheckCircle2, CircleDashed, FileText, Home, Loader, MessageCircle, Receipt, ShieldOff, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useDepo } from "@/lib/depo";
import { KATEGORI_ADI, dokumanDeposu, eskiRevizyon } from "@/lib/dokuman";
import { fmtKurus } from "@/lib/hesap";
import { EK_IS_DURUM_ADI, ekIsDeposu, hakedisDeposu, hakedisHesapla, donemAdi, sozlesmeBedeliKurus, sozlesmeDeposu } from "@/lib/hakedis";
import { programlariBul, type Faaliyet } from "@/lib/is-programi";
import { HAVA_ADLARI, kullaniciListesi, sirketBilgisi, goreliGun, gunFarki, santiyeBul } from "@/lib/ornek-veri";
import { DAIRE_ASAMALARI, DAIRE_PLANI, PORTAL_ROL_ADI, daireBilgisi, goruntulemeKaydet, katAsamasi, portalDeposu, type PortalBaglantisi } from "@/lib/portal";
import { useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { HAVA_IKON } from "./screens/ortak";

const uzunTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
};
const kisaTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
};
const waNumara = (tel: string) => "90" + tel.replace(/\D/g, "").replace(/^0/, "");

/** Bağlantı kodundan sayfa (Next: /portal?k=…, önizleme: #portal=…) */
export function PortalSayfasi({ kod: verilen }: { kod?: string }) {
  const [kod, setKod] = React.useState<string | null>(verilen ?? null);
  const [okundu, setOkundu] = React.useState(!!verilen);
  const tum = useDepo(portalDeposu);
  const sayildi = React.useRef(false);
  React.useEffect(() => {
    if (verilen) return;
    // Statik sayfada arama parametresi tarayıcıda okunur
    setKod(new URLSearchParams(window.location.search).get("k"));
    setOkundu(true);
  }, [verilen]);
  const b = tum.find((x) => x.kod === kod);
  React.useEffect(() => {
    if (b && !b.iptal && !sayildi.current) {
      sayildi.current = true;
      goruntulemeKaydet(b.kod);
    }
  }, [b]);
  if (!okundu) return <div className="grid min-h-dvh place-items-center text-muted-foreground"><Loader className="size-6 animate-spin" /></div>;
  if (!b || b.iptal) {
    return (
      <div className="grid min-h-dvh place-items-center bg-background p-6 text-center">
        <div className="max-w-sm">
          <ShieldOff className="mx-auto size-10 text-muted-foreground" />
          <h1 className="mt-3 text-xl font-bold">Bu bağlantı geçerli değil</h1>
          <p className="mt-1 text-muted-foreground">Bağlantı kapatılmış ya da hatalı yazılmış olabilir. Müteahhidinizden yeni bağlantı isteyin.</p>
        </div>
      </div>
    );
  }
  return <PortalGorunumu b={b} />;
}

export function PortalGorunumu({ b, onizleme }: { b: PortalBaglantisi; onizleme?: boolean }) {
  const { raporlar, programlar, santiyeler } = useDurum();
  const bugun = useBugun();
  const s = santiyeler.find((x) => x.id === b.santiyeId) ?? santiyeBul(b.santiyeId);
  const patron = kullaniciListesi().find((k) => k.rol === "patron");
  const var_ = (x: PortalBaglantisi["bolumler"][number]) => b.bolumler.includes(x);
  if (!s) return null;
  // Fiziksel iş ilerlemesi. Harcamadan hesaplanan oran (bütçe kullanımı) maliyet bilgisi olduğu için portala çıkmaz.
  const ilerleme = s.ilerleme;
  const sure = Math.min(100, Math.max(0, Math.round((gunFarki(s.baslangic, bugun) / Math.max(1, gunFarki(s.baslangic, s.bitis))) * 100)));
  const soru = `Merhaba ${patron?.ad ?? ""}, ${s.ad} hakkında bir sorum var: `;

  return (
    <div className={cn("bg-background", !onizleme && "min-h-dvh")}>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary font-display text-lg font-bold text-primary-foreground">{sirketBilgisi().kisaAd.slice(0, 1)}</span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate font-semibold">{sirketBilgisi().kisaAd}</div>
            <div className="truncate text-xs text-muted-foreground">Proje durumu · {b.kisi}</div>
          </div>
          <Badge variant="secondary">{PORTAL_ROL_ADI[b.rol]}</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        <div>
          <h1 className="text-2xl leading-tight font-bold text-balance">{s.ad}</h1>
          <p className="text-muted-foreground">{s.konum} · {s.tip}</p>
        </div>

        {b.not && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent>
              <div className="text-sm font-semibold">Not · {patron?.ad}{b.notTarihi && <span className="font-normal text-muted-foreground"> · {goreliGun(b.notTarihi, bugun)}</span>}</div>
              <p className="mt-1 text-[15px] leading-relaxed">{b.not}</p>
            </CardContent>
          </Card>
        )}

        {var_("ilerleme") && (
          <Bolum baslik="İlerleme" ikon={Building2}>
            <div className="flex items-end justify-between gap-3">
              <div className="font-display text-4xl font-bold tabular">%{ilerleme}</div>
              <div className="pb-1 text-right text-sm text-muted-foreground">Geçen süre: %{sure}</div>
            </div>
            <Progress value={ilerleme} className="mt-2 h-3" />
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl border p-2.5"><dt className="text-xs text-muted-foreground">Başlangıç</dt><dd className="font-semibold">{uzunTarih(s.baslangic)}</dd></div>
              <div className="rounded-xl border p-2.5"><dt className="text-xs text-muted-foreground">Planlanan teslim</dt><dd className="font-semibold">{uzunTarih(s.bitis)}</dd></div>
            </dl>
          </Bolum>
        )}

        {var_("program") && <ProgramBolumu santiyeId={s.id} bugun={bugun} programlar={programlar} />}

        {var_("daireler") && b.daireler?.length && DAIRE_PLANI[s.id] ? <DaireBolumu b={b} teslim={s.bitis} /> : null}

        {var_("hakedis") && <HakedisBolumu santiyeId={s.id} />}

        {var_("saha") && (
          <Bolum baslik="Sahadan son günler" ikon={Users}>
            <ul className="divide-y">
              {raporlar.filter((r) => r.santiyeId === s.id).sort((x, y) => y.tarih.localeCompare(x.tarih)).slice(0, 6).map((r) => {
                const H = HAVA_IKON[r.hava];
                return (
                  <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-24 shrink-0 font-semibold">{goreliGun(r.tarih, bugun)}</span>
                    <span className="inline-flex flex-1 items-center gap-1.5"><Users className="size-4 text-muted-foreground" />{r.isci} kişi çalıştı</span>
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground"><H className="size-4" />{HAVA_ADLARI[r.hava]}</span>
                  </li>
                );
              })}
            </ul>
          </Bolum>
        )}

        {var_("fotograf") && (
          <Bolum baslik="Fotoğraflar" ikon={Camera}>
            {b.fotolar.length === 0
              ? <p className="text-sm text-muted-foreground">Henüz fotoğraf paylaşılmadı.</p>
              : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {b.fotolar.map((f) => (
                    <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="group block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.url} alt={f.aciklama ?? "Şantiye fotoğrafı"} className="aspect-square w-full rounded-lg border object-cover" />
                      <span className="mt-1 block text-xs text-muted-foreground">{kisaTarih(f.tarih)}{f.aciklama && ` · ${f.aciklama}`}</span>
                    </a>
                  ))}
                </div>
              )}
          </Bolum>
        )}

        {var_("belgeler") && <BelgeBolumu b={b} />}

        <Card>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Sorunuz mu var?</div>
              <div className="text-sm text-muted-foreground">{patron?.ad} · {sirketBilgisi().kisaAd}</div>
            </div>
            {patron && (
              <Button asChild><a href={`https://wa.me/${waNumara(patron.telefon)}?text=${encodeURIComponent(soru)}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp’tan yazın</a></Button>
            )}
          </CardContent>
        </Card>
        <p className="pb-4 text-center text-xs text-muted-foreground">Bu sayfa {sirketBilgisi().ad} tarafından salt okunur olarak paylaşıldı. ŞantiyeRadar</p>
      </main>
    </div>
  );
}

function Bolum({ baslik, ikon: I, children }: { baslik: string; ikon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent>
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><I className="size-5 text-primary" />{baslik}</h2>
        {children}
      </CardContent>
    </Card>
  );
}

function ProgramBolumu({ santiyeId, bugun, programlar }: { santiyeId: string; bugun: string; programlar: ReturnType<typeof useDurum>["programlar"] }) {
  const isler = programlariBul(programlar, santiyeId).flatMap((p) => p.faaliyetler);
  const suren = isler.filter((f) => f.baslangic <= bugun && bugun <= f.bitis);
  const sirada = isler.filter((f) => f.baslangic > bugun && gunFarki(bugun, f.baslangic) <= 30).sort((a, c) => a.baslangic.localeCompare(c.baslangic)).slice(0, 4);
  const biten = isler.filter((f) => f.bitis < bugun && gunFarki(f.bitis, bugun) <= 21).sort((a, c) => c.bitis.localeCompare(a.bitis)).slice(0, 4);
  // Program yüklenmemişse bölüm hiç görünmez
  if (!suren.length && !sirada.length && !biten.length) return null;
  return (
    <Bolum baslik="İş programı" ikon={CalendarDays}>
      <div className="space-y-4">
        <ProgramListesi baslik="Şu an yapılanlar" l={suren} tur="suren" />
        <ProgramListesi baslik="Sırada" l={sirada} tur="sirada" />
        <ProgramListesi baslik="Son biten işler" l={biten} tur="biten" />
      </div>
    </Bolum>
  );
}

function ProgramListesi({ baslik, l, tur }: { baslik: string; l: Faaliyet[]; tur: "suren" | "sirada" | "biten" }) {
  if (!l.length) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold text-muted-foreground">{baslik}</h3>
      <ul className="mt-1 space-y-1.5">
        {l.map((f) => (
          <li key={f.id + f.baslangic} className="flex items-start gap-2 text-sm">
            {tur === "biten" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : tur === "suren" ? <Loader className="mt-0.5 size-4 shrink-0 text-primary" /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
            <span className="flex-1">{f.ad}</span>
            <span className="shrink-0 text-muted-foreground">{f.baslangic === f.bitis ? kisaTarih(f.baslangic) : `${kisaTarih(f.baslangic)} – ${kisaTarih(f.bitis)}`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DaireBolumu({ b, teslim }: { b: PortalBaglantisi; teslim: string }) {
  const daireler = (b.daireler ?? []).map((no) => daireBilgisi(b.santiyeId, no)).filter((d): d is NonNullable<typeof d> => !!d);
  const katlar = [...new Set(daireler.map((d) => d.kat))].sort((a, c) => a - c);
  return (
    <Bolum baslik={`Size düşen daireler (${daireler.length})`} ikon={Home}>
      <p className="-mt-1 mb-3 text-sm text-muted-foreground">Planlanan teslim: {uzunTarih(teslim)}</p>
      <ul className="space-y-3">
        {katlar.map((k) => {
          const a = katAsamasi(b.santiyeId, k);
          const bu = daireler.filter((d) => d.kat === k);
          const durum = a.biten >= DAIRE_ASAMALARI.length ? "Teslime hazır" : a.suruyor ? `${DAIRE_ASAMALARI[a.biten]} sürüyor` : a.biten ? `${DAIRE_ASAMALARI[a.biten - 1]} bitti` : "Başlamadı";
          return (
            <li key={k}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-semibold">{k}. kat · {bu.map((d) => `Daire ${d.no}`).join(", ")}</span>
                <span className={cn("text-xs", a.biten || a.suruyor ? "font-semibold text-foreground" : "text-muted-foreground")}>{durum}</span>
              </div>
              <div className="text-xs text-muted-foreground">{bu.map((d) => `${d.tip}, ${d.m2} m²`).join(" · ")}</div>
              <ol className="mt-1.5 flex gap-1" aria-label={`${k}. kat aşamaları`}>
                {DAIRE_ASAMALARI.map((x, i) => (
                  <li key={x} title={x} className={cn("h-2 flex-1 rounded-full", i < a.biten ? "bg-success" : i === a.biten && a.suruyor ? "bg-primary" : "bg-secondary")} />
                ))}
              </ol>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {DAIRE_ASAMALARI.map((x, i) => <span key={x}>{i + 1}. {x}</span>)}
      </div>
    </Bolum>
  );
}

function HakedisBolumu({ santiyeId }: { santiyeId: string }) {
  const sozlesmeler = useDepo(sozlesmeDeposu).filter((x) => x.taraf === "isveren" && x.santiyeId === santiyeId);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  if (!sozlesmeler.length) return null;
  return (
    <>
      {sozlesmeler.map((s) => {
        const l = hakedisler.filter((h) => h.sozlesmeId === s.id && h.durum !== "taslak").sort((a, c) => c.no - a.no);
        const son = l[0] ? hakedisHesapla(s, l[0], hakedisler, ekIsler) : null;
        const bedel = sozlesmeBedeliKurus(s, ekIsler);
        const ek = ekIsler.filter((e) => e.sozlesmeId === s.id && e.durum !== "reddedildi");
        return (
          <Bolum key={s.id} baslik="Hakedişler" ikon={Receipt}>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-xl border p-2.5"><div className="text-xs text-muted-foreground">Sözleşme bedeli (KDV hariç)</div><div className="font-semibold tabular">{fmtKurus(bedel.toplam)}</div></div>
              <div className="rounded-xl border p-2.5"><div className="text-xs text-muted-foreground">Hakedişe bağlanan</div><div className="font-semibold tabular">{son ? `%${son.gerceklesme.toFixed(1).replace(".", ",")}` : "–"}</div></div>
            </div>
            <ul className="mt-3 divide-y">
              {l.map((h) => {
                const r = hakedisHesapla(s, h, hakedisler, ekIsler);
                return (
                  <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{h.no} no’lu hakediş · {donemAdi(h.donem)}</span>
                      <span className="block text-xs text-muted-foreground">İmalat {fmtKurus(r.brut)} + KDV · kesintiler sonrası {fmtKurus(r.net)}</span>
                    </span>
                    <Badge variant={h.durum === "odendi" ? "success" : "warning"}>{h.durum === "odendi" ? "Ödendi" : "Onayınızda"}</Badge>
                  </li>
                );
              })}
            </ul>
            {ek.length > 0 && (
              <div className="mt-3">
                <h3 className="text-sm font-semibold text-muted-foreground">Ek işler</h3>
                <ul className="mt-1 divide-y">
                  {ek.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{e.aciklama}</span>
                        <span className="block text-xs text-muted-foreground">{e.miktar} {e.birim} · {fmtKurus(Math.round(e.miktar * e.birimFiyat * 100))} + KDV</span>
                      </span>
                      <Badge variant={e.durum === "onaylandi" ? "success" : "warning"}>{e.durum === "teklif" ? "Onayınızı bekliyor" : EK_IS_DURUM_ADI[e.durum]}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Bolum>
        );
      })}
    </>
  );
}

function BelgeBolumu({ b }: { b: PortalBaglantisi }) {
  const tum = useDepo(dokumanDeposu);
  const l = tum
    .filter((d) => d.santiyeId === b.santiyeId && b.belgeKategorileri.includes(d.kategori) && !eskiRevizyon(d, tum) && !d.yenilendi)
    .sort((a, c) => a.kategori.localeCompare(c.kategori) || c.tarih.localeCompare(a.tarih));
  return (
    <Bolum baslik="Belgeler" ikon={FileText}>
      {!l.length ? <p className="text-sm text-muted-foreground">Paylaşılan belge yok.</p> : (
        <ul className="divide-y">
          {l.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2 text-sm">
              <FileText className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{d.ad}{d.revizyon !== undefined && <span className="font-normal text-muted-foreground"> · R{d.revizyon}</span>}</span>
                <span className="block text-xs text-muted-foreground">{KATEGORI_ADI[d.kategori]} · {kisaTarih(d.tarih)}{d.bitis && ` · geçerlilik ${kisaTarih(d.bitis)}`}</span>
              </span>
              {d.url
                ? <Button asChild size="sm" variant="outline"><a href={d.url} target="_blank" rel="noopener noreferrer">Aç</a></Button>
                : <span className="text-xs text-muted-foreground">Örnek</span>}
            </li>
          ))}
        </ul>
      )}
    </Bolum>
  );
}
