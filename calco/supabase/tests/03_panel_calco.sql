-- Pruebas de Calco: panel de Calco, cuota y soporte (plan 2).
-- Requisito: base recién migrada, con seed.sql, y después de 02_multiestudio.sql
-- (usa prueba(), cuenta(), intenta() y valor(), y las cuentas que crea).
-- Cada caso escribe «OK  <nombre>» o «FALLO <nombre>: <obtenido> (esperado <esperado>)».
--
--   psql "$DATABASE_URL" -f supabase/tests/03_panel_calco.sql

\pset tuples_only on
\set ON_ERROR_STOP on
\set demo '''00000000-0000-4000-8000-000000000d01'''
\set otro '''00000000-0000-4000-8000-000000000d02'''
\set ana  '''00000000-0000-4000-8000-000000000a01'''
\set leo  '''00000000-0000-4000-8000-000000000a02'''
\set rita '''00000000-0000-4000-8000-000000000a03'''
\set u_ana '''00000000-0000-4000-8000-0000000000e1'''
\set u_leo '''00000000-0000-4000-8000-0000000000e2'''

-- ======================================== tatuador de baja (0021) ==
-- Leo con una foto publicada, un cierre próximo y su horario (del trigger de 0005).
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
insert into galeria (tatuador_id, origen, ruta)
values (:leo, 'x', '00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a02/m40.jpg');
insert into cierres (tatuador_id, desde, hasta, motivo) values (:leo, current_date + 20, current_date + 21, 'M42');
-- Un lunes sin cierres (Ana cierra los domingos desde 01).
select current_date + 35 + (8 - extract(isodow from current_date + 35)::int) % 7 as lunes \gset

-- Control: de alta, Leo sale en todo.
set role anon;
select prueba('M40 control: galeria_publica trae a Leo',
  cuenta(format('select count(*) from galeria_publica(%L) where tatuador_id = %L', :demo, :leo)), '1');
select prueba('M41 control: horarios_publicos trae a Leo',
  cuenta(format('select count(*) from horarios_publicos(%L) where tatuador_id = %L', :demo, :leo)), '7');
select prueba('M42 control: cierres_publicos trae el cierre de Leo',
  cuenta(format('select count(*) from cierres_publicos(%L) where tatuador_id = %L', :demo, :leo)), '1');
select prueba('M44 control: tatuador_de_alta(leo)', valor(format('select tatuador_de_alta(%L)', :leo)), 'true');
select prueba('M45 control: carpeta de Leo válida',
  valor(format('select carpeta_valida(%L)', :demo || '/' || :leo || '/x.jpg')), 'true');
reset role;

update tatuadores set baja = current_date where id = :leo;
set role anon;
select prueba('M40 de baja: galeria_publica sin Leo',
  cuenta(format('select count(*) from galeria_publica(%L) where tatuador_id = %L', :demo, :leo)), '0');
select prueba('M41 de baja: horarios_publicos sin Leo',
  cuenta(format('select count(*) from horarios_publicos(%L) where tatuador_id = %L', :demo, :leo)), '0');
select prueba('M42 de baja: cierres_publicos sin Leo',
  cuenta(format('select count(*) from cierres_publicos(%L) where tatuador_id = %L', :demo, :leo)), '0');
select prueba('M43 de baja: dia_abierto de Leo un lunes', valor(format('select dia_abierto(%L, %L)', :leo, :'lunes')), 'false');
select prueba('M43 control: dia_abierto de Ana un lunes', valor(format('select dia_abierto(%L, %L)', :ana, :'lunes')), 'true');
select prueba('M44 de baja: anon pide cita a Leo sin fecha',
  intenta(format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (%L, 'M44', '699000044', 'idea idea', true)$$, :leo)), 'error 42501');
select prueba('M44 control: a Ana sí',
  intenta(format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (%L, 'M44', '699000144', 'idea idea', true)$$, :ana)), '1');
select prueba('M45 de baja: carpeta de Leo no válida',
  valor(format('select carpeta_valida(%L)', :demo || '/' || :leo || '/x.jpg')), 'false');
reset role;

-- M44: con el estudio inactivo, nadie de él está de alta.
update estudios set activo = false where id = :demo;
set role anon;
select prueba('M44 demo inactivo: tatuador_de_alta(ana)', valor(format('select tatuador_de_alta(%L)', :ana)), 'false');
reset role;
update estudios set activo = true where id = :demo;

-- M47: con baja hoy, su cuenta deja de ser tatuador.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_leo, false) \g /dev/null
select prueba('M47 de baja: mi_tatuador() de Leo', mi_tatuador(), null::uuid);
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M47 control: mi_tatuador() de Ana', mi_tatuador(), :ana::uuid);
reset role;

-- M46: baja dentro de 10 días: sigue en la web, pero no admite fechas desde la baja.
update tatuadores set baja = current_date + 10 where id = :leo;
select abierto::text as leo_abre_hoy3 from horarios where tatuador_id = :leo and dia = extract(isodow from current_date + 3) \gset
set role anon;
select prueba('M46 baja futura: dia_abierto(leo, hoy + 3) sigue el horario',
  valor(format('select dia_abierto(%L, current_date + 3)', :leo)), :'leo_abre_hoy3');
select prueba('M46 baja futura: dia_abierto(leo, hoy + 10)', valor(format('select dia_abierto(%L, current_date + 10)', :leo)), 'false');
select prueba('M46 baja futura: solicitud a Leo para hoy + 12',
  intenta(format($$insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad, fecha_preferida) values (%L, 'M46', '699000046', 'idea idea', true, current_date + 12)$$, :leo)), 'error 42501');
