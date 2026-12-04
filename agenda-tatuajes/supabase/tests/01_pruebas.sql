-- Pruebas de permisos y reglas de la agenda.
-- Requisito: base recién migrada (todas las migraciones) y con seed.sql. Cada línea imprime lo obtenido
-- y, entre paréntesis, lo esperado.
--
--   psql "$DATABASE_URL" -f supabase/tests/01_pruebas.sql

\pset tuples_only on
\set ON_ERROR_STOP off
\set sergio '''00000000-0000-4000-8000-00000000000a'''
\set josan  '''00000000-0000-4000-8000-00000000000b'''
\set u_sergio '''00000000-0000-4000-8000-0000000000e1'''
\set u_josan  '''00000000-0000-4000-8000-0000000000e2'''

insert into auth.users (id, email) values (:u_sergio, 'sergio@test'), (:u_josan, 'josan@test');
update tatuadores set user_id = :u_sergio where id = :sergio;
update tatuadores set user_id = :u_josan  where id = :josan;

-- ================================================================ Sergio ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);

insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto, nota)
values (:sergio, current_date + 3, '11:00', '14:00', 'Lucía', '600111222', 'brazo');
select 'T1  reserva propia creada: ' || count(*) || '   (esperado 1)' from reservas;

-- Solape con su propia reserva: debe fallar.
insert into reservas (tatuador_id, fecha, inicio, fin) values (:sergio, current_date + 3, '13:00', '15:00');
-- Pegada (14:00-16:00) no se pisa: debe entrar.
insert into reservas (tatuador_id, fecha, inicio, fin) values (:sergio, current_date + 3, '14:00', '16:00');
-- Todo el día ese mismo día: choca.
insert into reservas (tatuador_id, fecha, inicio, fin) values (:sergio, current_date + 3, '00:00', '24:00');
select 'T2  reservas de Sergio: ' || count(*) || '   (esperado 2)' from reservas;

-- No puede crear reservas para Josan.
insert into reservas (tatuador_id, fecha, inicio, fin) values (:josan, current_date + 3, '11:00', '14:00');

-- ================================================================= Josan ==
select set_config('request.jwt.claim.sub', :u_josan, false);

-- Misma hora que Sergio pero otro tatuador: entra.
insert into reservas (tatuador_id, fecha, inicio, fin, cliente) values (:josan, current_date + 3, '11:00', '14:00', 'Pablo');
select 'T3  Josan sólo lee las suyas: ' || count(*) || '   (esperado 1)' from reservas;
select 'T3b Josan ve las horas de Sergio: ' || count(*) || '   (esperado 2)' from ocupacion(current_date, current_date + 30) where tatuador_id = :sergio;

-- No puede borrar ni cambiar las de Sergio.
with b as (delete from reservas where tatuador_id = :sergio returning 1) select 'T4  borra de Sergio: ' || count(*) || '   (esperado 0)' from b;
with u as (update reservas set nota = 'x' where tatuador_id = :sergio returning 1) select 'T5  cambia de Sergio: ' || count(*) || '   (esperado 0)' from u;

-- ================================================================ público ==
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);

select 'T6  público ve ocupación: ' || count(*) || '   (esperado 3)' from ocupacion(current_date, current_date + 30);
-- Lo único que devuelve al público son estas columnas: nada de cliente, contacto, nota ni dinero.
select 'T6b columnas públicas: ' || string_agg(attname, ',' order by attnum) || '   (esperado tatuador_id,fecha,inicio,fin)'
  from (select unnest(proargnames) as attname, generate_subscripts(proargnames, 1) as attnum
        from pg_proc where proname = 'ocupacion') a where attname not in ('desde', 'hasta');
select 'T7  rango > 2 meses: ' || count(*) || '   (esperado 0)' from ocupacion(current_date, current_date + 100);
-- Leer reservas directamente: sin permiso.
select count(*) from reservas;
-- Ver el user_id de los tatuadores: sin permiso.
select user_id from tatuadores;
select 'T8  público ve tatuadores: ' || count(*) || '   (esperado 2)' from (select id, nombre from tatuadores) t;

