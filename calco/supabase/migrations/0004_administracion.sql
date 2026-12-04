-- Cuenta de administración del estudio: lee las reservas y solicitudes de todos
-- los tatuadores, pero no puede crear, cambiar ni borrar nada (no es tatuador,
-- así que las políticas de escritura, que piden mi_tatuador(), no la dejan).

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

revoke execute on function public.es_admin() from public;
grant execute on function public.es_admin() to authenticated;

create policy "administración lee las reservas" on public.reservas
  for select to authenticated using (public.es_admin());

create policy "administración lee las solicitudes" on public.solicitudes
  for select to authenticated using (public.es_admin());
