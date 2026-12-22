# ŞantiyeRadar

Küçük ve orta ölçekli müteahhitler için şantiye yönetimi ve **gelecek ay nakit tahmini** uygulaması.
Tek kod tabanı: telefonda PWA (ana ekrana eklenir), bilgisayarda web uygulaması olarak çalışır.

> **Aşama 1:** Tıklanabilir arayüz prototipi. Veritabanı ve AI henüz bağlı değil; tüm veriler `src/lib/ornek-veri.ts` içinde örnek veridir.

## Çalıştırma

```bash
npm install
npm run dev        # http://localhost:3000
npm run onizleme   # tek klasörlük tarayıcı önizlemesi üretir (dist-onizleme/)
```

## Yapı

| Yol | Ne var |
| --- | --- |
| `src/app/` | Next.js App Router sayfaları (`/giris`, `/kurulum`, `/panel`, `/rapor`, `/plan` …) |
| `src/app/(uygulama)/layout.tsx` | Kenar menüsü + mobil alt menü olan uygulama kabuğu |
| `src/components/screens/` | Ekranların kendisi (sayfalar ve önizleme aynı bileşenleri kullanır) |
| `src/components/ui/` | shadcn/ui tarzı temel bileşenler |
| `src/lib/hesap.ts` | **Maliyet motoru**: işçi × yevmiye × gün, metraj × birim fiyat (+fire). Kuruş cinsinden tam sayı, AI kullanmaz |
| `src/lib/metraj.ts` | **Metraj motoru**: adet × en × boy × yükseklik, kalem toplamları, fiyat kartıyla tutar, CSV şablonu |
| `src/lib/ai/metraj-ai.ts` | AI metraj önerisinin tarayıcı tarafı: `/api/ai/metraj`'a istek atar |
| `src/app/api/ai/metraj/route.ts` | **Gemini bağlantısı (sunucu)**: anahtar yalnızca burada okunur; AI kalem ve miktar önerir, fiyat görmez |
| `src/app/api/cizim/oku/route.ts` | **DWG/DXF okuma (sunucu)**: LibreDWG (WebAssembly) ile çizimi okur, katman özetini döner |
| `src/lib/cizim/olcum.ts` | **Çizim ölçüm motoru**: katman bazında çizgi uzunluğu, kapalı alan, dik dörtgen (kolon) ölçüleri, blok sayısı, tarama alanı. AI kullanmaz |
| `src/lib/cizim/eslestirme.ts` | Katman → kalem eşleştirme, birim tahmini, miktar = ölçü × yükseklik × kat (saf JS) |
| `src/app/api/ai/proje-metraj/route.ts` | Çoklu çizimden proje metrajı: AI ölçü satırları önerir, metraj tariflerini uygular |
| `src/lib/cizim/tarifler.ts`, `tarif-deposu.ts` | Tüm müşterilere ortak metraj tarifleri ve deposu |
| `src/app/api/ai/cizim/route.ts` | Gemini'ye yalnızca katman özetini (birkaç KB) gönderir, eşleştirme ve yorum alır |
| `src/lib/ai/gemini-sunucu.ts` | Ortak Gemini çağrısı, Türkçe hata mesajları, büyük PDF'ler için Files API |
| `src/lib/ai/xlsx-metin.ts` | Excel (.xlsx) dosyasını Gemini için metne çevirir, kaydedilmemiş formülleri saf JS ile hesaplar |
| `src/lib/nakit.ts` | **Nakit akışı motoru**: plan, iş programı, sipariş, hakediş, çek ve satışlardan ödeme vadesiyle ay ay giriş/çıkış; elle düzeltmeler ve tahmin ↔ gerçekleşen |
| `src/lib/is-programi-oku.ts` | MS Project / Primavera / Excel iş programını tarayıcıda okur, fiyat kartıyla eşleştirir, aylara böler |
| `src/lib/cek.ts`, `satis.ts`, `teklif.ts`, `csv.ts` | Çek-senet, daire satışı, keşif-teklif verisi ve Excel (CSV) aktarımı |
| `src/components/shell/menu.ts` | Kategori → alt sayfa menü yapısı (kenar menüsü ve mobil Menü ekranı) |
| `src/lib/uygulama.tsx` | Rol, fiyat kartı ve raporlar için geçici durum; rol bazlı ekran yetkileri |
| `src/lib/ornek-veri.ts` | Örnek şantiyeler, fiyatlar, raporlar, uyarılar |
| `public/sw.js`, `src/app/manifest.ts` | PWA iskeleti |