insert into solicitudes (tatuador_id, nombre, contacto, idea, fecha_preferida, franja, acepta_privacidad)
values (:sergio, 'Marta', '611223344', 'Golondrina fine line en la muñeca', current_date + 5, 'tarde', true);
-- Intentar colarla ya aceptada: lo impide la columna (sin permiso) o la política.
insert into solicitudes (tatuador_id, nombre, contacto, idea, estado) values (:sergio, 'Troll', '611223344', 'aaaaa', 'aceptada');
-- Fecha pasada: rechazada.
insert into solicitudes (tatuador_id, nombre, contacto, idea, fecha_preferida) values (:sergio, 'Ayer', '611223344', 'aaaaa', current_date - 1);
-- No puede leer solicitudes.
select count(*) from solicitudes;

-- ======================================================= Josan y Sergio ==
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_josan, false);
select 'T9  Josan ve solicitudes de Sergio: ' || count(*) || '   (esperado 0)' from solicitudes;

select set_config('request.jwt.claim.sub', :u_sergio, false);
select 'T10 Sergio ve sus solicitudes: ' || count(*) || '   (esperado 1)' from solicitudes;

select 'T11 aceptar crea reserva: ' || (aceptar_solicitud(
  (select id from solicitudes limit 1), current_date + 5, '17:00', '19:00', '', 15000, 5000, 'efectivo') is not null) || '   (esperado true)';
select 'T12 estado: ' || estado || ', cliente: ' || r.cliente || ', pago: ' || r.entregado_cents || '/' || r.precio_cents
  || '   (esperado aceptada, Marta, pago: 5000/15000)'
  from solicitudes s join reservas r on r.id = s.reserva_id;

-- La señal queda como pago; el resto se apunta como otro pago, con su forma.
select 'T12a señal apuntada: ' || count(*) || ' pago, ' || coalesce(max(forma), 'sin forma') || '   (esperado 1 pago, efectivo)' from pagos;
insert into pagos (reserva_id, tatuador_id, importe_cents, forma)
select id, tatuador_id, 10000, 'bizum' from reservas where cliente = 'Marta';
select 'T12b pago completado: ' || entregado_cents || ', falta ' || falta_cents || '   (esperado 15000, falta 0)' from reservas where cliente = 'Marta';
-- Escribir lo entregado a mano no vale: manda la suma de pagos.
select 'T12c se puede escribir lo entregado a mano: ' || has_column_privilege('authenticated', 'public.reservas', 'entregado_cents', 'UPDATE') || '   (esperado false)';
-- Importe negativo o forma inventada: rechazados.
insert into pagos (reserva_id, tatuador_id, importe_cents) select id, tatuador_id, -1 from reservas where cliente = 'Marta';
insert into pagos (reserva_id, tatuador_id, importe_cents, forma) select id, tatuador_id, 100, 'cheque' from reservas where cliente = 'Marta';
-- Aceptarla otra vez: error.
select aceptar_solicitud((select id from solicitudes limit 1), current_date + 6, '17:00', '19:00');

select set_config('request.jwt.claim.sub', :u_josan, false);
select aceptar_solicitud((select id from solicitudes limit 1), current_date + 6, '10:00', '11:00');
reset role;
select 'T13 total reservas: ' || count(*) || '   (esperado 4)' from reservas;

-- ========================================================== administración ==
\set u_admin '''00000000-0000-4000-8000-0000000000e9'''
insert into auth.users (id, email) values (:u_admin, 'admin@test');
insert into admins (user_id) values (:u_admin);
set role authenticated;
select set_config('request.jwt.claim.sub', :u_admin, false);
select 'T14 admin lee todas las reservas: ' || count(*) || '   (esperado 4)' from reservas;
select 'T15 admin lee las solicitudes: ' || count(*) || '   (esperado 1)' from solicitudes;
with b as (delete from reservas returning 1) select 'T16 admin borra: ' || count(*) || '   (esperado 0)' from b;
with u as (update reservas set nota = 'x' returning 1) select 'T17 admin cambia: ' || count(*) || '   (esperado 0)' from u;
-- Crear una reserva: rechazada.
insert into reservas (tatuador_id, fecha, inicio, fin) values (:sergio, current_date + 20, '10:00', '11:00');
-- Nadie más puede leer la tabla de administradores.
select count(*) from admins;
select set_config('request.jwt.claim.sub', :u_sergio, false);
select 'T18 Sergio no es admin: ' || es_admin() || '   (esperado false)';
reset role;

