-- Agenda de Origin Tattoo Studio: tatuadores, reservas y solicitudes de cita.
--
-- Quién ve qué:
--   - Público (anon): los tatuadores y, mediante ocupacion(), sólo las horas
--     ocupadas (sin cliente ni notas). Puede enviar solicitudes, no leerlas.
--   - Tatuador con sesión: ve todas las reservas del estudio (para coordinarse),
--     pero sólo crea, cambia o borra las suyas, y sólo ve sus solicitudes.

create extension if not exists btree_gist;

-- ------------------------------------------------------------------ tablas --

create table public.tatuadores (
  id      uuid primary key default gen_random_uuid(),
  slug    text not null unique check (slug ~ '^[a-z0-9-]+$'),
  nombre  text not null check (char_length(nombre) between 1 and 40),
  orden   int  not null default 0,
  user_id uuid unique references auth.users (id) on delete set null
);

create table public.reservas (
  id           uuid primary key default gen_random_uuid(),
  tatuador_id  uuid not null references public.tatuadores (id) on delete cascade,
  fecha        date not null,
  inicio       time not null,
  fin          time not null,                   -- '24:00' = hasta el final del día
  cliente      text not null default '' check (char_length(cliente) <= 80),
  contacto     text not null default '' check (char_length(contacto) <= 80),
  nota         text not null default '' check (char_length(nota) <= 500),
  created_at   timestamptz not null default now(),
  check (fin > inicio),
  -- Un tatuador no puede tener dos reservas que se pisen.
  constraint reservas_sin_solape exclude using gist (
    tatuador_id with =,
    tsrange(fecha + inicio, fecha + fin) with &&
  )
);

create index on public.reservas (fecha);

create table public.solicitudes (
  id               uuid primary key default gen_random_uuid(),
  tatuador_id      uuid not null references public.tatuadores (id) on delete cascade,
  nombre           text not null check (char_length(nombre) between 2 and 80),
  contacto         text not null check (char_length(contacto) between 6 and 80),
  idea             text not null check (char_length(idea) between 5 and 1000),
  fecha_preferida  date,
  franja           text not null default 'indiferente'
                   check (franja in ('mañana', 'tarde', 'indiferente')),
  estado           text not null default 'pendiente'
                   check (estado in ('pendiente', 'aceptada', 'rechazada')),
  reserva_id       uuid references public.reservas (id) on delete set null,
  created_at       timestamptz not null default now()
);

create index on public.solicitudes (tatuador_id, estado);

-- --------------------------------------------------------------- funciones --

-- El tatuador de quien tiene la sesión (null si no es tatuador).
create function public.mi_tatuador() returns uuid
language sql stable security definer set search_path = public as $$
  select id from tatuadores where user_id = auth.uid()
$$;

-- Lo único que ve el público: qué horas están ocupadas. Máximo ~2 meses por llamada.
create function public.ocupacion(desde date, hasta date)
returns table (tatuador_id uuid, fecha date, inicio time, fin time)
language sql stable security definer set search_path = public as $$
  select r.tatuador_id, r.fecha, r.inicio, r.fin
  from reservas r
  where r.fecha between desde and hasta
    and hasta - desde <= 62
  order by r.fecha, r.inicio
$$;

-- Aceptar una solicitud = crear la reserva y marcarla, todo o nada.
create function public.aceptar_solicitud(
  p_solicitud uuid, p_fecha date, p_inicio time, p_fin time, p_nota text default ''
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

  insert into reservas (tatuador_id, fecha, inicio, fin, cliente, contacto, nota)
  values (s.tatuador_id, p_fecha, p_inicio, p_fin, s.nombre, s.contacto,
          coalesce(nullif(p_nota, ''), s.idea))
  returning id into nueva;

  update solicitudes set estado = 'aceptada', reserva_id = nueva where id = s.id;
  return nueva;
end
$$;

-- --------------------------------------------------------------------- RLS --

alter table public.tatuadores  enable row level security;
alter table public.reservas    enable row level security;
alter table public.solicitudes enable row level security;

create policy "todos ven a los tatuadores" on public.tatuadores
  for select to anon, authenticated using (true);

create policy "el estudio ve todas las reservas" on public.reservas
  for select to authenticated using (public.mi_tatuador() is not null);
create policy "cada uno crea las suyas" on public.reservas
  for insert to authenticated with check (tatuador_id = public.mi_tatuador());
create policy "cada uno cambia las suyas" on public.reservas
  for update to authenticated
  using (tatuador_id = public.mi_tatuador()) with check (tatuador_id = public.mi_tatuador());
create policy "cada uno borra las suyas" on public.reservas
  for delete to authenticated using (tatuador_id = public.mi_tatuador());

create policy "cualquiera pide cita" on public.solicitudes
  for insert to anon, authenticated
  with check (
    estado = 'pendiente' and reserva_id is null
    and (fecha_preferida is null or fecha_preferida >= current_date)
  );
create policy "cada uno ve sus solicitudes" on public.solicitudes
  for select to authenticated using (tatuador_id = public.mi_tatuador());
create policy "cada uno contesta sus solicitudes" on public.solicitudes
  for update to authenticated
  using (tatuador_id = public.mi_tatuador()) with check (tatuador_id = public.mi_tatuador());

-- ------------------------------------------------------------------ grants --
-- Supabase da todos los permisos por defecto en public: se quitan y se dan sólo
-- los necesarios, por columnas donde importa.

revoke all on public.tatuadores, public.reservas, public.solicitudes from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select (id, slug, nombre, orden) on public.tatuadores to anon, authenticated;
grant select, insert, update, delete on public.reservas to authenticated;
grant insert (tatuador_id, nombre, contacto, idea, fecha_preferida, franja)
  on public.solicitudes to anon, authenticated;
grant select, update (estado, reserva_id) on public.solicitudes to authenticated;

revoke execute on function public.mi_tatuador(), public.ocupacion(date, date),
  public.aceptar_solicitud(uuid, date, time, time, text) from public;
grant execute on function public.mi_tatuador() to authenticated;
grant execute on function public.ocupacion(date, date) to anon, authenticated;
grant execute on function public.aceptar_solicitud(uuid, date, time, time, text) to authenticated;
