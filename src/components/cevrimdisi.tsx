"use client";
/**
 * Çevrimdışı çalışmanın arayüzü: bağlantı dinleyicisi, giden kutusundaki kayıtları ekranlara geri koyma,
 * alt menünün üstündeki durum şeridi ve Menü'deki "Çevrimdışı çalışma" kartı.
 */
import * as React from "react";
import { CheckCircle2, CloudOff, CloudUpload, Loader2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useDepo } from "@/lib/depo";
import {
  GIDEN_TUR_ADI, baglantiDeposu, baglantiyiGuncelle, gidenDeposu, gidenleriYukle, kutuyuGonder, testModu, type GidenKayit,
} from "@/lib/cevrimdisi";
import { dokumanGeriKoy, type Dokuman } from "@/lib/dokuman";
import { calismaDeposu, yakitDeposu, type Calisma, type YakitKaydi } from "@/lib/makine";
import { isgKontrolDeposu, olayDeposu, zimmetDeposu, type IsgKontrol, type KkdZimmet, type Olay } from "@/lib/isg";
import type { Gorev, GunlukRapor } from "@/lib/ornek-veri";
import { satinAlmaDeposu, type SatinAlma } from "@/lib/satin-alma";
import { useDurum } from "@/lib/uygulama";
import { cn } from "@/lib/utils";

let geriYuklendi = false;

/** Uygulama açılınca bir kez çalışır: bağlantıyı dinler, kapanmadan önce gönderilemeyen kayıtları geri koyar */
export function CevrimdisiYonetici() {
  const { raporlar, raporEkle, gorevler, gorevEkle } = useDurum();
  const durum = React.useRef({ raporlar, gorevler, raporEkle, gorevEkle });
  React.useEffect(() => {
    durum.current = { raporlar, gorevler, raporEkle, gorevEkle };
  });

  React.useEffect(() => {
    baglantiyiGuncelle();
    window.addEventListener("online", baglantiyiGuncelle);
    window.addEventListener("offline", baglantiyiGuncelle);
    if (!geriYuklendi) {
      geriYuklendi = true;
      gidenleriYukle().then((l) => {
        l.forEach((k) => geriKoy(k, durum.current));
        if (baglantiDeposu.al().cevrimici) void kutuyuGonder();
      });
    }
    return () => {
      window.removeEventListener("online", baglantiyiGuncelle);
      window.removeEventListener("offline", baglantiyiGuncelle);
    };
  }, []);
  return null;
}

type DurumRef = { raporlar: GunlukRapor[]; gorevler: Gorev[]; raporEkle: (r: GunlukRapor) => void; gorevEkle: (g: Gorev) => void };
const varMi = <T extends { id: string }>(l: T[], id: string) => l.some((x) => x.id === id);

/** Kutudaki kayıt bellekteki listede yoksa (uygulama kapanıp açıldıysa) geri eklenir */
function geriKoy(k: GidenKayit, d: DurumRef) {
  const fotoUrl = (k.fotolar ?? []).map((b) => URL.createObjectURL(b));
  switch (k.tur) {
    case "rapor": {
      const r = k.veri as GunlukRapor;
      if (!varMi(d.raporlar, r.id)) d.raporEkle(r);
      break;
    }
    case "gorev": {
      const g = k.veri as Gorev;
      if (!varMi(d.gorevler, g.id)) d.gorevEkle({ ...g, fotoUrl });
      break;
    }
    case "isg": {
      const x = k.veri as IsgKontrol;
      isgKontrolDeposu.ayarla((l) => (varMi(l, x.id) ? l : [x, ...l]));
      break;
    }
    case "olay": {
      const x = k.veri as Olay;
      olayDeposu.ayarla((l) => (varMi(l, x.id) ? l : [{ ...x, fotoUrl }, ...l]));
      break;
    }
    case "talep": {
      const x = k.veri as SatinAlma;
      satinAlmaDeposu.ayarla((l) => (varMi(l, x.id) ? l : [x, ...l]));
      break;
    }
    case "zimmet": {
      const x = k.veri as KkdZimmet;
      zimmetDeposu.ayarla((l) => (varMi(l, x.id) ? l : [x, ...l]));
      break;
    }
    case "dokuman": {
      dokumanGeriKoy(k.veri as { dokuman: Dokuman; cevapVerilen?: string; yerine?: string }, k.fotolar?.[0]);
      break;
    }
    case "calisma": {
      const x = k.veri as Calisma[];
      calismaDeposu.ayarla((l) => {
        const yeni = x.filter((c) => !varMi(l, c.id));
        return [...yeni, ...l.filter((o) => !yeni.some((c) => c.makineId === o.makineId && c.tarih === o.tarih))];
      });
      break;
    }
    case "yakit": {
      const x = k.veri as YakitKaydi;
      yakitDeposu.ayarla((l) => (varMi(l, x.id) ? l : [{ ...x, fotoUrl }, ...l]));
      break;
    }
    case "teslim": {
      const x = k.veri as { satinAlmaId: string; teslim: SatinAlma["teslimler"][number] };
      satinAlmaDeposu.ayarla((l) => l.map((sa) => (sa.id === x.satinAlmaId && !varMi(sa.teslimler, x.teslim.id) ? { ...sa, teslimler: [...sa.teslimler, x.teslim] } : sa)));
      break;
    }
  }
}