-- ================================================================ horarios ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
-- Sergio cierra los domingos y se va de vacaciones dentro de 10 días.
with u as (update horarios set abierto = false where tatuador_id = :sergio and dia = 7 returning 1) select 'T19 Sergio cierra el domingo: ' || count(*) || '   (esperado 1)' from u;
with u as (update horarios set abierto = false where tatuador_id = :josan and dia = 7 returning 1) select 'T20 Sergio toca el horario de Josan: ' || count(*) || '   (esperado 0)' from u;
insert into cierres (tatuador_id, desde, hasta, motivo) values (:sergio, current_date + 10, current_date + 12, 'Convención');
insert into cierres (tatuador_id, desde, hasta) values (:josan, current_date + 10, current_date + 12);
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select 'T21 público ve el cierre: ' || count(*) || '   (esperado 1)' from (select id, desde, hasta from cierres) c;
select motivo from cierres;
select 'T22 abierto en vacaciones: ' || dia_abierto(:sergio, current_date + 11) || ' · Josan ese día: ' || dia_abierto(:josan, current_date + 11) || '   (esperado false · true)';
-- Pedir cita en un día cerrado: rechazada. En uno abierto: entra.
insert into solicitudes (tatuador_id, nombre, contacto, idea, fecha_preferida, acepta_privacidad) values (:sergio, 'Vacas', '622000001', 'idea idea', current_date + 11, true);
insert into solicitudes (tatuador_id, nombre, contacto, idea, fecha_preferida, acepta_privacidad) values (:josan, 'Josan', '622000002', 'idea idea', current_date + 11, true);
reset role;
select 'T23 solicitudes en vacaciones: Sergio ' || count(*) filter (where nombre = 'Vacas') || ', Josan ' || count(*) filter (where nombre = 'Josan') || '   (esperado 0, 1)' from solicitudes;

-- =================================================================== pagos ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_josan, false);
select 'T24 Josan ve pagos de Sergio: ' || count(*) || '   (esperado 0)' from pagos;
-- Josan intenta apuntar un pago en una reserva de Sergio (con su id o con el de Sergio): rechazado.
insert into pagos (reserva_id, tatuador_id, importe_cents, forma) select (select id from reservas where cliente = 'Marta'), :josan, 100, 'efectivo';
insert into pagos (reserva_id, tatuador_id, importe_cents, forma) select (select id from reservas where cliente = 'Marta'), :sergio, 100, 'efectivo';
reset role;
select 'T25 pagos de Marta: ' || count(*) || '   (esperado 2)' from pagos p join reservas r on r.id = p.reserva_id where r.cliente = 'Marta';
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
with b as (delete from pagos where forma = 'bizum' returning 1) select 'T26 borrar un pago: ' || count(*) || '   (esperado 1)' from b;
select 'T27 vuelve a faltar: ' || falta_cents || '   (esperado 10000)' from reservas where cliente = 'Marta';
reset role;
set role anon;
select count(*) from pagos;
reset role;

-- ======================================================= clientes y consentimientos ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
-- Marta vuelve con su teléfono escrito de otra forma: se reconoce como la misma clienta.
insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto) values (:sergio, current_date + 20, '10:00', '12:00', 'Marta G.', '+34 611 22 33 44');
select 'T28 Marta, una sola ficha con 2 citas: ' || count(distinct cliente_id) || ' ficha, ' || count(*) || ' citas   (esperado 1 ficha, 2 citas)'
  from reservas where contacto like '%611%22%33%44' or contacto = '611223344';