select prueba('M46 baja futura: Leo sigue en galeria_publica',
  cuenta(format('select count(*) from galeria_publica(%L) where tatuador_id = %L', :demo, :leo)), '1');
reset role;
select prueba('M46 baja futura: Leo sigue en estudio_publico',
  valor($$select jsonb_array_length(estudio_publico('demo') -> 'tatuadores')$$), '2');

-- M48: al quitar un miembro, sus avisos push se van con él (y los de las demás cuentas no).
insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id)
values ('https://push.test/m48', 'k', 'a', :u_ana, :ana) on conflict do nothing;
select count(*) as push_otros from suscripciones_push where user_id <> :u_ana \gset
delete from miembros where user_id = :u_ana;
select prueba('M48 sin miembro: 0 suscripciones de Ana', (select count(*) from suscripciones_push where user_id = :u_ana), 0::bigint);
select prueba('M48 control: siguen las suscripciones de las demás cuentas',
  (select count(*) from suscripciones_push where user_id <> :u_ana), :'push_otros'::bigint);
insert into miembros (user_id, estudio_id, rol, tatuador_id) values (:u_ana, :demo, 'tatuador', :ana);

-- Limpieza: lo que deja este bloque no cuenta en las pruebas siguientes.
-- (La suscripción de Ana de 02, https://push.test/m, vuelve; la de m48 no.)
update tatuadores set baja = null where id = :leo;
delete from galeria where ruta = '00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a02/m40.jpg';
delete from cierres where tatuador_id = :leo and motivo = 'M42';
delete from solicitudes where nombre = 'M44' and contacto = '699000144';
insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id)
values ('https://push.test/m', 'k', 'a', :u_ana, :ana) on conflict do nothing;

-- ============================================= cuota y superadmin (0022) ==
\set u_resp  '''00000000-0000-4000-8000-0000000000e4'''
\set u_super '''00000000-0000-4000-8000-0000000000e6'''
\set u_reco  '''00000000-0000-4000-8000-0000000000e5'''
-- Estudio «cuota»: t1 de siempre, t2 entra el último día de marzo, t3 se va el 1 de marzo
-- (no cuenta en marzo), t4 el 2 (sí cuenta) y t5 entra en abril.
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
insert into estudios (subdominio, nombre) values ('cuota', 'Cuota') returning id as cuota \gset
insert into tatuadores (estudio_id, slug, nombre, alta, baja) values
  (:'cuota', 't1', 'T1', '2026-01-10', null), (:'cuota', 't2', 'T2', '2026-03-31', null),
  (:'cuota', 't3', 'T3', '2026-02-01', '2026-03-01'), (:'cuota', 't4', 'T4', '2026-02-01', '2026-03-02'),
  (:'cuota', 't5', 'T5', '2026-04-01', null);
select id as t1 from tatuadores where estudio_id = :'cuota' and slug = 't1' \gset

select prueba('M50 facturables de «cuota» en marzo', tatuadores_facturables(:'cuota', '2026-03-15'), 3);
select prueba('M51 cuota de marzo', cuota_mes(:'cuota', '2026-03-01'), 3900);
select prueba('M51 cuota de enero', cuota_mes(:'cuota', '2026-01-31'), 1900);
select prueba('M51 cuota de diciembre de 2025', cuota_mes(:'cuota', '2025-12-01'), 0);
-- (0023) Solo las usa admin_estudios: nadie con sesión las llama.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_reco, false) \g /dev/null
select prueba('M51 cuota_mes(demo) como recepción de «otro»',
  valor(format('select cuota_mes(%L, current_date)', :demo)), 'error 42501');
select prueba('M51 tatuadores_facturables(demo) como recepción de «otro»',
  valor(format('select tatuadores_facturables(%L, current_date)', :demo)), 'error 42501');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M52 admin_estudios: fila de «cuota»',
  valor($$select facturables || ' ' || cuota_cents from admin_estudios('2026-03-01') where subdominio = 'cuota'$$), '3 3900');
select prueba('M52 admin_estudios: tatuadores de «cuota»',
  valor($$select jsonb_array_length(tatuadores) from admin_estudios('2026-03-01') where subdominio = 'cuota'$$), '5');
reset role;
select count(*)::text as n_estudios from estudios \gset
set role authenticated;
select prueba('M52 admin_estudios: una fila por estudio', cuenta($$select count(*) from admin_estudios('2026-03-01')$$), :'n_estudios');

select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M53 admin_estudios como Ana', cuenta('select count(*) from admin_estudios(current_date)'), 'error 42501');
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M53 admin_estudios como responsable', cuenta('select count(*) from admin_estudios(current_date)'), 'error 42501');

select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M54 guardar «cuota»',
  valor(format($$select admin_estudio_guardar(%L, ' Nuevo-Sub ', false, 'Paga por Bizum')$$, :'cuota')), '');
select prueba('M55 subdominio de otro estudio',
  valor(format($$select admin_estudio_guardar(%L, 'otro', false, 'x')$$, :'cuota')), 'error 23505');
select prueba('M55 subdominio reservado',
  valor(format($$select admin_estudio_guardar(%L, 'admin', false, 'x')$$, :'cuota')), 'error 23514');
select prueba('M54 guardar un estudio que no existe',
  valor($$select admin_estudio_guardar('00000000-0000-4000-8000-00000000dead', 'nadie', true, null)$$), 'error 22023');
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M56 guardar demo como responsable',
  valor(format($$select admin_estudio_guardar(%L, 'demo', true, 'x')$$, :demo)), 'error 42501');
