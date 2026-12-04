-- Calco: lo público y los avisos, por estudio.
--
-- 1. tatuadores: color, estilo e instagram (para la web de cada estudio).
-- 2. Lo que lee el público (tatuadores, galería, horarios, cierres y dia_abierto)
--    es solo de estudios activos. La web pide siempre por estudio_id.
-- 3. estudio_publico(subdominio): los datos públicos de un estudio activo.
-- 4. ocupacion(estudio, desde, hasta) sustituye a la de sin estudio.
-- 5. Solicitudes: no se pide cita a un estudio inactivo, y el límite por
--    contacto cuenta solo las de ese estudio.
-- 6. Enlaces de consentimiento y de señal de un estudio inactivo:
--    {"error": "no_disponible"} y no se firma ni se avisa.
-- 7. Avisos: el mostrador recibe solo los de su estudio; el Telegram lleva el
--    nombre del estudio del tatuador; el resumen diario, solo de estudios activos.
-- 8. La responsable puede lo que recepción en aceptar_solicitud, senal_confirmar
--    y push_guardar.
--
-- (Las funciones security definer no pasan por las políticas restrictivas de
-- 0017: cada una comprueba aquí su estudio y que esté activo.)

-- ------------------------------------------------------------ 1. tatuadores --
alter table public.tatuadores
  add column color     text,
  add column estilo    text,
  add column instagram text;
grant select (estudio_id, color, estilo, instagram) on public.tatuadores to anon;
grant select (color, estilo, instagram) on public.tatuadores to authenticated;

-- ---------------------------------------------- 2. lecturas públicas --
-- ¿Existe ese estudio y está activo? (anon no puede leer estudios)
create function public.estudio_activo(p_estudio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from estudios where id = p_estudio and activo)
$$;
revoke execute on function public.estudio_activo(uuid) from public, anon, authenticated;
grant execute on function public.estudio_activo(uuid) to anon, authenticated;

drop policy "todos ven a los tatuadores" on public.tatuadores;
create policy "todos ven a los tatuadores" on public.tatuadores
  for select to anon, authenticated using (public.estudio_activo(estudio_id));
-- (la superadministración ve también los de estudios inactivos)
create policy "superadmin ve a los tatuadores" on public.tatuadores
  for select to authenticated using (public.es_superadmin());

drop policy "todos ven la galería" on public.galeria;
create policy "todos ven la galería" on public.galeria
  for select to anon, authenticated using (public.estudio_activo(estudio_id));
grant select (estudio_id) on public.galeria to anon;

drop policy "todos ven los horarios" on public.horarios;
create policy "todos ven los horarios" on public.horarios
  for select to anon, authenticated using (public.estudio_activo(estudio_id));

drop policy "todos ven los cierres" on public.cierres;
create policy "todos ven los cierres" on public.cierres
  for select to anon, authenticated using (public.estudio_activo(estudio_id));
grant select (estudio_id) on public.cierres to anon;

-- Un tatuador de un estudio inactivo (o que no existe) no abre ningún día.
create or replace function public.dia_abierto(p_tatuador uuid, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tatuadores t join estudios e on e.id = t.estudio_id where t.id = p_tatuador and e.activo)
     and coalesce((select abierto from horarios where tatuador_id = p_tatuador and dia = extract(isodow from p_fecha)), true)
     and not exists (select 1 from cierres where tatuador_id = p_tatuador and p_fecha between desde and hasta)
$$;

-- ------------------------------------------------------ 3. estudio_publico --
-- Lo que necesita la web de <subdominio>.calco.app; null si no existe o está inactivo.
-- Tatuadores dados de alta: desde «alta» y hasta el día antes de «baja».
create function public.estudio_publico(p_subdominio text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id, 'subdominio', e.subdominio, 'nombre', e.nombre, 'nombre_corto', e.nombre_corto,
    'direccion', e.direccion, 'ciudad', e.ciudad, 'region', e.region, 'normativa', e.normativa,
    'telefono', e.telefono, 'instagram', e.instagram, 'mapa', e.mapa, 'titular', e.titular, 'nif', e.nif,
    'resenas', e.resenas, 'logo', e.logo, 'color_principal', e.color_principal,
    'color_secundario', e.color_secundario, 'fondo', e.fondo, 'modulos', e.modulos,
    'tatuadores', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'slug', t.slug, 'nombre', t.nombre, 'color', t.color,
                                          'estilo', t.estilo, 'instagram', t.instagram) order by t.orden, t.nombre)
      from tatuadores t
      where t.estudio_id = e.id and t.alta <= current_date and (t.baja is null or t.baja > current_date)), '[]'))
  from estudios e
  where e.subdominio = lower(trim(p_subdominio)) and e.activo