with u as (update clientes set notas = 'Piel sensible' where nombre = 'Marta' returning 1) select 'T29 Sergio anota en la ficha: ' || count(*) || '   (esperado 1)' from u;
insert into consentimientos (tatuador_id, reserva_id) select :sergio, id from reservas where cliente = 'Marta';
-- No se puede colar uno ya firmado.
insert into consentimientos (tatuador_id, reserva_id, firmado_at) select :sergio, id, now() from reservas where cliente = 'Marta';
select set_config('request.jwt.claim.sub', :u_josan, false);
select 'T30 Josan ve clientes y consentimientos de Sergio: ' || (select count(*) from clientes where nombre = 'Marta') || ', ' || (select count(*) from consentimientos) || '   (esperado 0, 0)';
with u as (update clientes set notas = 'x' where nombre = 'Marta' returning 1) select 'T31 Josan edita fichas de Sergio: ' || count(*) || '   (esperado 0)' from u;
-- Josan prepara un consentimiento para una cita de Sergio: rechazado.
insert into consentimientos (tatuador_id, reserva_id) select :josan, (select id from reservas where tatuador_id = :sergio limit 1);
reset role;
select token as tk from consentimientos limit 1 \gset
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select 'T32 el cliente abre el enlace: ' || (consentimiento_ver(:'tk') ->> 'tatuador') || ', firmado ' || (consentimiento_ver(:'tk') ->> 'firmado') || '   (esperado Sergio, firmado false)';
select 'T33 enlace inventado: ' || coalesce(consentimiento_ver('nada')::text, 'nada') || '   (esperado nada)';
select consentimiento_firmar(:'tk', '{"nombre": "Marta", "dni": ""}', 'data:image/png;base64,AAAA');
select 'T34 firma: ' || consentimiento_firmar(:'tk', '{"nombre": "Marta García", "dni": "12345678Z"}', 'data:image/png;base64,AAAA')
  || ', otra vez: ' || consentimiento_firmar(:'tk', '{"nombre": "Otra", "dni": "1"}', 'data:image/png;base64,AAAA') || '   (esperado true, otra vez: false)';
select count(*) from consentimientos;
select count(*) from clientes;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
select 'T35 Sergio ve el firmado: ' || (datos ->> 'nombre') || ', ficha enlazada ' || (cliente_id is not null) || '   (esperado Marta García, ficha enlazada true)' from consentimientos;
with b as (delete from consentimientos returning 1) select 'T36 borrar uno firmado: ' || count(*) || '   (esperado 0)' from b;
reset role;

-- ============================================================== galería y resumen ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
-- La cita de Marta G. tiene una foto del trabajo terminado, pero aún no hay consentimiento con permiso de fotos.
update reservas set fotos_final = array['00000000-0000-4000-8000-00000000000a/final.jpg'] where cliente = 'Marta G.';
insert into galeria (tatuador_id, reserva_id, origen, ruta) select :sergio, id, fotos_final[1], '00000000-0000-4000-8000-00000000000a/pub.jpg' from reservas where cliente = 'Marta G.';
insert into consentimientos (tatuador_id, reserva_id) select :sergio, id from reservas where cliente = 'Marta G.';
reset role;
select token as tk2 from consentimientos where firmado_at is null limit 1 \gset
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select consentimiento_firmar(:'tk2', '{"nombre": "Marta G.", "dni": "1234", "fotos": true}', 'data:image/png;base64,AAAA');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
with i as (insert into galeria (tatuador_id, reserva_id, origen, ruta) select :sergio, id, fotos_final[1], '00000000-0000-4000-8000-00000000000a/pub.jpg' from reservas where cliente = 'Marta G.' returning 1)
select 'T37 publica con permiso: ' || count(*) || '   (esperado 1)' from i;
-- Una foto que no es de esa cita: rechazada.
insert into galeria (tatuador_id, reserva_id, origen, ruta) select :sergio, id, 'otra.jpg', '00000000-0000-4000-8000-00000000000a/x.jpg' from reservas where cliente = 'Marta G.';
select set_config('request.jwt.claim.sub', :u_josan, false);
-- Josan intenta publicar en la cita de Sergio: rechazado.
insert into galeria (tatuador_id, reserva_id, origen, ruta) select :josan, id, fotos_final[1], '00000000-0000-4000-8000-00000000000b/y.jpg' from reservas where cliente = 'Marta G.';
with b as (delete from galeria returning 1) select 'T38 Josan quita la de Sergio: ' || count(*) || '   (esperado 0)' from b;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select 'T39 el público ve la galería: ' || count(*) || '   (esperado 1)' from (select id, ruta, titulo from galeria) g;
select origen from galeria;
reset role;
update tatuadores set telegram_chat_id = 123 where id = :sergio;
insert into reservas (tatuador_id, fecha, inicio, fin, cliente, precio_cents) values (:sergio, (now() at time zone 'Europe/Madrid')::date, '20:00', '21:00', 'Hoy', 10000);
select 'T40 resumen forzado: ' || resumen_diario(true) || ' aviso(s)   (esperado 1)';