reset role;
select prueba('M54 «cuota» guardado (M55 no lo toca)',
  (select subdominio || ' ' || activo || ' ' || notas from estudios where id = :'cuota'), 'nuevo-sub false Paga por Bizum');
select prueba('M56 demo sin tocar', (select subdominio || ' ' || activo || ' ' || coalesce(notas, '-') from estudios where id = :demo), 'demo true -');

set role authenticated;
select prueba('M57 baja de t1 como responsable',
  valor(format($$select admin_tatuador_baja(%L, '2026-04-10')$$, :'t1')), 'error 42501');
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M57 baja de t1 como superadmin', valor(format($$select admin_tatuador_baja(%L, '2026-04-10')$$, :'t1')), '');
reset role;
select prueba('M57 t1 con baja', (select baja from tatuadores where id = :'t1'), '2026-04-10'::date);
set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M57 baja de un tatuador que no existe',
  valor($$select admin_tatuador_baja('00000000-0000-4000-8000-00000000dead', '2026-04-10')$$), 'error 22023');
select prueba('M57 anular la baja de t1', valor(format('select admin_tatuador_baja(%L, null)', :'t1')), '');
reset role;
select prueba('M57 t1 sin baja', (select baja from tatuadores where id = :'t1'), null::date);

set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select configurar_telegram('123:abc', '@CalcoBot') \g /dev/null
select prueba('M58 admin_telegram', valor('select admin_telegram()'), '{"bot_usuario": "CalcoBot", "configurado": true}');
select prueba('M58 admin_telegram sin bot_token', valor($$select admin_telegram() ? 'bot_token'$$), 'false');
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M58 admin_telegram como Ana', valor('select admin_telegram()'), 'error 42501');
reset role;

-- ================================================= alta de estudios (0023) ==
\set u_rita '''00000000-0000-4000-8000-0000000000e3'''
set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select admin_crear_estudio('{"subdominio":"nuevo","nombre":"Nuevo"}') as nuevo \gset
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M60 crear estudio como responsable',
  valor($$select admin_crear_estudio('{"subdominio":"nuevo2","nombre":"Nuevo 2"}')$$), 'error 42501');
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M60 crear estudio con el nombre en blanco',
  valor($$select admin_crear_estudio('{"subdominio":"nuevo2","nombre":"   "}')$$), 'error 22023');
select prueba('M60 crear estudio sin nombre',
  valor($$select admin_crear_estudio('{"subdominio":"nuevo2"}')$$), 'error 22023');
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
reset role;
select prueba('M60 «nuevo» creado e inactivo',
  (select subdominio || ' ' || nombre || ' ' || activo from estudios where id = :'nuevo'), 'nuevo Nuevo false');
select prueba('M60 «nuevo2» no existe', (select count(*) from estudios where subdominio = 'nuevo2'), 0::bigint);

set role authenticated;
select prueba('M61 alta de tatuador como responsable',
  valor(format($$select admin_tatuador_alta(%L, 'Bea', 'bea')$$, :'nuevo')), 'error 42501');
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select admin_tatuador_alta(:'nuevo', 'Bea', 'bea') as bea \gset
select prueba('M61 slug «panel»', valor(format($$select admin_tatuador_alta(%L, 'Panel', 'panel')$$, :'nuevo')), 'error 23514');
select prueba('M61 slug «bea» repetido', valor(format($$select admin_tatuador_alta(%L, 'Bea', 'bea')$$, :'nuevo')), 'error 23505');
select prueba('M61 alta en un estudio que no existe',
  valor($$select admin_tatuador_alta('00000000-0000-4000-8000-00000000dead', 'Bea', 'bea')$$), 'error 22023');
select prueba('M61 alta con el nombre en blanco',
  valor(format($$select admin_tatuador_alta(%L, '  ', 'blanco')$$, :'nuevo')), 'error 22023');
select prueba('M61 alta sin nombre', valor(format($$select admin_tatuador_alta(%L, null, 'blanco')$$, :'nuevo')), 'error 22023');
reset role;
select prueba('M61 Bea de alta hoy en «nuevo»',
  (select nombre || ' ' || slug || ' ' || (alta = current_date) || ' ' || coalesce(baja::text, '-')
   from tatuadores where id = :'bea' and estudio_id = :'nuevo'), 'Bea bea true -');

set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M62 cuentas_estudio(demo) como responsable: resp, ana y recepción',
  cuenta(format($$select count(*) from cuentas_estudio(%L) where (email, rol, coalesce(tatuador, '-')) in
    (('resp@test', 'responsable', '-'), ('ana@test', 'tatuador', 'Ana'), ('recepcion@test', 'recepcion', '-'))$$, :demo)), '3');
select prueba('M62 cuentas_estudio(demo) como responsable: el id del tatuador de ana@test',
  valor(format($$select tatuador_id from cuentas_estudio(%L) where email = 'ana@test'$$, :demo)), :ana);
select prueba('M62 cuentas_estudio(demo) como responsable: sin rita',
  cuenta(format($$select count(*) from cuentas_estudio(%L) where email = 'rita@test'$$, :demo)), '0');
select count(*) as n_cuentas_demo from cuentas_estudio(:demo) \gset
select prueba('M62 cuentas_estudio(otro) como responsable de demo',
  cuenta(format('select count(*) from cuentas_estudio(%L)', :otro)), 'error 42501');
