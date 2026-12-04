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
