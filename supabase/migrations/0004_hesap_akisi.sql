-- ŞantiyeRadar · Adım 4 · Hesap akışı: ürün yöneticisi şirket açar, şirket yöneticisi ekibini ekler
-- 0003'ten sonra çalıştırın. Kullanıcıları artık yalnızca sunucu (service key) oluşturur; herkese açık kayıt yoktur.

-- Eski "kendi kendine kayıt / davet" akışını kaldır
drop function if exists public.hesabi_hazirla(text, text, text);
drop function if exists public.davet_var_mi(text);
drop table if exists public.davetler cascade;

-- Profil: giriş kimliği (e-posta, telefon veya kullanıcı adı) ve ilk girişte şifre değiştirme zorunluluğu
alter table public.profiller add column if not exists eposta text;
alter table public.profiller add column if not exists giris_kimligi text;
alter table public.profiller add column if not exists sifre_degistir boolean not null default false;

-- Ürün yöneticileri (yalnızca siz): şirket açabilir. Hiçbir kullanıcı bu tabloyu okuyamaz/yazamaz; yalnızca sunucu bakar.
create table if not exists public.platform_yoneticileri (
  kullanici_id uuid primary key references auth.users (id) on delete cascade,
  olusturma    timestamptz not null default now()
);
alter table public.platform_yoneticileri enable row level security;
revoke all on public.platform_yoneticileri from anon, authenticated;

-- Kullanıcı şifresini değiştirince "zorunlu değiştirme" işaretini kaldırır (yalnızca kendi profili)
create or replace function public.sifre_degistirildi() returns void
language sql security definer set search_path = ''
as $$ update public.profiller set sifre_degistir = false where id = auth.uid() $$;
revoke all on function public.sifre_degistirildi() from public, anon;
grant execute on function public.sifre_degistirildi() to authenticated;

-- Profil okuma: sifre_degistir ve giris_kimligi kullanıcının kendi satırında görünür (mevcut profil_oku politikası yeterli)
