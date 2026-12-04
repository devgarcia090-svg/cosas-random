-- Pruebas de Calco: varios estudios en la misma base de datos.
-- Requisito: base recién migrada y con seed.sql (estudios «demo» y «otro»).
-- Cada caso escribe «OK  <nombre>» o «FALLO <nombre>: <obtenido> (esperado <esperado>)».
-- Un error que no se espera para el fichero (ON_ERROR_STOP) y correr.sh lo marca como FALLO.
--
--   psql "$DATABASE_URL" -f supabase/tests/02_multiestudio.sql

\pset tuples_only on
\set ON_ERROR_STOP on
\set demo '''00000000-0000-4000-8000-000000000d01'''
\set otro '''00000000-0000-4000-8000-000000000d02'''
\set ana  '''00000000-0000-4000-8000-000000000a01'''
\set leo  '''00000000-0000-4000-8000-000000000a02'''
\set rita '''00000000-0000-4000-8000-000000000a03'''
\set u_ana '''00000000-0000-4000-8000-0000000000e1'''

create or replace function public.prueba(nombre text, obtenido anyelement, esperado anyelement) returns text
language sql immutable as $$
  select case when obtenido is not distinct from esperado then 'OK  ' || nombre
              else 'FALLO ' || nombre || ': ' || coalesce(obtenido::text, 'null') || ' (esperado ' || coalesce(esperado::text, 'null') || ')' end
$$;
grant execute on function public.prueba(text, anyelement, anyelement) to anon, authenticated;

-- Usuarios de prueba (01_pruebas.sql puede haberlos creado ya).
insert into auth.users (id, email) values (:u_ana, 'ana@test') on conflict do nothing;
insert into miembros (user_id, estudio_id, rol, tatuador_id) values (:u_ana, :demo, 'tatuador', :ana) on conflict do nothing;

-- ============================================================ esquema ==
-- M1: subdominio con mayúsculas (y reservado): lo rechaza el check.
do $$ begin
  insert into estudios (subdominio, nombre) values ('Www', 'Prueba');
  raise notice '%', prueba('M1 subdominio «Www» rechazado', 'entra'::text, 'check'::text);
exception when others then
  raise notice '%', prueba('M1 subdominio «Www» rechazado', sqlstate, '23514');
end $$;

-- M2: un tatuador con slug de una ruta de la app: rechazado.
do $$ begin
  insert into tatuadores (estudio_id, slug, nombre) values ('00000000-0000-4000-8000-000000000d02', 'panel', 'Panel');
  raise notice '%', prueba('M2 slug «panel» rechazado', 'entra'::text, 'check'::text);
exception when others then
  raise notice '%', prueba('M2 slug «panel» rechazado', sqlstate, '23514');
end $$;

-- M3: el estudio de una reserva sale de su tatuador, aunque se pase otro.
with i as (
  insert into reservas (estudio_id, tatuador_id, fecha, inicio, fin, cliente)
  values (:demo, :rita, current_date + 2, '10:00', '11:00', 'M3') returning estudio_id)
select prueba('M3 reserva de Rita queda en «otro»', (select estudio_id from i), :otro::uuid);

-- ======================================================== membresía ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M4 mi_estudio() de Ana', mi_estudio(), :demo::uuid);
select prueba('M4 Ana no es responsable', es_responsable(), false);
reset role;

-- M5: estudio inactivo: su personal deja de ser nadie.
update estudios set activo = false where id = :demo;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M5 demo inactivo: mi_tatuador() de Ana', mi_tatuador(), null::uuid);
reset role;
update estudios set activo = true where id = :demo;

-- ================================================ reglas por estudio (0017) ==
\set u_leo   '''00000000-0000-4000-8000-0000000000e2'''
\set u_rita  '''00000000-0000-4000-8000-0000000000e3'''
\set u_resp  '''00000000-0000-4000-8000-0000000000e4'''
\set u_reco  '''00000000-0000-4000-8000-0000000000e5'''
\set u_super '''00000000-0000-4000-8000-0000000000e6'''
\set u_rec   '''00000000-0000-4000-8000-0000000000e7'''
\set u_nuevo '''00000000-0000-4000-8000-0000000000e8'''

