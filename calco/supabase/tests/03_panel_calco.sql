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
