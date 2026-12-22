-- ŞantiyeRadar · Adım 3/3 · Satır düzeyinde güvenlik (RLS)
-- 0002'den sonra çalıştırın. Bundan sonra hiçbir kullanıcı başka şirketin verisini göremez.
-- Oturum açmamış (anon) ziyaretçilerin hiçbir tabloya erişimi yoktur.

alter table public.sirketler             enable row level security;
alter table public.profiller             enable row level security;
alter table public.santiyeler            enable row level security;
alter table public.santiye_finans        enable row level security;
alter table public.sef_atamalari         enable row level security;
alter table public.davetler              enable row level security;
alter table public.gunluk_raporlar       enable row level security;
alter table public.birim_fiyatlar        enable row level security;
alter table public.aylik_programlar      enable row level security;
alter table public.kasa_hareketleri      enable row level security;
alter table public.bildirim_abonelikleri enable row level security;

-- Tablo yetkileri: anon hiçbir şey yapamaz; giriş yapmışlar RLS sınırları içinde çalışır
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Profilde rol ve şirket değiştirilemez; yalnızca ad ve telefon güncellenir (başkasını yükseltemesin diye)
revoke insert, update, delete on public.profiller from authenticated;
grant update (ad_soyad, telefon) on public.profiller to authenticated;
-- Şirket kaydı yalnızca hesabi_hazirla ile oluşur; yalnızca ad bilgileri güncellenir
revoke insert, delete on public.sirketler from authenticated;
revoke update on public.sirketler from authenticated;
grant update (ad, kisa_ad, sehir, vergi_no) on public.sirketler to authenticated;

-- Şirket: kendi şirketini görür, yalnızca patron düzenler
create policy sirket_oku on public.sirketler for select to authenticated
  using (id = public.sirket_id_getir());
create policy sirket_guncelle on public.sirketler for update to authenticated
  using (id = public.sirket_id_getir() and public.rol_getir() = 'patron')
  with check (id = public.sirket_id_getir());

-- Profiller: aynı şirketteki ekibi görür; kendi adını/telefonunu düzenler
create policy profil_oku on public.profiller for select to authenticated
  using (id = auth.uid() or (sirket_id = public.sirket_id_getir() and public.finans_yetkili()));
create policy profil_guncelle on public.profiller for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Şantiyeler: patron/muhasebe hepsini, şef yalnızca atandığını görür; ekleme ve düzenleme patron
create policy santiye_oku on public.santiyeler for select to authenticated
  using (public.santiyeye_erisebilir(id));
create policy santiye_ekle on public.santiyeler for insert to authenticated
  with check (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron');
create policy santiye_guncelle on public.santiyeler for update to authenticated
  using (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron')
  with check (sirket_id = public.sirket_id_getir());
create policy santiye_sil on public.santiyeler for delete to authenticated
  using (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron');

-- Şantiye finansı: şef hiçbir zaman göremez
create policy finans_oku on public.santiye_finans for select to authenticated
  using (sirket_id = public.sirket_id_getir() and public.finans_yetkili());
create policy finans_yaz on public.santiye_finans for all to authenticated
  using (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron')
  with check (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron'
              and exists (select 1 from public.santiyeler s where s.id = santiye_id and s.sirket_id = santiye_finans.sirket_id));

-- Şef atamaları: patron yönetir; şef kendi atamasını görür
create policy atama_oku on public.sef_atamalari for select to authenticated
  using (sirket_id = public.sirket_id_getir() and (profil_id = auth.uid() or public.finans_yetkili()));
create policy atama_yaz on public.sef_atamalari for all to authenticated
  using (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron')
  with check (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron'
              and exists (select 1 from public.profiller p where p.id = profil_id and p.sirket_id = sef_atamalari.sirket_id)
              and exists (select 1 from public.santiyeler s where s.id = santiye_id and s.sirket_id = sef_atamalari.sirket_id));

-- Davetler: yalnızca patron
create policy davet_yonet on public.davetler for all to authenticated
  using (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron')
  with check (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron'
              and (santiye_id is null or exists (select 1 from public.santiyeler s where s.id = santiye_id and s.sirket_id = davetler.sirket_id)));

-- Günlük raporlar: erişebildiği şantiyenin raporlarını görür; şef kendi raporunu girer ve düzenler, silmeyi patron yapar
create policy rapor_oku on public.gunluk_raporlar for select to authenticated
  using (public.santiyeye_erisebilir(santiye_id));
create policy rapor_ekle on public.gunluk_raporlar for insert to authenticated
  with check (sirket_id = public.sirket_id_getir() and olusturan = auth.uid()
              and public.rol_getir() in ('patron', 'sef') and public.santiyeye_erisebilir(santiye_id));
create policy rapor_guncelle on public.gunluk_raporlar for update to authenticated
  using (public.santiyeye_erisebilir(santiye_id) and (olusturan = auth.uid() or public.rol_getir() = 'patron'))
  with check (sirket_id = public.sirket_id_getir() and public.santiyeye_erisebilir(santiye_id));
create policy rapor_sil on public.gunluk_raporlar for delete to authenticated
  using (sirket_id = public.sirket_id_getir() and public.rol_getir() = 'patron');

-- Birim fiyat kartı: patron ve muhasebe okur; yalnızca patron ve muhasebe düzenler; şef göremez
create policy fiyat_oku on public.birim_fiyatlar for select to authenticated
  using (sirket_id = public.sirket_id_getir() and public.finans_yetkili());
create policy fiyat_yaz on public.birim_fiyatlar for all to authenticated
  using (sirket_id = public.sirket_id_getir() and public.finans_yetkili())
  with check (sirket_id = public.sirket_id_getir() and public.finans_yetkili());

-- İş programları: erişebildiği şantiye için okur ve yazar
create policy program_oku on public.aylik_programlar for select to authenticated
  using (public.santiyeye_erisebilir(santiye_id));
create policy program_yaz on public.aylik_programlar for all to authenticated
  using (public.santiyeye_erisebilir(santiye_id))
  with check (sirket_id = public.sirket_id_getir() and public.santiyeye_erisebilir(santiye_id));

-- Şirket kasası: yalnızca patron ve muhasebe
create policy kasa_yonet on public.kasa_hareketleri for all to authenticated
  using (sirket_id = public.sirket_id_getir() and public.finans_yetkili())
  with check (sirket_id = public.sirket_id_getir() and public.finans_yetkili()
              and (santiye_id is null or exists (select 1 from public.santiyeler s where s.id = santiye_id and s.sirket_id = kasa_hareketleri.sirket_id)));

-- Bildirim abonelikleri: herkes yalnızca kendininkini yönetir
create policy abonelik_yonet on public.bildirim_abonelikleri for all to authenticated
  using (profil_id = auth.uid())
  with check (profil_id = auth.uid() and sirket_id = public.sirket_id_getir());