select set_config('request.jwt.claim.sub', :u_rita, false) \g /dev/null
select prueba('M62 cuentas_estudio(demo) como Rita', cuenta(format('select count(*) from cuentas_estudio(%L)', :demo)), 'error 42501');
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M62 cuentas_estudio(demo) como Ana', cuenta(format('select count(*) from cuentas_estudio(%L)', :demo)), 'error 42501');
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M62 cuentas_estudio(demo) como superadmin',
  cuenta(format('select count(*) from cuentas_estudio(%L)', :demo)), :'n_cuentas_demo');
reset role;

-- ============================================= permiso de soporte (0024) ==
\set u_respo '''00000000-0000-4000-8000-0000000000e9'''
-- Las 10 tablas de un estudio que puede leer el soporte (suscripciones_push no),
-- con lo que se intenta cambiar en M73. Copiadas de 02 (las dos son temporales).
create temp table casos (tabla text, filtro text, cambia text);
grant select on casos to authenticated, anon;
insert into casos values
  ('reservas', 'estudio_id', 'update reservas set nota = ''M73'''),
  ('solicitudes', 'estudio_id', 'update solicitudes set estado = estado'),
  ('pagos', 'estudio_id', 'update pagos set forma = forma'),
  ('horarios', 'estudio_id', 'update horarios set abierto = abierto'),
  ('cierres', 'estudio_id', 'update cierres set motivo = motivo'),
  ('clientes', 'estudio_id', 'update clientes set notas = ''M73'''),
  ('consentimientos', 'estudio_id', 'update consentimientos set firma = firma'),
  ('galeria', 'estudio_id', 'update galeria set titulo = ''M73'''),
  ('senales', 'estudio_id', 'update senales set importe_cents = importe_cents'),
  ('tarjetas_regalo', 'estudio_id', 'update tarjetas_regalo set para = ''M73''');
-- Lo que ve una cuenta de las filas de demo: «nada» si 0 filas o sin permiso.
create or replace function pg_temp.ve(p_tabla text, p_filtro text) returns text language sql as $$
  select case when x in ('0', 'error 42501') then 'nada' else x end
  from public.cuenta(format('select count(*) from public.%I where %I = %L', p_tabla, p_filtro, '00000000-0000-4000-8000-000000000d01')) x
$$;
-- Una escritura rechazada: error de permiso/política/trigger o 0 filas.
create or replace function pg_temp.rechazada(r text) returns text language sql as $$
  select case when r in ('0', 'error 42501', 'error P0001') then 'rechazada' else r end
$$;
\set galeria_demo '$$select count(*) from storage.objects where bucket_id = ''galeria'' and name like ''00000000-0000-4000-8000-000000000d01/%''$$'

-- M70: sin permiso, el superadmin no ve nada de demo ni puede entrar.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M70 control: la responsable ve ' || tabla, pg_temp.ve(tabla, filtro) <> 'nada', true) from casos;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M70 sin permiso: ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;
select prueba('M70 sin permiso: soporte_entrar(demo)', valor(format('select soporte_entrar(%L)', :demo)), null::text);
reset role;
select prueba('M70 sin permiso: ninguna entrada', (select count(*) from soporte_entradas), 0::bigint);
set role anon;
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
select prueba('M70 anon: soporte_entrar(demo)', valor(format('select soporte_entrar(%L)', :demo)), 'error 42501');
select prueba('M70 anon: soporte_vigente(demo)', valor(format('select soporte_vigente(%L)', :demo)), 'error 42501');
select prueba('M70 anon: soporte_permitir(true)', valor('select soporte_permitir(true)'), 'error 42501');
select prueba('M70 anon: soporte_entradas', cuenta('select count(*) from soporte_entradas'), 'error 42501');
reset role;

-- M71: solo la responsable da el permiso, de 48 h.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M71 soporte_permitir(true) como Ana', valor('select soporte_permitir(true)'), 'error 42501');
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select soporte_permitir(true) as hasta \gset
select prueba('M71 soporte_hasta dentro de 48 h',
  :'hasta'::timestamptz between now() + interval '47 hours 59 minutes' and now() + interval '48 hours', true);
select prueba('M71 la responsable lee soporte_hasta', valor(format('select soporte_hasta from estudios where id = %L', :demo)), :'hasta');
select prueba('M71 la responsable no cambia soporte_hasta',
  intenta(format($$update estudios set soporte_hasta = now() + interval '1 year' where id = %L$$, :demo)), 'error 42501');

-- M72: con permiso pero sin entrar, nada.
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M72 con permiso, sin entrar: reservas', pg_temp.ve('reservas', 'estudio_id'), 'nada');
select prueba('M72 el superadmin no cambia soporte_hasta',
  intenta(format($$update estudios set soporte_hasta = now() + interval '1 year' where id = %L$$, :otro)), 'error 42501');
select prueba('M72 el superadmin no apunta entradas a mano',
  intenta(format($$insert into soporte_entradas (estudio_id, user_id, email) values (%L, %L, 'x')$$, :demo, :u_super)), 'error 42501');

-- M73: con permiso y entrada, solo lectura y solo de demo.
select prueba('M73 soporte_entrar(demo) no es null', valor(format('select soporte_entrar(%L)', :demo)) is not null, true);
select prueba('M73 con permiso y entrada: reservas', pg_temp.ve('reservas', 'estudio_id') <> 'nada', true);
select prueba('M73 con permiso y entrada: clientes', pg_temp.ve('clientes', 'estudio_id') <> 'nada', true);
select prueba('M73 con permiso y entrada: consentimientos', pg_temp.ve('consentimientos', 'estudio_id') <> 'nada', true);
select prueba('M73 update reservas', intenta('update reservas set nota = ''x'''), '0');
select prueba('M73 update ' || tabla, pg_temp.rechazada(intenta(cambia)), 'rechazada') from casos;
select prueba('M73 delete ' || tabla, pg_temp.rechazada(intenta(format('delete from %I', tabla))), 'rechazada') from casos;
select prueba('M73 insert de una reserva para Ana',
  intenta(format($$insert into reservas (tatuador_id, fecha, inicio, fin, cliente) values (%L, current_date + 330, '10:00', '11:00', 'M73')$$, :ana)), 'error 42501');
