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
