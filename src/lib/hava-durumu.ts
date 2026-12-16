/**
 * Konum ve hava durumu (rapor formunu kendiliğinden doldurmak için).
 * Şantiye-M hava ve sıcaklığı Meteoroloji'den kendisi çeker; biz kendi kaydımız ve fotoğraf damgası için alırız.
 *
 * Hava servisi: Open-Meteo (anahtar gerektirmez). DİKKAT: ücretsiz sürümü ticari kullanıma kapalıdır.
 * Müşterilere açmadan önce Open-Meteo'nun ücretli planına veya başka bir servise geçilmeli; değişiklik bu dosyada.
 */
import type { Hava } from "./ornek-veri";

export type Konum = { lat: number; lon: number; dogruluk?: number };

/** Telefonun konumunu ister. İzin verilmezse veya 8 saniyede gelmezse null döner. */
export function konumAl(zamanAsimi = 8000): Promise<Konum | null> {
  return new Promise((sonuc) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return sonuc(null);
    try {
      navigator.geolocation.getCurrentPosition(
        (p) => sonuc({ lat: p.coords.latitude, lon: p.coords.longitude, dogruluk: p.coords.accuracy }),
        () => sonuc(null),
        { enableHighAccuracy: true, timeout: zamanAsimi, maximumAge: 5 * 60_000 }
      );
    } catch {
      sonuc(null);
    }
  });
}

/** Konum izni daha önce verildiyse true (izin penceresi açmadan sormak için) */
export async function konumIzniVar() {
  try {
    const d = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    return d?.state === "granted";
  } catch {
    return false;
  }
}

/** WMO hava kodu + rüzgâr hızından formdaki 5 seçenekten birine */
export function havaKodundan(kod: number, ruzgarKmS: number): Hava {
  if ([71, 73, 75, 77, 85, 86].includes(kod)) return "karli";
  if ((kod >= 51 && kod <= 67) || (kod >= 80 && kod <= 82) || kod >= 95) return "yagmurlu";
  if (ruzgarKmS >= 35) return "ruzgarli";
  if (kod <= 1) return "gunesli";
  return "bulutlu";
}

export async function anlikHava(k: Konum): Promise<{ hava: Hava; sicaklik: number } | null> {
  try {
    const adres = `https://api.open-meteo.com/v1/forecast?latitude=${k.lat.toFixed(4)}&longitude=${k.lon.toFixed(4)}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`;
    const y = await fetch(adres, { signal: AbortSignal.timeout(8000) });
    if (!y.ok) return null;
    const v = (await y.json()) as { current?: { temperature_2m: number; weather_code: number; wind_speed_10m: number } };
    if (!v.current) return null;
    return { hava: havaKodundan(v.current.weather_code, v.current.wind_speed_10m), sicaklik: Math.round(v.current.temperature_2m) };
  } catch {
    return null;
  }
}

export function konumMetni(k: Konum) {
  return `${k.lat.toFixed(5)}, ${k.lon.toFixed(5)}`;
}