select prueba('M73 reservas de «otro»', cuenta(format('select count(*) from reservas where estudio_id = %L', :otro)), '0');
-- Otras cuentas siguen sin ver demo.
select set_config('request.jwt.claim.sub', :u_rita, false) \g /dev/null
select prueba('M73 Rita con el permiso de demo: ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;
select prueba('M73 soporte_entrar(demo) como Rita', valor(format('select soporte_entrar(%L)', :demo)), null::text);
select prueba('M73 soporte_vigente(demo) como Rita', valor(format('select soporte_vigente(%L)', :demo)), 'false');
reset role;
select prueba('M73 una sola entrada', (select count(*) from soporte_entradas), 1::bigint);

-- M73b: un superadmin que además es de otro estudio (recepción de «otro») no usa
-- el soporte: ni lee demo ni borra nada de demo, aunque haya permiso y entrada.
insert into miembros (user_id, estudio_id, rol) values (:u_super, :otro, 'recepcion');
set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M73b superadmin de «otro» con permiso de demo: ve ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;
select prueba('M73b superadmin de «otro» con permiso de demo: delete ' || tabla,
  pg_temp.rechazada(intenta(format('delete from %I where estudio_id = %L', tabla, '00000000-0000-4000-8000-000000000d01'))), 'rechazada')
from casos;
reset role;
delete from miembros where user_id = :u_super;
select prueba('M73b demo conserva sus filas: ' || tabla,
  cuenta(format('select count(*) from %I where estudio_id = %L', tabla, '00000000-0000-4000-8000-000000000d01')) <> '0', true)
from casos;

-- M74: el permiso caduca con el panel abierto (Review Focus 1).
update estudios set soporte_hasta = now() - interval '1 second' where id = :demo;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M74 permiso caducado: ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;
select prueba('M74 permiso caducado: soporte_entrar(demo)', valor(format('select soporte_entrar(%L)', :demo)), null::text);

-- M75: el permiso se retira con el panel abierto (Review Focus 1).
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select soporte_permitir(true) \g /dev/null
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select soporte_entrar(:demo) \g /dev/null
select prueba('M75 control: de nuevo con permiso y entrada', pg_temp.ve('reservas', 'estudio_id') <> 'nada', true);
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M75 soporte_permitir(false)', valor('select soporte_permitir(false)'), null::text);
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M75 permiso retirado: ' || tabla, pg_temp.ve(tabla, filtro), 'nada') from casos;
-- Un permiso nuevo pide una entrada nueva.
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select soporte_permitir(true) \g /dev/null
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M75 permiso nuevo, sin entrada nueva: reservas', pg_temp.ve('reservas', 'estudio_id'), 'nada');
select prueba('M76 sin entrada: galería de demo', cuenta(:galeria_demo), '0');
select soporte_entrar(:demo) \g /dev/null
select prueba('M75 permiso nuevo, con entrada: reservas', pg_temp.ve('reservas', 'estudio_id') <> 'nada', true);

-- M76: Storage, solo con permiso y entrada.
select prueba('M76 con permiso y entrada: galería de demo', cuenta(:galeria_demo) <> '0', true);
select prueba('M76 con permiso y entrada: galería de «otro»',
  cuenta($$select count(*) from storage.objects where name not like '00000000-0000-4000-8000-000000000d01/%'$$), '0');
select prueba('M76 no sube a la galería de demo',
  intenta($$insert into storage.objects (name, bucket_id) values ('00000000-0000-4000-8000-000000000d01/00000000-0000-4000-8000-000000000a01/m76.jpg', 'galeria')$$), 'error 42501');
select set_config('request.jwt.claim.sub', :u_rita, false) \g /dev/null
select prueba('M76 Rita con el permiso de demo: galería de demo', cuenta(:galeria_demo), '0');
reset role;
update estudios set soporte_hasta = now() - interval '1 second' where id = :demo;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M76 sin permiso: galería de demo', cuenta(:galeria_demo), '0');
reset role;
update estudios set soporte_hasta = now() + interval '48 hours' where id = :demo;

-- M77: el registro lo ve la responsable de demo, y nadie más.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M77 entradas de super@test en demo, como responsable',
  cuenta(format($$select count(*) from soporte_entradas where estudio_id = %L and email = 'super@test' and user_id = %L$$, :demo, :u_super)), '3');
select prueba('M77 todas las entradas, como responsable', cuenta('select count(*) from soporte_entradas'), '3');
select set_config('request.jwt.claim.sub', :u_rita, false) \g /dev/null
select prueba('M77 entradas como Rita', cuenta('select count(*) from soporte_entradas'), '0');
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
select prueba('M77 entradas como Ana', cuenta('select count(*) from soporte_entradas'), '0');
select set_config('request.jwt.claim.sub', :u_respo, false) \g /dev/null
select prueba('M77 entradas como responsable de «otro»', cuenta('select count(*) from soporte_entradas'), '0');
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M77 entradas como superadmin', cuenta('select count(*) from soporte_entradas'), '0');

