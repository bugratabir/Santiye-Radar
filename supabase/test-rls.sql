-- RLS sınaması (isteğe bağlı): boş bir Postgres'te auth taklidiyle çalıştırılır; Supabase'e gerek yok.
-- Beklenen: hiçbir "BAŞARISIZ" satırı çıkmamalı.
\set ON_ERROR_STOP 1
insert into auth.users values
 ('00000000-0000-0000-0000-0000000000a1','patron-a@a.com'),
 ('00000000-0000-0000-0000-0000000000a2','sef-a@a.com'),
 ('00000000-0000-0000-0000-0000000000a3','sef2-a@a.com'),
 ('00000000-0000-0000-0000-0000000000b1','patron-b@b.com');

create or replace function pg_temp.kim(u text, e text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); perform set_config('request.jwt.claim.email', e, false); end $$;
create or replace function pg_temp.kontrol(ad text, ok boolean) returns void language plpgsql as $$
begin raise notice '% %', case when ok then 'GEÇTİ    ' else 'BAŞARISIZ' end, ad; end $$;

set role authenticated;
select pg_temp.kim('00000000-0000-0000-0000-0000000000a1','patron-a@a.com');
select public.hesabi_hazirla('A Yapı','Ayşe Patron');
select pg_temp.kim('00000000-0000-0000-0000-0000000000b1','patron-b@b.com');
select public.hesabi_hazirla('B Yapı','Bora Patron');

-- A patronu: şantiyeler, finans, davet, rapor
reset role; create temp table sabit as select id as a_id from sirketler where ad = 'A Yapı'; grant select on sabit to authenticated; set role authenticated;
select pg_temp.kim('00000000-0000-0000-0000-0000000000a1','patron-a@a.com');
insert into santiyeler (id, sirket_id, ad) values ('10000000-0000-0000-0000-000000000001', public.sirket_id_getir(), 'A Şantiye 1'), ('10000000-0000-0000-0000-000000000002', public.sirket_id_getir(), 'A Şantiye 2');
insert into santiye_finans (santiye_id, sirket_id, sozlesme_bedeli) select id, sirket_id, 1000000 from santiyeler;
insert into kasa_hareketleri (sirket_id, tarih, tur, tutar) values (public.sirket_id_getir(), current_date, 'gider', 500);
insert into birim_fiyatlar (sirket_id, kod, ad, kategori, birim, fiyat) values (public.sirket_id_getir(), 'c30', 'C30', 'beton', 'm3', 3000);
insert into davetler (sirket_id, eposta, rol, santiye_id) values (public.sirket_id_getir(), 'sef-a@a.com', 'sef', '10000000-0000-0000-0000-000000000001');
insert into davetler (sirket_id, eposta, rol) values (public.sirket_id_getir(), 'sef2-a@a.com', 'sef');

-- Şefler davetle katılır
select pg_temp.kim('00000000-0000-0000-0000-0000000000a2','sef-a@a.com');
select public.hesabi_hazirla(null,'Şaban Şef');
select pg_temp.kim('00000000-0000-0000-0000-0000000000a3','sef2-a@a.com');
select public.hesabi_hazirla('Sahte Şirket','Selim Şef');