-- Ejecuta una consulta como el rol actual. cuenta(): el número que devuelve;
-- intenta(): las filas que toca. Si falla, «error <sqlstate>».
create or replace function public.cuenta(p_sql text) returns text language plpgsql as $$
declare n bigint;
begin
  execute p_sql into n; return n::text;
exception when others then return 'error ' || sqlstate;
end $$;
create or replace function public.intenta(p_sql text) returns text language plpgsql as $$
declare n bigint;
begin
  execute p_sql; get diagnostics n = row_count; return n::text;
exception when others then return 'error ' || sqlstate;
end $$;
grant execute on function public.cuenta(text), public.intenta(text) to anon, authenticated;

-- Cuentas: Leo, Rita (tatuadora de «otro»), responsable y recepción de demo,
-- recepción de «otro» y una superadministradora.
insert into auth.users (id, email) values (:u_leo, 'leo@test'), (:u_rita, 'rita@test'), (:u_resp, 'resp@test'),
  (:u_reco, 'reco@test'), (:u_super, 'super@test'), (:u_rec, 'recepcion@test'), (:u_nuevo, 'nuevo@test')
on conflict do nothing;
insert into miembros (user_id, estudio_id, rol, tatuador_id) values
  (:u_leo, :demo, 'tatuador', :leo), (:u_rita, :otro, 'tatuador', :rita), (:u_resp, :demo, 'responsable', null),
  (:u_reco, :otro, 'recepcion', null), (:u_rec, :demo, 'recepcion', null)
on conflict do nothing;
insert into superadmins (user_id) values (:u_super) on conflict do nothing;

-- Al menos una fila de demo en cada tabla (como postgres, sin sesión).
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto) values
  (:ana, current_date + 300, '10:00', '11:00', 'M Ana', '600000101'),
  (:leo, current_date + 300, '10:00', '11:00', 'M Leo', '600000102');
select id as r_ana from reservas where cliente = 'M Ana' \gset
insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (:ana, 'M Sol', '600000103', 'idea idea', true);
insert into pagos (reserva_id, tatuador_id, importe_cents, forma) values (:'r_ana', :ana, 1000, 'efectivo');
insert into cierres (tatuador_id, desde, hasta, motivo) values (:ana, current_date + 310, current_date + 311, 'M');
insert into consentimientos (tatuador_id, reserva_id) values (:ana, :'r_ana');
insert into galeria (tatuador_id, reserva_id, origen, ruta) values (:ana, :'r_ana', 'x', '00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a01/m.jpg');
insert into senales (reserva_id, tatuador_id, importe_cents) values (:'r_ana', :ana, 2000);
insert into tarjetas_regalo (estudio_id, importe_cents) values (:demo, 3000), (:otro, 5000);
insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id) values ('https://push.test/m', 'k', 'a', :u_ana, :ana);
insert into storage.objects (name, bucket_id) values
  ('00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a01/m.jpg', 'galeria'),
  ('00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a01/r.jpg', 'referencias');

