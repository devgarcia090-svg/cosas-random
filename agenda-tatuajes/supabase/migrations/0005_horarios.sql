-- Horario semanal de cada tatuador y días cerrados (vacaciones, convenciones…).
-- Es público (el cliente necesita saber qué días se puede pedir cita), salvo el
-- motivo de un cierre, que solo ve el estudio.

create table public.horarios (
  tatuador_id uuid not null references public.tatuadores (id) on delete cascade,
  dia         smallint not null check (dia between 1 and 7),   -- 1 = lunes … 7 = domingo
  abierto     boolean not null default true,
  abre        time not null default '10:00',
  cierra      time not null default '21:00',
  primary key (tatuador_id, dia),
  check (cierra > abre)
);

insert into public.horarios (tatuador_id, dia)
select t.id, d from public.tatuadores t cross join generate_series(1, 7) d
on conflict do nothing;

-- Un tatuador nuevo empieza abierto todos los días de 10:00 a 21:00.
create function public.horario_inicial() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into horarios (tatuador_id, dia) select new.id, d from generate_series(1, 7) d on conflict do nothing;
  return new;
end
$$;
create trigger tatuadores_horario after insert on public.tatuadores
  for each row execute function public.horario_inicial();

create table public.cierres (
  id          uuid primary key default gen_random_uuid(),
  tatuador_id uuid not null references public.tatuadores (id) on delete cascade,
  desde       date not null,
  hasta       date not null,
  motivo      text not null default '' check (char_length(motivo) <= 80),
  check (hasta >= desde),
  check (hasta - desde <= 366)
);

create index on public.cierres (tatuador_id, hasta);

-- ¿Abre ese tatuador ese día? (horario de la semana y cierres)
create function public.dia_abierto(p_tatuador uuid, p_fecha date) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select abierto from horarios where tatuador_id = p_tatuador and dia = extract(isodow from p_fecha)), true)
     and not exists (select 1 from cierres where tatuador_id = p_tatuador and p_fecha between desde and hasta)
$$;

alter table public.horarios enable row level security;
alter table public.cierres  enable row level security;

create policy "todos ven los horarios" on public.horarios
  for select to anon, authenticated using (true);
create policy "cada uno cambia su horario" on public.horarios
  for update to authenticated
  using (tatuador_id = public.mi_tatuador()) with check (tatuador_id = public.mi_tatuador());

create policy "todos ven los cierres" on public.cierres
  for select to anon, authenticated using (true);
create policy "cada uno crea sus cierres" on public.cierres
  for insert to authenticated with check (tatuador_id = public.mi_tatuador());
create policy "cada uno borra sus cierres" on public.cierres
  for delete to authenticated using (tatuador_id = public.mi_tatuador());

revoke all on public.horarios, public.cierres from anon, authenticated;
grant select on public.horarios to anon, authenticated;
grant update (abierto, abre, cierra) on public.horarios to authenticated;
grant select (id, tatuador_id, desde, hasta) on public.cierres to anon;
grant select, delete on public.cierres to authenticated;
grant insert (tatuador_id, desde, hasta, motivo) on public.cierres to authenticated;

revoke execute on function public.dia_abierto(uuid, date) from public;
grant execute on function public.dia_abierto(uuid, date) to anon, authenticated;

-- Las solicitudes no pueden caer en un día cerrado.
drop policy "cualquiera pide cita" on public.solicitudes;
create policy "cualquiera pide cita" on public.solicitudes
  for insert to anon, authenticated
  with check (
    estado = 'pendiente' and reserva_id is null
    and (fecha_preferida is null
         or (fecha_preferida >= current_date and public.dia_abierto(tatuador_id, fecha_preferida)))
  );
