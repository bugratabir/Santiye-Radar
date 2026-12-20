"use client";
import * as React from "react";
import { CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Info, Pencil, QrCode, ScanLine, Smartphone, Table2, UserMinus, UserPlus, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { useBugun, useDurum } from "@/lib/uygulama";
import { useDepo, sayiOku } from "@/lib/depo";
import { DEMO_SEF_ID, ROL_ADLARI, gunEkle, kullaniciBul, tarihMetni } from "@/lib/ornek-veri";
import {
  MESLEKLER, YOKLAMA_KATSAYI, ayGunleri, ayOzeti, gunAnahtari, gunIscileri, isciDeposu, isciYevmiyesi, pazarMi, yoklamaDeposu,
  type Isci, type Yoklama,
} from "@/lib/puantaj";
import { fmtTL } from "@/lib/hesap";
import { cn } from "@/lib/utils";

const AY_ADLARI = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const ayAdi = (ay: string) => `${AY_ADLARI[Number(ay.slice(5, 7)) - 1]} ${ay.slice(0, 4)}`;
const kisaTarih = (iso: string) => `${Number(iso.slice(8))} ${AY_ADLARI[Number(iso.slice(5, 7)) - 1]}`;
const saat = (iso: string) => iso.slice(11, 16);
const SIMGE: Record<Yoklama, string> = { tam: "✓", yarim: "½", yok: "–" };

export function PuantajEkrani() {
  const { rol, santiyeler, fiyatlar } = useDurum();
  const bugun = useBugun();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const liste = rol === "sef" ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;
  const [santiyeId, setSantiyeId] = React.useState(rol === "sef" ? sefSantiye : liste[0]?.id ?? "s1");
  React.useEffect(() => { if (rol === "sef") setSantiyeId(sefSantiye); }, [rol, sefSantiye]);
  const finansGorur = rol !== "sef";

  const tumIsciler = useDepo(isciDeposu);
  const kayitlar = useDepo(yoklamaDeposu);
  const [tarih, setTarihS] = React.useState(bugun);
  React.useEffect(() => setTarihS(bugun), [bugun]);
  const [taslak, setTaslak] = React.useState<Record<string, Yoklama> | null>(null);
  const [ekleAcik, setEkleAcik] = React.useState(false);
  const [duzenlenen, setDuzenlenen] = React.useState<Isci | null>(null);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [qrAcik, setQrAcik] = React.useState(false);
  const [cizelgeAcik, setCizelgeAcik] = React.useState(false);
  const [bildirim, setBildirim] = React.useState<string | null>(null);

  const ekipTum = React.useMemo(() => tumIsciler[santiyeId] ?? [], [tumIsciler, santiyeId]);
  const ekip = gunIscileri(ekipTum, tarih);
  const kayit = kayitlar[gunAnahtari(santiyeId, tarih)];
  // Kayıt yoksa herkes "geldi" önerilir; şef yalnızca gelmeyenlere dokunur
  const durum: Record<string, Yoklama> = taslak ?? Object.fromEntries(ekip.map((w) => [w.id, kayit?.durum[w.id] ?? "tam"]));
  const degisti = taslak !== null;
  const gelen = ekip.filter((w) => durum[w.id] !== "yok").length;
  const adamGun = ekip.reduce((a, w) => a + YOKLAMA_KATSAYI[durum[w.id] ?? "tam"], 0);
  const gecmis = tarih < bugun;

  const ortYev = fiyatlar.find((f) => f.id === "yevmiye")?.fiyat ?? 0;
  const ustaYev = fiyatlar.find((f) => f.id === "usta-yevmiye")?.fiyat ?? ortYev;
  const ay = tarih.slice(0, 7);
  const ozet = React.useMemo(() => ayOzeti(santiyeId, ay, ekipTum, kayitlar, bugun, ortYev, ustaYev), [santiyeId, ay, ekipTum, kayitlar, bugun, ortYev, ustaYev]);

  const tarihSec = (t: string) => {
    if (!t || t > bugun) return;
    if (degisti && !window.confirm("Kaydedilmemiş değişiklikler var. Kaydetmeden başka güne geçilsin mi?")) return;
    setTaslak(null);
    setBildirim(null);
    setTarihS(t);
  };
  const santiyeSec = (id: string) => {
    if (degisti && !window.confirm("Kaydedilmemiş değişiklikler var. Kaydetmeden başka şantiyeye geçilsin mi?")) return;
    setTaslak(null);
    setSantiyeId(id);
  };
  const isaretle = (id: string, d: Yoklama) => { setBildirim(null); setTaslak({ ...durum, [id]: d }); };
  const herkesGeldi = () => setTaslak(Object.fromEntries(ekip.map((w) => [w.id, "tam" as Yoklama])));

  const kaydet = () => {
    const kim = rol === "sef" ? kullaniciBul(DEMO_SEF_ID)?.ad ?? "Şantiye şefi" : ROL_ADLARI[rol];
    const simdi = new Date();
    const zaman = `${tarih}T${String(simdi.getHours()).padStart(2, "0")}:${String(simdi.getMinutes()).padStart(2, "0")}:00`;
    yoklamaDeposu.ayarla((k) => ({
      ...k,
      [gunAnahtari(santiyeId, tarih)]: kayit
        ? { ...kayit, durum, duzeltme: `${kisaTarih(bugun)} ${zaman.slice(11, 16)} · ${kim}` }
        : { durum, kayit: zaman, kaydeden: kim },
    }));
    setTaslak(null);
    setBildirim(kayit ? `${kisaTarih(tarih)} puantajı düzeltildi.` : `${kisaTarih(tarih)} puantajı kaydedildi.`);
  };

  const isciKaydet = (w: Isci) => {
    isciDeposu.ayarla((t) => {
      const l = t[santiyeId] ?? [];
      return { ...t, [santiyeId]: l.some((x) => x.id === w.id) ? l.map((x) => (x.id === w.id ? w : x)) : [...l, w] };
    });
    if (taslak) setTaslak({ ...taslak, [w.id]: taslak[w.id] ?? "tam" });
  };
  const istenCikar = (w: Isci) => {
    if (!window.confirm(`${w.ad} ${kisaTarih(tarih)} itibarıyla işten çıkarılsın mı? Önceki günlerin puantajı korunur.`)) return;
    isciKaydet({ ...w, ayrilis: tarih });
    setDuzenlenen(null);
  };

  const cizelgeCsv = () => {
    const gunler = ayGunleri(ay);
    return {
      basliklar: ["İşçi", "Görevi", ...gunler.map((g) => String(Number(g.slice(8)))), "Toplam gün", ...(finansGorur ? ["Yevmiye (TL)", "Tutar (TL)"] : [])],
      satirlar: () => ozet.kisiler.map((k) => [
        k.isci.ad, k.isci.is,
        ...gunler.map((g) => { const d = k.gunler[g]; return d === "tam" ? 1 : d === "yarim" ? 0.5 : d === "yok" ? 0 : ""; }),
        k.toplam,
        ...(finansGorur ? [isciYevmiyesi(k.isci, ortYev, ustaYev), k.tutar] : []),
      ]),
    };
  };
  const csv = cizelgeCsv();

  return (
    <>
      <EkranBasligi
        baslik="Puantaj"
        aciklama={tarih === bugun ? "Bugün kim geldi, kim gelmedi" : `${tarihMetni(tarih)} puantajı`}
        sag={
          <div className="flex flex-wrap gap-2">
            <Button variant="koyu" size="lg" onClick={() => { setPencereNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />İşçi ekle</Button>
            <Button variant="outline" size="lg" onClick={() => setCizelgeAcik(true)}><Table2 />Aylık çizelge</Button>
            <Button variant="outline" size="lg" onClick={() => setQrAcik(true)}><QrCode />QR ile yoklama</Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="max-w-md space-y-2">
          <Label htmlFor="pt-santiye">Şantiye</Label>
          <NativeSelect id="pt-santiye" value={santiyeId} onChange={(e) => santiyeSec(e.target.value)} disabled={rol === "sef"}>
            {liste.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pt-tarih">Gün</Label>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="icon" className="size-11" aria-label="Önceki gün" onClick={() => tarihSec(gunEkle(tarih, -1))}><ChevronLeft /></Button>
            <Input id="pt-tarih" type="date" max={bugun} value={tarih} onChange={(e) => tarihSec(e.target.value)} className="h-11 w-[10.5rem]" />
            <Button variant="outline" size="icon" className="size-11" aria-label="Sonraki gün" disabled={tarih >= bugun} onClick={() => tarihSec(gunEkle(tarih, 1))}><ChevronRight /></Button>
            {tarih !== bugun && <Button variant="ghost" size="lg" onClick={() => tarihSec(bugun)}>Bugün</Button>}
          </div>
        </div>
      </div>

      <AyTakvimi ay={ay} tarih={tarih} bugun={bugun} santiyeId={santiyeId} kayitlar={kayitlar} onSec={tarihSec} />

      {gecmis && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-3 text-sm text-accent-foreground">
          <CalendarDays className="mt-0.5 size-4 shrink-0" />
          <span>
            Geçmiş bir günü görüyorsunuz: <b>{tarihMetni(tarih)}</b>.{" "}
            {kayit ? "Değiştirip kaydederseniz düzeltme olarak işlenir." : "Bu gün için puantaj girilmemiş; şimdi girebilirsiniz."}
          </span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <Card className="border-border bg-card py-2">
          <CardContent className="px-0">
            {ekip.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="font-semibold">{ekipTum.length ? "Bu tarihte listede işçi yok" : "Bu şantiyede kayıtlı işçi yok"}</p>
                <Button className="mt-3" onClick={() => { setPencereNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />İşçi ekle</Button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 px-5 pt-2 pb-1 text-sm">
                  <span className={cn("font-medium", kayit ? "text-success" : "text-muted-foreground")}>
                    {kayit ? `Kaydedildi · ${saat(kayit.kayit)} · ${kayit.kaydeden}` : "Bu gün henüz kaydedilmedi"}
                    {kayit?.duzeltme && <span className="block text-xs font-normal text-muted-foreground">Düzeltildi: {kayit.duzeltme}</span>}
                  </span>
                  <Button variant="ghost" size="sm" onClick={herkesGeldi}>Herkes geldi</Button>
                </div>
                <ul className="divide-y divide-turuncu-cizgi">
                  {ekip.map((w) => (
                    <li key={w.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { setPencereNo((n) => n + 1); setDuzenlenen(w); }} aria-label={`${w.ad} bilgilerini düzenle`}>
                        <div className="flex items-center gap-1.5 font-medium">{w.ad}<Pencil className="size-3.5 text-muted-foreground" /></div>
                        <div className="text-xs text-muted-foreground">{w.is}{finansGorur && ` · ${fmtTL(isciYevmiyesi(w, ortYev, ustaYev))}/gün`}</div>
                      </button>
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-card p-1">
                        {(["tam", "yarim", "yok"] as Yoklama[]).map((d) => (
                          <button key={d} onClick={() => isaretle(w.id, d)} aria-pressed={durum[w.id] === d}
                            className={cn("h-10 rounded-md px-3 text-xs font-semibold text-muted-foreground",
                              durum[w.id] === d && (d === "yok" ? "bg-danger-surface text-destructive" : d === "yarim" ? "bg-celik-soft text-info-text" : "bg-success-surface text-success"))}>
                            {d === "tam" ? "Geldi" : d === "yarim" ? "Yarım" : "Yok"}
                          </button>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card className="border-border bg-card">
            <CardContent className="grid grid-cols-2 gap-4">
              <div><div className="text-sm text-muted-foreground">Sahada</div><div className="font-display text-3xl font-bold">{gelen} / {ekip.length}</div></div>
              <div><div className="text-sm text-muted-foreground">{tarih === bugun ? "Bugün" : kisaTarih(tarih)} adam-gün</div><div className="font-display text-3xl font-bold tabular">{adamGun.toLocaleString("tr-TR")}</div></div>
            </CardContent>
          </Card>
          <Button size="xl" className="w-full" disabled={!ekip.length || (!!kayit && !degisti)} onClick={kaydet}>
            <CheckCircle2 />{kayit ? (degisti ? "Düzeltmeyi kaydet" : "Kaydedildi") : "Puantajı kaydet"}
          </Button>
          {bildirim && <p role="status" className="rounded-lg bg-success-surface p-3 text-sm font-medium text-success">{bildirim}</p>}
          <Card className="border-border bg-card">
            <CardHeader><CardTitle>{ayAdi(ay)} özeti</CardTitle><CardDescription>{ozet.kayitliGun} gün kayıtlı · kişi kişi liste &quot;Aylık çizelge&quot;de</CardDescription></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Toplam adam-gün</span><span className="font-semibold tabular">{ozet.adamGun.toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between"><span>Ortalama günlük işçi</span><span className="font-semibold tabular">{ozet.ortalamaIsci}</span></div>
              {finansGorur && <div className="flex justify-between"><span>Yevmiye tutarı</span><span className="font-semibold tabular">{fmtTL(ozet.tutar)}</span></div>}
              {ozet.eksikGunler.length > 0 ? (
                <div className="rounded-lg bg-danger-surface p-2.5 text-destructive">
                  <div className="font-semibold">Puantajı girilmemiş {ozet.eksikGunler.length} iş günü</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {ozet.eksikGunler.slice(-8).map((g) => <button key={g} className="rounded-md bg-card px-2 py-1 text-xs font-semibold underline-offset-2 hover:underline" onClick={() => tarihSec(g)}>{kisaTarih(g)}</button>)}
                  </div>
                </div>
              ) : <div className="text-success">Bu ay eksik gün yok.</div>}
            </CardContent>
          </Card>
          <div className="flex gap-2 rounded-xl border border-border bg-card p-3 text-xs text-muted-foreground">
            <Info className="size-4 shrink-0" />
            <span>Pazar günleri eksik sayılmaz. Gelinmeyen bir gün (bayram, yağmur) için herkesi &quot;Yok&quot; işaretleyip kaydedin.</span>
          </div>
        </div>
      </div>

      <IsciPenceresi key={`e${pencereNo}`} acik={ekleAcik} baslangic={tarih} onKapat={() => setEkleAcik(false)} onKaydet={(w) => { isciKaydet(w); setEkleAcik(false); }} finansGorur={finansGorur} />
      {duzenlenen && (
        <IsciPenceresi key={`d${pencereNo}`} acik isci={duzenlenen} baslangic={duzenlenen.baslangic} finansGorur={finansGorur}
          onKapat={() => setDuzenlenen(null)} onKaydet={(w) => { isciKaydet(w); setDuzenlenen(null); }} onCikar={() => istenCikar(duzenlenen)} />
      )}
      <QrPenceresi acik={qrAcik} onKapat={() => setQrAcik(false)} />

      <Dialog open={cizelgeAcik} onOpenChange={setCizelgeAcik}>
        <DialogContent className="max-w-5xl">
          <DialogTitle>{ayAdi(ay)} puantaj çizelgesi</DialogTitle>
          <DialogDescription>✓ geldi · ½ yarım gün · – gelmedi · boş: kayıt yok</DialogDescription>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-xs tabular">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="sticky left-0 bg-background py-1.5 pr-2 text-left font-semibold">İşçi</th>
                  {ayGunleri(ay).map((g) => <th key={g} className={cn("w-6 px-0.5 text-center font-medium", pazarMi(g) && "text-destructive/70")}>{Number(g.slice(8))}</th>)}
                  <th className="px-2 text-right font-semibold">Gün</th>
                  {finansGorur && <th className="px-2 text-right font-semibold">Tutar</th>}
                </tr>
              </thead>
              <tbody>
                {ozet.kisiler.map((k) => (
                  <tr key={k.isci.id} className="border-b border-border/60">
                    <td className="sticky left-0 bg-background py-1.5 pr-2 whitespace-nowrap">{k.isci.ad}{k.isci.ayrilis && <span className="text-muted-foreground"> (ayrıldı)</span>}</td>
                    {ayGunleri(ay).map((g) => { const d = k.gunler[g]; return <td key={g} className={cn("text-center", d === "yok" && "text-destructive", d === "yarim" && "text-info-text")}>{d ? SIMGE[d] : ""}</td>; })}
                    <td className="px-2 text-right font-semibold">{k.toplam.toLocaleString("tr-TR")}</td>
                    {finansGorur && <td className="px-2 text-right whitespace-nowrap">{fmtTL(k.tutar)}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="sticky left-0 bg-background py-1.5">Toplam</td>
                  <td colSpan={ayGunleri(ay).length} />
                  <td className="px-2 text-right">{ozet.adamGun.toLocaleString("tr-TR")}</td>
                  {finansGorur && <td className="px-2 text-right whitespace-nowrap">{fmtTL(ozet.tutar)}</td>}
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <CsvButonu className="h-11" dosyaAdi={`puantaj-${santiyeId}-${ay}`} basliklar={csv.basliklar} satirlar={csv.satirlar} />
            <Button variant="outline" className="h-11" onClick={() => { try { window.print(); } catch { /* yok */ } }}>Yazdır</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Ayın günleri: kayıtlı (yeşil), girilmemiş iş günü (kırmızı), pazar / ileri tarih (soluk). Dokununca o güne gider. */
function AyTakvimi({ ay, tarih, bugun, santiyeId, kayitlar, onSec }: { ay: string; tarih: string; bugun: string; santiyeId: string; kayitlar: Record<string, unknown>; onSec: (t: string) => void }) {
  const gunler = ayGunleri(ay);
  const [y, m] = ay.split("-").map(Number);
  const bosluk = (new Date(y, m - 1, 1).getDay() + 6) % 7; // pazartesi başlar
  const oncekiAy = gunEkle(`${ay}-01`, -1).slice(0, 7);
  const sonrakiAy = gunEkle(gunler[gunler.length - 1], 1).slice(0, 7);
  return (
    <Card className="mb-4 border-border bg-card">
      <CardContent className="space-y-2">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={() => onSec(gunEkle(`${ay}-01`, -1))}><ChevronLeft />{ayAdi(oncekiAy).split(" ")[0]}</Button>
          <span className="font-semibold">{ayAdi(ay)}</span>
          <Button variant="ghost" size="sm" disabled={`${sonrakiAy}-01` > bugun} onClick={() => onSec(`${sonrakiAy}-01`)}>{ayAdi(sonrakiAy).split(" ")[0]}<ChevronRight /></Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
          {["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"].map((g) => <div key={g}>{g}</div>)}
          {Array.from({ length: bosluk }, (_, i) => <div key={"b" + i} />)}
          {gunler.map((g) => {
            const ileri = g > bugun;
            const var_ = !!kayitlar[gunAnahtari(santiyeId, g)];
            const eksik = !var_ && !ileri && g < bugun && !pazarMi(g);
            return (
              <button key={g} type="button" disabled={ileri} onClick={() => onSec(g)} aria-label={`${tarihMetni(g)}${var_ ? ", kayıtlı" : eksik ? ", girilmemiş" : ""}`} aria-current={g === tarih ? "date" : undefined}
                className={cn("relative h-9 rounded-md text-sm font-medium text-foreground disabled:opacity-30",
                  var_ && "bg-success-surface text-success",
                  eksik && "bg-danger-surface text-destructive",
                  pazarMi(g) && !var_ && "text-muted-foreground",
                  g === tarih && "ring-2 ring-primary",
                  g === bugun && "font-bold underline underline-offset-2")}>
                {Number(g.slice(8))}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-success-surface ring-1 ring-success/40" />Kayıtlı</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-danger-surface ring-1 ring-destructive/40" />Girilmemiş</span>
        </div>
      </CardContent>
    </Card>
  );
}

function IsciPenceresi({ acik, onKapat, onKaydet, onCikar, isci, baslangic, finansGorur }: {
  acik: boolean; onKapat: () => void; onKaydet: (w: Isci) => void; onCikar?: () => void; isci?: Isci; baslangic: string; finansGorur: boolean;
}) {
  const [ad, setAd] = React.useState(isci?.ad ?? "");
  const [is, setIs] = React.useState(isci?.is ?? "Düz işçi");
  const [telefon, setTelefon] = React.useState(isci?.telefon ?? "");
  const [yevmiye, setYevmiye] = React.useState(isci?.yevmiye ? String(isci.yevmiye) : "");
  const [bas, setBas] = React.useState(baslangic);
  const tamam = ad.trim().split(/\s+/).length >= 2 && !!bas;
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary">{isci ? <Pencil className="size-5" /> : <UserPlus className="size-5" />}</span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">{isci ? "İşçi bilgileri" : "Puantaja işçi ekle"}</DialogTitle>
            <DialogDescription>{isci ? "Ad, görev ve yevmiyeyi değiştirebilirsiniz." : "Başlangıç gününden itibaren listede görünür."}</DialogDescription>
          </div>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="space-y-2"><Label htmlFor="w-ad">Ad soyad</Label><Input id="w-ad" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn: Ahmet Kara" /></div>
          <div className="space-y-2">
            <Label htmlFor="w-is">Görevi</Label>
            <NativeSelect id="w-is" value={is} onChange={(e) => setIs(e.target.value)}>
              {[...new Set([...MESLEKLER, is])].map((m) => <option key={m}>{m}</option>)}
            </NativeSelect>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="w-bas">İşe başlama</Label><Input id="w-bas" type="date" value={bas} onChange={(e) => setBas(e.target.value)} /></div>
            {finansGorur && <div className="space-y-2"><Label htmlFor="w-yev">Yevmiye (₺)</Label><Input id="w-yev" inputMode="numeric" value={yevmiye} onChange={(e) => setYevmiye(e.target.value)} placeholder="Fiyat kartından" /></div>}
          </div>
          <div className="space-y-2"><Label htmlFor="w-tel">Telefon (isteğe bağlı)</Label><Input id="w-tel" inputMode="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="05xx xxx xx xx" /></div>
          {isci && onCikar && !isci.ayrilis && (
            <Button type="button" variant="outline" className="w-full text-destructive" onClick={onCikar}><UserMinus />İşten çıkar (seçili günden itibaren)</Button>
          )}
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-yuzey-border bg-card px-5 py-4">
          <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Vazgeç</Button>
          <Button type="button" size="xl" disabled={!tamam} onClick={() => onKaydet({
            ...(isci ?? {}), id: isci?.id ?? "i" + Date.now().toString(36), ad: ad.trim(), is, telefon: telefon.trim() || undefined,
            yevmiye: sayiOku(yevmiye) || undefined, baslangic: bas,
          })}><Check />{isci ? "Kaydet" : "Ekle"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function QrPenceresi({ acik, onKapat }: { acik: boolean; onKapat: () => void }) {
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey">
        <DialogTitle>QR ile yoklama nedir?</DialogTitle>
        <DialogDescription>Şefin sabah tek tek işaretleme yapmasına gerek kalmaz.</DialogDescription>
        <div className="mt-4 grid place-items-center rounded-xl border border-turuncu-cizgi bg-card p-5">
          <QrCode className="size-28 text-celik" strokeWidth={1.25} />
          <div className="mt-1 text-sm font-semibold">Şantiye giriş kapısı</div>
        </div>
        <ol className="mt-4 space-y-3 text-sm">
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground">1</span><span>Bu QR kod yazdırılıp şantiye girişine asılır.</span></li>
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground"><Smartphone className="size-4" /></span><span>İşçi sabah gelince telefon kamerasıyla okutur. Uygulama indirmesi gerekmez.</span></li>
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground"><ScanLine className="size-4" /></span><span>Geliş saati puantaja kendiliğinden “Geldi” olarak işlenir. Telefonu olmayan işçiyi şef kendi telefonundan işaretler.</span></li>
        </ol>
        <p className="mt-4 rounded-lg bg-accent p-3 text-xs text-accent-foreground">QR okutma sunucu gerektirir; Supabase bağlantısıyla (Aşama 2) devreye girer. O zamana kadar yoklamayı şef bu ekrandan girer.</p>
        <Button size="lg" className="mt-4 w-full" onClick={onKapat}>Anladım</Button>
      </DialogContent>
    </Dialog>
  );
}