-- M78: el panel de Calco ve hasta cuándo dura el permiso.
select prueba('M78 admin_estudios: soporte_hasta de demo',
  valor($$select soporte_hasta is not null from admin_estudios(current_date) where subdominio = 'demo'$$), 'true');
select prueba('M78 admin_estudios: soporte_hasta de «otro»',
  valor($$select soporte_hasta is null from admin_estudios(current_date) where subdominio = 'otro'$$), 'true');

select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select soporte_permitir(false) \g /dev/null
reset role;

-- ============================================= baja de un estudio (0025) ==
-- Estudio «adios» con un poco de todo; demo y «otro» no deben perder nada.
\set u_adios '''00000000-0000-4000-8000-0000000000ea'''
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
insert into estudios (subdominio, nombre, activo) values ('adios', 'Adiós', true) returning id as adios \gset
insert into tatuadores (estudio_id, slug, nombre) values (:'adios', 'eva', 'Eva') returning id as eva \gset
insert into auth.users (id, email) values (:u_adios, 'adios@test');
insert into miembros (user_id, estudio_id, rol, tatuador_id) values (:u_adios, :'adios', 'tatuador', :'eva');
-- Una superadmin que además es recepción de «adios»: su cuenta no se borra.
\set u_super2 '''00000000-0000-4000-8000-0000000000eb'''
insert into auth.users (id, email) values (:u_super2, 'super2@test');
insert into superadmins (user_id) values (:u_super2);
insert into miembros (user_id, estudio_id, rol) values (:u_super2, :'adios', 'recepcion');
insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id) values ('https://push.test/adios', 'k', 'a', :u_adios, :'eva');
insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto, precio_cents)
values (:'eva', current_date + 5, '10:00', '12:00', 'Clienta Adiós', '699000080', 10000) returning id as r_adios \gset
insert into pagos (reserva_id, tatuador_id, importe_cents, forma) values (:'r_adios', :'eva', 3000, 'efectivo');
insert into consentimientos (tatuador_id, reserva_id, firmado_at, datos, firma)
values (:'eva', :'r_adios', now(), '{"nombre":"Clienta Adiós"}', 'data:image/png;base64,x') returning id as c_firmado \gset
insert into consentimientos (tatuador_id, reserva_id, reutiliza) values (:'eva', :'r_adios', :'c_firmado');
insert into galeria (tatuador_id, reserva_id, origen, ruta) values (:'eva', :'r_adios', 'x', :'adios' || '/' || :'eva' || '/m84.jpg');
insert into senales (reserva_id, tatuador_id, importe_cents) values (:'r_adios', :'eva', 2000);
insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (:'eva', 'M84', '699000084', 'idea idea', true);
insert into tarjetas_regalo (estudio_id, importe_cents) values (:'adios', 5000);
insert into cierres (tatuador_id, desde, hasta, motivo) values (:'eva', current_date + 30, current_date + 31, 'M84');

-- Las 11 tablas de un estudio, para contar antes y después.
create temp table tablas_estudio (tabla text);
insert into tablas_estudio values ('reservas'), ('solicitudes'), ('pagos'), ('horarios'), ('cierres'), ('clientes'),
  ('consentimientos'), ('galeria'), ('senales'), ('tarjetas_regalo'), ('suscripciones_push');
-- Para M85, también tatuadores, miembros y soporte_entradas.
create temp table antes as
  select tabla, cuenta(format('select count(*) from %I where estudio_id in (%L, %L)', tabla, :demo, :otro)) as n
  from (select tabla from tablas_estudio union all values ('tatuadores'), ('miembros'), ('soporte_entradas')) t;
select prueba('M85 control: demo tiene entradas de soporte', (select count(*) > 0 from soporte_entradas where estudio_id = :demo), true);
select prueba('M84 control: «adios» tiene filas en las 11 tablas',
  (select count(*) from tablas_estudio where cuenta(format('select count(*) from %I where estudio_id = %L', tabla, :'adios')) <> '0'),
  11::bigint);

set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M80 exportar «adios» activo', valor(format('select exportar_estudio(%L)', :'adios')), 'error 55000');
select prueba('M83 borrar «adios» activo', valor(format($$select admin_borrar_estudio(%L, 'adios')$$, :'adios')), 'error 55000');
reset role;
update estudios set activo = false where id = :'adios';
set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M81 exportar «adios» como responsable de demo', valor(format('select exportar_estudio(%L)', :'adios')), 'error 42501');
select prueba('M81 borrar «adios» como responsable de demo',
  valor(format($$select admin_borrar_estudio(%L, 'adios')$$, :'adios')), 'error 42501');

select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select exportar_estudio(:'adios') as exportado \gset
select prueba('M82 exportar: reservas', jsonb_array_length(:'exportado'::jsonb -> 'reservas'), 1);
select prueba('M82 exportar: clientes', jsonb_array_length(:'exportado'::jsonb -> 'clientes'), 1);
select prueba('M82 exportar: pagos', jsonb_array_length(:'exportado'::jsonb -> 'pagos'), 1);
select prueba('M82 exportar: consentimientos (solo el firmado)', jsonb_array_length(:'exportado'::jsonb -> 'consentimientos'), 1);
reset role;
select prueba('M86 la exportación queda apuntada', (select count(*) from soporte_entradas where estudio_id = :'adios' and tipo = 'exportacion' and user_id = :u_super), 1::bigint);
set role authenticated;
select prueba('M82 exportar: subdominio', :'exportado'::jsonb -> 'estudio' ->> 'subdominio', 'adios');
select prueba('M82 exportar: tatuadora (aunque el estudio está inactivo)',
  :'exportado'::jsonb -> 'estudio' -> 'tatuadores' -> 0 ->> 'nombre', 'Eva');