$$;
revoke execute on function public.estudio_publico(text) from public, anon, authenticated;
grant execute on function public.estudio_publico(text) to anon, authenticated;

-- ------------------------------------------------------------ 4. ocupacion --
-- Qué horas están ocupadas en un estudio (activo). Máximo ~2 meses por llamada.
drop function public.ocupacion(date, date);
create function public.ocupacion(p_estudio uuid, desde date, hasta date)
returns table (tatuador_id uuid, fecha date, inicio time, fin time)
language sql stable security definer set search_path = public as $$
  select r.tatuador_id, r.fecha, r.inicio, r.fin
  from reservas r
  where r.estudio_id = p_estudio
    and exists (select 1 from estudios e where e.id = p_estudio and e.activo)
    and r.fecha between desde and hasta
    and hasta - desde <= 62
  order by r.fecha, r.inicio
$$;
revoke execute on function public.ocupacion(uuid, date, date) from public, anon, authenticated;
grant execute on function public.ocupacion(uuid, date, date) to anon, authenticated;

-- ---------------------------------------------------------- 5. solicitudes --
-- (estudio_id ya lo ha puesto el trigger)
drop policy "cualquiera pide cita" on public.solicitudes;
create policy "cualquiera pide cita" on public.solicitudes
  for insert to anon, authenticated
  with check (
    estado = 'pendiente' and reserva_id is null and acepta_privacidad
    and public.estudio_activo(estudio_id)
    and (fecha_preferida is null
         or (fecha_preferida >= current_date and public.dia_abierto(tatuador_id, fecha_preferida)))
    and not exists (select 1 from unnest(fotos) f
                    where f !~ ('^' || estudio_id::text || '/' || tatuador_id::text || '/[0-9a-f-]{36}\.jpg$'))
  );

