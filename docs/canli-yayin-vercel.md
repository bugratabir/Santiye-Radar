# Canlıya alma (Vercel) — adım adım

Amaç: bilgisayarınıza dosya indirmeden, GitHub'da bir değişikliği **birleştirdiğiniz (merge)** anda uygulamanın gerçek bir internet adresinde güncellenmesi. Alan adı (site adı) satın almanız **gerekmez**; başlangıçta Vercel'in ücretsiz adresini (`xxxx.vercel.app`) kullanırsınız.

> **Önemli (dürüst uyarı):** Vercel'in ücretsiz planı (Hobby) şartlarına göre yalnızca *kişisel veya ticari olmayan* kullanım içindir. Kendiniz test ederken sorun yok; **gerçek müşterilere sunmaya başladığınızda Pro plana (kullanıcı başına ayda 20 $) geçmeniz gerekir.** Ayrıntı en altta.

## Nasıl çalışır?

- `main` dalına bir PR birleştirilince Vercel otomatik yeni sürümü yayınlar (1–3 dakika).
- Her PR için ayrı bir **önizleme adresi** çıkar; birleştirmeden önce canlı gibi bakabilirsiniz (PR sayfasında Vercel yorumunda görünür).

## 1. Vercel hesabı açın

1. <https://vercel.com/signup> adresine gidin.
2. **Continue with GitHub** seçin ve GitHub hesabınızla giriş yapın (ayrı şifre gerekmez).
3. Plan sorarsa **Hobby** seçin (deneme için ücretsiz).

## 2. Projeyi GitHub'dan bağlayın

1. Vercel panelinde **Add New… → Project**.
2. Listede **Santiye-Radar** deposunu görmezseniz **Adjust GitHub App Permissions**'a basıp depoya erişim verin.
3. **Import**'a basın.
4. Ayarlar kendiliğinden gelir (Framework: **Next.js**). **Hiçbir şeyi değiştirmeyin.**
5. **Environment Variables** bölümünü açın ve 3. adımdaki değerleri girin, *sonra* **Deploy**'a basın.

## 3. Ortam değişkenlerini girin

Değerleri **yalnızca Vercel'in kutularına** yazın. Sohbete, e-postaya, GitHub'a **yazmayın**. Değerleri Supabase / Resend / Google panellerinden kopyalarsınız (nerede olduğu `docs/supabase-kurulum.md` içinde anlatılıyor).

| Ad | Ne işe yarar | Gizli mi? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase proje adresi | Herkese açık (tarayıcıya gider, sorun değil) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase "Publishable key" (`sb_publishable_…`) | Herkese açık (güvenlik RLS kurallarıyla sağlanır) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase **secret** anahtarı; kullanıcı açmak için | **GİZLİ** — kimseyle paylaşmayın |
| `RESEND_API_KEY` | E-posta servisi anahtarı (`re_…`) | **GİZLİ** |
| `EPOSTA_GONDEREN` | Gönderen adres, örn. `ŞantiyeRadar <giris@alanadiniz.com>` | Gizli değil |
| `NEXT_PUBLIC_SITE_URL` | Sitenin adresi, örn. `https://santiyeradar.vercel.app` | Gizli değil (boş bırakılabilir) |
| `GEMINI_API_KEY` | Yapay zekâ (Gemini) anahtarı | **GİZLİ** |
| `GEMINI_MODEL` | İsteğe bağlı model adı | Gizli değil |
| `TARIF_YONETICI_SIFRESI` | Metraj tarifi düzenleme şifresi | **GİZLİ** (şimdilik canlıda tarif kaydı kapalı, aşağıya bakın) |

Kurallar: `NEXT_PUBLIC_` ile başlayanlar tarayıcıya açılır, başlamayanlar yalnızca sunucuda kalır. Supabase değerleri boşsa uygulama örnek veriyle, girişsiz (prototip) açılır. Önce yalnızca Supabase üç değerini girmeniz yeterli; e-posta ve Gemini sonradan eklenebilir.

Sonradan değer eklerseniz/değiştirirseniz: **Settings → Environment Variables** → kaydedin → **Deployments** sekmesinde son sürümün yanındaki **⋯ → Redeploy**. (Değişiklik yeni yayından sonra geçerli olur.)

## 4. Canlı adresi alın

Deploy bitince Vercel size `santiye-radar-xxxx.vercel.app` gibi bir adres verir. **Settings → Domains**'den bunu daha okunur yapabilirsiniz (örn. `santiyeradar.vercel.app`, boşsa).

## 5. Supabase'e canlı adresi tanıtın