select prueba('M82 exportar: reserva', (:'exportado'::jsonb -> 'reservas' -> 0) - 'fecha',
  '{"cliente": "Clienta Adiós", "contacto": "699000080", "fin": "12:00:00", "inicio": "10:00:00", "nota": "", "precio_cents": 10000, "entregado_cents": 3000, "tatuador": "Eva"}'::jsonb);
select prueba('M82 exportar: pago', (:'exportado'::jsonb -> 'pagos' -> 0) - 'fecha',
  '{"cliente": "Clienta Adiós", "forma": "efectivo", "importe_cents": 3000, "tatuador": "Eva"}'::jsonb);
select prueba('M82 exportar: consentimiento', (:'exportado'::jsonb -> 'consentimientos' -> 0) ->> 'id', :'c_firmado');
select prueba('M82 exportar: fecha del consentimiento', (:'exportado'::jsonb -> 'consentimientos' -> 0) ->> 'fecha', (current_date + 5)::text);

select prueba('M83 confirmación en mayúsculas', valor(format($$select admin_borrar_estudio(%L, 'ADIOS')$$, :'adios')), 'error 22023');
select prueba('M83 confirmación con espacio', valor(format($$select admin_borrar_estudio(%L, ' adios')$$, :'adios')), 'error 22023');
select admin_borrar_estudio(:'adios', 'adios') as borrado \gset
reset role;
select prueba('M84 usuarios: la cuenta de adios@test (y no la de la superadmin)', :'borrado'::jsonb -> 'usuarios', jsonb_build_array(:u_adios));
select prueba('M84 la superadmin sigue siéndolo', (select count(*) from superadmins where user_id = :u_super2), 1::bigint);
select prueba('M84 sin filas de «adios» en las 11 tablas',
  (select count(*) from tablas_estudio where cuenta(format('select count(*) from %I where estudio_id = %L', tabla, :'adios')) <> '0'),
  0::bigint);
select prueba('M84 sin tatuadores de «adios»', (select count(*) from tatuadores where estudio_id = :'adios'), 0::bigint);
select prueba('M84 sin miembros de «adios»', (select count(*) from miembros where estudio_id = :'adios'), 0::bigint);
select prueba('M84 «adios» ya no existe', (select count(*) from estudios where id = :'adios'), 0::bigint);
select prueba('M84 0 suscripciones de adios@test', (select count(*) from suscripciones_push where user_id = :u_adios), 0::bigint);
select prueba('M85 demo y «otro» con las mismas filas en ' || a.tabla,
  cuenta(format('select count(*) from %I where estudio_id in (%L, %L)', a.tabla, :demo, :otro)), a.n)
from antes a;
select prueba('M85 demo y «otro» siguen', (select count(*) from estudios where id in (:demo, :otro)), 2::bigint);
delete from auth.users where id in (:u_adios, :u_super2);

-- ============================================ arreglos de la revisión (0027) ==
-- M87: en soporte no se ven tokens vivos (se podría firmar o avisar con ellos).
set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select soporte_permitir(true) \g /dev/null
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M87 control: sin entrada no ve nada', pg_temp.ve('reservas', 'estudio_id'), 'nada');
select soporte_entrar(:demo) \g /dev/null
select prueba('M87 control: el soporte ve consentimientos firmados', cuenta('select count(*) from consentimientos') <> '0', true);
select prueba('M87 consentimientos sin firmar', cuenta('select count(*) from consentimientos where firmado_at is null'), '0');
select prueba('M87 señales sin avisar', cuenta('select count(*) from senales where avisada_at is null and pago_id is null'), '0');
-- M88: el superadmin no cambia tatuadores ni quita miembros a mano.
select prueba('M88 update tatuadores', cuenta('with u as (update tatuadores set baja = current_date - 400 returning 1) select count(*) from u'), '0');
select prueba('M88 delete miembros', cuenta('with d as (delete from miembros where rol = ''responsable'' returning 1) select count(*) from d'), '0');
-- M89: la baja no puede ser anterior al alta.
select prueba('M89 baja antes del alta', valor(format('select admin_tatuador_baja(%L, current_date - 400)', :leo)), 'error 22023');
reset role;
select prueba('M89 Leo sin baja', (select baja from tatuadores where id = :leo), null::date);
update estudios set soporte_desde = null, soporte_hasta = null where id = :demo;

-- ============================================ texto del consentimiento (0028) ==
reset role;
select set_config('request.jwt.claim.sub', '', false) \g /dev/null
update estudios set region = null, normativa = null, consentimiento_declaraciones = null where id = :demo;
select token as tok from consentimientos where estudio_id = :demo and firmado_at is null and reutiliza is null
  order by created_at desc limit 1 \gset
set role anon;
select valor(format('select consentimiento_ver(%L) -> ''texto'' ->> ''normativa''', :'tok')) as n1 \gset
select prueba('M90 sin región: plantilla genérica', :'n1'::text, 'la normativa higiénico-sanitaria de tatuaje de su comunidad autónoma'::text);
reset role;
update estudios set region = ' Región de Murcia ' where id = :demo;
set role anon;
select prueba('M90 región de Murcia: su plantilla',
  valor(format('select consentimiento_ver(%L) -> ''texto'' ->> ''normativa''', :'tok')), 'el Decreto 17/2003 de la Región de Murcia (tatuaje y piercing)');
select prueba('M90 región desconocida es genérica',
  (select valor(format('select consentimiento_ver(%L) -> ''texto'' -> ''declaraciones'' ->> 0', :'tok'))) like 'Me han explicado%', true);