-- El mismo contacto puede pedir cita en dos estudios. (Va después del trigger
-- solicitudes_estudio, por orden alfabético: estudio_id ya está puesto.)
create or replace function public.limite_solicitudes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from solicitudes where contacto = new.contacto and estudio_id = new.estudio_id
                                         and created_at > now() - interval '10 minutes')
     or (select count(*) from solicitudes where tatuador_id = new.tatuador_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Demasiadas solicitudes seguidas' using errcode = '54000';
  end if;
  return new;
end
$$;

-- ------------------------------------------- 6. enlaces de un estudio inactivo --
create or replace function public.consentimiento_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not e.activo then '{"error": "no_disponible"}'::jsonb else jsonb_build_object(
    'tatuador', t.nombre,
    'fecha', r.fecha,
    'cliente', r.cliente,
    'firmado', c.firmado_at is not null,
    'previo', case when c.firmado_at is null and c.reutiliza is null and c.cliente_id is not null
                    and exists (select 1 from clientes k where k.id = c.cliente_id and k.clave not like 'nombre:%') then (
      select jsonb_build_object('nombre', p.datos -> 'nombre',
                                'dni_final', right(p.datos ->> 'dni', 4),
                                'nacimiento', p.datos -> 'nacimiento', 'telefono', p.datos -> 'telefono',
                                'tutor', case when p.datos -> 'tutor' is null or jsonb_typeof(p.datos -> 'tutor') <> 'object' then null
                                              else jsonb_build_object('nombre', p.datos -> 'tutor' -> 'nombre', 'relacion', p.datos -> 'tutor' -> 'relacion') end)
      from consentimientos p
      where p.cliente_id = c.cliente_id and p.tatuador_id = c.tatuador_id and p.firmado_at is not null
      order by p.firmado_at desc limit 1) end
  ) end
  from consentimientos c
  join tatuadores t on t.id = c.tatuador_id
  join estudios e on e.id = c.estudio_id
  left join reservas r on r.id = c.reserva_id
  where c.token = p_token and (c.firmado_at is not null or c.created_at > now() - interval '30 days')
$$;

-- Devuelve jsonb: true (firmado), false (ya firmado o caducado) o {"error": "no_disponible"}.
drop function public.consentimiento_firmar(text, jsonb, text);
create function public.consentimiento_firmar(p_token text, p_datos jsonb, p_firma text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c consentimientos;
begin
  if exists (select 1 from consentimientos k join estudios e on e.id = k.estudio_id where k.token = p_token and not e.activo) then
    return '{"error": "no_disponible"}';
  end if;
  if jsonb_typeof(p_datos) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_datos) k where k not in
          ('version', 'nombre', 'dni', 'nacimiento', 'telefono', 'tutor', 'zona', 'descripcion', 'salud', 'salud_detalle', 'fotos'))
     or jsonb_typeof(p_datos -> 'nombre') is distinct from 'string' or jsonb_typeof(p_datos -> 'dni') is distinct from 'string'
     or jsonb_typeof(coalesce(p_datos -> 'version', '0')) <> 'number'
     or jsonb_typeof(coalesce(p_datos -> 'salud', '[]')) <> 'array'
     or exists (select 1 from jsonb_array_elements(coalesce(p_datos -> 'salud', '[]')) e where jsonb_typeof(e) <> 'string')
     or jsonb_typeof(coalesce(p_datos -> 'fotos', 'false')) <> 'boolean'
     or jsonb_typeof(coalesce(p_datos -> 'tutor', 'null')) not in ('object', 'null')
     or exists (select 1 from jsonb_each(p_datos) e where e.key in ('nacimiento', 'telefono', 'zona', 'descripcion', 'salud_detalle')
                and jsonb_typeof(e.value) not in ('string', 'null')) then
    raise exception 'Datos no válidos';
  end if;
  if trim(p_datos ->> 'nombre') = '' or trim(p_datos ->> 'dni') = '' then
    raise exception 'Faltan el nombre o el DNI';
  end if;
  if p_firma is null or p_firma not like 'data:image/png;base64,%' or length(p_firma) > 400000 then
    raise exception 'Firma no válida';
  end if;
  if length(p_datos::text) > 20000 then
    raise exception 'Datos demasiado largos';
  end if;

  update consentimientos set datos = p_datos, firma = p_firma, firmado_at = now()
  where token = p_token and firmado_at is null and reutiliza is null and created_at > now() - interval '30 days'
  returning * into c;
  if not found then return 'false'; end if;

  perform avisar(c.tatuador_id, 'Consentimiento firmado', (p_datos ->> 'nombre') || ' ha firmado el consentimiento informado.',
    (p_datos ->> 'nombre') || ' ha firmado el consentimiento informado. Lo tienes en su ficha del panel.');
  return 'true';
