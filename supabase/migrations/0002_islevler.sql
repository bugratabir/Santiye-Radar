-- ŞantiyeRadar · Adım 2/3 · Yardımcı işlevler ve kayıt sonrası şirket kurulumu
-- 0001'den sonra çalıştırın.

-- Giriş yapan kullanıcının şirketi / rolü. RLS politikaları bunları kullanır.
create or replace function public.sirket_id_getir() returns uuid
language sql stable security definer set search_path = ''
as $$ select sirket_id from public.profiller where id = auth.uid() and aktif $$;

create or replace function public.rol_getir() returns public.uye_rolu
language sql stable security definer set search_path = ''
as $$ select rol from public.profiller where id = auth.uid() and aktif $$;

-- Patron veya muhasebe mi? (şirket finansını görebilenler)
create or replace function public.finans_yetkili() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.rol_getir() in ('patron', 'muhasebe'), false) $$;

-- Bu şantiyeyi görebilir mi? Patron/muhasebe: şirketin tüm şantiyeleri. Şef: yalnızca atandığı şantiye.
create or replace function public.santiyeye_erisebilir(p_santiye uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.santiyeler s
    join public.profiller p on p.id = auth.uid() and p.aktif and p.sirket_id = s.sirket_id
    where s.id = p_santiye
      and (p.rol in ('patron', 'muhasebe')
           or exists (select 1 from public.sef_atamalari a where a.profil_id = p.id and a.santiye_id = s.id))
  )
$$;

-- Kayıttan sonra uygulama bunu bir kez çağırır:
--  • e-postaya bekleyen bir davet varsa kullanıcı o şirkete davetteki rolle katılır,
--  • yoksa yeni bir şirket kurulur ve kullanıcı Patron olur.
create or replace function public.hesabi_hazirla(p_sirket_adi text default null, p_ad_soyad text default null, p_telefon text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_eposta text := lower(coalesce(auth.jwt() ->> 'email', ''));
  mevcut public.profiller;
  d public.davetler;
  yeni_sirket uuid;
  ad text := nullif(btrim(coalesce(p_ad_soyad, '')), '');
begin
  if uid is null then raise exception 'Önce giriş yapmalısınız.'; end if;

  select * into mevcut from public.profiller where id = uid;
  if found then
    return jsonb_build_object('sirket_id', mevcut.sirket_id, 'rol', mevcut.rol);
  end if;

  select * into d from public.davetler
   where lower(davetler.eposta) = v_eposta and durum = 'bekliyor'
   order by olusturma limit 1;

  if found then
    insert into public.profiller (id, sirket_id, rol, ad_soyad, telefon)
    values (uid, d.sirket_id, d.rol, coalesce(ad, d.ad_soyad, split_part(v_eposta, '@', 1)), nullif(btrim(coalesce(p_telefon, '')), ''));
    if d.rol = 'sef' and d.santiye_id is not null then
      insert into public.sef_atamalari (profil_id, santiye_id, sirket_id) values (uid, d.santiye_id, d.sirket_id)
      on conflict do nothing;
    end if;
    update public.davetler set durum = 'kabul' where id = d.id;
    return jsonb_build_object('sirket_id', d.sirket_id, 'rol', d.rol);
  end if;

  if nullif(btrim(coalesce(p_sirket_adi, '')), '') is null then
    raise exception 'Şirket adı gerekli.';
  end if;
  insert into public.sirketler (ad, kisa_ad) values (btrim(p_sirket_adi), btrim(p_sirket_adi)) returning id into yeni_sirket;
  insert into public.profiller (id, sirket_id, rol, ad_soyad, telefon)
  values (uid, yeni_sirket, 'patron', coalesce(ad, split_part(v_eposta, '@', 1)), nullif(btrim(coalesce(p_telefon, '')), ''));
  return jsonb_build_object('sirket_id', yeni_sirket, 'rol', 'patron');
end $$;

-- Kayıt ekranı için: bu e-postaya bekleyen bir davet var mı? (yalnızca evet/hayır döner, başka bilgi vermez)
create or replace function public.davet_var_mi(p_eposta text) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.davetler where lower(eposta) = lower(btrim(p_eposta)) and durum = 'bekliyor') $$;

-- Çağırma izinleri: yalnızca giriş yapmış kullanıcılar
revoke all on function public.sirket_id_getir() from public, anon;
revoke all on function public.rol_getir() from public, anon;
revoke all on function public.finans_yetkili() from public, anon;
revoke all on function public.santiyeye_erisebilir(uuid) from public, anon;
revoke all on function public.hesabi_hazirla(text, text, text) from public, anon;
grant execute on function public.sirket_id_getir() to authenticated;
grant execute on function public.rol_getir() to authenticated;
grant execute on function public.finans_yetkili() to authenticated;
grant execute on function public.santiyeye_erisebilir(uuid) to authenticated;
grant execute on function public.hesabi_hazirla(text, text, text) to authenticated;
revoke all on function public.davet_var_mi(text) from public;
grant execute on function public.davet_var_mi(text) to anon, authenticated;
