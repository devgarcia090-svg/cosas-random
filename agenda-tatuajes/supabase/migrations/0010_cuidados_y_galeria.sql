-- Cuidados y seguimiento: cuándo se mandaron los cuidados del tatuaje y cuándo
-- se preguntó por la curación (y se pidió la reseña).
--
-- Galería: fotos de trabajos terminados que el tatuador publica en la web. Solo
-- se puede publicar la foto de una cita cuyo cliente dio permiso de fotos al
-- firmar el consentimiento. La foto se copia a un almacén público; la original
-- sigue privada.

alter table public.reservas
  add column cuidados_at    timestamptz,
  add column seguimiento_at timestamptz;

-- ------------------------------------------------------------------ galería --
create table public.galeria (
  id          uuid primary key default gen_random_uuid(),
  tatuador_id uuid not null references public.tatuadores (id),
  reserva_id  uuid references public.reservas (id) on delete set null,
  origen      text not null,            -- la foto privada de la que sale
  ruta        text not null unique,     -- la copia pública
  titulo      text not null default '' check (char_length(titulo) <= 60),
  created_at  timestamptz not null default now()
);
create index galeria_tatuador on public.galeria (tatuador_id, created_at desc);

-- ¿Puede este tatuador publicar fotos de esta cita? (suya y con permiso de fotos firmado)
create function public.puede_publicar(p_reserva uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from consentimientos c join reservas r on r.id = c.reserva_id
    where c.reserva_id = p_reserva and r.tatuador_id = mi_tatuador()
      and c.firmado_at is not null and (c.datos ->> 'fotos')::boolean
  )
$$;
revoke execute on function public.puede_publicar(uuid) from public;
grant execute on function public.puede_publicar(uuid) to authenticated;

alter table public.galeria enable row level security;
revoke all on public.galeria from anon, authenticated;
grant select (id, tatuador_id, ruta, titulo, created_at) on public.galeria to anon;
grant select, delete on public.galeria to authenticated;
grant insert (tatuador_id, reserva_id, origen, ruta, titulo) on public.galeria to authenticated;

create policy "todos ven la galería" on public.galeria for select to anon, authenticated using (true);
create policy "cada uno publica con permiso" on public.galeria
  for insert to authenticated
  with check (
    tatuador_id = public.mi_tatuador()
    and public.puede_publicar(reserva_id)
    and ruta like tatuador_id::text || '/%'
    and origen = any (coalesce((select fotos_final from public.reservas where id = reserva_id), array[]::text[]))
  );
create policy "cada uno quita lo suyo" on public.galeria for delete to authenticated using (tatuador_id = public.mi_tatuador());

-- Almacén público de la galería.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('galeria', 'galeria', true, 5242880, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "galeria: subir" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'galeria' and (storage.foldername(name))[1] = public.mi_tatuador()::text);
create policy "galeria: borrar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'galeria' and (storage.foldername(name))[1] = public.mi_tatuador()::text);
-- (Para borrar un archivo, Supabase pide también poder verlo.)
create policy "galeria: ver lo suyo" on storage.objects
  for select to authenticated
  using (bucket_id = 'galeria' and (storage.foldername(name))[1] = public.mi_tatuador()::text);