-- ====================================================== consentimiento reutilizable ==
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
-- Segunda sesión de la pieza de Marta G. (mismo teléfono → misma ficha).
insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto, fotos_final) values (:sergio, current_date + 40, '10:00', '12:00', 'Marta G.', '611223344', array['00000000-0000-4000-8000-00000000000a/s2.jpg']);
with i as (
  insert into consentimientos (tatuador_id, reserva_id, reutiliza)
  select :sergio, (select id from reservas where fecha = current_date + 40 and cliente = 'Marta G.'),
         (select id from consentimientos where firmado_at is not null and datos ->> 'nombre' = 'Marta G.')
  returning 1)
select 'T41 reutiliza el firmado: ' || count(*) || '   (esperado 1)' from i;
select 'T42 el permiso de fotos vale en la sesión 2: ' || puede_publicar((select id from reservas where fecha = current_date + 40 and cliente = 'Marta G.')) || '   (esperado true)';
-- Reutilizar el de otra clienta (Marta, la primera) en esta cita: rechazado.
insert into consentimientos (tatuador_id, reserva_id, reutiliza)
select :sergio, (select id from reservas where cliente = 'Hoy'),
       (select id from consentimientos where firmado_at is not null and datos ->> 'nombre' = 'Marta García');
-- Un consentimiento nuevo de Marta G. sale con sus datos de la última vez.
insert into consentimientos (tatuador_id, reserva_id) select :sergio, id from reservas where cliente = 'Marta G.' and fecha = current_date + 20;
reset role;
select token as tk3 from consentimientos where firmado_at is null and reutiliza is null order by created_at desc limit 1 \gset
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select 'T43 datos rellenos: ' || (consentimiento_ver(:'tk3') -> 'previo' ->> 'nombre') || '   (esperado Marta G.)';
reset role;
select id as firmado_sergio from consentimientos where firmado_at is not null limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :u_josan, false);
-- Josan intenta reutilizar el de Sergio en una cita suya: rechazado.
insert into consentimientos (tatuador_id, reserva_id, reutiliza)
select :josan, (select id from reservas where tatuador_id = :josan limit 1), :'firmado_sergio';
reset role;

-- ================================================================== recepción ==
\set u_recep '''00000000-0000-4000-8000-0000000000e7'''
insert into auth.users (id, email) values (:u_recep, 'recepcion@test');
insert into recepcion (user_id) values (:u_recep);
set role authenticated;
select set_config('request.jwt.claim.sub', :u_recep, false);
select 'T44 recepción ve reservas de los dos: ' || count(distinct tatuador_id) || '   (esperado 2)' from reservas;
with i as (insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto, precio_cents) values (:josan, current_date + 30, '10:00', '12:00', 'Mostrador', '699888777', 9000) returning id)
select 'T45 recepción da cita a Josan: ' || count(*) || '   (esperado 1)' from i;
with i as (insert into pagos (reserva_id, tatuador_id, importe_cents, forma) select id, tatuador_id, 3000, 'bizum' from reservas where cliente = 'Mostrador' returning 1)
select 'T46 recepción cobra la señal: ' || count(*) || '   (esperado 1)' from i;
select 'T46b falta tras la señal: ' || falta_cents || '   (esperado 6000)' from reservas where cliente = 'Mostrador';
-- Un pago con el tatuador cambiado: rechazado.
insert into pagos (reserva_id, tatuador_id, importe_cents, forma) select id, :sergio, 100, 'efectivo' from reservas where cliente = 'Mostrador';
with i as (insert into consentimientos (tatuador_id, reserva_id) select tatuador_id, id from reservas where cliente = 'Mostrador' returning 1)
select 'T47 recepción prepara el consentimiento: ' || count(*) || '   (esperado 1)' from i;
select 'T48 recepción lee consentimientos firmados: ' || (count(*) > 0) || '   (esperado true)' from consentimientos where firmado_at is not null;
with u as (update horarios set abierto = false where tatuador_id = :josan and dia = 6 returning 1) select 'T49 recepción cierra el sábado de Josan: ' || count(*) || '   (esperado 1)' from u;
-- No es tatuador ni admin: no publica en la galería ni configura Telegram.
select 'T50 recepción no es tatuador: ' || coalesce(mi_tatuador()::text, 'nadie') || '   (esperado nadie)';
insert into galeria (tatuador_id, reserva_id, origen, ruta) select tatuador_id, id, 'x', tatuador_id || '/z.jpg' from reservas where cliente = 'Mostrador';
reset role;