-- Las 11 tablas de un estudio y las 3 de estudios, con lo que se intenta en M11.
create temp table casos (tabla text, filtro text, inserta text, cambia text);
grant select on casos to authenticated, anon;
insert into casos values
  ('reservas', 'estudio_id', format($$insert into reservas (tatuador_id, fecha, inicio, fin, cliente) values (%L, current_date + 301, '10:00', '11:00', 'M11')$$, :ana), 'update reservas set nota = ''M11'''),
  ('solicitudes', 'estudio_id', format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (%L, 'M11', '600000111', 'idea idea', true)$$, :ana), 'update solicitudes set estado = estado'),
  ('pagos', 'estudio_id', format($$insert into pagos (reserva_id, tatuador_id, importe_cents, forma) values (%L, %L, 100, 'efectivo')$$, :'r_ana', :ana), 'update pagos set forma = forma'),
  ('horarios', 'estudio_id', format($$insert into horarios (tatuador_id, dia, abierto) values (%L, 1, true)$$, :ana), 'update horarios set abierto = abierto'),
  ('cierres', 'estudio_id', format($$insert into cierres (tatuador_id, desde, hasta) values (%L, current_date + 320, current_date + 320)$$, :ana), 'update cierres set motivo = motivo'),
  ('clientes', 'estudio_id', format($$insert into clientes (tatuador_id, nombre, contacto, clave) values (%L, 'M11', '600000112', 'm11')$$, :ana), 'update clientes set notas = ''M11'''),
  ('consentimientos', 'estudio_id', format($$insert into consentimientos (tatuador_id, reserva_id) values (%L, %L)$$, :ana, :'r_ana'), 'update consentimientos set firma = firma'),
  ('galeria', 'estudio_id', format($$insert into galeria (tatuador_id, reserva_id, origen, ruta) values (%L, %L, 'x', 'M11')$$, :ana, :'r_ana'), 'update galeria set titulo = ''M11'''),
  ('senales', 'estudio_id', format($$insert into senales (reserva_id, tatuador_id, importe_cents) values (%L, %L, 100)$$, :'r_ana', :ana), 'update senales set importe_cents = importe_cents'),
  ('tarjetas_regalo', 'estudio_id', format($$insert into tarjetas_regalo (estudio_id, importe_cents) values (%L, 100)$$, :demo), 'update tarjetas_regalo set para = ''M11'''),
  ('suscripciones_push', 'estudio_id', format($$insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id) values ('https://push.test/m11', 'k', 'a', %L, %L)$$, :u_rita, :ana), 'update suscripciones_push set mostrador = mostrador'),
  ('tatuadores', 'estudio_id', format($$insert into tatuadores (estudio_id, slug, nombre) values (%L, 'm11', 'M11')$$, :demo), 'update tatuadores set nombre = nombre'),
  ('estudios', 'id', format($$insert into estudios (id, subdominio, nombre) values (gen_random_uuid(), 'm11', 'M11')$$), 'update estudios set nombre = nombre'),
  ('miembros', 'estudio_id', format($$insert into miembros (user_id, estudio_id, rol) values (%L, %L, 'responsable')$$, :u_nuevo, :demo), 'update miembros set rol = rol');

-- Lo que ve una cuenta de las filas de demo: «nada» si 0 filas o sin permiso.
create or replace function pg_temp.ve(p_tabla text, p_filtro text) returns text language sql as $$
  select case when x in ('0', 'error 42501') then 'nada' else x end
  from public.cuenta(format('select count(*) from public.%I where %I = %L', p_tabla, p_filtro, '00000000-0000-4000-8000-000000000d01')) x
$$;
-- Una escritura rechazada: error de permiso/política/trigger o 0 filas.
create or replace function pg_temp.rechazada(r text) returns text language sql as $$
  select case when r in ('0', 'error 42501', 'error P0001') then 'rechazada' else r end
$$;

set role authenticated;
-- Control: la responsable de demo ve filas de demo en cada tabla (si no, M10 no prueba nada).
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M10 control: la responsable ve ' || tabla, pg_temp.ve(tabla, filtro) <> 'nada', true)
from casos where tabla <> 'suscripciones_push';