## Modüller

Ana 6 modül: Giriş/şirket kurulumu/roller · Patron paneli · Birim fiyat kartı · Günlük saha raporu · Gelecek ay iş planı ve maliyet tahmini · Bildirimler

Para ve satış (rapordan): **Nakit akışı** (ödeme vadeleri, tahmin / kesin / gerçekleşen, elle düzeltme) · **Çek ve senetler** (verilen, alınan, ciro, vade takvimi) · **Daire satışı ve alıcılar** (ödeme planı, seçimler, değişiklik talepleri) · **Keşif ve teklif** · **Devam eden şantiye sihirbazı** · İş programı dosyası okuma (MS Project XML, Primavera XML/XER, Excel, CSV) · Tüm ana tablolarda Excel'e aktarım (CSV)

Ek modüller: Puantaj · Hakediş ve sözleşmeler · Satın alma · İSG ve kalite · Doküman arşivi · Makine ve araçlar · İşveren portalı · Malzeme ve stok (irsaliyeden otomatik kayıt) · Kasa ve cari · Metraj (manuel + AI) · Görevler ve eksikler

## Şantiye-M uyumu

Şantiye şefleri 1 Ocak 2026'dan beri günlük kayıtları Bakanlığın **Şantiye-M** (Şantiyem) uygulamasına girmek zorunda
(Şantiye Şefleri Hakkında Yönetmelik, 16.09.2025 değişikliği). Şantiye-M'in **açık bir API'si yok**: şef kendi e-Devlet
kimliğiyle girer ve kayıtların doğruluğundan kişisel olarak sorumludur. Bu yüzden ŞantiyeRadar raporu oraya göndermez,
girişi hızlandırır ve takip eder (`src/lib/santiye-m.ts`, `src/components/screens/santiye-m.tsx`):

- Günlük rapor formu Şantiye-M'in istediği alanları aynı düzende toplar: tarih (ileri tarih yok), hava ve sıcaklık,
  çalışılan yer (mahal, kat, kot), yapılan iş ve ilerleme, engel, gelen malzeme, 1-5 fotoğraf.
- Hava ve sıcaklık konumdan kendiliğinden dolar (`src/lib/hava-durumu.ts`, Open-Meteo). Open-Meteo'nun ücretsiz sürümü
  ticari kullanıma kapalı: müşterilere açmadan önce ücretli plana veya başka servise geçilmeli.
- Fotoğraflara tarih, saat, şantiye ve konum damgası resmin içine basılır (`src/lib/foto-sikistir.ts`).
- "Şantiye-M'e geçir": açıklamayı kopyalar, fotoğrafları telefona kaydettirir, Şantiyem uygulamasını açar; şef "girdim" der.
- Raporlar ekranında son 7 günün şeridi (girildi / girilmedi / rapor yok / çalışılmadı), panelde şantiye bazlı özet,
  aylık şantiye defteri (yazdır / PDF). Şantiye-M 7 günden eski kayıt kabul etmediği için süre dolmadan uyarılır.
- Şantiye kartında yapı ruhsatı no tutulur; Şantiye-M'de işler ruhsata göre seçilir.

## Hakediş ve sözleşmeler

`src/lib/hakedis.ts` (hesap, kuruş cinsinden saf JavaScript) ve `src/components/screens/hakedis.tsx`:

- Taşeron sözleşmesi (biz öderiz) ve işveren sözleşmesi (biz alırız); birim fiyat ya da götürü bedel (yüzde ilerleme).
- Her hakedişte önceki / bu dönem / kalan miktar; sözleşme miktarı aşılınca uyarı.
- İcmal: bu dönem imalat + KDV − KDV tevkifatı (4/10) − stopaj (%5) − teminat − avans mahsubu − diğer kesintiler.
  Tevkifat KDV dahil sözleşme bedeli 5 milyon TL ve üzerinde, kamu işlerinde tutar şartı olmadan uygulanır.
  Oranlar 2026 mevzuatına göredir; ekranda "muhasebecinizle teyit edin" notu var.