-- ================================================================= seguridad ==
select 'T51 anon ejecuta enviar_telegram: ' || has_function_privilege('anon', 'public.enviar_telegram(bigint,text)', 'execute')
  || ' · resumen_diario: ' || has_function_privilege('anon', 'public.resumen_diario(boolean)', 'execute')
  || ' · configurar_telegram: ' || has_function_privilege('anon', 'public.configurar_telegram(text,text)', 'execute')
  || '   (esperado false · false · false)';
select 'T52 anon puede ver la ocupación y firmar: ' || has_function_privilege('anon', 'public.ocupacion(date,date)', 'execute')
  || ' · ' || has_function_privilege('anon', 'public.consentimiento_firmar(text,jsonb,text)', 'execute') || '   (esperado true · true)';
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
-- Escribir cliente_id a mano o cambiar la cita de tatuador: sin permiso.
update reservas set cliente_id = null where cliente = 'Marta G.';
update reservas set tatuador_id = :josan where cliente = 'Marta G.';
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
-- Spam: la misma persona dos veces seguidas.
insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (:josan, 'Spam', '633000000', 'idea idea', true);
insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad) values (:josan, 'Spam', '633000000', 'idea idea', true);
-- Fotos con rutas raras: rechazadas.
insert into solicitudes (tatuador_id, nombre, contacto, idea, acepta_privacidad, fotos) values (:josan, 'Ruta', '633000001', 'idea idea', true, array['00000000-0000-4000-8000-00000000000b/../x.jpg']);
-- Firmar con datos con forma rara: rechazado.
select consentimiento_firmar(:'tk3', '{"nombre": {"a": 1}, "dni": "1"}', 'data:image/png;base64,AAAA');
select 'T53 datos rellenos sin DNI completo: ' || coalesce(consentimiento_ver(:'tk3') -> 'previo' ->> 'dni', 'oculto') || ' · termina en ' || (consentimiento_ver(:'tk3') -> 'previo' ->> 'dni_final') || '   (esperado oculto · termina en 1234)';
reset role;
select 'T54 solicitudes de spam: ' || count(*) || '   (esperado 1)' from solicitudes where nombre = 'Spam';

