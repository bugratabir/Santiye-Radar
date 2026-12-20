"use client";
import * as React from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, FileText, Pencil, Plus, Trash2, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { useBugun, useDurum } from "@/lib/uygulama";
import { sayiOku, useDepo } from "@/lib/depo";
import { fmtKurus, fmtMilyon } from "@/lib/hesap";
import { bugunISO, santiyeBul } from "@/lib/ornek-veri";
import { useKesinOdemeler } from "@/lib/odemeler";
import { acikHakedisler, ekIsDeposu, hakedisDeposu, sozlesmeDeposu } from "@/lib/hakedis";
import {
  CARI_TUR_ADI, KATEGORILER, MERKEZ, ODEME_ARACI, ORNEK_YAKLASAN, YON_ADI, acilisAyarla, cariBakiyesi, cariDeposu, hareketEkle, hareketSil, kasaBakiyeleri, kasaDeposu,
  type Cari, type CariTur, type KasaHareketi, type KasaYon, type OdemeAraci,
} from "@/lib/kasa";
import { cn } from "@/lib/utils";

const kisaTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
};
const hesapAdi = (h?: string) => (!h ? "—" : h === MERKEZ ? "Merkez kasa / banka" : santiyeBul(h)?.ad ?? "Şantiye kasası");

type Taslak = Partial<Omit<KasaHareketi, "id">> & { yon: KasaYon };