select prueba('M94 anon no lee las plantillas', intenta('select * from plantillas_consentimiento'), 'error 42501');
select prueba('M94 anon no llama a consentimiento_texto', intenta(format('select consentimiento_texto(%L)', :demo)), 'error 42501');
reset role;
-- La normativa propia del estudio manda sobre la de la plantilla.
update estudios set normativa = 'su norma' where id = :demo;
select prueba('M91 normativa propia', (select consentimiento_texto(:demo) ->> 'normativa'), 'su norma'::text);
-- Declaraciones propias: la responsable de demo las cambia; la de «otro» no toca las de demo.
set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M92 responsable cambia las declaraciones (1 fila)',
  intenta($$update estudios set consentimiento_declaraciones = '["Una", "Dos"]' where id = (select mi_estudio())$$), '1');
select prueba('M92 vacías no valen', intenta($$update estudios set consentimiento_declaraciones = '[]' where id = (select mi_estudio())$$), 'error 23514');
select prueba('M92 no texto no vale', intenta($$update estudios set consentimiento_declaraciones = '[1]' where id = (select mi_estudio())$$), 'error 23514');
select prueba('M92 más de 12 no valen',
  intenta($$update estudios set consentimiento_declaraciones = (select jsonb_agg('x'::text) from generate_series(1, 13)) where id = (select mi_estudio())$$), 'error 23514');
reset role;
select prueba('M92 texto propio en la vista', (select consentimiento_texto(:demo) -> 'declaraciones'), '["Una", "Dos"]'::jsonb);
-- Firmar guarda el texto vigente; cambiarlo después no toca lo firmado.
set role anon;
select prueba('M93 firmar', valor(format($$select consentimiento_firmar(%L, '{"version":2,"nombre":"Texto","dni":"1"}', 'data:image/png;base64,AAAA')$$, :'tok')), 'true');
reset role;
update estudios set consentimiento_declaraciones = '["Tres"]' where id = :demo;
select prueba('M93 guarda las declaraciones firmadas', (select datos -> 'declaraciones' from consentimientos where token = :'tok'), '["Una", "Dos"]'::jsonb);
select prueba('M93 guarda la normativa firmada', (select datos ->> 'normativa' from consentimientos where token = :'tok'), 'su norma'::text);
update estudios set region = null, normativa = null, consentimiento_declaraciones = null where id = :demo;

-- ============================================ enlaces https (0029) ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_resp, false) \g /dev/null
select prueba('M95 mapa https', intenta($$update estudios set mapa = 'https://maps.google.com/x' where id = (select mi_estudio())$$), '1');
select prueba('M95 mapa vacío', intenta($$update estudios set mapa = '' where id = (select mi_estudio())$$), '1');
select prueba('M95 mapa javascript:', intenta($$update estudios set mapa = 'javascript:alert(1)' where id = (select mi_estudio())$$), 'error 23514');
select prueba('M95 reseñas http', intenta($$update estudios set resenas = 'http://g.page/r/x' where id = (select mi_estudio())$$), 'error 23514');
select prueba('M95 logo sin esquema', intenta($$update estudios set logo = '/logo.png' where id = (select mi_estudio())$$), 'error 23514');
select prueba('M95 logo https', intenta($$update estudios set logo = 'https://cdn.x/logo.png' where id = (select mi_estudio())$$), '1');
reset role;
update estudios set mapa = null, logo = null where id = :demo;

-- ============================================ diseño en la ficha (0030) ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_ana, false) \g /dev/null
insert into reservas (tatuador_id, fecha, inicio, fin, cliente) values (:ana, current_date + 50, '10:00', '11:00', 'M96');
select prueba('M96 el tatuador guarda el diseño', intenta($$update reservas set fotos_diseno = array['a/d1.jpg'] where cliente = 'M96'$$), '1');
select prueba('M96 el diseño queda guardado', (select fotos_diseno from reservas where cliente = 'M96')::text, '{a/d1.jpg}'::text);
select prueba('M96 máximo 6 diseños', intenta($$update reservas set fotos_diseno = array['1','2','3','4','5','6','7'] where cliente = 'M96'$$), 'error 23514');
select set_config('request.jwt.claim.sub', :u_leo, false) \g /dev/null
select prueba('M96 otro tatuador no ve ni toca el diseño', (select count(*) from reservas where cliente = 'M96')::text, '0'::text);
reset role;
delete from reservas where cliente = 'M96';

-- ============================== baja del estudio a fin de mes (0031) ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_leo, false) \g /dev/null
select prueba('M97 un tatuador no da de baja el estudio', intenta(format('select admin_estudio_baja(%L, current_date + 30)', :otro)), 'error 42501');
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M97 no vale una fecha pasada', intenta(format('select admin_estudio_baja(%L, current_date - 1)', :otro)), 'error 22023');
select prueba('M97 da de baja a sus tatuadores', valor(format('select admin_estudio_baja(%L, current_date + 30)', :otro)), '1');
reset role;
select prueba('M97 queda la fecha de baja', (select baja from tatuadores where id = :rita)::text, (current_date + 30)::text);
set role authenticated;
select set_config('request.jwt.claim.sub', :u_super, false) \g /dev/null
select prueba('M97 repetirla no cambia nada', valor(format('select admin_estudio_baja(%L, current_date + 30)', :otro)), '0');
reset role;
select prueba('M97 no toca otro estudio', (select count(*) from tatuadores where estudio_id = :demo and baja = current_date + 30)::text, '0'::text);
update tatuadores set baja = null where id = :rita;
