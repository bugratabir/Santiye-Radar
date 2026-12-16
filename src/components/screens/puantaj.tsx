"use client";
import * as React from "react";
import { Check, CheckCircle2, Info, QrCode, ScanLine, Smartphone, UserPlus, WifiOff, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { useDurum } from "@/lib/uygulama";
import { DEMO_SEF_ID, kullaniciBul } from "@/lib/ornek-veri";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";

type Isci = { id: string; ad: string; is: string; telefon?: string };
type Yoklama = "tam" | "yarim" | "yok";

const ISCILER: Record<string, Isci[]> = {
  s1: [
    { id: "i1", ad: "Mehmet Öztürk", is: "Kalıpçı ustası" },
    { id: "i2", ad: "Ali Çelik", is: "Kalıpçı" },
    { id: "i3", ad: "Hüseyin Koç", is: "Demirci ustası" },
    { id: "i4", ad: "İbrahim Kurt", is: "Demirci" },
    { id: "i5", ad: "Mustafa Şimşek", is: "Duvarcı" },
    { id: "i6", ad: "Ramazan Polat", is: "Düz işçi" },
    { id: "i7", ad: "Yusuf Erdoğan", is: "Düz işçi" },
    { id: "i8", ad: "Osman Aksoy", is: "Operatör" },
  ],
  s2: [
    { id: "i1", ad: "Cem Arslan", is: "Duvarcı ustası" },
    { id: "i2", ad: "Kadir Yıldırım", is: "Duvarcı" },
    { id: "i3", ad: "Selim Tekin", is: "Sıvacı" },
    { id: "i4", ad: "Burak Güneş", is: "Düz işçi" },
  ],
  s3: [
    { id: "i1", ad: "Erkan Doğan", is: "Kalıpçı ustası" },
    { id: "i2", ad: "Volkan Şen", is: "Demirci" },
    { id: "i3", ad: "Tuncay Kılıç", is: "Operatör" },
  ],
  s4: [
    { id: "i1", ad: "Fatih Keskin", is: "Boyacı" },
    { id: "i2", ad: "Halil Uçar", is: "Şapçı" },
  ],
};
const MESLEKLER = ["Düz işçi", "Kalıpçı", "Kalıpçı ustası", "Demirci", "Demirci ustası", "Duvarcı", "Sıvacı", "Şapçı", "Boyacı", "Operatör", "Elektrikçi", "Tesisatçı"];

const ilkYoklama = (l: Isci[]): Yoklama[] => l.map((_, i) => (i === 6 ? "yok" : i === 5 ? "yarim" : "tam"));

export function PuantajEkrani() {
  const { rol, santiyeler } = useDurum();
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const liste = rol === "sef" ? santiyeler.filter((s) => s.id === sefSantiye) : santiyeler;
  const [santiyeId, setSantiyeId] = React.useState(rol === "sef" ? sefSantiye : "s1");
  React.useEffect(() => { if (rol === "sef") setSantiyeId(sefSantiye); }, [rol, sefSantiye]);

  const [isciler, setIsciler] = React.useState<Record<string, Isci[]>>(ISCILER);
  const [yoklama, setYoklama] = React.useState<Record<string, Yoklama[]>>(() =>
    Object.fromEntries(Object.entries(ISCILER).map(([k, v]) => [k, ilkYoklama(v)]))
  );
  const [ekleAcik, setEkleAcik] = React.useState(false);
  const [pencereNo, setPencereNo] = React.useState(0);
  const [qrAcik, setQrAcik] = React.useState(false);
  const [kaydedildi, setKaydedildi] = React.useState(false);

  const ekip = isciler[santiyeId] ?? [];
  const durum = yoklama[santiyeId] ?? ekip.map(() => "tam" as Yoklama);
  const gelen = durum.filter((d) => d !== "yok").length;
  const adamGun = durum.reduce((a, d) => a + (d === "tam" ? 1 : d === "yarim" ? 0.5 : 0), 0);
  const isaretle = (i: number, d: Yoklama) => { setKaydedildi(false); setYoklama({ ...yoklama, [santiyeId]: durum.map((x, j) => (j === i ? d : x)) }); };

  return (
    <>
      <EkranBasligi
        baslik="Puantaj"
        aciklama="Bugün kim geldi, kim gelmedi"
        sag={
          <div className="flex gap-2">
            <Button variant="koyu" size="lg" onClick={() => { setPencereNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />İşçi ekle</Button>
            <Button variant="outline" size="lg" onClick={() => setQrAcik(true)}><QrCode />QR ile yoklama</Button>
            <CsvButonu className="h-12" dosyaAdi={`puantaj-${santiyeId}`} basliklar={["İşçi", "Meslek", "Bugün"]} satirlar={() => ekip.map((x, i) => [x.ad, x.is, durum[i] === "tam" ? "Tam gün" : durum[i] === "yarim" ? "Yarım gün" : "Gelmedi"])} />
          </div>
        }
      />

      <div className="mb-4 max-w-md space-y-2">
        <Label htmlFor="pt-santiye">Şantiye</Label>
        <NativeSelect id="pt-santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)} disabled={rol === "sef"}>
          {liste.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
        </NativeSelect>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <Card className="border-turuncu-cizgi bg-turuncu-yuzey py-2">
          <CardContent className="px-0">
            {ekip.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="font-semibold">Bu şantiyede kayıtlı işçi yok</p>
                <Button className="mt-3" onClick={() => { setPencereNo((n) => n + 1); setEkleAcik(true); }}><UserPlus />İlk işçiyi ekle</Button>
              </div>
            ) : (
              <ul className="divide-y divide-turuncu-cizgi">
                {ekip.map((w, i) => (
                  <li key={w.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{w.ad}</div>
                      <div className="text-xs text-muted-foreground">{w.is}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-card p-1">
                      {(["tam", "yarim", "yok"] as Yoklama[]).map((d) => (
                        <button key={d} onClick={() => isaretle(i, d)} aria-pressed={durum[i] === d}
                          className={cn("h-10 rounded-md px-3 text-xs font-semibold text-muted-foreground",
                            durum[i] === d && (d === "yok" ? "bg-destructive text-white" : d === "yarim" ? "bg-celik text-celik-foreground" : "bg-primary text-primary-foreground"))}>
                          {d === "tam" ? "Geldi" : d === "yarim" ? "Yarım" : "Yok"}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card className="border-turuncu-cizgi bg-turuncu-yuzey">
            <CardContent className="grid grid-cols-2 gap-4">
              <div><div className="text-sm text-muted-foreground">Sahada</div><div className="font-display text-3xl font-bold">{gelen} / {ekip.length}</div></div>
              <div><div className="text-sm text-muted-foreground">Bugün adam-gün</div><div className="font-display text-3xl font-bold tabular">{adamGun.toLocaleString("tr-TR")}</div></div>
            </CardContent>
          </Card>
          <Card className="border-turuncu-cizgi bg-turuncu-yuzey">
            <CardHeader><CardTitle>Aralık özeti</CardTitle><CardDescription>Ay sonunda kişi kişi gün listesi çıkar</CardDescription></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Toplam adam-gün</span><span className="font-semibold">214</span></div>
              <div className="flex justify-between"><span>Ortalama günlük işçi</span><span className="font-semibold">38</span></div>
              <div className="flex justify-between"><span>Hiç gelmeyen gün sayısı</span><span className="font-semibold">11</span></div>
            </CardContent>
          </Card>
          <Button size="xl" className="w-full" onClick={() => setKaydedildi(true)}><CheckCircle2 />{kaydedildi ? "Kaydedildi" : "Puantajı kaydet"}</Button>
          <div className="flex gap-2 rounded-xl border border-turuncu-cizgi bg-turuncu-yuzey p-3 text-xs text-accent-foreground">
            <Info className="size-4 shrink-0" />
            <span><b>QR ile yoklama:</b> Şantiye girişine asılan QR kodu işçi kendi telefonuyla okutur, geliş saati puantaja kendiliğinden işlenir. Şefin herkesi tek tek işaretlemesine gerek kalmaz.</span>
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><WifiOff className="size-4" />İnternet yoksa telefona kaydedilir, çekince gönderilir (Aşama 5).</p>
        </div>
      </div>
      <OrnekVeriNotu className="mt-6" />

      <IsciEklePenceresi
        key={pencereNo}
        acik={ekleAcik}
        onKapat={() => setEkleAcik(false)}
        onEkle={(w) => {
          setIsciler({ ...isciler, [santiyeId]: [...ekip, w] });
          setYoklama({ ...yoklama, [santiyeId]: [...durum, "tam"] });
          setEkleAcik(false);
        }}
      />
      <QrPenceresi acik={qrAcik} onKapat={() => setQrAcik(false)} />
    </>
  );
}

function IsciEklePenceresi({ acik, onKapat, onEkle }: { acik: boolean; onKapat: () => void; onEkle: (w: Isci) => void }) {
  const [ad, setAd] = React.useState("");
  const [is, setIs] = React.useState("Düz işçi");
  const [telefon, setTelefon] = React.useState("");
  const tamam = ad.trim().split(/\s+/).length >= 2;
  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary"><UserPlus className="size-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">Puantaja işçi ekle</DialogTitle>
            <DialogDescription>Bugünden itibaren listede görünür.</DialogDescription>
          </div>
        </div>
        <div className="space-y-4 px-5 py-4">
          <div className="space-y-2"><Label htmlFor="w-ad">Ad soyad</Label><Input id="w-ad" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn: Ahmet Kara" /></div>
          <div className="space-y-2">
            <Label htmlFor="w-is">Görevi</Label>
            <NativeSelect id="w-is" value={is} onChange={(e) => setIs(e.target.value)}>
              {MESLEKLER.map((m) => <option key={m}>{m}</option>)}
            </NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="w-tel">Telefon (isteğe bağlı)</Label><Input id="w-tel" inputMode="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="05xx xxx xx xx" /></div>
          <p className="text-xs text-muted-foreground">Telefon girilirse işçiye QR yoklama bağlantısı SMS ile gider (Aşama 5).</p>
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-yuzey-border bg-card px-5 py-4">
          <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Vazgeç</Button>
          <Button type="button" size="xl" disabled={!tamam} onClick={() => onEkle({ id: "i" + Date.now(), ad: ad.trim(), is, telefon: telefon || undefined })}><Check />Ekle</Button>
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
          <div className="mt-1 text-sm font-semibold">Kartal B Blok · giriş kapısı</div>
        </div>
        <ol className="mt-4 space-y-3 text-sm">
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground">1</span><span>Bu QR kod yazdırılıp şantiye girişine asılır.</span></li>
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground"><Smartphone className="size-4" /></span><span>İşçi sabah gelince telefon kamerasıyla okutur. Uygulama indirmesi gerekmez.</span></li>
          <li className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground"><ScanLine className="size-4" /></span><span>Geliş saati puantaja kendiliğinden “Geldi” olarak işlenir. Telefonu olmayan işçiyi şef kendi telefonundan işaretler.</span></li>
        </ol>
        <p className="mt-4 rounded-lg bg-accent p-3 text-xs text-accent-foreground">Faydası: Sabah yoklaması saniyeler sürer, “geldim ama yazılmamış” tartışması biter, geç gelenler saatiyle görünür. Prototipte kod çalışmaz, Aşama 5’te devreye girer.</p>
        <Button size="lg" className="mt-4 w-full" onClick={onKapat}>Anladım</Button>
      </DialogContent>
    </Dialog>
  );
}
