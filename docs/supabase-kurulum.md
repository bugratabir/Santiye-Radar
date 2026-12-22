# Supabase kurulumu (ücretsiz plan) — adım adım

Bu rehber teknik bilgi gerektirmez. Toplam süre yaklaşık 15 dakikadır. Kod yazmanız gerekmez; yalnızca bir hesap açacak, iki bilgiyi kopyalayacak ve üç SQL dosyasını yapıştıracaksınız.

> Anahtarları (URL, şifre, key) sohbete, e-postaya veya GitHub'a yazmayın. Yalnızca kendi bilgisayarınızdaki `.env.local` dosyasına ve (yayına çıkarken) Vercel'in "Environment Variables" ekranına yazılır.

## 1. Hesap ve proje açın

1. <https://supabase.com> adresine gidin, **Start your project** → GitHub veya e-postayla kayıt olun.
2. **New project** düğmesine basın.
   - **Organization:** kendi adınızı seçin (ilk seferde otomatik oluşur). Plan: **Free**.
   - **Project name:** `santiyeradar`
   - **Database password:** **Generate a password** deyip bir şifre üretin ve bir yere kaydedin (şimdilik kullanmayacağız).
   - **Region:** Türkiye'ye en yakın olarak **Europe (Frankfurt)** seçin.
3. **Create new project**'e basın. Hazır olması 1–2 dakika sürer.

## 2. İki bilgiyi bulun (URL ve anahtar)

Proje açıldığında sol menüden **Project Settings** (dişli simgesi) → **API Keys** (veya **Data API**) bölümüne girin.

| Ne arıyorsunuz | Nerede yazar | Nasıl görünür |
|---|---|---|
| **Proje adresi** | **Project URL** | `https://xxxxxxxx.supabase.co` |
| **Herkese açık anahtar** | **Publishable key** (eski panelde **anon public**) | `sb_publishable_...` ile başlar (eskisi `eyJ...` ile) |

Aynı sayfada **secret** (eski adıyla *service_role*) anahtarı da görürsünüz. **Onu kopyalamayın ve hiçbir yere yazmayın.** Bizim işimize yaramaz ve sızarsa herkes verilerinize ulaşır.

## 3. Veritabanını kurun (3 SQL dosyası)

1. Sol menüden **SQL Editor**'ü açın → **New query**.
2. GitHub'daki `supabase/migrations` klasöründen **0001_tablolar.sql** dosyasını açın, içindekilerin hepsini kopyalayıp SQL Editor'e yapıştırın, **Run**'a basın. Altta "Success. No rows returned" yazmalı.
3. Aynısını sırayla **0002_islevler.sql** ve **0003_rls.sql** için yapın (her seferinde yeni bir "New query" açın).

Bu dosyalar tabloları ve şirket bazlı güvenlik kurallarını (RLS) kurar: bir şirket başka bir şirketin verisini göremez, Şantiye Şefi yalnızca atandığı şantiyeyi görür ve şirket kasasını/fiyatları göremez. Dosyaları aynı sırayla yeniden çalıştırmak güvenlidir.

## 4. E-posta onayı ayarı (başlangıç için)

**Authentication → Sign In / Providers → Email** bölümünde **Confirm email** seçeneği açıktır. Bu iyidir; kayıt olanlar e-postalarına gelen bağlantıya tıklar. Denemeleri hızlandırmak istiyorsanız geçici olarak kapatabilirsiniz; **yayına çıkmadan önce tekrar açın.**

Ücretsiz planda Supabase'in kendi e-posta servisi saatte birkaç e-postayla sınırlıdır. Yoğun deneme yaparsanız "Çok fazla deneme" uyarısı görebilirsiniz; bir süre bekleyin.

Ayrıca **Authentication → URL Configuration** bölümünde **Site URL** alanına uygulamanın adresini yazın (şimdilik `http://localhost:3000`, yayına çıkınca Vercel adresi).

## 5. Bilgisayarınızda anahtarları tanıtın

Proje klasöründe `.env.example` dosyasının bir kopyasını `.env.local` adıyla oluşturun ve ilk iki satırı doldurun:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
```

Sonra uygulamayı yeniden başlatın (`npm run dev`). `.env.local` dosyası `.gitignore` içindedir, GitHub'a gitmez.

## 6. Deneyin

1. <http://localhost:3000/kurulum> adresinde şirket adı, adınız, e-posta ve şifreyle kayıt olun. Şirketiniz kurulur ve **Patron** olarak girersiniz.
2. **Ayarlar → Ekip ve roller** bölümünden şefin e-postasını ve rolünü girip davet edin. Şef, `/kurulum` adresinde **aynı e-postayla** kayıt olunca (şirket adı boş) sizin şirketinize **Şantiye Şefi** olarak katılır.
3. Supabase'de **Table Editor** → `sirketler` ve `profiller` tablolarında kayıtların oluştuğunu görebilirsiniz.

Anahtarlar girilmezse uygulama eskisi gibi örnek veriyle, girişsiz çalışır.

## Sık karşılaşılan durumlar

- **"Hesabınız bir şirkete bağlanamadı":** 3 SQL dosyasından biri çalışmamış olabilir. SQL Editor'de sırayla tekrar çalıştırın.
- **Kayıttan sonra e-posta gelmedi:** Spam klasörüne bakın; ücretsiz plan sınırı için birkaç dakika bekleyin.
- **Şifremi unuttum:** Bu adımda henüz yok; sonraki adımlarda eklenecek. Şimdilik Supabase panelinde **Authentication → Users** bölümünden şifre sıfırlama e-postası gönderebilirsiniz.

## Geliştiriciler için: RLS sınaması

`supabase/test-rls.sql`, boş bir Postgres'te (auth taklidiyle) şirketler arası izolasyonu ve rol yetkilerini sınar. Bu adımda 23 kontrolün tümü geçmektedir.
