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
      "Her katı ayrı kalem veya ayrı satır olarak yaz; 'yer' alanına kat adını koy (ör. 'Zemin Kat'). '1.N VE 2.N KAT PLANI' gibi birden fazla katı gösteren tek plan varsa her kat için ayrı satır yaz.",
      "Detay paftalarındaki, donatı tablolarındaki ve kolon açılımlarındaki tekrar eden etiketleri plan gibi sayma; eleman adetlerini KALIP/APLİKASYON planlarından al. Aynı çizimde eski/yeni proje kopyası varsa (tadilat projeleri) yalnızca güncel kat planlarını say.",
      "İnce işlerde MAHAL (oda) bazlı çalış. Mimari kat planlarında her odanın DAMGASI vardır: oda adı, 'Döşeme:', 'Duvar:', 'Tavan:' kaplamaları ve 'Alan: … m²'. Kaplama alanlarını bu damgalardan topla (alanı yeniden ölçme); duvar yüzeyi gereken işlerde oda çevresi × tavan yüksekliği kullan.",
      "Müellifin çizimdeki kendi metraj tablosu (METRAJ ÖZETİ, POZA GÖRE DONATI METRAJ LİSTESİ, demir çizelgesi) o eleman için en güvenilir kaynaktır; varsa onu kullan, kendi hesabınla yalnızca kontrol et.",
      "Kod tarafından ölçülen veya tablodan okunan kalemler sana ayrıca bildirilir; onları tekrar yazma, yalnızca eksik kalan kalemleri yaz.",
      "Fire payını miktara ekleme; fire birim fiyat kartında ayrıca uygulanır.",
    ].join("\n"),
  },
  {
    kalemId: "kazi", baslik: "Temel kazısı", aktif: true,
    tarif: [
      "Kazı hacmini temel planı veya kazı planı üzerinden hesapla; temellerin çakıştığı yerleri iki kez sayma.",
      "Kazı alanı = bina oturumu + her yönde 1 m çalışma payı (iksa varsa iksa iç yüzüne kadar). Derinlik = doğal zemin kotu − (radye alt kotu − grobeton ve koruma betonu kalınlıkları). Geoteknik kesitlerdeki KAZI SINIRI ve kazı taban kotu varsa onları kullan.",
      "Kuyu temel/kuyu perde kazısı ayrı satır: kuyu kesiti × kuyu derinliği (perde üst kotundan topuk alt kotuna).",
      "Zemin sınıfı (yumuşak/sert toprak, küskülük, yumuşak/sert kaya) birim fiyatı değiştirir: geoteknik rapordaki sınıfı açıklamaya yaz; farklı sınıflar ayrı satır.",
    ].join("\n"),
  },
  {
    kalemId: "kuyu-temel", baslik: "Kuyu temel / keson kazık", aktif: true,
    tarif: [
      "Geoteknik projede müellifin METRAJ ÖZETİ (Beton Miktarı m³, Demir Miktarı kg, Kalıp Miktarı m²) varsa kod onu okur; sen yazma.",
      "Tablo yoksa: her kuyu tipi (A1, KP-1 …) için kesit × derinlik. Kuyu perde (iksa duvarı) için kesit = perde kalınlığı × (perde üst kotu − topuk üst kotu) + topuk eni × (topuk üst kotu − topuk alt kotu); hacim = kesit × iksa toplam boyu (iksa planı veya donatı listesindeki boyuna demir boyları).",
      "Kuyu perde en alt bodrum katın çevre perdesi yerine geçiyorsa ('kuyu perde boyu 2. bodrum kat yüksekliğinde' notu, perde üst kotu = o katın döşeme altı) statikteki o kat çevre perdelerini ayrıca sayma.",
    ].join("\n"),
  },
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
      "Kolon: her kolon etiketi 'S101 (35/60)' → en 0,35 × boy 0,60; yükseklik = kat yüksekliği − döşeme kalınlığı (kolonu tam kat yüksekliğiyle almak döşemeyi iki kez sayar). Aynı kesitli kolonları adetle birleştir. Kesit dik dörtgen değilse (eğik cephe) kapalı şekil alanını kullan; çizilen kesit etiketten farklıysa uyarı yaz.",
      "Perde: 'P118 (30/471)' → kalınlık 0,30 × boy 4,71 × (kat yüksekliği − döşeme kalınlığı). Bodrum perdeleri bazı programlarda kiriş gibi iki kenar çizgisiyle çizilir; boyu kenarlardan ölç.",
      "Kolon ve kiriş donatı kesitlerinde ölçüyü kesit çiziminin hemen altında yazan değerden al (ör. '35/60'); dimension ölçülerini kullanma.",
      "Kiriş: 'K101 (30/40)' → genişlik 0,30 × net boy (mesnet yüzleri arası; cephede kolonla aynı hizadaki kenar kolon boyunca devam eder, onu sayma) × (kiriş yüksekliği − döşeme kalınlığı). Kat kirişlerini toplu tahminle (kat başına sabit m³) yazma; her kiriş ayrı ölçülür.",
      "Döşeme: döşeme brüt alanı (kiriş, kolon, perde üstleri dahil; plan dış sınırından, dikdörtgen kabulüyle değil) × kalınlık (d=12 cm gibi); merdiven ve asansör boşluklarını düş; saçak ve konsolları ekle.",
      "Lento: (boşluk eni + 2 × 0,20 m oturma) × duvar kalınlığı × lento yüksekliği (~0,20 m).",
      "Merdiven: eğik plak + basamaklar; plan alanı × eşdeğer kalınlık (~0,25 m), yaklaşık olduğunu belirt.",
    ].join("\n"),
  },
  {
    kalemId: "kalip", baslik: "Kalıp", aktif: true,
    tarif: [
      "Kalıp, betonla temas eden yüzey alanıdır (kalınlık ihmal). Statik çizim varsa KODLA ölçülür: elemanın brüt kalıbından komşu elemanlarla temas yüzeyleri (minha) düşülür.",
      "Kolon/perde: başka kolon/perdeyle ortak olmayan TAM çevre × (kat yüksekliği − döşeme kalınlığı) − saplanan kiriş uçları b × (h − d). (Kolonun yalnız iki yüzünü, en + boy, almak kalıbı yarıya düşürür.)",
      "Kiriş: taban (b × net boy) + iki yan; döşemeli yanda (h − d), döşemesiz (kenar/boşluk) yanda h; yanına saplanan kiriş uçları düşülür.",
      "Döşeme: tavan alanı (brüt − kolon, perde ve kiriş izleri) + kirişsiz kenarlar × d; saçak altı ve saçak kenarı ayrı satır.",
      "Lento: 2 yan + taban. Toprağa, iksaya veya kuyu perdeye karşı dökülen yüzlere kalıp yazma (bodrum perdesinin toprak tarafı iksaya dökülüyorsa tek yüz); radye kenarı yalnızca açıkta kalıyorsa çevre × kalınlık. Kuyu temel kalıbı geoteknik metraj özetinden gelir.",
    ].join("\n"),
  },
  {
    kalemId: "demir", baslik: "Donatı", aktif: true,
    tarif: [
      "Çizimde donatı metraj listesi/demir çizelgesi varsa (POZ, ADET, ÇAP, BOY sütunları): her çap için Σ (adet × boy) m → × birim ağırlık (Ø8 0,395; Ø10 0,617; Ø12 0,888; Ø14 1,21; Ø16 1,58; Ø18 2,00; Ø20 2,47; Ø22 2,98; Ø25 3,85 kg/m) → kg; ÷ 1000 → ton. Tablonun 'GENEL TOPLAM (kg)' satırı varsa onunla karşılaştır.",
      "Eleman gruplarına ayrı satır yaz: kolonlar, her katın kirişleri, temel/radye, her katın döşemesi, kuyu temel/iksa (geoteknik). Geoteknik METRAJ ÖZETİ'ndeki demir kod tarafından okunur; KODLA ÖLÇÜLEN listesinde geoteknik demiri varsa onu tekrar ekleme. Yoksa geoteknik çizimdeki 'POZA GÖRE DONATI METRAJ LİSTESİ'nden (POZ, ADET, ÇAP, BOY) aynı yöntemle hesapla ve yer olarak 'Kuyu temel / kuyu perde' yaz.",
      "Kolon ve kiriş donatı kesitlerinde donatıyı (ör. '8Ø16', 'Ø8/10') kesit çiziminin hemen altında yazan değerden al; dimension ölçülerini kullanma.",
      "Tablo yoksa: beton hacmi × oran (radye ~90, kolon-perde ~140, kiriş-döşeme ~100 kg/m³; yığma yapıda ~80 kg/m³) ve guven=dusuk.",
    ].join("\n"),
  },
  { kalemId: "su-yalitim", baslik: "Temel su yalıtımı", aktif: true, tarif: "Radye alt yüzey alanı + bodrum perdelerinin dış yüz alanı (çevre × bodrum yüksekliği) + bindirme payı yok (fire kartta). Islak hacim SÜRME YALITIMI ayrı serbest kalem (m²): duş/küvet tarafı duvarlar duvar boyu × 2,70 m + diğer duvarlarda etek çevre × 0,40 m + zemin alanı (damga alanı); balkonlarda çevre × 0,40 m + zemin alanı. Her ıslak hacim ve balkon ayrı satır." },
  {
    kalemId: "duvar", baslik: "Duvar", aktif: true,
    tarif: "Mimari planlardan her kat ve her duvar türü için (iç bölme 10'luk, dış duvar 20'lik/gazbeton ayrı satır): Σ duvar boyu × duvar yüksekliği (kat yüksekliği − döşeme kalınlığı veya kiriş altı) = BRÜT; sonra kapı ve pencere boşlukları (kapı etiketlerinden K2-90/210 → 0,90 × 2,10) ve lentolar ayrı minha satırı. Duvar boylarını aks aks yaz (açıklamada hangi aks/oda). Çatı katı, parapet ve bina içi baca duvarlarını ayrı satır ekle.",
  },
  {
    kalemId: "siva", baslik: "İç sıva", aktif: true,
    tarif: [
      "Her mahal (oda) ayrı satır: duvar sıvası = oda çevresi × tavan yüksekliği (kat yüksekliği − döşeme kalınlığı; ör. 2,60 / 2,80 / 2,88 m); tavan sıvası ayrı satır = oda damgasındaki alan (asma tavanlı odalar hariç).",
      "Kapı ve pencere boşluklarını minha satırında düş (iki mahali ayıran kapı her iki yüzde de düşülür); fayans/seramik kaplanan duvar yüzeylerini düş (ıslak hacim duvarları).",
      "Aydınlık (ışıklık) boşluğu duvarları = aydınlık çevresi × bina yüksekliği; merdiven evi duvarları = merdiven evi çevresi × bina yüksekliği; ayrı satırlar. Ortak alanları (bina girişi, hol, bodrum genel alan) unutma.",
    ].join("\n"),
  },
  {
    kalemId: "dis-siva", baslik: "Dış sıva / cephe", aktif: true,
    tarif: "Dış duvar çevresi × bina yüksekliği − pencere ve kapı boşlukları + pencere kenarları (söve, ~0,10 m × kenar boyu) + saçak altı ve saçak kenarı + çatı üstü baca yüzeyleri; her cephe ayrı satır (görünüşlerden). Cephe kaplamaları (mermer, fibercement, kompozit) kaplanan yüzeyler kadar dış sıvadan düşülür ve ayrı serbest kalem (m²) olarak yazılır. Mantolama varsa aynı alanı mantolamaya da yaz.",
  },
  { kalemId: "sap", baslik: "Şap", aktif: true, tarif: "Her katın net zemin alanı = o kattaki oda damgalarındaki alanların toplamı (ıslak hacimler, hol/antre ve balkonlar dahil; aydınlık, şaft ve merdiven boşluğu hariç). Normal katlar aynıysa kat başına bir satır, her kat ayrı." },
  {
    kalemId: "seramik", baslik: "Seramik / fayans", aktif: true,
    tarif: [
      "Zemin seramiği: damgasında 'Döşeme: Seramik' yazan odaların (mutfak, hol/antre, banyo, WC) alanı + balkon/teras alanları; mimari çizimde oda damgaları varsa KOD yazar, sen yazma.",
      "Duvar fayansı (banyo/WC): oda çevresi × kaplama yüksekliği (projede yoksa tavana kadar, ~2,70 m) − kapı boşluğu (minha satırı); her ıslak hacim ayrı satır.",
      "Mutfak tezgâh arası: tezgâh boyu × 0,60 m. Balkon süpürgeliği ayrı serbest kalem (m): balkon çevresi − kapı genişliği.",
    ].join("\n"),
  },
  { kalemId: "parke", baslik: "Parke", aktif: true, tarif: "Damgasında 'Döşeme: Ahşap parke/laminat' yazan odaların alanları (salon, yatak, oturma, servis odası); oda damgaları varsa KOD yazar. Süpürgelik ayrı serbest kalem: parke odalarının çevresi − kapı genişlikleri (m)." },
  {
    kalemId: "boya", baslik: "İç boya", aktif: true,
    tarif: "Tavan boyası: damgasında tavanı boya yazan odaların alanı (oda damgaları varsa KOD yazar). Duvar boyası (saten/plastik): iç sıva duvar alanı − fayanslı ıslak hacim duvarları − aydınlık ve dış cephe yüzeyleri; her kat ayrı satır. Islak hacim tavanları farklı boya ise ayrı satır.",
  },
  { kalemId: "dis-boya", baslik: "Dış cephe boyası", aktif: true, tarif: "Dış sıva alanı ile aynı (boşluklar düşülmüş, söveler ve saçak dahil; kaplamalı cephe yüzeyleri hariç)." },
  { kalemId: "asma-tavan", baslik: "Alçıpan asma tavan", aktif: true, tarif: "Damgasında tavanı asma tavan/alçıpan yazan odaların alanı (m²). Salonlardaki gizli ışık bandı (alçıpan ışıklık) ayrı serbest kalem (m): ışıklık kenar boyları." },
  {
    kalemId: "mermer", baslik: "Mermer (denizlik, merdiven, tezgâh)", aktif: true,
    tarif: [
      "Merdiven: her kat kolu için basamak + sahanlık yatay alanı (m²) + rıht sayısı × rıht yüksekliği (~0,16 m) × basamak genişliği; kat sayısı kadar ayrı satır. Bina giriş merdiveni ayrı satır.",
      "Merdiven süpürgeliği ayrı serbest kalem (m): her kat merdiven evi süpürgelik boyu.",
      "Denizlik: her pencere için (pencere eni + 0,10 m) × denizlik genişliği (~0,15–0,30 m); her kat ayrı satır, açıklamaya pencere etiketlerini yaz.",
      "Mutfak tezgâhı ayrı serbest kalem (m): tezgâh boyları (mutfak dolabı boyu ile aynı).",
    ].join("\n"),
  },
  { kalemId: "pencere", baslik: "Pencere", aktif: true, tarif: "Pencere etiketlerini (P1, P2 … veya P 120/140) kat kat say; ölçüleri pencere/doğrama listesinden al ve adet × en × boy yaz. Perdelik (korniş) ayrı serbest kalem (m): her pencere için pencere eni + 0,60 m." },
  { kalemId: "ic-kapi", baslik: "İç kapı", aktif: true, tarif: "Mimari plandaki iç kapı etiketlerini (K1-100/220, K2-90/210, K3-80/210 …) tip ve ölçüye göre kat kat say; her tip ayrı satır. Sürme kapılar ayrı satır. Daire ve bina giriş kapılarını çelik kapıya yaz." },
  { kalemId: "celik-kapi", baslik: "Çelik kapı", aktif: true, tarif: "Daire giriş kapıları (daire sayısı) ve bina giriş kapısı (ör. 160/220) ayrı satır." },
  { kalemId: "vitrifiye", baslik: "Vitrifiye ve dolaplar", aktif: true, tarif: "Klozet adedi = banyo + WC sayısı; lavabo/banyo dolabı (60 cm) adedi = banyo sayısı; her kat ayrı satır. Mutfak dolabı ayrı serbest kalem (m): her mutfağın tezgâh boyu (L mutfakta iki kol toplanır)." },
  {
    kalemId: "cati", baslik: "Çatı", aktif: true,
    tarif: "Çatı örtüsü (kiremit) = (çatı plan boyu + 2 × saçak) × (plan eni + 2 × saçak) × eğim katsayısı (%30 ≈ 1,04, %33 ≈ 1,05, 30° ≈ 1,155); su yalıtım membranı ve tahta kaplama aynı alan. Ahşap çatı planından kereste ayrı serbest kalemler: kesit ve boya göre (10×10 mertek/aşık, 5×10 mertek; 3 m / 4 m) toplam m; tahta döşeme m³ = çatı alanı × tahta kalınlığı (~2,5–3 cm); omuzluk (m). Mahya (m), yağmur oluğu (saçak çevresi, m) ve iniş borusu (adet × boy) ayrı serbest kalemler.",
  },
];

/** Tarifleri AI'ya gidecek metne çevirir. */
export function tarifMetni(t: MetrajTarifi[]): string {
  return t
    .filter((x) => x.aktif && x.tarif.trim())
    .map((x) => `### ${x.baslik} (${x.kalemId})\n${x.tarif.trim()}`)
    .join("\n\n");
}
