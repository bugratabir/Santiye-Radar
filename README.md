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
| `src/app/api/ai/cizim/route.ts` | Gemini'ye yalnızca katman özetini (birkaç KB) gönderir, eşleştirme ve yorum alır |
| `src/lib/ai/gemini-sunucu.ts` | Ortak Gemini çağrısı, Türkçe hata mesajları, büyük PDF'ler için Files API |
| `src/lib/ai/xlsx-metin.ts` | Excel (.xlsx) dosyasını Gemini için metne çevirir, kaydedilmemiş formülleri saf JS ile hesaplar |
| `src/lib/uygulama.tsx` | Rol, fiyat kartı ve raporlar için geçici durum; rol bazlı ekran yetkileri |
| `src/lib/ornek-veri.ts` | Örnek şantiyeler, fiyatlar, raporlar, uyarılar |
| `public/sw.js`, `src/app/manifest.ts` | PWA iskeleti |

## Modüller

Ana 6 modül: Giriş/şirket kurulumu/roller · Patron paneli · Birim fiyat kartı · Günlük saha raporu · Gelecek ay iş planı ve maliyet tahmini · Bildirimler

Ek modüller (yer tutucu): Puantaj · Taşeron ve hakediş · Malzeme ve stok (irsaliyeden otomatik kayıt) · Kasa ve cari · Metraj (manuel + AI)

Roller: Patron (her şey), Muhasebe (finans ve tahmin, ekip yönetimi yok), Şantiye Şefi (yalnızca kendi şantiyesi, şirket kasası yok).

## Sonraki aşamalar

1. Supabase: Auth, `company_id` ile çok kiracılı tablolar ve RLS
2. Şantiye ve günlük rapor kayıtları, fotoğrafların Storage'a yüklenmesi
3. AI: metin/Excel/XML ayrıştırma, risk yorumu, yönetici özeti, PDF
4. Sesli giriş, push bildirimleri, çevrimdışı rapor kuyruğu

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

Metraj → AI metraj → **AutoCAD çizimi (DWG)**. DWG dosyası olduğu gibi yüklenir, DXF'ye çevirmek gerekmez.

1. Çizim sunucuda LibreDWG ile okunur (en fazla 150 MB). Her katmanın ölçüleri kodla, kesin hesaplanır.
2. KOLON, DUVAR, DÖŞEME, PERDE, KİRİŞ, TEMEL gibi katmanlar adından tanınır; "AI ile eşleştir" tüm listeyi Gemini'ye yorumlatır.
   Gemini'ye çizim değil, yalnızca katman özeti gider (birkaç KB): hızlı ve ucuz.
3. Kullanıcı birimi (mm/cm/m), kat yüksekliğini ve planın kaç katta tekrar ettiğini onaylar. Miktar ve tutarı uygulama hesaplar.

Lisans notu: LibreDWG GPL-3.0 lisanslıdır. Yalnızca sunucuda çalıştırılır, tarayıcıya gönderilmez; SaaS olarak sunmak bu yüzden
kaynak kodunu açmayı gerektirmez. Uygulamayı müşterinin kendi sunucusuna kurulacak şekilde satarsanız ODA (Open Design Alliance)
gibi ücretli bir DWG kütüphanesine geçmek gerekir; okuma kısmı `src/app/api/cizim/oku/route.ts` içinde tek yerdedir.

Vercel'e yüklerken: Vercel istek gövdesini 4,5 MB ile sınırlar. Canlıya çıkarken büyük çizimler önce Supabase Storage'a yüklenip
sunucu oradan okuyacak (sonraki aşama). Bilgisayarınızda `npm run dev` ile sınır 150 MB'tır.

PDF sınırı 50 MB: 14 MB'tan büyük PDF ve fotoğraflar Gemini Files API ile gönderilir.