-- M10: Rita no ve nada de demo.
select set_config('request.jwt.claim.sub', :u_rita, false) \g /dev/null
select prueba('M10 ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;

-- M11: Rita no puede crear ni cambiar filas de demo.
select prueba('M11 ' || tabla || ' insert', pg_temp.rechazada(intenta(inserta)), 'rechazada') from casos;
select prueba('M11 ' || tabla || ' update', pg_temp.rechazada(intenta(cambia || format(' where %I = %L', filtro, '00000000-0000-4000-8000-000000000d01'))), 'rechazada') from casos;

-- M12: la responsable ve las reservas de Ana y de Leo, y ninguna de «otro».
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M12 la responsable ve reservas de 2 tatuadores', (select count(distinct tatuador_id) from reservas), 2::bigint);
select prueba('M12 la responsable no ve reservas de «otro»', (select count(*) from reservas where estudio_id = :otro), 0::bigint);
select prueba('M12 la responsable escribe en su estudio', intenta(format($$update reservas set nota = 'M12' where id = %L$$, :'r_ana')), '1');

-- M13: la responsable no da de alta tatuadores (ni miembros).
select prueba('M13 la responsable no puede insert into tatuadores',
  pg_temp.rechazada(intenta(format($$insert into tatuadores (estudio_id, slug, nombre) values (%L, 'm13', 'M13')$$, :demo))), 'rechazada');
select prueba('M13 la responsable no puede insert into miembros',
  pg_temp.rechazada(intenta(format($$insert into miembros (user_id, estudio_id, rol) values (%L, %L, 'recepcion')$$, :u_nuevo, :demo))), 'rechazada');

-- M14: la responsable cambia los datos de su estudio, pero no si está activo.
select prueba('M14 la responsable cambia estudios.nombre', intenta(format($$update estudios set nombre = 'Demo M14' where id = %L$$, :demo)), '1');
select prueba('M14 la responsable no cambia estudios.activo', intenta(format($$update estudios set activo = false where id = %L$$, :demo)), 'error 42501');
select prueba('M14 la responsable no cambia el nombre de «otro»', intenta(format($$update estudios set nombre = 'M14' where id = %L$$, :otro)), '0');
reset role;
select prueba('M14 demo sigue activo', (select activo from estudios where id = :demo), true);
update estudios set nombre = 'Estudio Demo' where id = :demo;

-- ======================================================== Storage ==
-- M15: subida anónima a referencias: solo a un tatuador de ese estudio y si está activo.
set role anon;
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
select prueba('M15 anon sube a referencias de Ana',
  intenta($$insert into storage.objects (name, bucket_id) values ('00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a01/m15.jpg', 'referencias')$$), '1');
select prueba('M15 anon sube con prefijo …0d01/…0a03/ (Rita no es de demo)',
  intenta($$insert into storage.objects (name, bucket_id) values ('00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a03/m15.jpg', 'referencias')$$), 'error 42501');
select prueba('M15 anon sube con la ruta de antes (sin estudio)',
  intenta($$insert into storage.objects (name, bucket_id) values ('00000000-0000-4000-8000-000000000a01/m15.jpg', 'referencias')$$), 'error 42501');
reset role;
update estudios set activo = false where id = :demo;
set role anon;
select prueba('M15 anon no sube a un estudio inactivo',
  intenta($$insert into storage.objects (name, bucket_id) values ('00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a01/m15b.jpg', 'referencias')$$), 'error 42501');
reset role;
update estudios set activo = true where id = :demo;

-- M16: Rita no lee galería ni referencias de demo; Ana sí ve lo suyo.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_rita, false) \g /dev/null
select prueba('M16 Rita lee galeria con el prefijo de demo', (select count(*) from storage.objects where bucket_id = 'galeria' and name like '00000000-0000-4000-8000-000000000d01/%'), 0::bigint);
select prueba('M16 Rita lee referencias con el prefijo de demo', (select count(*) from storage.objects where bucket_id = 'referencias' and name like '00000000-0000-4000-8000-000000000d01/%'), 0::bigint);
select prueba('M16 Rita no sube a la galería de demo',
  intenta($$insert into storage.objects (name, bucket_id) values ('00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a03/m.jpg', 'galeria')$$), 'error 42501');
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M16 Ana ve su galería', (select count(*) from storage.objects where bucket_id = 'galeria'), 1::bigint);
select set_config('request.jwt.claim.sub', :u_rec, false) \g /dev/null
select prueba('M16 recepción de demo ve las referencias de demo', (select count(*) from storage.objects where bucket_id = 'referencias' and name like '00000000-0000-4000-8000-000000000d01/%') > 0, true);

-- ======================================================== superadmin ==
-- M17: gestiona estudios, tatuadores y miembros, pero no lee datos de clientes.
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M17 superadmin ve los estudios', cuenta('select count(*) from estudios'), '2');
select prueba('M17 superadmin no ve reservas', pg_temp.ve('reservas', 'estudio_id'), 'nada');
select prueba('M17 superadmin no ve clientes', pg_temp.ve('clientes', 'estudio_id'), 'nada');
select prueba('M17 superadmin da de alta un tatuador',
  intenta(format($$insert into tatuadores (estudio_id, slug, nombre) values (%L, 'm17', 'M17')$$, :otro)), '1');
select prueba('M17 superadmin no da de alta un miembro (0024: por la Edge Function)',
  pg_temp.rechazada(intenta(format($$insert into miembros (user_id, estudio_id, rol) values (%L, %L, 'recepcion')$$, :u_nuevo, :otro))), 'rechazada');