export function KasaEkrani() {
  const { santiyeler } = useDurum();
  const bugun = useBugun();
  const { acilis, hareketler } = useDepo(kasaDeposu);
  const cariler = useDepo(cariDeposu);
  const sozlesmeler = useDepo(sozlesmeDeposu);
  const hakedisler = useDepo(hakedisDeposu);
  const ekIsler = useDepo(ekIsDeposu);
  const kesin = useKesinOdemeler();
  const [taslak, setTaslak] = React.useState<Taslak | null>(null);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [cariAcik, setCariAcik] = React.useState(false);
  const [filtre, setFiltre] = React.useState<{ hesap?: string; cariId?: string; ay: string }>({ ay: bugun.slice(0, 7) });
  React.useEffect(() => setFiltre((f) => ({ ...f, ay: bugun.slice(0, 7) })), [bugun]);
  const [acilisDuzen, setAcilisDuzen] = React.useState<string | null>(null);

  const hesaplar = [MERKEZ, ...santiyeler.map((s) => s.id)];
  const bakiye = kasaBakiyeleri(acilis, hareketler, hesaplar);
  const odenen = new Set(hareketler.map((h) => h.kaynakId).filter(Boolean));
  const yaklasan = [
    ...ORNEK_YAKLASAN.map((o) => ({ ...o, kaynak: "ornek" as const })),
    ...kesin.map((o) => ({ id: o.id, tarih: o.tarih, ad: o.ad, tur: o.tur, tutarKurus: o.tutarKurus, santiyeId: o.santiyeId as string | undefined, cari: undefined as string | undefined, kaynak: o.kaynak })),
  ].filter((o) => !odenen.has(o.id)).sort((a, b) => a.tarih.localeCompare(b.tarih));
  const toplamYaklasan = yaklasan.reduce((a, o) => a + o.tutarKurus, 0);
  const isverenAlacaklari = acikHakedisler(sozlesmeler, hakedisler, ekIsler).filter((x) => x.s.taraf === "isveren" && x.h.durum === "onay");

  const ac = (t: Taslak) => { setPencereNo((n) => n + 1); setTaslak(t); };
  const liste = hareketler
    .filter((h) => (!filtre.ay || h.tarih.startsWith(filtre.ay)) && (!filtre.hesap || h.hesap === filtre.hesap || h.hedef === filtre.hesap) && (!filtre.cariId || h.cariId === filtre.cariId))
    .sort((a, b) => b.tarih.localeCompare(a.tarih));
  const aylar = [...new Set([bugun.slice(0, 7), ...hareketler.map((h) => h.tarih.slice(0, 7))])].sort().reverse();
  const giderToplam = liste.filter((h) => h.yon === "cikis").reduce((a, h) => a + h.tutarKurus, 0);
  const girisToplam = liste.filter((h) => h.yon === "giris").reduce((a, h) => a + h.tutarKurus, 0);

  return (
    <>
      <EkranBasligi baslik="Kasa ve cari hesaplar" aciklama={`Yaklaşan ${fmtMilyon(toplamYaklasan / 100)} ödeme var`} sag={
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={() => ac({ yon: "cikis", hesap: MERKEZ, arac: "havale", kategori: "Malzeme" })}><ArrowUpRight />Gider / ödeme</Button>
          <Button size="lg" variant="koyu" onClick={() => ac({ yon: "giris", hesap: MERKEZ, arac: "havale", kategori: "Hakediş tahsilatı" })}><ArrowDownLeft />Tahsilat</Button>
          <Button size="lg" variant="outline" onClick={() => ac({ yon: "transfer", hesap: MERKEZ, hedef: santiyeler[0]?.id, arac: "havale", kategori: "Avans" })}><ArrowLeftRight />Kasalar arası</Button>
          <Button size="lg" variant="outline" onClick={() => ac({ yon: "borc" })}><FileText />Fatura gir</Button>
        </div>
      } />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {hesaplar.map((h) => (
          <Card key={h} className={cn("cursor-pointer transition-colors hover:border-primary/50", filtre.hesap === h && "border-primary")} onClick={() => setFiltre((f) => ({ ...f, hesap: f.hesap === h ? undefined : h, cariId: undefined }))}>
            <CardContent>
              <div className="flex items-start justify-between gap-1">
                <div className="truncate text-sm text-muted-foreground">{hesapAdi(h)}</div>
                <button type="button" className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label={`${hesapAdi(h)} açılış bakiyesini düzenle`} onClick={(e) => { e.stopPropagation(); setAcilisDuzen(h); }}><Pencil className="size-3.5" /></button>
              </div>
              <div className={cn("mt-1 font-display text-2xl font-bold tabular", bakiye[h] < 0 && "text-destructive")}>{fmtMilyon(bakiye[h] / 100)}</div>
              <div className="text-xs text-muted-foreground">{h === MERKEZ ? "Merkez" : "Şantiye kasası"}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader><CardTitle>Yaklaşan ödemeler</CardTitle><CardDescription>Çek, senet, onaylı sipariş ve hakedişler · &quot;Ödendi&quot; deyince kasadan düşer</CardDescription></CardHeader>
          <CardContent>
            {yaklasan.length === 0 ? <p className="text-sm text-muted-foreground">Bekleyen ödeme yok.</p> : (
              <ul className="divide-y text-sm">
                {yaklasan.map((o) => (
                  <li key={o.id} className="flex items-center gap-3 py-3">
                    <span className={cn("w-14 shrink-0 font-semibold", o.tarih < bugun && "text-destructive")}>{o.kaynak === "hakedis" ? "Onayda" : kisaTarih(o.tarih)}</span>
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{o.ad}</div><div className="text-xs text-muted-foreground">{o.tur}{o.santiyeId ? ` · ${santiyeBul(o.santiyeId)?.ad}` : ""}{o.tarih < bugun && " · vadesi geçti"}</div></div>
                    <span className="font-semibold tabular whitespace-nowrap">{fmtKurus(o.tutarKurus)}</span>
                    <Button size="sm" variant="outline" onClick={() => ac({ yon: "cikis", hesap: MERKEZ, tutarKurus: o.tutarKurus, aciklama: o.ad, kaynakId: o.id, santiyeId: o.santiyeId, cariId: o.cari ?? cariler.find((c) => o.ad.startsWith(c.ad))?.id, kategori: o.kaynak === "hakedis" ? "Taşeron" : o.ad.includes("SGK") ? "Vergi / SGK" : "Malzeme", arac: o.tur.includes("Çek") || o.tur.includes("Senet") ? "cek" : "havale", tarih: bugun })}>Ödendi</Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div><CardTitle>Cari hesaplar</CardTitle><CardDescription>Eksi: borcumuz, artı: alacağımız · dokununca hareketleri süzülür</CardDescription></div>
            <Button size="sm" variant="outline" onClick={() => setCariAcik(true)}><Plus />Cari ekle</Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {cariler.map((c) => {
                const b = cariBakiyesi(c, hareketler);
                return (
                  <li key={c.id}>
                    <button type="button" className={cn("flex w-full justify-between gap-3 py-3 text-left", filtre.cariId === c.id && "font-semibold text-primary")} onClick={() => setFiltre((f) => ({ ...f, cariId: f.cariId === c.id ? undefined : c.id, hesap: undefined, ay: "" }))}>
                      <span><span className="font-medium">{c.ad}</span><span className="block text-xs text-muted-foreground">{CARI_TUR_ADI[c.tur]}</span></span>
                      <span className={cn("font-semibold tabular whitespace-nowrap", b < 0 ? "text-destructive" : b > 0 ? "text-success" : "text-muted-foreground")}>{b > 0 ? "+" : b < 0 ? "−" : ""}{fmtKurus(Math.abs(b))}</span>
                    </button>
                  </li>
                );
              })}
              {isverenAlacaklari.map((x) => (
                <li key={x.h.id} className="flex justify-between gap-3 py-3">
                  <span className="font-medium">{x.s.firma} <span className="block text-xs font-normal text-muted-foreground">Hakediş #{x.h.no} alacağı (onayda)</span></span>
                  <span className="font-semibold tabular whitespace-nowrap text-success">+{fmtKurus(x.sonuc.net)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-3">
          <div>
            <CardTitle>Kasa hareketleri</CardTitle>
            <CardDescription>
              {filtre.hesap ? hesapAdi(filtre.hesap) : filtre.cariId ? cariler.find((c) => c.id === filtre.cariId)?.ad : "Tüm kasalar"} · {liste.length} kayıt · giriş {fmtKurus(girisToplam)} · çıkış {fmtKurus(giderToplam)}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect aria-label="Ay" className="h-10 w-auto" value={filtre.ay} onChange={(e) => setFiltre((f) => ({ ...f, ay: e.target.value }))}>
              <option value="">Tüm aylar</option>
              {aylar.map((a) => <option key={a} value={a}>{new Date(Number(a.slice(0, 4)), Number(a.slice(5)) - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}</option>)}
            </NativeSelect>
            {(filtre.hesap || filtre.cariId) && <Button variant="ghost" size="sm" onClick={() => setFiltre((f) => ({ ay: f.ay }))}><X />Süzmeyi kaldır</Button>}
            <CsvButonu className="h-10" dosyaAdi={`kasa-hareketleri${filtre.ay ? "-" + filtre.ay : ""}`} basliklar={["Tarih", "Tür", "Kasa", "Hedef kasa", "Kategori", "Açıklama", "Cari", "Şantiye", "Ödeme aracı", "Tutar (TL)"]}
              satirlar={() => liste.map((h) => [h.tarih, YON_ADI[h.yon], h.hesap ? hesapAdi(h.hesap) : "", h.hedef ? hesapAdi(h.hedef) : "", h.kategori ?? "", h.aciklama, cariler.find((c) => c.id === h.cariId)?.ad ?? "", h.santiyeId ? santiyeBul(h.santiyeId)?.ad ?? "" : "", h.arac ? ODEME_ARACI[h.arac] : "", (h.yon === "cikis" || h.yon === "borc" ? -1 : 1) * h.tutarKurus / 100])} />
          </div>
        </CardHeader>
        <CardContent>
          {liste.length === 0 ? <p className="text-sm text-muted-foreground">Bu süzgeçte hareket yok.</p> : (
            <ul className="divide-y text-sm">
              {liste.map((h) => (
                <li key={h.id} className="flex items-center gap-3 py-2.5">
                  <span className="w-14 shrink-0 text-muted-foreground">{kisaTarih(h.tarih)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{h.aciklama}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {YON_ADI[h.yon]}{h.kategori ? ` · ${h.kategori}` : ""} · {h.yon === "transfer" ? `${hesapAdi(h.hesap)} → ${hesapAdi(h.hedef)}` : h.hesap ? hesapAdi(h.hesap) : "kasaya dokunmaz"}
                      {h.cariId ? ` · ${cariler.find((c) => c.id === h.cariId)?.ad ?? ""}` : ""}
                    </div>
                  </div>
                  <span className={cn("font-semibold tabular whitespace-nowrap", (h.yon === "cikis" || h.yon === "borc") && "text-destructive", h.yon === "giris" && "text-success")}>
                    {h.yon === "cikis" || h.yon === "borc" ? "−" : h.yon === "giris" || h.yon === "alacak" ? "+" : ""}{fmtKurus(h.tutarKurus)}
                  </span>
                  <Button variant="ghost" size="icon" aria-label="Hareketi sil" onClick={() => { if (window.confirm(`"${h.aciklama}" kaydı silinsin mi? Bakiyeler yeniden hesaplanır.`)) hareketSil(h.id); }}><Trash2 /></Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {taslak && <HareketPenceresi key={pencereNo} taslak={taslak} cariler={cariler} hesaplar={hesaplar} onKapat={() => setTaslak(null)} />}
      {cariAcik && <CariPenceresi onKapat={() => setCariAcik(false)} />}
      {acilisDuzen && <AcilisPenceresi hesap={acilisDuzen} mevcut={acilis[acilisDuzen] ?? 0} onKapat={() => setAcilisDuzen(null)} />}
    </>
  );
}

function HareketPenceresi({ taslak, cariler, hesaplar, onKapat }: { taslak: Taslak; cariler: Cari[]; hesaplar: string[]; onKapat: () => void }) {
  const bugun = useBugun();
  const [yon, setYon] = React.useState<KasaYon>(taslak.yon);
  const [tarih, setTarih] = React.useState(taslak.tarih ?? bugunISO());
  const [hesap, setHesap] = React.useState(taslak.hesap ?? MERKEZ);
  const [hedef, setHedef] = React.useState(taslak.hedef ?? hesaplar.find((h) => h !== (taslak.hesap ?? MERKEZ)) ?? "");
  const [kategori, setKategori] = React.useState(taslak.kategori ?? "");
  const [aciklama, setAciklama] = React.useState(taslak.aciklama ?? "");
  const [tutar, setTutar] = React.useState(taslak.tutarKurus ? (taslak.tutarKurus / 100).toLocaleString("tr-TR") : "");
  const [arac, setArac] = React.useState<OdemeAraci>(taslak.arac ?? "havale");
  const [cariId, setCariId] = React.useState(taslak.cariId ?? "");
  const [santiyeId, setSantiyeId] = React.useState(taslak.santiyeId ?? (taslak.hesap && taslak.hesap !== MERKEZ ? taslak.hesap : ""));
  const kasali = yon === "giris" || yon === "cikis" || yon === "transfer";
  const tutarKurus = Math.round(sayiOku(tutar) * 100);
  const eksik = [
    tutarKurus <= 0 && "tutar",
    !aciklama.trim() && "açıklama",
    (yon === "borc" || yon === "alacak") && !cariId && "cari",
    yon === "transfer" && (!hedef || hedef === hesap) && "farklı bir hedef kasa",
  ].filter(Boolean) as string[];
  const kaydet = () => {
    hareketEkle({
      tarih, yon, aciklama: aciklama.trim(), tutarKurus,
      ...(kasali ? { hesap, arac } : {}),
      ...(yon === "transfer" ? { hedef } : {}),
      ...(kategori && yon !== "borc" && yon !== "alacak" ? { kategori } : {}),
      ...(cariId && yon !== "transfer" ? { cariId } : {}),
      ...(santiyeId ? { santiyeId } : hesap !== MERKEZ && kasali ? { santiyeId: hesap } : {}),
      ...(taslak.kaynakId ? { kaynakId: taslak.kaynakId } : {}),
    });
    // Taşeron hakedişi ödendiyse hakediş ekranında da "ödendi" görünsün
    if (taslak.kaynakId && hakedisDeposu.al().some((h) => h.id === taslak.kaynakId)) {
      hakedisDeposu.ayarla((l) => l.map((h) => (h.id === taslak.kaynakId ? { ...h, durum: "odendi" } : h)));
    }
    onKapat();
  };
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-lg bg-yuzey" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogTitle>{YON_ADI[yon]}</DialogTitle>
        <DialogDescription>{yon === "borc" ? "Gelen fatura: cariye borçlanırsınız, kasa değişmez." : yon === "alacak" ? "Kestiğiniz fatura: cariden alacaklanırsınız." : yon === "transfer" ? "Bir kasadan diğerine para aktarın (şantiyeye avans gibi)." : "Kasa bakiyesi hemen güncellenir."}</DialogDescription>
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-5 gap-1 rounded-lg bg-muted p-1 text-xs font-semibold">
            {(["cikis", "giris", "transfer", "borc", "alacak"] as KasaYon[]).map((y) => (
              <button key={y} type="button" aria-pressed={yon === y} onClick={() => { setYon(y); setKategori(y === "cikis" ? "Malzeme" : y === "giris" ? "Hakediş tahsilatı" : y === "transfer" ? "Avans" : ""); }}
                className={cn("rounded-md px-1 py-2", yon === y ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>{y === "cikis" ? "Ödeme" : y === "giris" ? "Tahsilat" : y === "transfer" ? "Aktarım" : y === "borc" ? "Fatura (borç)" : "Fatura (alacak)"}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="kh-tarih">Tarih</Label><Input id="kh-tarih" type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="kh-tutar">Tutar (₺)</Label><Input id="kh-tutar" inputMode="decimal" value={tutar} onChange={(e) => setTutar(e.target.value)} placeholder="0" className="text-right font-semibold tabular" /></div>
          </div>
          {kasali && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kh-hesap">{yon === "giris" ? "Giren kasa" : yon === "transfer" ? "Çıkan kasa" : "Ödeyen kasa"}</Label>
                <NativeSelect id="kh-hesap" value={hesap} onChange={(e) => setHesap(e.target.value)}>{hesaplar.map((h) => <option key={h} value={h}>{hesapAdi(h)}</option>)}</NativeSelect>
              </div>
              {yon === "transfer" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="kh-hedef">Giren kasa</Label>
                  <NativeSelect id="kh-hedef" value={hedef} onChange={(e) => setHedef(e.target.value)}>{hesaplar.filter((h) => h !== hesap).map((h) => <option key={h} value={h}>{hesapAdi(h)}</option>)}</NativeSelect>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="kh-arac">Ödeme aracı</Label>
                  <NativeSelect id="kh-arac" value={arac} onChange={(e) => setArac(e.target.value as OdemeAraci)}>{(Object.keys(ODEME_ARACI) as OdemeAraci[]).map((a) => <option key={a} value={a}>{ODEME_ARACI[a]}</option>)}</NativeSelect>
                </div>
              )}
            </div>
          )}
          {(yon === "giris" || yon === "cikis") && (
            <div className="space-y-1.5">
              <Label htmlFor="kh-kat">Kategori</Label>
              <NativeSelect id="kh-kat" value={kategori} onChange={(e) => setKategori(e.target.value)}>{KATEGORILER[yon].map((k) => <option key={k}>{k}</option>)}</NativeSelect>
            </div>
          )}
          <div className="space-y-1.5"><Label htmlFor="kh-ac">Açıklama</Label><Input id="kh-ac" value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder={yon === "cikis" ? "Örn: 12 m³ beton pompası" : yon === "borc" ? "Örn: Fatura no 2026-118" : "Açıklama"} /></div>
          {yon !== "transfer" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kh-cari">Cari {yon === "borc" || yon === "alacak" ? "" : "(isteğe bağlı)"}</Label>
                <NativeSelect id="kh-cari" value={cariId} onChange={(e) => setCariId(e.target.value)}><option value="">—</option>{cariler.map((c) => <option key={c.id} value={c.id}>{c.ad}</option>)}</NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kh-san">Şantiye</Label>
                <NativeSelect id="kh-san" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)}><option value="">Genel</option>{hesaplar.filter((h) => h !== MERKEZ).map((h) => <option key={h} value={h}>{hesapAdi(h)}</option>)}</NativeSelect>
              </div>
            </div>
          )}
          {eksik.length > 0 && <p className="text-sm text-muted-foreground">Doldurulması gereken: {eksik.join(", ")}</p>}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button variant="outline" size="lg" onClick={onKapat}><X />Vazgeç</Button>
            <Button size="lg" disabled={eksik.length > 0} onClick={kaydet}><Check />Kaydet</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CariPenceresi({ onKapat }: { onKapat: () => void }) {
  const [ad, setAd] = React.useState("");
  const [tur, setTur] = React.useState<CariTur>("tedarikci");
  const [telefon, setTelefon] = React.useState("");
  const [acilis, setAcilis] = React.useState("");
  const [yon, setYon] = React.useState<"borc" | "alacak">("borc");
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey">
        <DialogTitle>Yeni cari</DialogTitle>
        <DialogDescription>Tedarikçi, taşeron veya işveren. Devreden bakiye varsa yazın.</DialogDescription>
        <div className="mt-3 space-y-3">
          <div className="space-y-1.5"><Label htmlFor="c-ad">Firma / kişi adı</Label><Input id="c-ad" value={ad} onChange={(e) => setAd(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="c-tur">Tür</Label><NativeSelect id="c-tur" value={tur} onChange={(e) => setTur(e.target.value as CariTur)}>{(Object.keys(CARI_TUR_ADI) as CariTur[]).map((t) => <option key={t} value={t}>{CARI_TUR_ADI[t]}</option>)}</NativeSelect></div>
            <div className="space-y-1.5"><Label htmlFor="c-tel">Telefon</Label><Input id="c-tel" inputMode="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="c-ac">Devreden bakiye (₺)</Label><Input id="c-ac" inputMode="decimal" value={acilis} onChange={(e) => setAcilis(e.target.value)} placeholder="0" className="text-right tabular" /></div>
            <div className="space-y-1.5"><Label htmlFor="c-yon">Bakiye</Label><NativeSelect id="c-yon" value={yon} onChange={(e) => setYon(e.target.value as "borc" | "alacak")}><option value="borc">Borcumuz</option><option value="alacak">Alacağımız</option></NativeSelect></div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button variant="outline" size="lg" onClick={onKapat}><X />Vazgeç</Button>
            <Button size="lg" disabled={ad.trim().length < 2} onClick={() => {
              const k = Math.round(sayiOku(acilis) * 100);
              cariDeposu.ayarla((l) => [...l, { id: "c" + Date.now().toString(36), ad: ad.trim(), tur, telefon: telefon.trim() || undefined, acilisKurus: yon === "borc" ? -k : k }]);
              onKapat();
            }}><Check />Ekle</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AcilisPenceresi({ hesap, mevcut, onKapat }: { hesap: string; mevcut: number; onKapat: () => void }) {
  const [v, setV] = React.useState((mevcut / 100).toLocaleString("tr-TR"));
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-sm bg-yuzey">
        <DialogTitle>{hesapAdi(hesap)}</DialogTitle>
        <DialogDescription>Açılış (devreden) bakiyesi. Kasayı saydığınızda tutmuyorsa buradan düzeltin; hareketler bunun üstüne eklenir.</DialogDescription>
        <Input className="mt-3 text-right text-lg font-semibold tabular" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} aria-label="Açılış bakiyesi" />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={onKapat}>Vazgeç</Button>
          <Button onClick={() => { acilisAyarla(hesap, Math.round(sayiOku(v) * 100)); onKapat(); }}><Check />Kaydet</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
