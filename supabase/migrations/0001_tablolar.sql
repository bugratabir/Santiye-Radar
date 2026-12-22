-- ŞantiyeRadar · Adım 1/3 · Tablolar
-- Supabase panelinde SQL Editor'a yapıştırıp "Run" ile çalıştırın. Sırayla: 0001, 0002, 0003.
-- Her tabloda şirket kimliği (sirket_id) vardır; veri yalnızca kendi şirketinde görünür (0003 dosyasındaki RLS).

create extension if not exists pgcrypto;

-- Roller: patron (her şeyi görür), muhasebe (finans ve fiyatlar), sef (yalnızca atandığı şantiye)
do $$ begin
  create type public.uye_rolu as enum ('patron', 'muhasebe', 'sef');
exception when duplicate_object then null; end $$;

-- ---------- Şirketler ----------
create table if not exists public.sirketler (
  id          uuid primary key default gen_random_uuid(),
  ad          text not null check (char_length(btrim(ad)) between 2 and 200),
  kisa_ad     text,
  sehir       text,
  vergi_no    text,
  olusturma   timestamptz not null default now()
);

-- ---------- Kullanıcı profilleri (Supabase Auth kullanıcısına bağlı) ----------
create table if not exists public.profiller (
  id          uuid primary key references auth.users (id) on delete cascade,
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  rol         public.uye_rolu not null,
  ad_soyad    text not null check (char_length(btrim(ad_soyad)) >= 2),
  telefon     text,
  aktif       boolean not null default true,
  olusturma   timestamptz not null default now()
);
create index if not exists profiller_sirket_idx on public.profiller (sirket_id);

-- ---------- Şantiyeler (şefin de görebildiği genel bilgiler; para bilgisi ayrı tabloda) ----------
create table if not exists public.santiyeler (
  id          uuid primary key default gen_random_uuid(),
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  ad          text not null check (char_length(btrim(ad)) >= 2),
  konum       text,
  tip         text,
  ilerleme    numeric(5,2) not null default 0 check (ilerleme between 0 and 100),
  durum       text not null default 'yolunda' check (durum in ('yolunda', 'dikkat', 'risk')),
  baslangic   date,
  bitis       date,
  ruhsat_no   text,
  enlem       double precision,
  boylam      double precision,
  arsiv       boolean not null default false,
  olusturma   timestamptz not null default now()
);
create index if not exists santiyeler_sirket_idx on public.santiyeler (sirket_id);

-- Sözleşme bedeli ve harcama: şirket kasasına ait olduğu için şef göremez (yalnızca patron ve muhasebe)
create table if not exists public.santiye_finans (
  santiye_id       uuid primary key references public.santiyeler (id) on delete cascade,
  sirket_id        uuid not null references public.sirketler (id) on delete cascade,
  bedel_turu       text not null default 'sozlesme' check (bedel_turu in ('sozlesme', 'kesif')),
  sozlesme_bedeli  numeric(16,2) not null default 0,
  para_birimi      text not null default 'TRY' check (para_birimi in ('TRY', 'EUR', 'USD')),
  kur              numeric(12,4),
  harcama_kaynagi  text not null default 'elle' check (harcama_kaynagi in ('elle', 'is-programi')),
  harcanan         numeric(16,2) not null default 0
);

-- Hangi şef hangi şantiyeyi görür
create table if not exists public.sef_atamalari (
  profil_id   uuid not null references public.profiller (id) on delete cascade,
  santiye_id  uuid not null references public.santiyeler (id) on delete cascade,
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  primary key (profil_id, santiye_id)
);
create index if not exists sef_atamalari_santiye_idx on public.sef_atamalari (santiye_id);

-- Patronun ekibe gönderdiği davetler: davet edilen e-postayla kayıt olunca şirkete otomatik katılır
create table if not exists public.davetler (
  id          uuid primary key default gen_random_uuid(),
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  eposta      text not null check (position('@' in eposta) > 1),
  ad_soyad    text,
  rol         public.uye_rolu not null default 'sef',
  santiye_id  uuid references public.santiyeler (id) on delete set null,
  durum       text not null default 'bekliyor' check (durum in ('bekliyor', 'kabul')),
  olusturma   timestamptz not null default now()
);
create unique index if not exists davetler_bekleyen_idx on public.davetler (sirket_id, lower(eposta)) where durum = 'bekliyor';
create index if not exists davetler_eposta_idx on public.davetler (lower(eposta));

-- ---------- Günlük saha raporları ----------
create table if not exists public.gunluk_raporlar (
  id          uuid primary key default gen_random_uuid(),
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  santiye_id  uuid not null references public.santiyeler (id) on delete cascade,
  tarih       date not null,
  isci_sayisi integer not null default 0 check (isci_sayisi >= 0),
  yevmiye     numeric(12,2) not null default 0 check (yevmiye >= 0),
  hava        text,
  sicaklik    numeric(4,1),
  not_metni   text,
  mahal       text,
  engel       text,
  malzeme     text,
  foto_sayisi integer not null default 0,
  enlem       double precision,
  boylam      double precision,
  olusturan   uuid not null default auth.uid() references public.profiller (id),
  olusturma   timestamptz not null default now()
);
create index if not exists gunluk_raporlar_santiye_idx on public.gunluk_raporlar (santiye_id, tarih desc);
create index if not exists gunluk_raporlar_sirket_idx on public.gunluk_raporlar (sirket_id);

-- ---------- Firma birim fiyat kartı (şef göremez) ----------
create table if not exists public.birim_fiyatlar (
  id          uuid primary key default gen_random_uuid(),
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  kod         text not null,
  ad          text not null,
  kategori    text not null,
  birim       text not null,
  fiyat       numeric(14,2) not null default 0 check (fiyat >= 0),
  fire_orani  numeric(5,2) not null default 0 check (fire_orani >= 0),
  guncelleme  date not null default current_date,
  unique (sirket_id, kod)
);

-- ---------- Gelecek ay iş programları (manuel, Excel, MS Project / P6) ----------
create table if not exists public.aylik_programlar (
  id          uuid primary key default gen_random_uuid(),
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  santiye_id  uuid not null references public.santiyeler (id) on delete cascade,
  ay          text not null check (ay ~ '^[0-9]{4}-[0-9]{2}$'),
  kaynak      text not null default 'form' check (kaynak in ('form', 'excel', 'xml')),
  veri        jsonb not null default '{}'::jsonb,
  olusturan   uuid default auth.uid() references public.profiller (id),
  olusturma   timestamptz not null default now(),
  unique (santiye_id, ay)
);

-- ---------- Şirket kasası (yalnızca patron ve muhasebe) ----------
create table if not exists public.kasa_hareketleri (
  id          uuid primary key default gen_random_uuid(),
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  santiye_id  uuid references public.santiyeler (id) on delete set null,
  tarih       date not null,
  tur         text not null check (tur in ('gelir', 'gider')),
  kategori    text,
  aciklama    text,
  tutar       numeric(16,2) not null check (tutar >= 0),
  olusturma   timestamptz not null default now()
);
create index if not exists kasa_sirket_tarih_idx on public.kasa_hareketleri (sirket_id, tarih desc);

-- ---------- Bildirim (PWA push) abonelikleri ----------
create table if not exists public.bildirim_abonelikleri (
  id          uuid primary key default gen_random_uuid(),
  profil_id   uuid not null default auth.uid() references public.profiller (id) on delete cascade,
  sirket_id   uuid not null references public.sirketler (id) on delete cascade,
  uc_nokta    text not null unique,
  anahtarlar  jsonb not null,
  olusturma   timestamptz not null default now()
);
