-- Calco: un tatuador de baja desaparece de lo público, y al quitar una cuenta se van sus avisos.
--
-- Un tatuador está de alta desde «alta» y hasta el día antes de «baja» (0016, 0018).
-- Hasta ahora solo estudio_publico() lo miraba. Ahora, si no está de alta hoy:
--   - no sale en galeria_publica, horarios_publicos ni cierres_publicos (0020);
--   - su carpeta de Storage no vale (carpeta_valida, 0017);
--   - no abre ningún día (dia_abierto, 0018), ni admite solicitudes, con o sin fecha;
--   - su cuenta deja de ser tatuador (mi_tatuador() es null, como con el estudio inactivo).
-- Con baja futura sigue en la web hasta el día antes, pero dia_abierto() es false
-- desde la baja: no se puede pedir cita para esos días.
-- Además, al borrar una fila de miembros se borran las suscripciones push de esa cuenta.

-- ------------------------------------------------------------------ de_alta --
create function public.de_alta(p_alta date, p_baja date, p_dia date default current_date) returns boolean
language sql immutable as $$
  select p_alta <= p_dia and (p_baja is null or p_baja > p_dia)
$$;

-- ¿Existe el tatuador y está de alta hoy? (security definer: anon no lee tatuadores.)
create function public.tatuador_de_alta(p_tatuador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tatuadores t where t.id = p_tatuador and de_alta(t.alta, t.baja))
$$;
revoke execute on function public.tatuador_de_alta(uuid) from public;
grant execute on function public.tatuador_de_alta(uuid) to anon, authenticated;

-- ------------------------------------------------------- funciones públicas --
create or replace function public.galeria_publica(p_estudio uuid)
returns table (id uuid, tatuador_id uuid, ruta text, titulo text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.tatuador_id, g.ruta, g.titulo, g.created_at
  from galeria g join estudios e on e.id = g.estudio_id join tatuadores t on t.id = g.tatuador_id
  where g.estudio_id = p_estudio and e.activo and de_alta(t.alta, t.baja)
  order by g.created_at desc
$$;

create or replace function public.horarios_publicos(p_estudio uuid)
returns table (tatuador_id uuid, dia smallint, abierto boolean, abre time, cierra time)
language sql stable security definer set search_path = public as $$
  select h.tatuador_id, h.dia, h.abierto, h.abre, h.cierra
  from horarios h join estudios e on e.id = h.estudio_id join tatuadores t on t.id = h.tatuador_id
  where h.estudio_id = p_estudio and e.activo and de_alta(t.alta, t.baja)
$$;

-- (current_date va en UTC, como mucho un día por detrás de Madrid: sobra alguno, no falta.)
create or replace function public.cierres_publicos(p_estudio uuid)
returns table (id uuid, tatuador_id uuid, desde date, hasta date)
language sql stable security definer set search_path = public as $$
  select c.id, c.tatuador_id, c.desde, c.hasta
  from cierres c join estudios e on e.id = c.estudio_id join tatuadores t on t.id = c.tatuador_id
  where c.estudio_id = p_estudio and e.activo and c.hasta >= current_date and de_alta(t.alta, t.baja)
  order by c.desde
$$;

create or replace function public.estudio_publico(p_subdominio text) returns jsonb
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
      where t.estudio_id = e.id and de_alta(t.alta, t.baja)), '[]'))
  from estudios e
  where e.subdominio = lower(trim(p_subdominio)) and e.activo
$$;

-- ¿Es <estudio_id>/<tatuador_id>/ la carpeta de un tatuador de alta de ese estudio, y está activo?
create or replace function public.carpeta_valida(p_ruta text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tatuadores t join estudios e on e.id = t.estudio_id
                 where e.activo and e.id::text = (storage.foldername(p_ruta))[1]
                   and t.id::text = (storage.foldername(p_ruta))[2]
                   and de_alta(t.alta, t.baja))
$$;

-- No abre si el estudio está inactivo, si no está de alta hoy o si ese día ya no lo está.
create or replace function public.dia_abierto(p_tatuador uuid, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tatuadores t join estudios e on e.id = t.estudio_id
                 where t.id = p_tatuador and e.activo and de_alta(t.alta, t.baja) and de_alta(t.alta, t.baja, p_fecha))
     and coalesce((select abierto from horarios where tatuador_id = p_tatuador and dia = extract(isodow from p_fecha)), true)
     and not exists (select 1 from cierres where tatuador_id = p_tatuador and p_fecha between desde and hasta)
$$;

-- -------------------------------------------------------------- mi_tatuador --
create or replace function public.mi_tatuador() returns uuid
language sql stable security definer set search_path = public as $$
  select m.tatuador_id from miembros m join estudios e on e.id = m.estudio_id join tatuadores t on t.id = m.tatuador_id
  where m.user_id = auth.uid() and m.rol = 'tatuador' and e.activo and de_alta(t.alta, t.baja)
$$;

-- -------------------------------------------------------------- solicitudes --
-- (estudio_id ya lo ha puesto el trigger)
drop policy "cualquiera pide cita" on public.solicitudes;
create policy "cualquiera pide cita" on public.solicitudes
  for insert to anon, authenticated
  with check (
    estado = 'pendiente' and reserva_id is null and acepta_privacidad
    and public.estudio_activo(estudio_id)
    and public.tatuador_de_alta(tatuador_id)
    and (fecha_preferida is null
         or (fecha_preferida >= current_date and public.dia_abierto(tatuador_id, fecha_preferida)))
    and not exists (select 1 from unnest(fotos) f
                    where f !~ ('^' || estudio_id::text || '/' || tatuador_id::text || '/[0-9a-f-]{36}\.jpg$'))
  );

-- ----------------------------------------------------- quitar un miembro --
-- Una cuenta que deja el estudio no sigue recibiendo sus avisos.
create function public.miembro_quitado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from suscripciones_push where user_id = old.user_id;
  return old;
end
$$;
create trigger miembros_quitado after delete on public.miembros
  for each row execute function public.miembro_quitado();