select prueba('M17 superadmin no se cambia de estudio a nadie',
  pg_temp.rechazada(intenta(format($$update miembros set estudio_id = %L where user_id = %L$$, :otro, :u_ana))), 'rechazada');
reset role;
delete from miembros where user_id = :u_nuevo;
delete from tatuadores where slug = 'm17';

-- ===================================================== estudio inactivo ==
-- M18: con demo inactivo, su recepción no ve ni escribe nada.
update estudios set activo = false where id = :demo;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_rec, false) \g /dev/null
select prueba('M18 demo inactivo: recepción ve reservas', pg_temp.ve('reservas', 'estudio_id'), 'nada');
select prueba('M18 demo inactivo: recepción crea una reserva',
  pg_temp.rechazada(intenta(format($$insert into reservas (tatuador_id, fecha, inicio, fin, cliente) values (%L, current_date + 302, '10:00', '11:00', 'M18')$$, :ana))), 'rechazada');
reset role;
update estudios set activo = true where id = :demo;

-- ================================================ pendientes de la tarea 2 ==
-- M19a: un pago de demo no puede gastar una tarjeta regalo de «otro».
select id as tarjeta_otro from tarjetas_regalo where estudio_id = :otro and importe_cents = 5000 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M19a pago con la tarjeta de otro estudio',
  intenta(format($$insert into pagos (reserva_id, tatuador_id, importe_cents, forma, tarjeta_id) values (%L, %L, 100, 'regalo', %L)$$,
    :'r_ana', :ana, :'tarjeta_otro')), 'error P0002');
reset role;
select prueba('M19a la tarjeta de «otro» conserva su saldo', (select saldo_cents from tarjetas_regalo where id = :'tarjeta_otro'), 5000);

-- M19b: una suscripción que pasa a una cuenta de otro estudio (sin tatuador) cambia de estudio.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select push_guardar('https://push.test/m19', 'k', 'a') \g /dev/null
select set_config('request.jwt.claim.sub', :u_reco, false) \g /dev/null
select push_guardar('https://push.test/m19', 'k', 'a') \g /dev/null
reset role;
select prueba('M19b la suscripción pasa a «otro»', (select estudio_id from suscripciones_push where endpoint = 'https://push.test/m19'), :otro::uuid);

-- M19c: una cuenta no elige ni cambia el estudio de una fila.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
with i as (insert into pagos (reserva_id, tatuador_id, importe_cents, forma, estudio_id)
           values (:'r_ana', :ana, 100, 'efectivo', :otro) returning estudio_id)
select prueba('M19c pago con estudio_id de «otro» queda en demo', (select estudio_id from i), :demo::uuid);
select prueba('M19c tarjeta con estudio_id de «otro»',
  intenta(format($$insert into tarjetas_regalo (estudio_id, importe_cents) values (%L, 100)$$, :otro)), 'error 42501');
select prueba('M19c cambiar el estudio_id de una reserva',
  pg_temp.rechazada(intenta(format($$update reservas set estudio_id = %L where id = %L$$, :otro, :'r_ana'))), 'rechazada');
reset role;

-- M19d: senal_confirmar solo confirma señales del estudio de quien llama.
select id as senal from senales where reserva_id = :'r_ana' and pago_id is null limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :u_reco, false) \g /dev/null
select prueba('M19d recepción de «otro» confirma una señal de demo',
  pg_temp.rechazada(intenta(format('select senal_confirmar(%L)', :'senal'))), 'rechazada');
reset role;
select prueba('M19d la señal sigue sin confirmar', (select pago_id from senales where id = :'senal'), null::uuid);
set role authenticated;
select set_config('request.jwt.claim.sub', :u_rec, false) \g /dev/null
select prueba('M19d recepción de demo la confirma', intenta(format('select senal_confirmar(%L)', :'senal')), '1');
reset role;

-- ================================================ público por estudio (0018) ==
\set u_respo '''00000000-0000-4000-8000-0000000000e9'''
-- valor(): el primer valor que devuelve una consulta, como texto; si falla, «error <sqlstate>».
create or replace function public.valor(p_sql text) returns text language plpgsql as $$
declare v text;
begin
  execute p_sql into v; return v;
