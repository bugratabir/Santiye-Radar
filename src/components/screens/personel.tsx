"use client";
/**
 * Personel: şirketin tüm çalışanları (usta, işçi, kadrolu, taşeron) tek listede.
 * Rakiplerde (Procore Crews, Raken Company Directory, Puanto) kişi bir kez kaydedilir, puantaj bu listeden işaretlenir.
 * Burada da öyle: Puantaj ekranı şantiyeye atanmış usta ve işçileri bu depodan okur.
 * Şef yalnızca kendi şantiyesini görür; kadrolu maaşlarını ve toplam işçilik giderini göremez.
 */
import * as React from "react";
import { AlertTriangle, ArrowRightLeft, Check, ChevronRight, FileBadge, OctagonAlert, Phone, Search, UserCheck, UserMinus, UserPlus, X } from "lucide-react";
import { EkranBasligi } from "@/components/shell/app-shell";
import { CsvButonu } from "@/components/csv-butonu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { sayiOku, useDepo } from "@/lib/depo";
import { fmtTL } from "@/lib/hesap";
import { DEMO_SEF_ID, kullaniciBul } from "@/lib/ornek-veri";
import {
  BELGE_ADI, GOREVLER, GRUP_ADI, aylikMaliyet, basHarfler, belgeDurumu, personelDeposu, personelEkle, personelGuncelle, personelUyarilari,
  type BelgeTuru, type Personel, type PersonelGrubu,
} from "@/lib/personel";
import { AppLink, useBugun, useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";
import { OrnekVeriNotu } from "./ortak";

type Filtre = "hepsi" | PersonelGrubu | "ayrilan";
const FILTRELER: { id: Filtre; ad: string }[] = [
  { id: "hepsi", ad: "Tümü" },
  { id: "saha", ad: "Usta ve işçi" },
  { id: "kadro", ad: "Kadrolu" },
  { id: "taseron", ad: "Taşeron" },
  { id: "ayrilan", ad: "Ayrılanlar" },
];
const MERKEZ = "merkez";

const kisaTarih = (iso: string) => {
  const [y, m, g] = iso.split("-").map(Number);
  return new Date(y, m - 1, g).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
};
const ucretMetni = (x: Personel) => (x.grup === "taseron" ? "Hakedişle ödenir" : x.ucretTipi === "gunluk" ? `${fmtTL(x.ucret)} / gün` : `${fmtTL(x.ucret)} / ay`);
const harf = (s: string) => s.toLocaleLowerCase("tr-TR");

export function PersonelEkrani() {
  const { rol, santiyeler } = useDurum();
  const bugun = useBugun();
  const liste = useDepo(personelDeposu);
  const sefSantiye = kullaniciBul(DEMO_SEF_ID)?.santiyeId ?? "s1";
  const finans = rol !== "sef";
  const [filtre, setFiltre] = React.useState<Filtre>("hepsi");
  const [santiye, setSantiye] = React.useState("hepsi");
  const [ara, setAra] = React.useState("");
  const [detay, setDetay] = React.useState<string | null>(null);
  const [ekleNo, setEkleNo] = React.useState(0);
  const [ekleAcik, setEkleAcik] = React.useState(false);

  const santiyeAdi = (id?: string) => (id ? santiyeler.find((s) => s.id === id)?.ad ?? "Şantiye" : "Merkez ofis");
  // Şef: kendi şantiyesi, kadroluların maaşı gizli
  const gorunen = liste.filter((x) => (rol === "sef" ? x.santiyeId === sefSantiye : true));
  const kapsam = gorunen.filter((x) => {
    if (rol !== "sef" && santiye !== "hepsi" && (santiye === MERKEZ ? !!x.santiyeId : x.santiyeId !== santiye)) return false;
    return true;
  });
  const aktifler = kapsam.filter((x) => x.aktif);
  const sonuc = kapsam
    .filter((x) => (filtre === "ayrilan" ? !x.aktif : x.aktif && (filtre === "hepsi" || x.grup === filtre)))
    .filter((x) => !ara.trim() || harf(x.ad + " " + x.gorev + " " + (x.taseronFirma ?? "")).includes(harf(ara.trim())))
    .sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  const uyarilar = personelUyarilari(aktifler, bugun);
  const aylik = aktifler.reduce((t, x) => t + aylikMaliyet(x), 0);
  const sahada = aktifler.filter((x) => x.santiyeId && x.grup !== "kadro").length;
  const detayKisi = liste.find((x) => x.id === detay);

  const ekleAc = () => { setEkleNo((n) => n + 1); setEkleAcik(true); };

  return (
    <>
      <EkranBasligi
        baslik="Personel"
        aciklama="Usta, işçi, kadrolu ve taşeron çalışanları tek listede"
        sag={
          <div className="flex flex-wrap gap-2">
            <Button variant="koyu" size="lg" onClick={ekleAc}><UserPlus />Personel ekle</Button>
            <Button asChild variant="outline" size="lg"><AppLink to="puantajlistesi"><UserCheck />Puantaj listesi</AppLink></Button>
            <CsvButonu className="h-12" dosyaAdi="personel"
              basliklar={finans ? ["Ad soyad", "Görev", "Grup", "Şantiye", "Telefon", "Ücret", "İşe giriş", "SGK girişi"] : ["Ad soyad", "Görev", "Grup", "Telefon", "İşe giriş"]}
              satirlar={() => sonuc.map((x) => finans
                ? [x.ad, x.gorev, GRUP_ADI[x.grup], santiyeAdi(x.santiyeId), x.telefon ?? "", ucretMetni(x), x.iseGiris, x.sgkGirisi ? "Evet" : "Hayır"]
                : [x.ad, x.gorev, GRUP_ADI[x.grup], x.telefon ?? "", x.iseGiris])} />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Ozet etiket="Aktif personel" deger={String(aktifler.length)} />
        <Ozet etiket="Şantiyede çalışan" deger={String(sahada)} alt="usta, işçi ve taşeron" />
        {finans
          ? <Ozet etiket="Aylık işçilik gideri" deger={fmtTL(Math.round(aylik))} alt="yevmiye × 22 gün + maaşlar" />
          : <Ozet etiket="Usta" deger={String(aktifler.filter((x) => /usta|formen|operatör/i.test(x.gorev)).length)} />}
        <Ozet etiket="Belge ve SGK uyarısı" deger={String(uyarilar.length)} ton={uyarilar.some((u) => u.seviye === "risk") ? "risk" : uyarilar.length ? "dikkat" : undefined} />
      </div>

      {uyarilar.length > 0 && (
        <Card className="mt-4 border-border bg-card">
          <CardHeader><CardTitle className="text-base">Dikkat edilmesi gerekenler</CardTitle></CardHeader>
          <CardContent className="px-0">
            <ul className="divide-y divide-turuncu-cizgi">
              {uyarilar.slice(0, 6).map((u, i) => (
                <li key={i}>
                  <button className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-sm hover:bg-secondary/60" onClick={() => setDetay(u.personelId)}>
                    {u.seviye === "risk" ? <OctagonAlert className="size-4 shrink-0 text-destructive" /> : <AlertTriangle className="size-4 shrink-0 text-warning" />}
                    <span className="flex-1">{u.metin}</span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-secondary p-1" role="tablist" aria-label="Personel grubu">
          {FILTRELER.map((f) => (
            <button key={f.id} role="tab" aria-selected={filtre === f.id} onClick={() => setFiltre(f.id)}
              className={cn("h-9 shrink-0 rounded-md px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground", filtre === f.id && "bg-card text-foreground shadow-sm")}>
              {f.ad}
            </button>
          ))}
        </div>
        {rol !== "sef" && (
          <NativeSelect value={santiye} onChange={(e) => setSantiye(e.target.value)} aria-label="Şantiye" className="h-11 w-auto">
            <option value="hepsi">Tüm şantiyeler ve ofis</option>
            {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            <option value={MERKEZ}>Merkez ofis</option>
          </NativeSelect>
        )}
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={ara} onChange={(e) => setAra(e.target.value)} placeholder="İsim, görev veya firma ara" className="h-11 pl-9" aria-label="Personel ara" />
        </div>
      </div>

      <Card className="mt-4 border-border bg-card py-2">
        <CardContent className="px-0">
          {sonuc.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="font-semibold">{ara ? "Aramaya uyan personel yok" : "Bu listede kimse yok"}</p>
              {!ara && filtre !== "ayrilan" && <Button className="mt-3" onClick={ekleAc}><UserPlus />Personel ekle</Button>}
            </div>
          ) : (
            <ul className="divide-y divide-turuncu-cizgi">
              {sonuc.map((x) => {
                const kisiUyari = uyarilar.filter((u) => u.personelId === x.id);
                const gizli = !finans;
                return (
                  <li key={x.id}>
                    <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-secondary/60 sm:px-5" onClick={() => setDetay(x.id)}>
                      <span className={cn("grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold",
                        x.grup === "kadro" ? "bg-celik-soft text-info-text" : x.grup === "taseron" ? "bg-secondary text-secondary-foreground" : "bg-accent text-accent-foreground")}>
                        {basHarfler(x.ad)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold">{x.ad}</span>
                          {kisiUyari.some((u) => u.seviye === "risk") && <Badge variant="danger">Eksik evrak</Badge>}
                          {!kisiUyari.some((u) => u.seviye === "risk") && kisiUyari.length > 0 && <Badge variant="warning">Belge bitiyor</Badge>}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {x.gorev}{x.taseronFirma ? ` · ${x.taseronFirma}` : ""}{rol !== "sef" ? ` · ${santiyeAdi(x.santiyeId)}` : ""}
                        </span>
                      </span>
                      {!gizli && <span className="hidden text-right text-sm font-semibold tabular sm:block">{ucretMetni(x)}</span>}
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="mt-4 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        <b className="text-foreground">Personel ve puantaj farkı:</b> Burada kişi bir kez kaydedilir (görev, ücret, şantiye, belgeler). Puantajda ise her gün
        bu listeden “geldi / gelmedi” işaretlenir. Puantajdan eklenen işçi de buraya düşer. Taşeron çalışanlarının puantajını firması tutar;
        burada yalnızca şantiyede kim var, belgesi geçerli mi diye izlenir.
      </div>
      <OrnekVeriNotu className="mt-6" />

      {detayKisi && (
        <DetayPenceresi key={detayKisi.id} x={detayKisi} bugun={bugun} finans={finans} santiyeSec={rol !== "sef"} santiyeler={santiyeler} onKapat={() => setDetay(null)} />
      )}
      <PersonelEklePenceresi
        key={ekleNo}
        acik={ekleAcik}
        rol={rol}
        bugun={bugun}
        santiyeler={santiyeler}
        varsayilanSantiye={rol === "sef" ? sefSantiye : santiye !== "hepsi" && santiye !== MERKEZ ? santiye : "s1"}
        onKapat={() => setEkleAcik(false)}
        onEkle={(x) => { personelEkle(x); setEkleAcik(false); }}
      />
    </>
  );
}

function Ozet({ etiket, deger, alt, ton }: { etiket: string; deger: string; alt?: string; ton?: "dikkat" | "risk" }) {
  return (
    <Card className="gap-1 border-border bg-card py-4">
      <CardContent className="px-4">
        <div className="text-sm text-muted-foreground">{etiket}</div>
        <div className={cn("font-display text-2xl font-bold tabular sm:text-3xl", ton === "risk" && "text-destructive", ton === "dikkat" && "text-warning")}>{deger}</div>
        {alt && <div className="text-xs text-muted-foreground">{alt}</div>}
      </CardContent>
    </Card>
  );
}

type SantiyeOzeti = { id: string; ad: string };

function DetayPenceresi({ x, bugun, finans, santiyeSec, santiyeler, onKapat }: {
  x: Personel; bugun: string; finans: boolean; santiyeSec: boolean; santiyeler: SantiyeOzeti[]; onKapat: () => void;
}) {
  const [cikisSor, setCikisSor] = React.useState(false);
  const gizli = !finans;
  const santiyeAdi = x.santiyeId ? santiyeler.find((s) => s.id === x.santiyeId)?.ad ?? "Şantiye" : "Merkez ofis";
  return (
    <Dialog open onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-accent font-bold text-accent-foreground">{basHarfler(x.ad)}</span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">{x.ad}</DialogTitle>
            <DialogDescription>{x.gorev} · {GRUP_ADI[x.grup]}{x.aktif ? "" : " · Ayrıldı"}</DialogDescription>
          </div>
        </div>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4 text-sm">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Bilgi ad="Çalıştığı yer" deger={santiyeAdi} />
            {x.taseronFirma && <Bilgi ad="Taşeron firma" deger={x.taseronFirma} />}
            {!gizli && <Bilgi ad="Ücret" deger={ucretMetni(x)} />}
            <Bilgi ad="İşe giriş" deger={kisaTarih(x.iseGiris)} />
            {x.cikis && <Bilgi ad="Ayrılış" deger={kisaTarih(x.cikis)} />}
            {x.grup !== "taseron" && (
              <Bilgi ad="SGK girişi" deger={x.sgkGirisi ? "Yapıldı" : <span className="font-semibold text-destructive">Yapılmadı</span>} />
            )}
          </dl>
          {x.telefon && (
            <Button asChild variant="outline" size="lg" className="w-full"><a href={`tel:${x.telefon.replace(/\s/g, "")}`}><Phone />{x.telefon}</a></Button>
          )}

          <div>
            <div className="mb-2 font-semibold">Belgeler</div>
            {x.belgeler.length === 0 ? (
              <p className="text-muted-foreground">Kayıtlı belge yok.</p>
            ) : (
              <ul className="space-y-2">
                {x.belgeler.map((b) => {
                  const d = belgeDurumu(b, bugun);
                  return (
                    <li key={b.tur} className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
                      <FileBadge className="size-4 shrink-0 text-muted-foreground" />
                      <span className="flex-1">{BELGE_ADI[b.tur]}</span>
                      {b.bitis && <span className="text-xs text-muted-foreground">{kisaTarih(b.bitis)}</span>}
                      <Badge variant={d === "doldu" ? "danger" : d === "yaklasti" ? "warning" : "success"}>{d === "doldu" ? "Doldu" : d === "yaklasti" ? "Bitiyor" : "Geçerli"}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {x.aktif && x.grup !== "taseron" && !x.sgkGirisi && finans && (
            <Button variant="outline" size="lg" className="w-full" onClick={() => personelGuncelle(x.id, { sgkGirisi: true })}><Check />SGK girişi yapıldı olarak işaretle</Button>
          )}

          {x.aktif && santiyeSec && (
            <div className="space-y-2">
              <Label htmlFor="pd-santiye" className="flex items-center gap-2"><ArrowRightLeft className="size-4" />Başka şantiyeye gönder</Label>
              <NativeSelect id="pd-santiye" value={x.santiyeId ?? MERKEZ} onChange={(e) => personelGuncelle(x.id, { santiyeId: e.target.value === MERKEZ ? undefined : e.target.value })}>
                {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                <option value={MERKEZ}>Merkez ofis</option>
              </NativeSelect>
              <p className="text-xs text-muted-foreground">Yarından itibaren yeni şantiyenin puantajında görünür.</p>
            </div>
          )}
        </div>
        <div className="sticky bottom-0 border-t border-yuzey-border bg-card px-5 py-4">
          {!x.aktif ? (
            <Button size="xl" className="w-full" onClick={() => personelGuncelle(x.id, { aktif: true, cikis: undefined })}><UserCheck />Yeniden işe al</Button>
          ) : cikisSor ? (
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" size="xl" onClick={() => setCikisSor(false)}><X />Vazgeç</Button>
              <Button variant="destructive" size="xl" onClick={() => { personelGuncelle(x.id, { aktif: false, cikis: bugun }); onKapat(); }}><UserMinus />Evet, ayrıldı</Button>
            </div>
          ) : (
            <Button variant="outline" size="xl" className="w-full" onClick={() => setCikisSor(true)}><UserMinus />İşten ayrıldı</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Bilgi({ ad, deger }: { ad: string; deger: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{ad}</dt>
      <dd className="font-medium">{deger}</dd>
    </div>
  );
}

const BELGE_SECENEK: BelgeTuru[] = ["myk", "isg", "saglik", "operator", "ehliyet"];

export function PersonelEklePenceresi({ acik, rol, bugun, santiyeler, varsayilanSantiye, sadeceSaha, onKapat, onEkle }: {
  /** Puantaj listesinden açılınca yalnızca usta ve işçi eklenir */
  sadeceSaha?: boolean;
  acik: boolean; rol: string; bugun: string; santiyeler: SantiyeOzeti[]; varsayilanSantiye: string; onKapat: () => void; onEkle: (x: Personel) => void;
}) {
  const sef = rol === "sef";
  // Şef ücret girmez ve görmez: usta/işçinin yevmiyesi birim fiyat kartındaki ortalamayla açılır, patron Personel ekranından düzeltir.
  const { fiyatlar } = useDurum();
  const varsayilanYevmiye = fiyatlar.find((f) => f.id === "yevmiye")?.fiyat ?? 2400;
  const [grup, setGrup] = React.useState<PersonelGrubu>("saha");
  const [ad, setAd] = React.useState("");
  const [gorev, setGorev] = React.useState(GOREVLER.saha[0]);
  const [santiyeId, setSantiyeId] = React.useState(varsayilanSantiye);
  const [telefon, setTelefon] = React.useState("");
  const [ucret, setUcret] = React.useState("");
  const [firma, setFirma] = React.useState("");
  const [iseGiris, setIseGiris] = React.useState(bugun);
  const [sgk, setSgk] = React.useState(false);
  const [belgeler, setBelgeler] = React.useState<Partial<Record<BelgeTuru, string>>>({});

  const gruplar: PersonelGrubu[] = sadeceSaha ? ["saha"] : sef ? ["saha", "taseron"] : ["saha", "kadro", "taseron"];
  const grupSec = (g: PersonelGrubu) => { setGrup(g); setGorev(GOREVLER[g][0]); if (g === "kadro" && !ucret) setUcret(""); };
  const ucretTL = sayiOku(ucret);
  const tamam = ad.trim().split(/\s+/).length >= 2 && (grup === "taseron" ? firma.trim().length > 1 : sef || ucretTL > 0);

  return (
    <Dialog open={acik} onOpenChange={(a) => !a && onKapat()}>
      <DialogContent className="max-w-md bg-yuzey p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center gap-3 border-b border-yuzey-border bg-card px-5 py-4 pr-14">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-primary"><UserPlus className="size-5" /></span>
          <div className="min-w-0">
            <DialogTitle className="pr-0 text-lg leading-tight">Personel ekle</DialogTitle>
            <DialogDescription>Bir kez kaydedilir, puantajda kendiliğinden çıkar.</DialogDescription>
          </div>
        </div>
        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
          {gruplar.length > 1 && <div className={cn("grid gap-1 rounded-lg bg-secondary p-1", gruplar.length === 3 ? "grid-cols-3" : "grid-cols-2")} role="radiogroup" aria-label="Personel türü">
            {gruplar.map((g) => (
              <button key={g} type="button" role="radio" aria-checked={grup === g} onClick={() => grupSec(g)}
                className={cn("h-11 rounded-md text-sm font-semibold text-muted-foreground", grup === g && "bg-card text-foreground shadow-sm")}>
                {GRUP_ADI[g]}
              </button>
            ))}
          </div>}
          <div className="space-y-2">
            <Label htmlFor="pe-santiye">Hangi şantiyede çalışacak?</Label>
            <NativeSelect id="pe-santiye" value={santiyeId} onChange={(e) => setSantiyeId(e.target.value)} disabled={sef}>
              {santiyeler.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
              {grup === "kadro" && <option value={MERKEZ}>Merkez ofis</option>}
            </NativeSelect>
          </div>
          <div className="space-y-2"><Label htmlFor="pe-ad">Ad soyad</Label><Input id="pe-ad" value={ad} onChange={(e) => setAd(e.target.value)} placeholder="Örn: Ahmet Kara" /></div>
          <div className="space-y-2">
            <Label htmlFor="pe-gorev">{grup === "taseron" ? "İşi" : "Görevi"}</Label>
            <NativeSelect id="pe-gorev" value={gorev} onChange={(e) => setGorev(e.target.value)}>
              {GOREVLER[grup].map((m) => <option key={m}>{m}</option>)}
            </NativeSelect>
          </div>
          {grup === "taseron" ? (
            <div className="space-y-2"><Label htmlFor="pe-firma">Taşeron firma</Label><Input id="pe-firma" value={firma} onChange={(e) => setFirma(e.target.value)} placeholder="Örn: Aksu Elektrik Ltd." /></div>
          ) : sef ? null : (
            <div className="space-y-2">
              <Label htmlFor="pe-ucret">{grup === "kadro" ? "Aylık net maaş (TL)" : "Günlük yevmiye (TL)"}</Label>
              <Input id="pe-ucret" inputMode="decimal" value={ucret} onChange={(e) => setUcret(e.target.value)} placeholder={grup === "kadro" ? "Örn: 65.000" : "Örn: 2.400"} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label htmlFor="pe-tel">Telefon</Label><Input id="pe-tel" inputMode="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} placeholder="05xx xxx xx xx" /></div>
            <div className="space-y-2"><Label htmlFor="pe-giris">İşe giriş</Label><Input id="pe-giris" type="date" value={iseGiris} onChange={(e) => setIseGiris(e.target.value)} /></div>
          </div>
          {grup !== "taseron" && (
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-3 text-sm">
              <span><span className="font-medium">SGK işe giriş bildirgesi yapıldı</span><span className="block text-xs text-muted-foreground">İşe başlamadan önce yapılması zorunludur.</span></span>
              <Switch checked={sgk} onCheckedChange={setSgk} />
            </label>
          )}
          <div className="space-y-2">
            <Label>Belgeler (bitiş tarihi, isteğe bağlı)</Label>
            {BELGE_SECENEK.map((b) => (
              <div key={b} className="flex items-center gap-2">
                <span className="flex-1 text-sm">{BELGE_ADI[b]}</span>
                <Input type="date" aria-label={`${BELGE_ADI[b]} bitiş tarihi`} className="h-10 w-40" value={belgeler[b] ?? ""} onChange={(e) => setBelgeler({ ...belgeler, [b]: e.target.value })} />
              </div>
            ))}
          </div>
        </div>
        <div className="sticky bottom-0 grid grid-cols-2 gap-3 border-t border-yuzey-border bg-card px-5 py-4">
          <Button type="button" variant="outline" size="xl" onClick={onKapat}><X />Vazgeç</Button>
          <Button type="button" size="xl" disabled={!tamam} onClick={() => onEkle({
            id: "p" + Date.now().toString(36),
            ad: ad.trim(),
            gorev,
            grup,
            santiyeId: santiyeId === MERKEZ ? undefined : santiyeId,
            telefon: telefon.trim() || undefined,
            ucretTipi: grup === "kadro" ? "aylik" : "gunluk",
            ucret: grup === "taseron" ? 0 : sef ? varsayilanYevmiye : ucretTL,
            taseronFirma: grup === "taseron" ? firma.trim() : undefined,
            iseGiris: iseGiris || bugun,
            sgkGirisi: grup === "taseron" ? true : sgk,
            belgeler: BELGE_SECENEK.filter((b) => belgeler[b]).map((b) => ({ tur: b, bitis: belgeler[b] })),
            aktif: true,
          })}><Check />Kaydet</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