- Ek iş / keşif artışı: patron (taşeron) ya da işveren onaylayınca sözleşme bedeline eklenir, icmalde ayrı satır olur.
- Uygulamaya yarım kalmış işle geçenler için "devir": önceki hakediş sayısı, miktarlar, mahsup edilen avans.
- Onaydaki taşeron hakedişleri Kasa'da yaklaşan ödeme, işverene gönderilenler cari alacak olarak görünür.
- İcmal yazdırılırken yalnızca belge basılır (`globals.css` içindeki `data-yazdir` kuralı).

## Satın alma

`src/lib/satin-alma.ts` ve `src/components/screens/satinalma.tsx`. Akış: talep → teklif → patron onayı → sipariş → teslim.

- Şef talebi sahadan açar (ne, ne kadar, ne zaman, acil mi). Stokta kritik seviyenin altına düşen malzemeden tek tuşla talep açılır.
- Muhasebe teklifleri girer (birim fiyat, KDV, teslim süresi, vade, ödeme şekli, nakliye). WhatsApp ile teklif isteme metni hazır.
- Patron teklifleri yan yana görür: en ucuz, en hızlı, en uzun vade ve fiyat kartına göre fark. Seçtiği teklif siparişe döner;
  isterse fiyat kartını bu fiyatla günceller, gelecek ay tahmini de değişir.
- Şef teslim alır (kısmi teslim, irsaliye no, damgalı fotoğraf); depo takibi olan malzeme stoğa girer.
- Ödeme tarihi = teslim + vade. Kesinleşen ödemeler (`src/lib/odemeler.ts`) Kasa'da ve panelde ay ay görünür.
- Şef fiyat ve ödeme bilgisini görmez.

## İSG ve kalite

`src/lib/isg.ts` ve `src/components/screens/isg.tsx`:

- Günlük İSG kontrolü (10 madde: KKD, emniyet kemeri, iskele, boşluklar, elektrik, kazı, vinç, yangın, düzen, ilk yardım).
  "Uygunsuz" işaretlenen madde fotoğraflı, acil bir göreve döner. Panelde şantiye bazında "bugün yapıldı / yapılmadı".
- Kaza ve ramak kala kaydı, yazdırılabilir tutanak. İş kazası için SGK son günü (kazadan sonraki 3 iş günü, 5510 sk. md. 13)
  sayılır; resmi tatiller hesaba katılmaz, ekranda uyarı var.
- KKD zimmeti: verilen donanım, ekrana parmakla imza, zimmet tutanağı; kaydı olmayan çalışanlar listelenir.
- Beton döküm öncesi 10 maddelik kontrol; liste tamamlanmadan "döküldü" denemez. Önerilen numune sayısı Beton Numuneleri
  Genelgesi 2015/04 tablosundan yaklaşık hesaplanır; 7 ve 28 günlük kırım tarihleri ve sonuçları takip edilir.

## Doküman arşivi

`src/lib/dokuman.ts` ve `src/components/screens/dokumanlar.tsx`:

- Kategoriler: proje ve paftalar, ruhsat ve izinler, sözleşmeler, yapı denetim yazışmaları, sigorta / teminat / muayene,
  İSG belgeleri, fatura ve irsaliyeler. Arama, şantiye filtresi; şef sözleşme ve faturaları görmez.
- Pafta revizyonu: aynı paftaya yeni revizyon yüklenince eskisi "eski revizyon" olur ve listeden gizlenir; revizyon geçmişi
  ayrıntıda. Arşivdeki DWG/DXF tek dokunuşla Metraj > AI metraj > çizimden metraja gider.
- Süreli belgeler (CAR poliçesi, vinç ve iskele kontrolleri, teminat mektubu): bitişe 30 gün kala ve süresi dolunca uyarı;
  "Yenisini yükle" eskisini takipten düşürür.
- Yapı denetim yazışmaları: gelen / giden, sayı, cevap son tarihi. Cevap yazısı yüklenince gelen yazı "cevaplandı" olur;
  yazıdaki eksik tek dokunuşla göreve çevrilir.
- Panelde şantiye kartında belge durumu. Belge sahada fotoğrafla da eklenir (sıkıştırılır) ve çevrimdışıyken giden kutusunda bekler.
- Prototipte dosyalar tarayıcı belleğindedir; Aşama 2'de Supabase Storage'a yüklenecek.

## Makine, araç ve yakıt

`src/lib/makine.ts` ve `src/components/screens/makineler.tsx`:

- Şef akşam "Günlük sayaç gir" ile şantiyedeki bütün makinelerin sayacını (iş makinesinde saat, araçta km) tek formda girer;
  çalıştı / boşta / arızalı seçilir, süre kendiliğinden hesaplanır.
