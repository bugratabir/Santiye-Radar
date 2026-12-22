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

İki yol var ve ikisi de açık: **(a)** biri `/kurulum` adresinden kendi kayıt olur, şirketi kurar ve otomatik **Yönetici** olur; **(b)** siz `/yonetim/sirketler` sayfasından müşteri adına şirket açarsınız. Ekip üyeleri hiçbir zaman kendi kayıt olmaz; yönetici onları ekler.

**Authentication → Sign In / Providers → Email** bölümünde:
- **Allow new users to sign up**: açık.
- **Confirm email**: **açık kalmalı.** Kendi kayıt olan kişi e-postasını onaylamadan şirket kuramaz; sahte e-postayla şirket açılmasını bu engeller.

**Authentication → URL Configuration**: **Site URL** alanına canlı adresinizi (`https://santiye-radar.vercel.app`), **Redirect URLs** listesine `https://santiye-radar.vercel.app/**` ve denemek için `http://localhost:3000/**` ekleyin. Onay ve şifre yenileme e-postalarındaki bağlantılar buraya döner.

**Authentication → Rate Limits / Attack Protection:** Supabase kayıt, giriş ve e-posta isteklerini kendisi sınırlar (IP başına). Bot saldırısı endişesi olursa **Attack Protection** bölümünden ücretsiz **CAPTCHA** (Cloudflare Turnstile) açılabilir; bu, kodda ek bir adım gerektirir. Kayıt formunda ayrıca gizli bir bot tuzağı ve çok hızlı gönderimi engelleyen bir kontrol vardır.

### Önemli: Supabase'in kendi e-postasının sınırları

Onay ve "şifremi unuttum" e-postalarını Supabase gönderir. Ek ayar yapmazsanız Supabase'in **yerleşik e-posta servisi** kullanılır ve [belgesine göre](https://supabase.com/docs/guides/auth/auth-smtp):
- **Yalnızca Supabase ekibinizdeki (organizasyonunuzdaki) adreslere** e-posta gönderir; başka birine gönderim "Email address not authorized" hatasıyla başarısız olur,
- **saatte yalnızca 2 e-posta** gönderebilir,
- canlı kullanım için önerilmez.

Yani gerçek müşteriler kendi kayıt olmak istediğinde onay e-postası **ulaşmaz**. Canlıya açmadan önce kendi e-posta sağlayıcınızı bağlamanız gerekir (7. adımdaki Resend hesabını burada da kullanırsınız):

1. Resend'de alan adınızı doğrulayıp bir API anahtarı oluşturun (7. adım).
2. Supabase'de **Authentication → Emails → SMTP Settings → Enable Custom SMTP**:
   - Host: `smtp.resend.com` · Port: `465` · Username: `resend` · Password: Resend API anahtarınız (`re_...`)
   - Sender email: `giris@alanadiniz.com` · Sender name: `ŞantiyeRadar`
3. Kaydedin. Artık onay ve şifre yenileme e-postaları herkese gider ve saatlik sınır çok yükselir.

Alan adı alana kadar: kendi kayıt yolu yalnızca sizin (ekip üyesi olarak eklediğiniz) adreslerle denenebilir. Müşteri şirketlerini ise 8. adımdaki yoldan (siz açıp geçici şifreyi WhatsApp ile iletirsiniz) sorunsuz açabilirsiniz; bu yol Supabase e-postasına ihtiyaç duymaz.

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

## 7. E-posta ile giriş bilgisi gönderme (önerilen)

E-postayla eklenen kişiye giriş bilgileri **otomatik e-postayla** gider. Bunun için ücretsiz bir e-posta servisi olan **Resend** kullanıyoruz (ücretsiz planda ayda yaklaşık 3.000, günde 100 e-posta; başlangıç için fazlasıyla yeter). Bunu yapmazsanız uygulama yine çalışır: geçici şifre yalnızca ekranda gösterilir ve WhatsApp/kopyala ile iletirsiniz.

