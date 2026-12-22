# Supabase kurulumu (ücretsiz plan) — adım adım

Bu rehber teknik bilgi gerektirmez. Toplam süre yaklaşık 15 dakikadır. Kod yazmanız gerekmez; yalnızca bir hesap açacak, iki bilgiyi kopyalayacak ve dört SQL dosyasını yapıştıracaksınız.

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

## 3. Veritabanını kurun (4 SQL dosyası)

1. Sol menüden **SQL Editor**'ü açın → **New query**.
2. GitHub'daki `supabase/migrations` klasöründen **0001_tablolar.sql** dosyasını açın, içindekilerin hepsini kopyalayıp SQL Editor'e yapıştırın, **Run**'a basın. Altta "Success. No rows returned" yazmalı.
3. Aynısını sırayla **0002_islevler.sql**, **0003_rls.sql** ve **0004_hesap_akisi.sql** için yapın (her seferinde yeni bir "New query" açın).

Bu dosyalar tabloları ve şirket bazlı güvenlik kurallarını (RLS) kurar: bir şirket başka bir şirketin verisini göremez, Şantiye Şefi yalnızca atandığı şantiyeyi görür ve şirket kasasını/fiyatları göremez. Dosyaları aynı sırayla yeniden çalıştırmak güvenlidir.

## 4. Kimlik doğrulama ayarları

Herkese açık kayıt yoktur: şirketleri siz, ekibi her şirketin yöneticisi açar. Bu yüzden **Authentication → Sign In / Providers** bölümünde **Allow new users to sign up** seçeneğini **kapatın** (hesapları sunucu açmaya devam eder). E-posta onayı gerekmez, hesaplar onaylı açılır.

## 5. Kendi (ürün yöneticisi) hesabınızı açın

1. Supabase'de **Authentication → Users → Add user → Create new user**: kendi e-postanızı ve bir şifre yazın, **Auto Confirm User** kutusunu işaretleyin.
2. **SQL Editor**'de şunu çalıştırın (e-postayı kendinizinkiyle değiştirin):

```sql
insert into public.platform_yoneticileri (kullanici_id)
select id from auth.users where email = 'sizin@epostaniz.com';
```

## 6. Bilgisayarınızda anahtarları tanıtın

`.env.example` dosyasının bir kopyasını `.env.local` adıyla oluşturun ve doldurun:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
```

Üçüncü satır, 2. adımda "kopyalamayın" dediğimiz **secret** anahtardır: kullanıcı oluşturmak için sunucunun ihtiyacı vardır. `NEXT_PUBLIC_` ile başlamadığı için tarayıcıya gönderilmez; `.env.local` GitHub'a gitmez. Yayına çıkarken aynı üç değeri Vercel'de **Environment Variables**'a ekleyin. Sonra uygulamayı yeniden başlatın (`npm run dev`).

## 7. Müşteri şirketi açma akışı

1. Kendi hesabınızla `/giris` adresinden girin; sizi **`/yonetim/sirketler`** sayfasına götürür.
2. **Şirket unvanı**, **başlangıç yöneticisinin adı** ve e-postası (veya telefonu / kullanıcı adı) yazıp **Şirketi aç**'a basın. Ekranda **geçici şifre** çıkar (yalnızca bir kez). **WhatsApp ile gönder** veya **Kopyala** ile yöneticiye iletin.
3. Yönetici girer, ilk girişte kendi şifresini belirler ve tüm yetkilerle şirketin panelini görür.
4. Yönetici **Ayarlar → Ekip ve roller** bölümünden kullanıcı ekler (şantiye şefi, mühendis, muhasebe). E-postası olmayanlar için **telefon numarası** veya **kullanıcı adı** yazar. Sistem her biri için geçici şifre üretir; yönetici WhatsApp ile iletir. Kişi ilk girişte şifresini değiştirir. Şifresini unutan için yönetici anahtar simgesiyle yeni geçici şifre üretir.
5. Giriş ekranında e-posta, telefon (05xx…) veya kullanıcı adı yazılabilir.

**SMS neden yok?** SMS gönderimi ücretlidir (operatöre göre mesaj başına birkaç kuruş, ayrıca sağlayıcı sözleşmesi gerekir). Şimdilik geçici şifre ekranda gösterilir. İleride SMS eklemek için `src/lib/sunucu/sms.ts` içindeki sağlayıcı arayüzü hazırdır; çağıran kod değişmez.

## Sık karşılaşılan durumlar

- **"Hesabınız bir şirkete bağlı değil":** Hesap yönetici panelinden açılmamıştır veya 4 SQL dosyasından biri çalışmamıştır.
- **"SUPABASE_SERVICE_ROLE_KEY tanımlı değil":** 6. adımdaki üçüncü satırı `.env.local`'e ekleyip uygulamayı yeniden başlatın.
- **Şifremi unuttum:** Yönetici, ekip listesinde kişinin yanındaki anahtar simgesiyle yeni geçici şifre üretir. Yöneticinin kendisi için siz `/yonetim/sirketler` değil, Supabase panelinde **Authentication → Users** üzerinden şifre sıfırlayabilirsiniz.

## Geliştiriciler için: RLS sınaması

`supabase/test-rls.sql`, boş bir Postgres'te (auth taklidiyle) şirketler arası izolasyonu ve rol yetkilerini sınar. Tüm kontroller geçmektedir.