exception when others then return 'error ' || sqlstate;
end $$;
grant execute on function public.valor(text) to anon, authenticated;

-- Una señal de demo sin avisar ni confirmar (la de M19d ya está confirmada).
insert into reservas (tatuador_id, fecha, inicio, fin, cliente) values (:ana, current_date + 333, '10:00', '11:00', 'M24');
insert into senales (reserva_id, tatuador_id, importe_cents) select id, :ana, 1500 from reservas where cliente = 'M24';
select s.token as tk_senal from senales s join reservas r on r.id = s.reserva_id where r.cliente = 'M24' \gset
select token as tk_cons from consentimientos where reserva_id = :'r_ana' and firmado_at is null limit 1 \gset
select id as sol from solicitudes where nombre = 'M Sol' \gset
-- Un lunes sin cierres (Ana cierra los domingos desde 01).
select current_date + 35 + (8 - extract(isodow from current_date + 35)::int) % 7 as lunes \gset

set role anon;
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
-- M20–M21: datos públicos del estudio por subdominio.
select prueba('M20 estudio_publico(''DEMO '') es demo', valor($$select estudio_publico('DEMO ') ->> 'nombre'$$), 'Estudio Demo');
select prueba('M20 trae sus 2 tatuadores', valor($$select jsonb_array_length(estudio_publico('demo') -> 'tatuadores')$$), '2');
select prueba('M20 no trae las notas internas', valor($$select estudio_publico('demo') ? 'notas'$$), 'false');
select prueba('M21 estudio_publico(''nada'') es null', valor($$select estudio_publico('nada')$$), null);
-- M23: la ocupación es la del estudio que se pide.
select prueba('M23 control: ocupacion de demo trae la reserva de Ana',
  valor(format($$select count(*) > 0 from ocupacion(%L, current_date + 280, current_date + 320) where tatuador_id = %L$$, :demo, :ana)), 'true');
select prueba('M23 ocupacion de «otro» no trae reservas de Ana',
  valor(format($$select count(*) from ocupacion(%L, current_date + 280, current_date + 320) where tatuador_id = %L$$, :otro, :ana)), '0');
-- M34 (0020): anon no lee las tablas; pide lo de un estudio con funciones.
select prueba('M34 anon no lee tatuadores', cuenta('select count(*) from tatuadores'), 'error 42501');
select prueba('M34 anon no lee galeria', cuenta('select count(*) from (select id from galeria) g'), 'error 42501');
select prueba('M34 anon no lee horarios', cuenta('select count(*) from horarios'), 'error 42501');
select prueba('M34 anon no lee cierres', cuenta('select count(*) from (select id from cierres) c'), 'error 42501');
select prueba('M34 anon no lee estudio_id de tatuadores', cuenta('select count(estudio_id) from tatuadores'), 'error 42501');
-- Lectura anónima por estudio (T8 de 01 lo hace igual).
select prueba('M30 control: anon ve horarios de Ana', cuenta(format('select count(*) from horarios_publicos(%L) where tatuador_id = %L', :demo, :ana)), '7');
select prueba('M30 control: anon ve cierres de Ana', cuenta(format('select count(*) from cierres_publicos(%L) where tatuador_id = %L', :demo, :ana)) <> '0', true);
select prueba('M30 control: anon ve la galería de Ana', cuenta(format('select count(*) from galeria_publica(%L) where tatuador_id = %L', :demo, :ana)) <> '0', true);
select prueba('M34 horarios_publicos(demo) no trae los de Rita', cuenta(format('select count(*) from horarios_publicos(%L) where tatuador_id = %L', :demo, :rita)), '0');
select prueba('M34 horarios_publicos(otro) solo trae a Rita', cuenta(format('select count(*) from horarios_publicos(%L) where tatuador_id <> %L', :otro, :rita)), '0');
select prueba('M34 cierres_publicos(otro) no trae los de demo', cuenta(format('select count(*) from cierres_publicos(%L) where tatuador_id in (%L, %L)', :otro, :ana, :leo)), '0');
select prueba('M34 galeria_publica(otro) no trae fotos de demo', cuenta(format('select count(*) from galeria_publica(%L) where tatuador_id in (%L, %L)', :otro, :ana, :leo)), '0');
select prueba('M34 cierres_publicos no trae el motivo', valor($$select count(*) from pg_proc p, unnest(p.proargnames) a where p.proname = 'cierres_publicos' and a = 'motivo'$$), '0');
select prueba('M30 control: dia_abierto de Ana un lunes', valor(format('select dia_abierto(%L, %L)', :ana, :'lunes')), 'true');
-- M28: el límite de solicitudes por contacto es de cada estudio.
select prueba('M28 control: solicitud a Rita',
  intenta(format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (%L, 'M28', '699000028', 'idea idea', true)$$, :rita)), '1');
