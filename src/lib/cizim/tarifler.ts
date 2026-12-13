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
      "En ve boyları PLANLARDAN, yükseklikleri KESİTLERDEN al. Kat yüksekliklerini statik kalıp planlarındaki kotlardan (ör. +1.00 / +3.88) ve mimari kesitlerden bul; ikisi çelişirse statiği esas al ve uyarı yaz.",
      "Önce BRÜT miktarı hesapla, sonra boşlukları (kapı, pencere, şaft, lento …) ayrı 'minha' satırlarında düş ve hangi elemana ait olduklarını açıklamaya yaz.",
      "Her katı ayrı kalem veya ayrı satır olarak yaz; 'yer' alanına kat adını koy (ör. 'Zemin Kat'). Birden fazla bölümü olan elemanlarda her bölüm için ara toplam ver.",
      "Detay paftalarındaki, donatı tablolarındaki ve kolon açılımlarındaki tekrar eden etiketleri plan gibi sayma; eleman adetlerini KALIP/APLİKASYON planlarından al.",
      "İnce işlerde MAHAL (oda) bazlı çalış: her mahal için taban alanı, çevre ve duvar yüzeyi (çevre × tavan yüksekliği) çıkar; kaplamaları (şap, seramik, parke, sıva, boya, fayans, asma tavan) mahal listesine göre dağıt.",
      "Fire payını miktara ekleme; fire birim fiyat kartında ayrıca uygulanır.",
    ].join("\n"),
  },
  {
    kalemId: "kazi", baslik: "Temel kazısı", aktif: true,
    tarif: [
      "Kazı hacmini temel planı veya kazı planı üzerinden hesapla; temellerin çakıştığı yerleri iki kez sayma.",
      "Kazı alanı = bina oturumu + her yönde 1 m çalışma payı (iksa varsa iksa iç yüzüne kadar). Derinlik = doğal zemin kotu − (radye alt kotu − grobeton ve koruma betonu kalınlıkları). Geoteknik kesitlerdeki kazı sınırını varsa onu kullan.",
      "Zemin sınıfı (yumuşak/sert toprak, küskülük, yumuşak/sert kaya) birim fiyatı değiştirir: geoteknik rapordaki sınıfı açıklamaya yaz; farklı sınıflar ayrı satır.",
    ].join("\n"),
  },
  { kalemId: "kuyu-temel", baslik: "Kuyu temel / keson kazık", aktif: true, tarif: "Geoteknik projedeki her kuyu (A1, A2 …) için kesit ölçüsü × derinlik. Derinlik kesitteki üst ve alt kotlardan. Aynı tip kuyuları adet ile birleştir." },
  { kalemId: "ankraj", baslik: "Öngermeli ankraj", aktif: true, tarif: "Ankraj adedi × ankraj boyu (serbest boy + kök boyu). Adetleri iksa görünüşünden veya kesitlerdeki sıra × aralıktan çıkar." },
  { kalemId: "puskurtme", baslik: "Püskürtme beton", aktif: true, tarif: "İksa uzunluğu × kazı derinliği. Kuyu perdeler arası açıklıklar için uygula." },
  {
    kalemId: "grobeton", baslik: "Grobeton (demirsiz beton)", aktif: true,
    tarif: "Statik çizim varsa KODLA ölçülür: temel kesitinde radye alt kotunun altındaki her kot aralığı bir katmandır (ör. −5,00/−5,10 koruma betonu, −5,10/−5,20 grobeton) ve radye alanıyla çarpılır. Elle: temel altı tesviye betonu = temel alanı × kalınlık (kesitte yoksa 10 cm); döşeme/tretuvar altı grobeton ve su yalıtımı koruma betonu ayrı satır.",
  },
  {
    kalemId: "beton-c30", baslik: "Betonarme betonu", aktif: true,
    tarif: [
      "Statik çizimde kalıp planları varsa beton KODLA ölçülür (kolon/perde kesitleri şekilden, kiriş net boyları kenar çizgilerinden, döşeme brüt alanı bölge analiziyle). Aşağıdaki kurallar kodun da uyguladığı kurallardır.",
      "Radye: radye alanı × kalınlık (kesitte 'd=60' veya 'Radye Temel (60 cm)').",
      "Kolon: her kolon etiketi 'S101 (35/60)' → en 0,35 × boy 0,60; yükseklik = kat yüksekliği − döşeme kalınlığı. Aynı kesitli kolonları adetle birleştir. Kesit dik dörtgen değilse (eğik cephe) kapalı şekil alanını kullan.",
      "Perde: 'P118 (30/471)' → kalınlık 0,30 × boy 4,71 × (kat yüksekliği − döşeme kalınlığı).",
      "Kolon ve kiriş donatı kesitlerinde ölçüyü kesit çiziminin hemen altında yazan değerden al (ör. '35/60'); dimension ölçülerini kullanma.",
      "Kiriş: 'K101 (30/40)' → genişlik 0,30 × net boy (mesnet yüzleri arası; cephede kolonla aynı hizadaki kenar kolon boyunca devam eder, onu sayma) × (kiriş yüksekliği − döşeme kalınlığı).",
      "Döşeme: döşeme brüt alanı (kiriş, kolon, perde üstleri dahil) × kalınlık (d=12 cm gibi); merdiven ve asansör boşluklarını düş; saçak ve konsolları ekle.",
      "Lento: (boşluk eni + 2 × 0,20 m oturma) × duvar kalınlığı × lento yüksekliği (~0,20 m).",
      "Merdiven: eğik plak + basamaklar; plan alanı × eşdeğer kalınlık (~0,25 m), yaklaşık olduğunu belirt.",
    ].join("\n"),
  },
  {
    kalemId: "kalip", baslik: "Kalıp", aktif: true,
    tarif: [
      "Kalıp, betonla temas eden yüzey alanıdır (kalınlık ihmal). Statik çizim varsa KODLA ölçülür: elemanın brüt kalıbından komşu elemanlarla temas yüzeyleri (minha) düşülür.",
      "Kolon/perde: başka kolon/perdeyle ortak olmayan çevre × (kat yüksekliği − döşeme kalınlığı) − saplanan kiriş uçları b × (h − d).",
      "Kiriş: taban (b × net boy) + iki yan; döşemeli yanda (h − d), döşemesiz (kenar/boşluk) yanda h; yanına saplanan kiriş uçları düşülür.",
      "Döşeme: tavan alanı (brüt − kolon, perde ve kiriş izleri) + kirişsiz kenarlar × d; saçak altı ve saçak kenarı ayrı satır.",
      "Lento: 2 yan + taban. Toprağa, iksaya veya perdeye karşı dökülen temel betonlarına kalıp yazma; radye kenarı yalnızca açıkta kalıyorsa çevre × kalınlık.",
    ].join("\n"),
  },
  { kalemId: "demir", baslik: "Donatı", aktif: true, tarif: "Kolon ve kiriş donatı kesitlerinde kesit ölçüsünü ve donatıyı (ör. '8Ø16', 'Ø8/10') kesit çiziminin hemen altında yazan değerden al; dimension ölçülerini kullanma. Donatı tablosu ve açılımlar varsa: adet × boy × birim ağırlık (Ø8 0,395; Ø10 0,617; Ø12 0,888; Ø14 1,208; Ø16 1,578; Ø20 2,466 kg/m) × 0,001 → ton. Yoksa beton hacmi × oran (radye ~90, kolon-perde ~140, kiriş-döşeme ~100 kg/m³; yığma yapıda ~80 kg/m³) ve guven=dusuk." },
  { kalemId: "su-yalitim", baslik: "Temel su yalıtımı", aktif: true, tarif: "Radye alt yüzey alanı + bodrum perdelerinin dış yüz alanı (çevre × bodrum yüksekliği) + bindirme payı yok (fire kartta)." },
  {
    kalemId: "duvar", baslik: "Duvar", aktif: true,
    tarif: "Mimari planlardan her kat için duvar boyu × (kat yüksekliği − döşeme kalınlığı veya kiriş altı) = BRÜT; sonra kapı ve pencere boşlukları (kapı etiketlerinden K2-90/210 → 0,90 × 2,10) ve lentolar ayrı minha satırı. Bina içi baca çıkıntılarını ekle. Dış ve iç duvarları, kalınlığa göre (tam/yarım tuğla, gazbeton) ayrı satır yaz.",
  },
  {
    kalemId: "siva", baslik: "İç sıva", aktif: true,
    tarif: "Her mahal: çevre × tavan yüksekliği = brüt duvar yüzeyi. Kapı ve pencere boşluklarını düş (iki mahali ayıran kapı her iki yüzde de düşülür). Fayans/seramik kaplanan duvar yüzeylerini düş. Tavan sıvası ayrı satır: mahal taban alanları (asma tavanlı yerler hariç).",
  },
  {
    kalemId: "dis-siva", baslik: "Dış sıva / cephe", aktif: true,
    tarif: "Dış duvar çevresi × bina yüksekliği − pencere ve kapı boşlukları + pencere kenarları (söve, ~0,10 m × kenar boyu) + saçak altı ve saçak kenarı + çatı üstü baca yüzeyleri. Mantolama varsa aynı alanı mantolamaya da yaz.",
  },
  { kalemId: "sap", baslik: "Şap", aktif: true, tarif: "Her katın net zemin alanı (mahal taban alanlarının toplamı); ıslak hacimler ve balkonlar dahil." },
  { kalemId: "seramik", baslik: "Seramik / fayans", aktif: true, tarif: "Zemin seramiği: ıslak hacimlerin (banyo, WC, mutfak, balkon) taban alanı. Duvar fayansı ayrı satır: banyo/WC çevresi × kaplama yüksekliği (projede yoksa tavana kadar) − kapı boşluğu; mutfakta tezgâh arası 0,60 m × tezgâh boyu." },
  { kalemId: "parke", baslik: "Parke", aktif: true, tarif: "Oda, salon, koridor taban alanları (ıslak hacimler hariç). Süpürgelik gerekiyorsa serbest kalem: mahal çevresi − kapı genişlikleri (m)." },
  { kalemId: "boya", baslik: "İç boya", aktif: true, tarif: "Duvar boyası = iç sıva alanı (fayanslı yüzeyler hariç). Tavan boyası ayrı satır = tavan sıvası alanı (asma tavan olan yerler hariç)." },
  { kalemId: "dis-boya", baslik: "Dış cephe boyası", aktif: true, tarif: "Dış sıva alanı ile aynı (boşluklar düşülmüş, söveler ve saçak dahil)." },
  { kalemId: "mermer", baslik: "Mermer (denizlik, merdiven)", aktif: true, tarif: "Denizlik: (pencere eni + 0,10 m) × denizlik genişliği (~0,15–0,30 m) her pencere için. Merdiven: basamak sayısı × basamak genişliği × (rıht + basamak derinliği)." },
  { kalemId: "pencere", baslik: "Pencere", aktif: true, tarif: "Pencere etiketlerinden (P1 120/150 gibi) adet × en × boy, her kat için." },
  { kalemId: "ic-kapi", baslik: "İç kapı", aktif: true, tarif: "Mimari plandaki iç kapı etiketlerini/bloklarını kat kat say; daire giriş kapılarını çelik kapıya yaz." },
  { kalemId: "cati", baslik: "Çatı", aktif: true, tarif: "Çatı örtüsü = (çatı plan boyu + 2 × saçak) × (plan eni + 2 × saçak) × eğim katsayısı (%30 ≈ 1,04, 30° ≈ 1,155); alttaki tahta kaplama ve oturtma çatı aynı alan. Mahya (m), yağmur oluğu (saçak çevresi, m) ve iniş borusu (adet × boy) ayrı serbest kalemler." },
];

/** Tarifleri AI'ya gidecek metne çevirir. */
export function tarifMetni(t: MetrajTarifi[]): string {
  return t
    .filter((x) => x.aktif && x.tarif.trim())
    .map((x) => `### ${x.baslik} (${x.kalemId})\n${x.tarif.trim()}`)
    .join("\n\n");
}
