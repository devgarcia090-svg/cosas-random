-- Fotos de referencia en las solicitudes (almacén privado) y aceptación de la
-- política de privacidad.

-- ---------------------------------------------------------------- columnas --
alter table public.solicitudes
  add column fotos text[] not null default '{}' check (cardinality(fotos) <= 3),
  add column acepta_privacidad boolean not null default false;

alter table public.reservas
  add column fotos text[] not null default '{}';

grant insert (fotos, acepta_privacidad) on public.solicitudes to anon, authenticated;

-- La solicitud tiene que aceptar la privacidad, y sus fotos tienen que estar en
-- la carpeta de su tatuador.
drop policy "cualquiera pide cita" on public.solicitudes;
create policy "cualquiera pide cita" on public.solicitudes
  for insert to anon, authenticated
  with check (
    estado = 'pendiente' and reserva_id is null and acepta_privacidad
    and (fecha_preferida is null
         or (fecha_preferida >= current_date and public.dia_abierto(tatuador_id, fecha_preferida)))
    and not exists (select 1 from unnest(fotos) f where f not like tatuador_id::text || '/%')
  );

-- ------------------------------------------------------------ almacén -------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('referencias', 'referencias', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Cualquiera sube a la carpeta de un tatuador que exista; no puede leer nada.
create policy "referencias: subir" on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'referencias'
    and (storage.foldername(name))[1] in (select id::text from public.tatuadores)
  );

-- Solo el tatuador de esa carpeta (y la administración) las ve.
create policy "referencias: ver" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'referencias'
    and ((storage.foldername(name))[1] = public.mi_tatuador()::text or public.es_admin())
  );

-- --------------------------------------------- dar cita conserva las fotos --
create or replace function public.aceptar_solicitud(
  p_solicitud uuid, p_fecha date, p_inicio time, p_fin time, p_nota text default '',
  p_precio_cents int default null, p_entregado_cents int default 0
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  s solicitudes;
  nueva uuid;
begin
  select * into s from solicitudes
  where id = p_solicitud and tatuador_id = mi_tatuador() and estado = 'pendiente'
  for update;
  if not found then
    raise exception 'La solicitud no existe, no es tuya o ya está contestada';
  end if;

  insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto, nota,
                        precio_cents, entregado_cents, fotos)
  values (s.tatuador_id, p_fecha, p_inicio, p_fin, s.nombre, s.contacto,
          coalesce(nullif(p_nota, ''), s.idea), p_precio_cents, coalesce(p_entregado_cents, 0), s.fotos)
  returning id into nueva;

  update solicitudes set estado = 'aceptada', reserva_id = nueva where id = s.id;
  return nueva;
end
$$;

-- ------------------------------------------- el aviso dice si trae fotos ----
create or replace function public.avisar_solicitud() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  chat bigint;
begin
  select telegram_chat_id into chat from tatuadores where id = new.tatuador_id;
  perform enviar_telegram(chat,
    'Nueva solicitud de cita' || chr(10) || chr(10) ||
    'Nombre: ' || new.nombre || chr(10) ||
    'Contacto: ' || new.contacto || chr(10) ||
    'Idea: ' || left(new.idea, 400) || chr(10) ||
    'Prefiere: ' || coalesce(to_char(new.fecha_preferida, 'DD/MM/YYYY'), 'sin fecha') ||
      case when new.franja <> 'indiferente' then ', por la ' || new.franja else '' end || chr(10) ||
    case when cardinality(new.fotos) > 0
      then 'Fotos de referencia: ' || cardinality(new.fotos) || ' (míralas en el panel)' || chr(10) else '' end ||
    chr(10) || 'Contéstala en tu panel: https://origin-tattoo.pages.dev/panel/');
  return new;
end
$$;