end
$$;
revoke execute on function public.consentimiento_firmar(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.consentimiento_firmar(text, jsonb, text) to anon, authenticated;

create or replace function public.senal_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not e.activo then '{"error": "no_disponible"}'::jsonb else jsonb_build_object(
    'tatuador', t.nombre, 'bizum', t.bizum, 'importe_cents', s.importe_cents,
    'fecha', r.fecha, 'inicio', r.inicio, 'fin', r.fin,
    'concepto', 'Señal ' || coalesce(nullif(split_part(trim(r.cliente), ' ', 1), ''), 'tatuaje') || ' ' || to_char(r.fecha, 'DD/MM'),
    'avisada', s.avisada_at is not null, 'pagada', s.pago_id is not null) end
  from senales s join reservas r on r.id = s.reserva_id join tatuadores t on t.id = s.tatuador_id
  join estudios e on e.id = s.estudio_id
  where s.token = p_token
$$;

-- Devuelve jsonb: true (avisada ahora), false (ya avisada o pagada) o {"error": "no_disponible"}.
drop function public.senal_avisar(text);
create function public.senal_avisar(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s senales;
  quien text;
  cuanto text;
begin
  if exists (select 1 from senales k join estudios e on e.id = k.estudio_id where k.token = p_token and not e.activo) then
    return '{"error": "no_disponible"}';
  end if;
  update senales set avisada_at = now() where token = p_token and avisada_at is null and pago_id is null returning * into s;
  if not found then return 'false'; end if;
  select coalesce(nullif(trim(cliente), ''), 'Un cliente') into quien from reservas where id = s.reserva_id;
  cuanto := replace(replace(to_char(s.importe_cents / 100.0, 'FM999990.00'), '.', ','), ',00', '') || ' €';
  perform avisar(s.tatuador_id, 'Señal por Bizum', quien || ' dice que ha enviado la señal de ' || cuanto || '. Compruébalo y confírmala en la cita.',
    quien || ' dice que ha enviado la señal de ' || cuanto || ' por Bizum. Compruébalo en tu banco y confírmala en la cita: ' || web_panel(s.estudio_id));
  return 'true';
end
$$;
revoke execute on function public.senal_avisar(text) from public, anon, authenticated;
grant execute on function public.senal_avisar(text) to anon, authenticated;

-- ---------------------------------------------------------------- 7. avisos --
-- El mostrador (recepción y responsable) recibe solo los avisos de su estudio.
create or replace function public.enviar_push(p_tatuador uuid, p_titulo text, p_texto text, p_mostrador boolean default true) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  cfg push_config;
  subs jsonb;
begin
  select * into cfg from push_config;
  if cfg is null then return; end if;
  select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) into subs
  from suscripciones_push
  where tatuador_id = p_tatuador
     or (p_mostrador and mostrador and estudio_id = (select estudio_id from tatuadores where id = p_tatuador));
  if subs is null then return; end if;
  perform net.http_post(
    url := cfg.url,
    body := jsonb_build_object('subs', subs, 'titulo', p_titulo, 'texto', p_texto, 'url', '/panel/'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso-secreto', cfg.secreto)
  );
exception when others then
  null;  -- un aviso que falla nunca debe impedir lo demás
end
$$;

-- El bot de Telegram es de toda la plataforma: cada mensaje dice de qué estudio es.
create or replace function public.avisar(p_tatuador uuid, p_titulo text, p_texto text, p_telegram text, p_mostrador boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform enviar_telegram((select telegram_chat_id from tatuadores where id = p_tatuador),
    p_telegram || chr(10) || chr(10) || '— ' || (select e.nombre from estudios e join tatuadores t on t.estudio_id = e.id where t.id = p_tatuador));
  perform enviar_push(p_tatuador, p_titulo, p_texto, p_mostrador);
end
$$;

-- Resumen del día: solo los tatuadores de estudios activos (igual que en 0016).
create or replace function public.resumen_diario(p_forzar boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare
  ahora timestamp := now() at time zone 'Europe/Madrid';
  hoy date := ahora::date;
  t record;
  r record;
  texto text;
  manana text;
  cuerpo text;
  enviados int := 0;
begin
  if not p_forzar and extract(hour from ahora) <> 8 then return 0; end if;

  for t in select tt.id, tt.nombre, tt.estudio_id from tatuadores tt join estudios e on e.id = tt.estudio_id
           where e.activo
             and (tt.telegram_chat_id is not null or exists (select 1 from suscripciones_push s where s.tatuador_id = tt.id)) loop
    texto := '';
    for r in
      select re.inicio, re.fin, coalesce(nullif(re.cliente, ''), 'Sin nombre') cliente, re.falta_cents, re.precio_cents,
             (select max(coalesce(c.firmado_at, p.firmado_at)) from consentimientos c left join consentimientos p on p.id = c.reutiliza where c.reserva_id = re.id) firmado,
             exists (select 1 from consentimientos c where c.reserva_id = re.id) preparado
      from reservas re where re.tatuador_id = t.id and re.fecha = hoy order by re.inicio
    loop
      texto := texto || chr(10) || '· ' ||
        case when r.fin = '24:00' then 'Todo el día' else to_char(r.inicio, 'HH24:MI') || '–' || to_char(r.fin, 'HH24:MI') end ||
        ' ' || r.cliente ||
        case when r.precio_cents is null then ' — sin precio'
             when r.falta_cents > 0 then ' — falta ' || replace(replace(to_char(r.falta_cents / 100.0, 'FM999990.00'), '.', ','), ',00', '') || ' €'
             else ' — pagado' end ||
        case when r.firmado is not null then '' when r.preparado then ' — consentimiento sin firmar' else ' — sin consentimiento' end;
    end loop;

    select string_agg(coalesce(nullif(re.cliente, ''), 'Sin nombre') || ' (' || to_char(re.inicio, 'HH24:MI') || ')', ', ' order by re.inicio) into manana
    from reservas re
    where re.tatuador_id = t.id and re.fecha = hoy + 1
      and not exists (select 1 from consentimientos c where c.reserva_id = re.id and (c.firmado_at is not null or c.reutiliza is not null));

    if texto = '' and manana is null then continue; end if;

    cuerpo := case when texto = '' then 'Hoy no tienes citas.' else 'Hoy tienes:' || texto end ||
      case when manana is null then '' else chr(10) || chr(10) || 'Mañana aún no han firmado el consentimiento: ' || manana || '. Mándales el enlace desde la cita.' end;
    perform avisar(t.id, 'Buenos días, ' || t.nombre, cuerpo,
      'Buenos días, ' || t.nombre || '.' || chr(10) || cuerpo || chr(10) || chr(10) || 'Tu panel: ' || web_panel(t.estudio_id), false);
    enviados := enviados + 1;
  end loop;
  return enviados;
end
$$;
-- (telegram_comprobar ya usa el nombre del estudio del tatuador desde 0016.)

-- ----------------------------------------------------- 8. la responsable --
-- (security invoker: las políticas ya limitan la solicitud a su estudio)
create or replace function public.aceptar_solicitud(
  p_solicitud uuid, p_fecha date, p_inicio time, p_fin time, p_nota text default '',
  p_precio_cents int default null, p_entregado_cents int default 0, p_forma text default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  s solicitudes;
  nueva uuid;
begin
  select * into s from solicitudes
  where id = p_solicitud and (tatuador_id = mi_tatuador() or es_recepcion() or es_responsable()) and estado = 'pendiente'
  for update;
  if not found then
    raise exception 'La solicitud no existe, no es tuya o ya está contestada';
  end if;

  insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto, nota, precio_cents, fotos)
  values (s.tatuador_id, p_fecha, p_inicio, p_fin, s.nombre, s.contacto,
          coalesce(nullif(p_nota, ''), s.idea), p_precio_cents, s.fotos)
  returning id into nueva;

  if coalesce(p_entregado_cents, 0) > 0 then
    insert into pagos (reserva_id, tatuador_id, importe_cents, forma)
    values (nueva, s.tatuador_id, p_entregado_cents, p_forma);
  end if;

  update solicitudes set estado = 'aceptada', reserva_id = nueva where id = s.id;
  return nueva;
end
$$;

create or replace function public.senal_confirmar(p_senal uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s senales;
  pago uuid;
begin
  select * into s from senales where id = p_senal and pago_id is null and estudio_id = mi_estudio()
    and (tatuador_id = mi_tatuador() or es_recepcion() or es_responsable()) for update;
  if not found then raise exception 'La señal no existe o ya está confirmada'; end if;
  insert into pagos (reserva_id, tatuador_id, importe_cents, forma)
  values (s.reserva_id, s.tatuador_id, s.importe_cents, 'bizum') returning id into pago;
  update senales set pago_id = pago, avisada_at = coalesce(avisada_at, now()) where id = s.id;
end
$$;

-- La responsable recibe, como recepción, los avisos del mostrador de su estudio.
create or replace function public.push_guardar(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or (mi_tatuador() is null and not es_recepcion() and not es_responsable()) then
    raise exception 'Solo el equipo del estudio activa los avisos';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'Suscripción no válida';
  end if;
  delete from suscripciones_push where endpoint = p_endpoint;
  insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id, mostrador)
  values (p_endpoint, p_p256dh, p_auth, auth.uid(), mi_tatuador(), es_recepcion() or es_responsable());
end
$$;
