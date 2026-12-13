/**
 * Çizimden metraj — TARAYICI TARAFI istekler.
 *  - cizimOku: DWG/DXF dosyasını /api/cizim/oku'ya yükler (yükleme yüzdesiyle), ölçü özetini alır.
 *  - aiEslestir: yalnızca katman özetini /api/ai/cizim'e gönderir, eşleştirme önerisi alır.
 */
import type { CizimOzeti } from "./tipler";
import type { AiProjeKalemi, OlcuTuru } from "./eslestirme";

export class CizimHatasi extends Error {
  kod: string;
  /** Sunucunun hata cevabındaki analiz izi (proje metrajı), varsa */
  iz?: unknown;
  constructor(message: string, kod: string, iz?: unknown) {
    super(message);
    this.kod = kod;
    this.iz = iz;
    this.name = "CizimHatasi";
  }
}

const SERVIS_YOK = "Çizim okuma bu sürümde yok (statik önizleme). Uygulamayı bilgisayarınızda npm run dev ile çalıştırın.";

/** Dosyayı yükler; ilerleme 0-1 arası (yükleme), yükleme bitince "okunuyor" çağrılır. */
export function cizimOku(dosya: File, ilerleme: (oran: number) => void, okunuyor: () => void, sinyal?: AbortSignal): Promise<CizimOzeti> {
  return new Promise((coz, reddet) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/cizim/oku");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) ilerleme(e.loaded / e.total); };
    xhr.upload.onload = () => okunuyor();
    xhr.onerror = () => reddet(new CizimHatasi("Sunucuya ulaşılamadı. Uygulamanın npm run dev ile çalıştığından emin olun.", "ag"));
    xhr.onabort = () => reddet(new CizimHatasi("İptal edildi.", "iptal"));
    xhr.onload = () => {
      const veri = xhr.response as (CizimOzeti & { hata?: undefined }) | { hata?: string; kod?: string } | null;
      if (xhr.status === 404 || xhr.status === 405) return reddet(new CizimHatasi(SERVIS_YOK, "servis-yok"));
      if (xhr.status >= 400 || !veri || "hata" in veri && veri.hata)
        return reddet(new CizimHatasi((veri as { hata?: string } | null)?.hata ?? `Beklenmeyen bir hata oluştu (kod ${xhr.status}).`, (veri as { kod?: string } | null)?.kod ?? "bilinmiyor"));
      coz(veri as CizimOzeti);
    };
    sinyal?.addEventListener("abort", () => xhr.abort());
    const form = new FormData();
    form.set("dosya", dosya, dosya.name);
    xhr.send(form);
  });
}

export type AiEslesmesi = {
  katman: string; kalemId: string; olcu: OlcuTuru; carpan: number; ciftCizgi: boolean; yer: string; gerekce: string;
  guven: "yuksek" | "orta" | "dusuk"; ozelAd?: string; birim?: string;
};
export type AiEslestirmeCevabi = { eslesmeler: AiEslesmesi[]; uyarilar: string[]; ozet: string; model: string };

export async function aiEslestir(ozet: unknown, not: string, sinyal?: AbortSignal): Promise<AiEslestirmeCevabi> {
  let cevap: Response;
  try {
    cevap = await fetch("/api/ai/cizim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ozet, not }),
      signal: sinyal,
    });
  } catch {
    throw new CizimHatasi("Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.", "ag");
  }
  const veri = (await cevap.json().catch(() => null)) as (AiEslestirmeCevabi & { hata?: string; kod?: string }) | null;
  if (cevap.status === 404 || cevap.status === 405) throw new CizimHatasi(SERVIS_YOK, "servis-yok");
  if (!cevap.ok || !veri || veri.hata) throw new CizimHatasi(veri?.hata ?? `Beklenmeyen bir hata oluştu (kod ${cevap.status}).`, veri?.kod ?? "bilinmiyor");
  return { eslesmeler: veri.eslesmeler ?? [], uyarilar: veri.uyarilar ?? [], ozet: veri.ozet ?? "", model: veri.model ?? "" };
}

export type ProjeMetrajiCevabi = {
  katlar: { ad: string; altKot: number | null; ustKot: number | null; yukseklik: number }[];
  kalemler: AiProjeKalemi[];
  uyarilar: string[];
  ozet: string;
  model: string;
  /** Alınamayan kalem grupları; "Eksikleri tamamla" yalnızca bunları tekrar ister. */
  eksikParcalar: string[];
  /** Eksik gruplardan Google tarafındaki geçici bir hatayla (503, 500, kopma) alınamayanlar. */
  geciciEksik?: string[];
  /** Analiz kaydı için: her AI adımına giden talimat ve çizim metinleri, denemeler, ham cevap, elenen kalemler */
  iz?: unknown;
};

/** Çizimden kodla ölçülmüş kalemler: AI bunları yazmaz, yalnızca kontrol eder. */
export type OlculenBilgisi = { kalemler: string[]; katlar: ProjeMetrajiCevabi["katlar"]; ozet: string };

export async function projeMetrajiIste(cizimler: unknown[], not: string, sinyal?: AbortSignal, parcalar?: string[], olculen?: OlculenBilgisi): Promise<ProjeMetrajiCevabi> {
  let cevap: Response;
  try {
    cevap = await fetch("/api/ai/proje-metraj", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cizimler, not, ...(parcalar ? { parcalar } : {}), ...(olculen ? { olculen } : {}) }),
      signal: sinyal,
    });
  } catch (e) {
    if (sinyal?.aborted) throw new CizimHatasi("İptal edildi.", "iptal");
    void e;
    throw new CizimHatasi("Sunucuya ulaşılamadı. İnternet bağlantınızı ve npm run dev'in açık olduğunu kontrol edin.", "ag");
  }
  const veri = (await cevap.json().catch(() => null)) as (ProjeMetrajiCevabi & { hata?: string; kod?: string }) | null;
  if (cevap.status === 404 || cevap.status === 405) throw new CizimHatasi(SERVIS_YOK, "servis-yok");
  if (!cevap.ok || !veri || veri.hata) throw new CizimHatasi(veri?.hata ?? `Beklenmeyen bir hata oluştu (kod ${cevap.status}).`, veri?.kod ?? "bilinmiyor", veri?.iz);
  return { katlar: veri.katlar ?? [], kalemler: veri.kalemler ?? [], uyarilar: veri.uyarilar ?? [], ozet: veri.ozet ?? "", model: veri.model ?? "", eksikParcalar: veri.eksikParcalar ?? [], geciciEksik: veri.geciciEksik ?? [], iz: veri.iz };
}