select pg_temp.kim('00000000-0000-0000-0000-0000000000a2','sef-a@a.com');
select pg_temp.kontrol('şef rolü sef, şirket A', (select rol = 'sef' and sirket_id = (select id from sirketler where ad='A Yapı') from profiller where id = auth.uid()));
select pg_temp.kontrol('şef yalnızca atandığı şantiyeyi görür', (select count(*) = 1 and min(ad) = 'A Şantiye 1' from santiyeler));
select pg_temp.kontrol('şef şantiye finansını göremez', (select count(*) = 0 from santiye_finans));
select pg_temp.kontrol('şef kasayı göremez', (select count(*) = 0 from kasa_hareketleri));
select pg_temp.kontrol('şef birim fiyatları göremez', (select count(*) = 0 from birim_fiyatlar));
select pg_temp.kontrol('şef davetleri göremez', (select count(*) = 0 from davetler));
insert into gunluk_raporlar (sirket_id, santiye_id, tarih, isci_sayisi) values (public.sirket_id_getir(), '10000000-0000-0000-0000-000000000001', current_date, 12);
select pg_temp.kontrol('şef kendi şantiyesine rapor girdi', (select count(*) = 1 from gunluk_raporlar));
do $$ begin
  begin insert into gunluk_raporlar (sirket_id, santiye_id, tarih) values (public.sirket_id_getir(), '10000000-0000-0000-0000-000000000002', current_date);
    perform pg_temp.kontrol('şef başka şantiyeye rapor GİREMEZ', false);
  exception when others then perform pg_temp.kontrol('şef başka şantiyeye rapor GİREMEZ', true); end;
  begin update profiller set rol = 'patron' where id = auth.uid();
    perform pg_temp.kontrol('şef kendini patron yapamaz', false);
  exception when others then perform pg_temp.kontrol('şef kendini patron yapamaz', true); end;
  begin insert into santiyeler (sirket_id, ad) values (public.sirket_id_getir(), 'Kaçak');
    perform pg_temp.kontrol('şef şantiye açamaz', false);
  exception when others then perform pg_temp.kontrol('şef şantiye açamaz', true); end;
  begin insert into sef_atamalari values (auth.uid(), '10000000-0000-0000-0000-000000000002', public.sirket_id_getir());
    perform pg_temp.kontrol('şef kendine şantiye atayamaz', false);
  exception when others then perform pg_temp.kontrol('şef kendine şantiye atayamaz', true); end;
end $$;

-- Sahte şirket adıyla gelen ama davetli olan 2. şef de A şirketine katıldı, şantiyesi yok
select pg_temp.kim('00000000-0000-0000-0000-0000000000a3','sef2-a@a.com');
select pg_temp.kontrol('davetli şef yeni şirket kurmadı', (select sirket_id = (select id from sirketler where ad='A Yapı') from profiller where id = auth.uid()));
select pg_temp.kontrol('atanmamış şef hiç şantiye görmez', (select count(*) = 0 from santiyeler));

-- B patronu A'yı göremez
select pg_temp.kim('00000000-0000-0000-0000-0000000000b1','patron-b@b.com');
select pg_temp.kontrol('B, A şantiyelerini göremez', (select count(*) = 0 from santiyeler));
select pg_temp.kontrol('B, A raporlarını göremez', (select count(*) = 0 from gunluk_raporlar));
select pg_temp.kontrol('B, A kasasını göremez', (select count(*) = 0 from kasa_hareketleri));
select pg_temp.kontrol('B yalnızca kendi şirketini görür', (select count(*) = 1 and min(ad) = 'B Yapı' from sirketler));
do $$ begin
  begin insert into santiyeler (sirket_id, ad) values ((select a_id from pg_temp.sabit), 'Sızma');
    perform pg_temp.kontrol('B, A şirketine kayıt ekleyemez', false);
  exception when others then perform pg_temp.kontrol('B, A şirketine kayıt ekleyemez', true); end;
end $$;

-- A patronu her şeyi görür
select pg_temp.kim('00000000-0000-0000-0000-0000000000a1','patron-a@a.com');
select pg_temp.kontrol('A patronu 2 şantiye görür', (select count(*) = 2 from santiyeler));
select pg_temp.kontrol('A patronu finans, kasa ve fiyatları görür', (select (select count(*) from santiye_finans) = 2 and (select count(*) from kasa_hareketleri) = 1 and (select count(*) from birim_fiyatlar) = 1));
select pg_temp.kontrol('A patronu şef raporunu görür', (select count(*) = 1 from gunluk_raporlar));
select pg_temp.kontrol('A patronu 3 kişilik ekibi görür', (select count(*) = 3 from profiller));

-- Giriş yapmamış (anon) hiçbir şey göremez
reset role; set role anon;
do $$ begin
  begin perform count(*) from santiyeler; perform pg_temp.kontrol('anon okuyamaz', false);
  exception when others then perform pg_temp.kontrol('anon okuyamaz', true); end;
end $$;
