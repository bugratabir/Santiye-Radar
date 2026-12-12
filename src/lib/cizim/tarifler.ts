/**
 * METRAJ TARİFLERİ — ürünün (bizim) yazdığı, TÜM müşterilere ortak, genel yönergeler.
 *
 * Bir tarif, bir kalemin bir DWG projesinden NASIL ölçüleceğini anlatır (hangi pafta, hangi
 * etiket, hangi formül, neyin düşüleceği). Projeye özel sayı içermez; AI her yeni projede bu
 * tarifleri o projenin kendi elemanlarına uygular.
 *
 * Saklama: şimdilik sunucuda `veri/metraj-tarifleri.json` (lib/cizim/tarif-deposu.ts).
 * Supabase'e geçişte tablo (şirkete bağlı DEĞİL, global):
 *   create table metraj_tarifleri (
 *     kalem_id text primary key,       -- METRAJ_KALEMLERI id'si veya "genel"
 *     baslik   text not null,
 *     tarif    text not null,
 *     aktif    boolean not null default true,
 *     guncelleyen uuid, guncelleme timestamptz default now()
 *   );
 *   -- RLS: herkes okur, yalnızca ürün yöneticisi (service role) yazar.
 */
export type MetrajTarifi = { kalemId: string; baslik: string; tarif: string; aktif: boolean };

/** Tüm kalemler için geçerli genel kurallar bu anahtarla saklanır. */
export const GENEL_TARIF = "genel";