- Yakıt dolumu: litre ve dolumdaki sayaç. Tüketim dolumdan doluma hesaplanır (lt/saat, lt/100 km); normalin %20 üstü daha
  kaydederken uyarı verir ve patronun ekranına düşer (yakıt kaybı, kaçak, arıza). Fiş veya sayaç fotoğrafı damgalı eklenir.
- Kiralık makine: saatlik / günlük / aylık ücret, operatör ve yakıt kimde; ay içi kira tahakkuku, boşta bekleyen günlük ya da aylık
  kiralık makine uyarısı ("iade etmeyi düşünün"), firmaya WhatsApp ile kira dökümü. Arızalı günler tahakkuka girmez.
- Bakım aralığı (saat / km) ve sonraki bakım, muayene, trafik sigortası, kasko, periyodik kontrol bitişleri; arıza bildirince acil
  görev açılır; patron makineyi başka şantiyeye gönderebilir. Panelde şantiye kartında makine uyarıları.
- Şef fiyat ve kira tutarlarını görmez. Sayaç ve yakıt kayıtları çevrimdışıyken giden kutusunda bekler.

## İşveren ve arsa sahibi portalı

`src/lib/portal.ts`, `src/components/portal.tsx` (müşterinin gördüğü sayfa) ve `src/components/screens/portallar.tsx` (patron):

- Patron şantiye başına kişiye özel bağlantı oluşturur (işveren ya da arsa sahibi) ve hangi bölümlerin görüneceğini seçer:
  ilerleme ve teslim tarihi, iş programındaki işler (maliyetsiz), saha günleri (işçi sayısı, hava), paylaşılan fotoğraflar,
  işverene kendi hakedişleri ve onay bekleyen ek işler, arsa sahibine kendi dairelerinin kat kat aşaması, seçilen belgeler.
- Maliyet, bütçe kullanımı, kasa, taşeron fiyatları, stok, iç uyarılar ve rapor notları portala hiç gelmez. İlerleme olarak
  fiziksel iş ilerlemesi gösterilir; harcamadan hesaplanan oran gösterilmez.
- Bağlantı giriş istemez: `/portal?k=KOD` (önizlemede `#portal=KOD`). Patron not yazar, fotoğraf paylaşır, WhatsApp ile
  gönderir, kaç kez ve en son ne zaman açıldığını görür, erişimi tek dokunuşla kapatır.
- Aşama 2: kod sunucuda doğrulanacak, yalnızca paylaşılan alanları döndüren bir Supabase fonksiyonu okunacak.

## Çevrimdışı çalışma

- `public/sw.js`: kurulumda saha ekranları (rapor, görevler, İSG, stok, puantaj, satın alma, dokümanlar, makineler, menü…) ve derlenmiş dosyaları
  önbelleğe alır; sinyal yokken sayfa son haliyle açılır. Sayfalar önce ağdan, derlenmiş dosyalar önce önbellekten gelir.
  `next.config.ts` sw.js için `Cache-Control: no-cache` gönderir. Yalnızca HTTPS'te (ve localhost'ta) kaydedilir.
- `src/lib/cevrimdisi.ts`: giden kutusu (IndexedDB). Rapor, görev, İSG kontrolü, kaza / ramak kala, KKD zimmeti, satın alma talebi
  teslim kayıtları, yüklenen belgeler, makine sayaçları ve yakıt dolumları fotoğraflarıyla önce telefona yazılır; bağlantı gelince sırayla gönderilir. Uygulama kapanıp açılırsa
  bekleyen kayıtlar ekranlara geri konur. Prototipte "gönderme" kutudan silmektir; Aşama 2'de Supabase'e yüklenecek.
- Rapor formu yazılırken taslak telefona kaydedilir; yarım kalan rapor geri gelir.
- Her ekranın üstünde bağlantı şeridi; Menü'de bekleyen kayıtlar ve "bağlantı yokmuş gibi dene" anahtarı.

Modül verileri `src/lib/depo.ts` ile modül başına küçük depolarda tutulur; Supabase'e geçişte yalnızca depolar değişir.

Roller: Patron (her şey), Muhasebe (finans ve tahmin, ekip yönetimi yok), Şantiye Şefi (yalnızca kendi şantiyesi, şirket kasası yok).

## Sonraki aşamalar