1. <https://resend.com> adresinde ücretsiz hesap açın.
2. **Domains → Add Domain**: kendi alan adınızı yazın (örn. `santiyeradar.com`). Resend size birkaç **DNS kaydı** gösterir. Alan adını aldığınız yerde (GoDaddy, Turhost, Cloudflare…) DNS ayarlarına bu kayıtları aynen ekleyin, sonra Resend'de **Verify**'a basın (birkaç dakika–birkaç saat sürebilir). *Alan adı olmadan Resend yalnızca kendi e-postanıza mesaj atabilir; müşterilere göndermek için alan adı şarttır.*
3. **API Keys → Create API Key** (yetki: *Sending access*). `re_...` ile başlayan anahtarı kopyalayın (bir kez gösterilir).
4. `.env.local` dosyasına ekleyin (Vercel'de de aynı adlarla):

```
RESEND_API_KEY=re_...
EPOSTA_GONDEREN=ŞantiyeRadar <giris@alanadiniz.com>
```

5. Uygulamayı yeniden başlatın. Artık yöneticinin ve ekip üyelerinin e-postası girildiğinde, ekranda "e-postayla gönderildi" yazar. Gönderilemezse sebebi görünür ve WhatsApp ile iletebilirsiniz.

Telefon veya kullanıcı adıyla eklenen kişilere e-posta gitmez; onlara **WhatsApp ile gönder** veya **Kopyala** kullanılır.

## 8. Müşteri şirketi açma akışı

1. Kendi hesabınızla `/giris` adresinden girin; sizi **`/yonetim/sirketler`** sayfasına götürür.
2. **Şirket unvanı**, **başlangıç yöneticisinin adı** ve e-postası (veya telefonu / kullanıcı adı) yazıp **Şirketi aç**'a basın. Giriş bilgileri yöneticiye **e-postayla** gider (7. adım yapıldıysa). Ekranda ayrıca **geçici şifre** çıkar (yalnızca bir kez); e-posta ulaşmazsa **WhatsApp ile gönder** veya **Kopyala** ile iletirsiniz.
3. Yönetici girer, ilk girişte kendi şifresini belirler ve tüm yetkilerle şirketin panelini görür.
4. Yönetici **Ayarlar → Ekip ve roller** bölümünden kullanıcı ekler (şantiye şefi, mühendis, muhasebe). E-postası olmayanlar için **telefon numarası** veya **kullanıcı adı** yazar. Sistem her biri için geçici şifre üretir; e-postası olana otomatik e-postayla gider, diğerlerine yönetici WhatsApp ile iletir. Kişi ilk girişte şifresini değiştirir. Şifresini unutan için yönetici anahtar simgesiyle yeni geçici şifre üretir.
5. Giriş ekranında e-posta, telefon (05xx…) veya kullanıcı adı yazılabilir.

**SMS neden yok?** (E-posta ve WhatsApp ücretsiz olduğu için tercih edildi.) SMS gönderimi ücretlidir (operatöre göre mesaj başına birkaç kuruş, ayrıca sağlayıcı sözleşmesi gerekir). Şimdilik geçici şifre ekranda gösterilir. İleride SMS eklemek için `src/lib/sunucu/sms.ts` içindeki sağlayıcı arayüzü hazırdır; çağıran kod değişmez.

## Sık karşılaşılan durumlar

- **"Hesabınız bir şirkete bağlı değil":** Hesap yönetici panelinden açılmamıştır veya 4 SQL dosyasından biri çalışmamıştır.
- **"SUPABASE_SERVICE_ROLE_KEY tanımlı değil":** 6. adımdaki üçüncü satırı `.env.local`'e ekleyip uygulamayı yeniden başlatın.
- **Şifremi unuttum (e-postayla kayıtlı):** Giriş ekranından e-postanızı yazıp "Şifremi unuttum"a basın; gelen bağlantıdan yeni şifre belirlenir (yukarıdaki e-posta sınırlarına tabidir).
- **Şifremi unuttum (telefon/kullanıcı adıyla girenler):** Yönetici, ekip listesinde kişinin yanındaki anahtar simgesiyle yeni geçici şifre üretir. Yöneticinin kendisi için siz `/yonetim/sirketler` değil, Supabase panelinde **Authentication → Users** üzerinden şifre sıfırlayabilirsiniz.

## Geliştiriciler için: RLS sınaması

`supabase/test-rls.sql`, boş bir Postgres'te (auth taklidiyle) şirketler arası izolasyonu ve rol yetkilerini sınar. Tüm kontroller geçmektedir.