select prueba('M28 el mismo contacto pide cita en demo',
  intenta(format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (%L, 'M28', '699000028', 'idea idea', true)$$, :ana)), '1');
select prueba('M28 control: y otra vez en demo, no',
  intenta(format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (%L, 'M28', '699000028', 'idea idea', true)$$, :leo)), 'error 54000');
reset role;
-- Solo los tatuadores dados de alta.
update tatuadores set baja = current_date - 1 where id = :leo;
set role anon;
select prueba('M20 un tatuador de baja no sale', valor($$select jsonb_array_length(estudio_publico('demo') -> 'tatuadores')$$), '1');
reset role;
update tatuadores set baja = null where id = :leo;

-- Con demo inactivo: nada público de demo.
update estudios set activo = false where id = :demo;
set role anon;
select prueba('M22 demo inactivo: estudio_publico(''demo'') es null', valor($$select estudio_publico('demo')$$), null);
select prueba('M22 demo inactivo: ocupacion de demo vacía',
  valor(format($$select count(*) from ocupacion(%L, current_date + 280, current_date + 320)$$, :demo)), '0');
select prueba('M24 demo inactivo: senal_ver', valor(format($$select senal_ver(%L) ->> 'error'$$, :'tk_senal')), 'no_disponible');
select prueba('M24 demo inactivo: senal_avisar', valor(format($$select senal_avisar(%L) ->> 'error'$$, :'tk_senal')), 'no_disponible');
select prueba('M24 demo inactivo: consentimiento_ver', valor(format($$select consentimiento_ver(%L) ->> 'error'$$, :'tk_cons')), 'no_disponible');
select prueba('M25 demo inactivo: anon pide cita a Ana',
  intenta(format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (%L, 'M25', '699000025', 'idea idea', true)$$, :ana)), 'error 42501');
select prueba('M26 demo inactivo: consentimiento_firmar',
  valor(format($$select consentimiento_firmar(%L, '{"nombre": "M26", "dni": "1"}', 'data:image/png;base64,AAAA') ->> 'error'$$, :'tk_cons')), 'no_disponible');
select prueba('M30 demo inactivo: horarios_publicos de demo', cuenta(format('select count(*) from horarios_publicos(%L)', :demo)), '0');
select prueba('M30 demo inactivo: cierres_publicos de demo', cuenta(format('select count(*) from cierres_publicos(%L)', :demo)), '0');
select prueba('M30 demo inactivo: galeria_publica de demo', cuenta(format('select count(*) from galeria_publica(%L)', :demo)), '0');
select prueba('M34 demo inactivo: control, «otro» sigue con horarios', cuenta(format('select count(*) from horarios_publicos(%L)', :otro)) <> '0', true);
select prueba('M30 demo inactivo: dia_abierto de Ana', valor(format('select dia_abierto(%L, %L)', :ana, :'lunes')), 'false');
reset role;
select prueba('M26 el consentimiento sigue sin firmar', (select firmado_at from consentimientos where token = :'tk_cons'), null::timestamptz);
select prueba('M24 la señal no queda avisada', (select avisada_at from senales where token = :'tk_senal'), null::timestamptz);
update estudios set activo = true where id = :demo;

-- M33 (0019): los enlaces dicen de qué estudio son, para no abrirlos con la web de otro.
set role anon;
select prueba('M33 senal_ver lleva el subdominio', valor(format($$select senal_ver(%L) ->> 'subdominio'$$, :'tk_senal')), 'demo');
select prueba('M33 consentimiento_ver lleva el subdominio', valor(format($$select consentimiento_ver(%L) ->> 'subdominio'$$, :'tk_cons')), 'demo');
select prueba('M33 control: y lo de siempre', valor(format($$select consentimiento_ver(%L) ->> 'tatuador'$$, :'tk_cons')), 'Ana');
reset role;