-- ================================================= Bizum, avisos y regalos (0015) ==
select 'T55 anon ejecuta avisar / enviar_push: ' || has_function_privilege('anon', 'public.avisar(uuid,text,text,text,boolean)', 'execute')
  || ' · ' || has_function_privilege('anon', 'public.enviar_push(uuid,text,text,boolean)', 'execute')
  || ' · ve la señal: ' || has_function_privilege('anon', 'public.senal_ver(text)', 'execute') || '   (esperado false · false · ve la señal: true)';
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
select guardar_bizum('600 123 456');
select id as marta from reservas where cliente = 'Marta G.' order by fecha limit 1 \gset
select 'T56 Bizum de Sergio: ' || bizum_de(:sergio) || ' · el de Josan: ' || coalesce(bizum_de(:josan), 'oculto') || '   (esperado 600 123 456 · oculto)';
-- Un número raro: rechazado.
select guardar_bizum('llámame');
insert into senales (reserva_id, tatuador_id, importe_cents) select id, tatuador_id, 5000 from reservas where id = :'marta';
select 'T57 Sergio pide la señal: ' || count(*) || '   (esperado 1)' from senales;
-- Pedirla en una cita de Josan: rechazado.
insert into senales (reserva_id, tatuador_id, importe_cents) select id, tatuador_id, 5000 from reservas where tatuador_id = :josan limit 1;
select token as tks, id as senal from senales limit 1 \gset
select push_guardar('https://push.example/sergio', 'clave', 'auth');
select 'T58 avisos activados en su móvil: ' || push_activo('https://push.example/sergio') || '   (esperado true)';
-- La tabla de suscripciones no se lee directamente.
select count(*) from suscripciones_push;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select 'T59 el cliente ve: ' || (senal_ver(:'tks') ->> 'bizum') || ' · ' || (senal_ver(:'tks') ->> 'importe_cents') || ' · ' || (senal_ver(:'tks') ->> 'concepto')
  || '   (esperado 600 123 456 · 5000 · Señal Marta <fecha>)';
select 'T60 avisa del Bizum: ' || senal_avisar(:'tks') || ' · otra vez: ' || senal_avisar(:'tks') || '   (esperado true · false)';
-- anon no lee el Bizum de los tatuadores ni las tarjetas, ni activa avisos.
select bizum from tatuadores;
select count(*) from tarjetas_regalo;
select push_guardar('https://push.example/anon', 'a', 'b');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :u_sergio, false);
select senal_confirmar(:'senal');
select 'T61 señal confirmada: ' || p.forma || ' ' || p.importe_cents || ' · entregado ' || r.entregado_cents || '   (esperado bizum 5000 · entregado 5000)'
  from pagos p join reservas r on r.id = p.reserva_id join senales s on s.pago_id = p.id;
-- Confirmarla dos veces: rechazado.
select senal_confirmar(:'senal');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :u_recep, false);
insert into tarjetas_regalo (importe_cents, comprador, para, forma) values (10000, 'Ana', 'Pablo', 'efectivo');
select codigo as regalo from tarjetas_regalo limit 1 \gset
select 'T62 recepción vende una tarjeta: ' || (:'regalo' ~ '^[A-Z2-9]{4}-[A-Z2-9]{4}$') || ' · saldo ' || saldo_cents || '   (esperado true · saldo 10000)' from tarjetas_regalo;
-- El saldo no se escribe a mano.
update tarjetas_regalo set saldo_cents = 999999;
select set_config('request.jwt.claim.sub', :u_sergio, false);
insert into pagos (reserva_id, tatuador_id, importe_cents, forma, tarjeta_id)
  select r.id, r.tatuador_id, 6000, 'regalo', t.id from reservas r, tarjetas_regalo t where r.id = :'marta';
select 'T63 Sergio la canjea: ' || (select count(*) from pagos where forma = 'regalo') || ' · saldo ' || saldo_cents || '   (esperado 1 · saldo 4000)' from tarjetas_regalo;
-- Más de lo que queda: rechazado. Regalo sin tarjeta: rechazado.
insert into pagos (reserva_id, tatuador_id, importe_cents, forma, tarjeta_id)
  select r.id, r.tatuador_id, 5000, 'regalo', t.id from reservas r, tarjetas_regalo t where r.id = :'marta';
insert into pagos (reserva_id, tatuador_id, importe_cents, forma) select id, tatuador_id, 100, 'regalo' from reservas where id = :'marta';
delete from pagos where forma = 'regalo';
select 'T64 al quitar el pago vuelve el saldo: ' || saldo_cents || '   (esperado 10000)' from tarjetas_regalo;
update tarjetas_regalo set anulada = true;
insert into pagos (reserva_id, tatuador_id, importe_cents, forma, tarjeta_id)
  select r.id, r.tatuador_id, 1000, 'regalo', t.id from reservas r, tarjetas_regalo t where r.id = :'marta';
select 'T65 anulada no se canjea: ' || count(*) || '   (esperado 0)' from pagos where forma = 'regalo';
reset role;
select 'T66 resumen del día con avisos: ' || resumen_diario(true) || '   (esperado 1 o más)';