/** Her ekranın üstünde: çevrimdışıyken, gönderirken ve gönderim bitince kısa süre görünür */
export function CevrimdisiSeridi() {
  const b = useDepo(baglantiDeposu);
  const giden = useDepo(gidenDeposu);
  const [bitti, setBitti] = React.useState(false);
  React.useEffect(() => {
    if (!b.sonGonderim || giden.length) return;
    setBitti(true);
    const t = window.setTimeout(() => setBitti(false), 3500);
    return () => window.clearTimeout(t);
  }, [b.sonGonderim, giden.length]);

  let icerik: React.ReactNode = null;
  let renk = "";
  if (!b.cevrimici) {
    renk = "bg-amber-100 text-amber-950 border-amber-300";
    icerik = (
      <><WifiOff className="size-4 shrink-0" />
        <span>{giden.length ? `Çevrimdışı · ${giden.length} kayıt telefonda bekliyor` : "Çevrimdışı · Girdiğiniz kayıtlar telefona kaydedilir"}{b.test ? " (deneme)" : ""}</span></>
    );
  } else if (giden.length && b.bekleyenler) {
    renk = "bg-sky-100 text-sky-950 border-sky-300";
    icerik = <><Loader2 className="size-4 shrink-0 animate-spin" /><span>{giden.length} kayıt gönderiliyor…</span></>;
  } else if (bitti) {
    renk = "bg-emerald-100 text-emerald-950 border-emerald-300";
    icerik = <><CheckCircle2 className="size-4 shrink-0" /><span>Bekleyen kayıtlar gönderildi</span></>;
  }
  if (!icerik) return null;
  return (
    <div role="status" aria-live="polite"
      className={cn("mb-4 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold", renk)}>
      {icerik}
    </div>
  );
}

/** Menü ekranında: bekleyen kayıtlar, deneme anahtarı */
export function CevrimdisiKarti() {
  const b = useDepo(baglantiDeposu);
  const giden = useDepo(gidenDeposu);
  return (
    <Card className="mt-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{b.cevrimici ? <CloudUpload className="size-5 text-success" /> : <CloudOff className="size-5 text-warning" />}Çevrimdışı çalışma</CardTitle>
        <CardDescription>Sinyal yokken uygulama açılır; rapor, görev, İSG ve teslim kayıtları fotoğraflarıyla telefonda saklanır, bağlantı gelince kendiliğinden gönderilir.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>Durum: <span className={cn("font-semibold", b.cevrimici ? "text-success" : "text-warning")}>{b.cevrimici ? "Çevrimiçi" : "Çevrimdışı"}</span></span>
          <span className="text-muted-foreground">{giden.length} kayıt bekliyor</span>
        </div>
        {giden.length > 0 && (
          <ul className="divide-y rounded-xl border text-sm">
            {giden.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0"><span className="font-semibold">{GIDEN_TUR_ADI[g.tur]}</span><span className="block truncate text-muted-foreground">{g.ozet}</span></span>
                <span className="shrink-0 text-xs text-muted-foreground">{new Date(g.zaman).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}{g.fotoSayisi ? ` · ${g.fotoSayisi} foto` : ""}</span>
              </li>
            ))}
          </ul>
        )}
        <label className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3 text-sm">
          <span><span className="font-semibold">Bağlantı yokmuş gibi dene</span><span className="block text-xs text-muted-foreground">Prototip: uçak moduna almadan denemek için</span></span>
          <Switch checked={b.test} onCheckedChange={testModu} aria-label="Çevrimdışı deneme modu" />
        </label>
        {b.cevrimici && giden.length > 0 && <Button variant="outline" onClick={() => void kutuyuGonder()} disabled={b.gonderiyor}><CloudUpload />Şimdi gönder</Button>}
      </CardContent>
    </Card>
  );
}