-- ============================================================ avisos ==
-- net.http_post apunta lo que se enviaría.
create table net.enviados (url text, body jsonb);
create or replace function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$
  insert into net.enviados values (url, body); select 1::bigint
$$;
insert into push_config (url, secreto) values ('https://avisos.test', 's') on conflict (id) do nothing;
insert into avisos_config (bot_token, bot_usuario) values ('t', 'bot') on conflict (id) do nothing;
insert into suscripciones_push (endpoint, p256dh, auth, user_id, mostrador, estudio_id) values
  ('https://push.test/mostrador-demo', 'k', 'a', :u_rec, true, :demo),
  ('https://push.test/mostrador-otro', 'k', 'a', :u_reco, true, :otro);

-- M27: los avisos de un tatuador llegan al mostrador de su estudio, no al de otros.
select enviar_push(:ana, 'M27', 'texto');
select prueba('M27 control: el mostrador de demo recibe el aviso de Ana',
  (select body -> 'subs' @> '[{"endpoint": "https://push.test/mostrador-demo"}]' from net.enviados where body ->> 'titulo' = 'M27'), true);
select prueba('M27 el mostrador de «otro» no recibe avisos de Ana',
  (select body -> 'subs' @> '[{"endpoint": "https://push.test/mostrador-otro"}]' from net.enviados where body ->> 'titulo' = 'M27'), false);

-- M31: el Telegram lleva el nombre del estudio del tatuador.
select avisar(:ana, 'M31', 'x', 'M31 hola');
select prueba('M31 el Telegram de Ana lleva «Estudio Demo»',
  (select bool_or(body ->> 'text' like '%Estudio Demo%') from net.enviados where body ->> 'text' like 'M31 hola%'), true);

-- M32: el resumen diario es solo de los estudios activos.
delete from net.enviados;
select resumen_diario(true) \g /dev/null
select prueba('M32 control: resumen a Ana con demo activo', (select count(*) from net.enviados where body ->> 'text' like 'Buenos días, Ana%'), 1::bigint);
delete from net.enviados;
update estudios set activo = false where id = :demo;
select resumen_diario(true) \g /dev/null
select prueba('M32 demo inactivo: sin resumen a Ana', (select count(*) from net.enviados where body ->> 'text' like 'Buenos días, Ana%'), 0::bigint);
update estudios set activo = true where id = :demo;

-- ================================================ responsable (0018) ==
-- M29: la responsable puede lo mismo que recepción en las funciones.
insert into reservas (tatuador_id, fecha, inicio, fin, cliente) values (:leo, current_date + 331, '10:00', '11:00', 'M29');
insert into senales (reserva_id, tatuador_id, importe_cents) select id, :leo, 1500 from reservas where cliente = 'M29';
select s.id as senal_leo from senales s join reservas r on r.id = s.reserva_id where r.cliente = 'M29' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M29 la responsable acepta una solicitud',
  valor(format($$select aceptar_solicitud(%L, current_date + 332, '10:00', '11:00') is not null$$, :'sol')), 'true');
select prueba('M29 la responsable confirma una señal', intenta(format('select senal_confirmar(%L)', :'senal_leo')), '1');
select prueba('M29 la responsable activa los avisos', intenta($$select push_guardar('https://push.test/m29', 'k', 'a')$$), '1');
reset role;
select prueba('M29 sus avisos son de mostrador en demo',
  (select mostrador and estudio_id = :demo from suscripciones_push where endpoint = 'https://push.test/m29'), true);

-- ============================================ M10 con recepción y responsable de «otro» ==
insert into auth.users (id, email) values (:u_respo, 'respo@test') on conflict do nothing;
insert into miembros (user_id, estudio_id, rol) values (:u_respo, :otro, 'responsable') on conflict do nothing;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_reco, false) \g /dev/null
select prueba('M10 recepción de «otro»: ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;
select set_config('request.jwt.claim.sub', :u_respo, false) \g /dev/null
select prueba('M10 responsable de «otro»: ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;
reset role;