export const VARSAYILAN_TARIFLER: MetrajTarifi[] = [
  {
    kalemId: GENEL_TARIF, baslik: "Genel kurallar", aktif: true,
    tarif: [
      "Betonarme kalemlerini STATİK projeden, ince işleri MİMARİ projeden, iksa ve kuyu temeli GEOTEKNİK projeden al; aynı elemanı iki çizimden sayma.",
      "Kat yüksekliklerini statik kalıp planlarındaki kotlardan (ör. +1.00 / +3.88) ve mimari kesitlerden bul; ikisi çelişirse statiği esas al ve uyarı yaz.",
      "Her katı ayrı kalem veya ayrı satır olarak yaz; 'yer' alanına kat adını koy.",
      "Detay paftalarındaki, donatı tablolarındaki ve kolon açılımlarındaki tekrar eden etiketleri plan gibi sayma; eleman adetlerini KALIP/APLİKASYON planlarından al.",
      "Fire payını miktara ekleme; fire birim fiyat kartında ayrıca uygulanır.",
    ].join("\n"),
  },
  { kalemId: "kazi", baslik: "Temel kazısı", aktif: true, tarif: "Kazı alanı = bina oturumu + her yönde 1 m çalışma payı (iksa varsa iksa iç yüzüne kadar). Derinlik = doğal zemin kotu − (radye alt kotu − grobeton ve koruma betonu kalınlıkları). Geoteknik kesitlerdeki kazı sınırını varsa onu kullan." },
  { kalemId: "kuyu-temel", baslik: "Kuyu temel / keson kazık", aktif: true, tarif: "Geoteknik projedeki her kuyu (A1, A2 …) için kesit ölçüsü × derinlik. Derinlik kesitteki üst ve alt kotlardan. Aynı tip kuyuları adet ile birleştir." },
  { kalemId: "ankraj", baslik: "Öngermeli ankraj", aktif: true, tarif: "Ankraj adedi × ankraj boyu (serbest boy + kök boyu). Adetleri iksa görünüşünden veya kesitlerdeki sıra × aralıktan çıkar." },
  { kalemId: "puskurtme", baslik: "Püskürtme beton", aktif: true, tarif: "İksa uzunluğu × kazı derinliği. Kuyu perdeler arası açıklıklar için uygula." },
  { kalemId: "grobeton", baslik: "Grobeton", aktif: true, tarif: "Radye/temel alanı × grobeton kalınlığı (kesitte yoksa 10 cm). Su yalıtımı koruma betonu ayrı satır." },
  {
    kalemId: "beton-c30", baslik: "Betonarme betonu", aktif: true,
    tarif: [
      "Radye: radye alanı × kalınlık (kesitte 'd=60' veya 'Radye Temel (60 cm)').",
      "Kolon: her kolon etiketi 'S101 (35/60)' → en 0,35 × boy 0,60; yükseklik = kat yüksekliği − döşeme kalınlığı. Aynı kesitli kolonları adetle birleştir. Kesit dik dörtgen değilse kapalı şekil alanını kullan.",
      "Perde: 'P118 (30/471)' → kalınlık 0,30 × boy 4,71 × (kat yüksekliği − döşeme kalınlığı).",
      "Kolon ve kiriş donatı kesitlerinde ölçüyü kesit çiziminin hemen altında yazan değerden al (ör. '35/60'); dimension ölçülerini kullanma.",
      "Kiriş: 'K101 (30/40)' → genişlik 0,30 × net boy (mesnetler arası) × (kiriş yüksekliği − döşeme kalınlığı). Boyu kalıp planındaki kiriş çizgisinden veya aks aralığından al.",
      "Döşeme: döşeme brüt alanı × kalınlık (d=12 cm gibi); merdiven ve asansör boşluklarını düş.",
      "Merdiven: eğik plak + basamaklar; plan alanı × eşdeğer kalınlık (~0,25 m), yaklaşık olduğunu belirt.",
    ].join("\n"),
  },
  { kalemId: "kalip", baslik: "Kalıp", aktif: true, tarif: "Kolon: çevre × net yükseklik. Perde: 2 × boy × net yükseklik. Kiriş: (2 × sarkma yüksekliği + genişlik) × net boy. Döşeme: alt yüzey alanı. Radye: çevre × kalınlık." },
  { kalemId: "demir", baslik: "Donatı", aktif: true, tarif: "Kolon ve kiriş donatı kesitlerinde kesit ölçüsünü ve donatıyı (ör. '8Ø16', 'Ø8/10') kesit çiziminin hemen altında yazan değerden al; dimension ölçülerini kullanma. Donatı tablosu ve açılımlar varsa: adet × boy × birim ağırlık (Ø8 0,395; Ø10 0,617; Ø12 0,888; Ø14 1,208; Ø16 1,578; Ø20 2,466 kg/m) × 0,001 → ton. Yoksa beton hacmi × oran (radye ~90, kolon-perde ~140, kiriş-döşeme ~100 kg/m³) ve guven=dusuk." },
  { kalemId: "su-yalitim", baslik: "Temel su yalıtımı", aktif: true, tarif: "Radye alt yüzey alanı + bodrum perdelerinin dış yüz alanı (çevre × bodrum yüksekliği) + bindirme payı yok (fire kartta)." },
  { kalemId: "duvar", baslik: "Duvar", aktif: true, tarif: "Mimari planlardan her kat için duvar boyu × (kat yüksekliği − döşeme kalınlığı) − kapı ve pencere boşlukları (kapı etiketlerinden K2-90/210 → 0,90 × 2,10). Dış ve iç duvarları ayrı satır yaz; kalınlığa göre tuğla/gazbeton kalemini seç." },
  { kalemId: "siva", baslik: "İç sıva", aktif: true, tarif: "İç duvarların iki yüzü + dış duvarların iç yüzü, boşluklar düşülmüş. Islak hacimlerde seramik kaplanacak yüzeyleri düş." },
  { kalemId: "dis-siva", baslik: "Dış sıva / cephe", aktif: true, tarif: "Cephe çevresi × bina yüksekliği − pencere ve kapı boşlukları. Mantolama varsa aynı alanı mantolamaya da yaz." },
  { kalemId: "sap", baslik: "Şap", aktif: true, tarif: "Her katın net zemin alanı (mahal alanlarının toplamı); ıslak hacimler dahil." },
  { kalemId: "seramik", baslik: "Seramik", aktif: true, tarif: "Islak hacimlerde (banyo, WC, mutfak, balkon) zemin alanı + banyo/WC duvarlarında çevre × tavan yüksekliği − kapı boşluğu; mutfakta tezgâh arası 0,60 m yükseklik." },
  { kalemId: "parke", baslik: "Parke", aktif: true, tarif: "Oda, salon, koridor zemin alanları (ıslak hacimler hariç)." },
  { kalemId: "boya", baslik: "İç boya", aktif: true, tarif: "İç sıva alanı + tavan alanları (asma tavan olan yerler hariç)." },
  { kalemId: "pencere", baslik: "Pencere", aktif: true, tarif: "Pencere etiketlerinden (P1 120/150 gibi) adet × en × boy, her kat için." },
  { kalemId: "ic-kapi", baslik: "İç kapı", aktif: true, tarif: "Mimari plandaki iç kapı etiketlerini/bloklarını kat kat say; daire giriş kapılarını çelik kapıya yaz." },
  { kalemId: "cati", baslik: "Çatı", aktif: true, tarif: "Çatı plan alanı × eğim katsayısı (eğimden; %30 eğim ≈ 1,04, 30° ≈ 1,155) + saçak taşmaları." },
];

/** Tarifleri AI'ya gidecek metne çevirir. */
export function tarifMetni(t: MetrajTarifi[]): string {
  return t
    .filter((x) => x.aktif && x.tarif.trim())
    .map((x) => `### ${x.baslik} (${x.kalemId})\n${x.tarif.trim()}`)
    .join("\n\n");
}
