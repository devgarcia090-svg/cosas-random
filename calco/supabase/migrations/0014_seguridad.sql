-- Auditoría de seguridad (diciembre 2026).
--
-- 1. Funciones: Supabase concede EXECUTE a anon y authenticated en cada función
--    nueva de public, y quitárselo a PUBLIC no basta. Se retira a todas las
--    nuestras (no a las de extensiones) y se concede solo lo necesario.
-- 2. Galería: el archivo público solo se puede subir si antes existe su fila
--    (que es donde se comprueba el permiso de fotos del consentimiento).
-- 3. Reservas: permisos por columnas; nadie escribe a mano cliente_id ni cambia
--    una cita de tatuador (romperían consentimientos, pagos y permisos de fotos).
-- 4. Solicitudes: límite contra envíos masivos y rutas de fotos estrictas.
-- 5. Consentimiento: el enlace caduca a los 30 días, los datos rellenos solo se
--    ofrecen si el cliente se reconoce por teléfono o Instagram (no por nombre)
--    y el DNI va enmascarado; los datos firmados se validan.

-- ------------------------------------------------------------- 1. funciones --
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- Público (agenda, pedir cita, firmar el consentimiento con su enlace).
grant execute on function public.ocupacion(date, date), public.dia_abierto(uuid, date),
  public.consentimiento_ver(text), public.consentimiento_firmar(text, jsonb, text) to anon, authenticated;
-- Con sesión (las políticas las evalúan con el rol de quien consulta).
grant execute on function public.mi_tatuador(), public.es_admin(), public.es_recepcion(), public.puede_publicar(uuid),
  public.aceptar_solicitud(uuid, date, time, time, text, int, int, text), public.configurar_telegram(text, text),
  public.telegram_estado(), public.telegram_buscar(), public.telegram_comprobar(bigint), public.telegram_desconectar()
  to authenticated;
-- enviar_telegram, resumen_diario, clave_cliente y las funciones de trigger: solo internas.

-- --------------------------------------------------------------- 2. galería --
drop policy "galeria: subir" on storage.objects;
create policy "galeria: subir" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'galeria' and (storage.foldername(name))[1] = public.mi_tatuador()::text
    and exists (select 1 from public.galeria g where g.ruta = objects.name and g.tatuador_id = public.mi_tatuador())
  );

-- --------------------------------------------------------------- 3. reservas --
revoke insert, update on public.reservas from authenticated;
grant insert (tatuador_id, fecha, inicio, fin, cliente, contacto, nota, precio_cents, fotos, fotos_final)
  on public.reservas to authenticated;
grant update (fecha, inicio, fin, cliente, contacto, nota, precio_cents, fotos_final, cuidados_at, seguimiento_at)
  on public.reservas to authenticated;

-- ------------------------------------------------------------ 4. solicitudes --
create function public.limite_solicitudes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from solicitudes where contacto = new.contacto and created_at > now() - interval '10 minutes')
     or (select count(*) from solicitudes where tatuador_id = new.tatuador_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Demasiadas solicitudes seguidas' using errcode = '54000';
  end if;
  return new;
end
$$;
revoke execute on function public.limite_solicitudes() from public, anon, authenticated;
create trigger solicitudes_limite before insert on public.solicitudes
  for each row execute function public.limite_solicitudes();

drop policy "cualquiera pide cita" on public.solicitudes;
create policy "cualquiera pide cita" on public.solicitudes
  for insert to anon, authenticated
  with check (
    estado = 'pendiente' and reserva_id is null and acepta_privacidad
    and (fecha_preferida is null
         or (fecha_preferida >= current_date and public.dia_abierto(tatuador_id, fecha_preferida)))
    and not exists (select 1 from unnest(fotos) f where f !~ ('^' || tatuador_id::text || '/[0-9a-f-]{36}\.jpg$'))
  );

-- --------------------------------------------------------- 5. consentimiento --
create or replace function public.consentimiento_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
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
  )
  from consentimientos c
  join tatuadores t on t.id = c.tatuador_id
  left join reservas r on r.id = c.reserva_id
  where c.token = p_token and (c.firmado_at is not null or c.created_at > now() - interval '30 days')
$$;

create or replace function public.consentimiento_firmar(p_token text, p_datos jsonb, p_firma text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c consentimientos;
  chat bigint;
begin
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
  if not found then return false; end if;

  select telegram_chat_id into chat from tatuadores where id = c.tatuador_id;
  perform enviar_telegram(chat, (p_datos ->> 'nombre') || ' ha firmado el consentimiento informado. Lo tienes en su ficha del panel.');
  return true;
end
$$;
revoke execute on function public.consentimiento_ver(text), public.consentimiento_firmar(text, jsonb, text) from public;
grant execute on function public.consentimiento_ver(text), public.consentimiento_firmar(text, jsonb, text) to anon, authenticated;