1. Supabase paneli → **Authentication → URL Configuration**.
2. **Site URL**: canlı adresiniz (`https://santiyeradar.vercel.app`).
3. **Redirect URLs → Add URL**: `https://santiyeradar.vercel.app/**` yazın. PR önizlemelerinde de giriş gerekecekse bir tane de `https://*-bugratabirs-projects.vercel.app/**` benzeri satır ekleyin (adresin tam biçimini Vercel'de önizleme adresinden görürsünüz).
4. Kaydedin.

## 6. Her gün nasıl kullanırsınız?

PR açılır → önizleme adresinde bakarsınız → **Merge** → 1–3 dakika sonra canlı adreste görürsünüz. Bilgisayara hiçbir şey indirmezsiniz.

## Şu an canlıda bilinen sınırlar

- **Büyük çizim dosyaları:** Vercel tek istekte en fazla **4,5 MB** veri kabul eder. Büyük DWG/DXF çizimleri (şu an 150 MB'a kadar) canlıda yüklenemez. Çözüm (çizimi önce Supabase Storage'a yükleyip oradan okumak) ayrı bir iştir; bunu yapmamızı isteyin.
- **Metraj tarifleri kaydı:** Vercel'de sunucu dosyaya yazamaz. Tarif ekranı canlıda açılır, ama değişiklik kaydedilemez ve açık bir mesaj gösterir. Tarifleri veritabanına taşıyınca çözülecek.
- **Yapay zekâ istekleri uzun sürebilir;** Vercel bir isteğe en fazla 5 dakika tanır (uygulama zaten bu sınıra göre ayarlı).

## Alan adı (site adı) ne zaman gerekir?

Şimdi **gerekmez**. Şu durumlarda alın:

- **E-posta ile giriş bilgisi göndermek için (Resend):** Resend, alan adı doğrulanmadan yalnızca *kendi* e-postanıza mesaj atabilir. Müşterilerinize e-posta gitmesi için alan adı şarttır. Alan adı yoksa uygulama yine çalışır: geçici şifre ekranda görünür, WhatsApp/kopyala ile iletirsiniz.
- Müşterilere `santiyeradar.com` gibi profesyonel bir adres vermek için.

Alan adı alınca: Alan adını bir kayıtçıdan satın alın (yılda yaklaşık 10–15 $; Türkiye için `.com.tr` de olur). Vercel'de **Settings → Domains → Add**'e alan adını yazın; Vercel size birkaç DNS kaydı gösterir, bunları alan adını aldığınız yerin DNS ayarlarına girin. Birkaç dakika–birkaç saatte aktif olur. Sonra `NEXT_PUBLIC_SITE_URL` ve Supabase "Site URL"ini yeni adresle güncelleyin, Resend'de de aynı alan adını doğrulayın (`docs/supabase-kurulum.md` bölüm 7).

## Ücretsiz plan müşteri kullanımına uygun mu?

Vercel Hizmet Şartları'nın Hobby plan maddesi: *"Hobby planında hizmeti yalnızca kişisel veya ticari olmayan kullanımınız için kullanabilirsiniz."* ([Şartlar](https://vercel.com/legal/terms), [Hobby planı](https://vercel.com/docs/plans/hobby)). Yani:

- Kendi denemeniz, demo, müşteriye gösterim öncesi test: Hobby uygundur.
- **Ücret alan veya müşterilerin gerçekten kullandığı bir ürün: Pro plan gerekir** (kullanıcı başına ayda 20 $, ayrıca kullanıma göre ek ücret olabilir). Hobby'de bu durum hesabın kapatılmasına yol açabilir.

Alternatifler (kısaca; fiyat ve şartları kendiniz de kontrol edin):

| Seçenek | Artı | Eksi |
| --- | --- | --- |
| **Vercel Pro** | Next.js'in sahibi; en sorunsuz, bu rehber doğrudan çalışır | Ayda ~20 $ |
| **Netlify** | Ücretsiz planı ticari kullanıma izin veriyor, GitHub bağlantısı aynı mantık | Next.js desteği Vercel kadar sorunsuz değil; sınırlar farklı |
| **Cloudflare** | Ticari kullanıma uygun, bol ücretsiz kota | Next.js için ek bir uyarlayıcı gerekir; DWG (WebAssembly) ve AI sunucu kodu için uyarlama/test işi çıkar |

Önerim: şimdi Hobby ile kurup kendiniz/ekibinizle deneyin; ilk gerçek müşteriden önce Vercel Pro'ya geçin (tek tık, yeniden kurulum yok).
