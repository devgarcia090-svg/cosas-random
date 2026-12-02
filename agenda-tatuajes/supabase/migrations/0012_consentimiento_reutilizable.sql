-- Un consentimiento por tatuaje, sin volver a escribirlo todo:
--  1) Si el cliente ya firmó antes, el formulario sale con sus datos rellenos
--     (nombre, DNI, nacimiento, teléfono y tutor); la salud la contesta de nuevo.
--  2) En la siguiente sesión de la misma pieza, el tatuador puede reutilizar el
--     consentimiento ya firmado: la cita queda cubierta sin que el cliente firme.

alter table public.consentimientos
  add column reutiliza uuid references public.consentimientos (id) on delete restrict;
grant insert (reutiliza) on public.consentimientos to authenticated;

-- Reutilizar solo uno firmado, propio y del mismo cliente que la cita.
drop policy "cada uno prepara consentimientos de sus citas" on public.consentimientos;
create policy "cada uno prepara consentimientos de sus citas" on public.consentimientos
  for insert to authenticated
  with check (
    tatuador_id = public.mi_tatuador() and firmado_at is null
    and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = public.mi_tatuador())
    and (reutiliza is null or exists (
      -- (dentro de la subconsulta, «consentimientos.» es la fila nueva y «p.» la que se reutiliza)
      select 1 from public.consentimientos p join public.reservas r on r.id = consentimientos.reserva_id
      where p.id = consentimientos.reutiliza and p.firmado_at is not null and p.tatuador_id = public.mi_tatuador()
        and p.cliente_id is not null and p.cliente_id = r.cliente_id))
  );

-- El enlace del cliente devuelve sus datos de la última vez (solo mientras no ha firmado).
create or replace function public.consentimiento_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tatuador', t.nombre,
    'fecha', r.fecha,
    'cliente', r.cliente,
    'firmado', c.firmado_at is not null,
    'previo', case when c.firmado_at is null and c.reutiliza is null and c.cliente_id is not null then (
      select jsonb_build_object('nombre', p.datos -> 'nombre', 'dni', p.datos -> 'dni', 'nacimiento', p.datos -> 'nacimiento',
                                'telefono', p.datos -> 'telefono', 'tutor', p.datos -> 'tutor')
      from consentimientos p
      where p.cliente_id = c.cliente_id and p.tatuador_id = c.tatuador_id and p.firmado_at is not null
      order by p.firmado_at desc limit 1) end
  )
  from consentimientos c
  join tatuadores t on t.id = c.tatuador_id
  left join reservas r on r.id = c.reserva_id
  where c.token = p_token
$$;

-- Uno que reutiliza otro no se firma por el enlace.
create or replace function public.consentimiento_firmar(p_token text, p_datos jsonb, p_firma text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c consentimientos;
  chat bigint;
begin
  if coalesce(trim(p_datos ->> 'nombre'), '') = '' or coalesce(trim(p_datos ->> 'dni'), '') = '' then
    raise exception 'Faltan el nombre o el DNI';
  end if;
  if p_firma is null or p_firma not like 'data:image/png;base64,%' or length(p_firma) > 400000 then
    raise exception 'Firma no válida';
  end if;
  if length(p_datos::text) > 20000 then
    raise exception 'Datos demasiado largos';
  end if;

  update consentimientos set datos = p_datos, firma = p_firma, firmado_at = now()
  where token = p_token and firmado_at is null and reutiliza is null
  returning * into c;
  if not found then return false; end if;

  select telegram_chat_id into chat from tatuadores where id = c.tatuador_id;
  perform enviar_telegram(chat, (p_datos ->> 'nombre') || ' ha firmado el consentimiento informado. Lo tienes en su ficha del panel.');
  return true;
end
$$;

-- El permiso de fotos vale también desde el consentimiento reutilizado.
create or replace function public.puede_publicar(p_reserva uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from consentimientos c
    join reservas r on r.id = c.reserva_id
    left join consentimientos p on p.id = c.reutiliza
    where c.reserva_id = p_reserva and r.tatuador_id = mi_tatuador()
      and coalesce(c.firmado_at, p.firmado_at) is not null
      and (coalesce(c.datos, p.datos) ->> 'fotos')::boolean
  )
$$;

-- El resumen diario cuenta como firmada la cita cubierta por uno reutilizado.
create or replace function public.resumen_diario(p_forzar boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare
  ahora timestamp := now() at time zone 'Europe/Madrid';
  hoy date := ahora::date;
  t record;
  r record;
  texto text;
  manana text;
  enviados int := 0;
begin
  if not p_forzar and extract(hour from ahora) <> 8 then return 0; end if;

  for t in select id, nombre, telegram_chat_id from tatuadores where telegram_chat_id is not null loop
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

    perform enviar_telegram(t.telegram_chat_id,
      'Buenos días, ' || t.nombre || '.' || chr(10) ||
      case when texto = '' then 'Hoy no tienes citas.' else 'Hoy tienes:' || texto end ||
      case when manana is null then '' else chr(10) || chr(10) || 'Mañana aún no han firmado el consentimiento: ' || manana || '. Mándales el enlace desde la cita.' end ||
      chr(10) || chr(10) || 'Tu panel: https://origin-tattoo.pages.dev/panel/');
    enviados := enviados + 1;
  end loop;
  return enviados;
end
$$;
