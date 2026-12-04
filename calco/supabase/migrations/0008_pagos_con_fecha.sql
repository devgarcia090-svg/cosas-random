-- Cada cobro queda apuntado con su fecha y su forma (efectivo, tarjeta, Bizum o
-- transferencia). Lo «entregado» de una reserva pasa a ser la suma de sus pagos:
-- lo calcula la base de datos y no se puede escribir a mano.

create table public.pagos (
  id            uuid primary key default gen_random_uuid(),
  reserva_id    uuid not null references public.reservas (id) on delete cascade,
  tatuador_id   uuid not null references public.tatuadores (id),
  fecha         date not null default current_date,
  importe_cents int  not null check (importe_cents > 0),
  forma         text check (forma in ('efectivo', 'tarjeta', 'bizum', 'transferencia')),  -- null = sin indicar (pagos antiguos)
  created_at    timestamptz not null default now()
);
create index pagos_reserva on public.pagos (reserva_id);
create index pagos_tatuador_fecha on public.pagos (tatuador_id, fecha);

alter table public.pagos enable row level security;
revoke all on public.pagos from anon, authenticated;
grant select, insert, delete on public.pagos to authenticated;

create policy "cada uno ve sus pagos" on public.pagos
  for select to authenticated using (tatuador_id = public.mi_tatuador() or public.es_admin());
create policy "cada uno apunta pagos en sus reservas" on public.pagos
  for insert to authenticated
  with check (
    tatuador_id = public.mi_tatuador()
    and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = public.mi_tatuador())
  );
create policy "cada uno borra sus pagos" on public.pagos
  for delete to authenticated using (tatuador_id = public.mi_tatuador());

-- Los importes que ya había pasan a ser un pago (del día en que se apuntó la reserva).
insert into public.pagos (reserva_id, tatuador_id, fecha, importe_cents, forma)
select id, tatuador_id, created_at::date, entregado_cents, null from public.reservas where entregado_cents > 0;

-- entregado_cents = suma de pagos, siempre.
create function public.entregado_de_reserva() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.entregado_cents := coalesce((select sum(importe_cents) from pagos where reserva_id = new.id), 0);
  return new;
end
$$;
create trigger reservas_entregado before insert or update on public.reservas
  for each row execute function public.entregado_de_reserva();

create function public.pago_actualiza_reserva() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update reservas set entregado_cents = 0 where id = coalesce(new.reserva_id, old.reserva_id);  -- el trigger de reservas recalcula
  return null;
end
$$;
create trigger pagos_actualizan_reserva after insert or delete on public.pagos
  for each row execute function public.pago_actualiza_reserva();
revoke execute on function public.entregado_de_reserva(), public.pago_actualiza_reserva() from public;

-- Lo que falta por cobrar, para poder filtrar «quién me debe».
alter table public.reservas
  add column falta_cents int generated always as
    (case when precio_cents is null then null else greatest(precio_cents - entregado_cents, 0) end) stored;

-- Dar cita: la señal se apunta como pago, con su forma.
drop function public.aceptar_solicitud(uuid, date, time, time, text, int, int);
create function public.aceptar_solicitud(
  p_solicitud uuid, p_fecha date, p_inicio time, p_fin time, p_nota text default '',
  p_precio_cents int default null, p_entregado_cents int default 0, p_forma text default null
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
revoke execute on function public.aceptar_solicitud(uuid, date, time, time, text, int, int, text) from public;
grant execute on function public.aceptar_solicitud(uuid, date, time, time, text, int, int, text) to authenticated;