1. Supabase: Auth, `company_id` ile çok kiracılı tablolar ve RLS — **giriş (e-posta/telefon/kullanıcı adı), yönetici panelinden şirket açma, ekip yönetimi, geçici şifre ve zorunlu şifre değişimi, roller ve SQL/RLS dosyaları hazır** ([kurulum rehberi](docs/supabase-kurulum.md)); ekranların veritabanına bağlanması sürüyor. `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` boşsa uygulama örnek veriyle, girişsiz çalışır.
2. Şantiye ve günlük rapor kayıtları, fotoğrafların Storage'a yüklenmesi
3. AI: metin/Excel/XML ayrıştırma, risk yorumu, yönetici özeti, PDF
4. Sesli giriş, push bildirimleri

## Gemini anahtarı (AI metraj)

1. `.env.example` dosyasını `.env.local` adıyla kopyalayın.
2. `GEMINI_API_KEY=` satırına anahtarınızı yazın. `.env.local` git'e girmez.
3. `npm run dev`'i durdurup yeniden başlatın (anahtar yalnızca açılışta okunur).
4. Metraj → AI metraj sekmesinde işi anlatın veya PDF / Excel (.xlsx) / CSV / fotoğraf ekleyin.

Anahtar yalnızca sunucuda (`src/app/api/ai/metraj/route.ts`) okunur, tarayıcıya gitmez. `NEXT_PUBLIC_` öneki kullanmayın.
Gemini yalnızca kalem ve miktar önerir; fiyat kartınız AI'ya gönderilmez, tutarlar saf JavaScript ile hesaplanır.
Model varsayılan olarak `gemini-flash-latest`; değiştirmek için `.env.local`'a `GEMINI_MODEL=...` yazın.
Statik önizlemede (`npm run onizleme`) sunucu olmadığı için AI çalışmaz; ekranda bunu söyleyen bir mesaj çıkar.

## Çizimden metraj (DWG / DXF)

Metraj → AI metraj → **AutoCAD çizimleri (DWG)**. Mimari, statik ve geoteknik DWG'ler birlikte seçilir, çevirmeye gerek yok.

1. Her çizim sunucuda LibreDWG ile okunur (dosya başına en fazla 150 MB): katman ölçüleri kodla kesin hesaplanır; kat başlıkları,
   kotlar, eleman etiketleri ("S101 (35/60)", "P118 (30/471)", "K101 (30/40)"), kalınlıklar ("d=12cm") ve kolon/perde
   kesitlerinin konumları toplanır.
2. **Proje metrajı:** bu özet (çizimin kendisi değil, ~150 KB metin) Gemini'ye gider. AI katları bulur ve her kalem için ölçü satırları
   yazar (adet × en × boy × yükseklik). Çarpımı ve tutarı uygulama yapar. 1-3 dakika sürer.
3. **Metraj tarifleri** (`/yonetim/metraj-tarifleri`): her kalemin nasıl ölçüleceğini anlatan, TÜM müşterilere ortak yönergeler.
   AI'ya her seferinde talimat olarak eklenir; projeye özel sayı içermez. Şimdilik `veri/metraj-tarifleri.json`, Supabase'de
   `metraj_tarifleri` tablosu olacak (şema `src/lib/cizim/tarifler.ts` içinde).
4. Gelişmiş: tek bir kat planı çiziminde "Katman katman" ile katmanları kalemlere elle eşleme.

Lisans notu: LibreDWG GPL-3.0 lisanslıdır. Yalnızca sunucuda çalıştırılır, tarayıcıya gönderilmez; SaaS olarak sunmak bu yüzden
kaynak kodunu açmayı gerektirmez. Uygulamayı müşterinin kendi sunucusuna kurulacak şekilde satarsanız ODA (Open Design Alliance)
gibi ücretli bir DWG kütüphanesine geçmek gerekir; okuma kısmı `src/app/api/cizim/oku/route.ts` içinde tek yerdedir.

Vercel'e yüklerken: Vercel istek gövdesini 4,5 MB ile sınırlar. Canlıya çıkarken büyük çizimler önce Supabase Storage'a yüklenip
sunucu oradan okuyacak (sonraki aşama). Bilgisayarınızda `npm run dev` ile sınır 150 MB'tır.

PDF sınırı 50 MB: 14 MB'tan büyük PDF ve fotoğraflar Gemini Files API ile gönderilir.
