-- Cuenta de mostrador (recepción): gestiona por los tatuadores las agendas, las
-- solicitudes, los clientes, los consentimientos y los cobros de cada cita, y su
-- horario y días cerrados. No ve la pestaña de Facturación (eso es de la web) ni
-- toca la galería ni los avisos de Telegram de cada tatuador.

create table public.recepcion (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.recepcion enable row level security;
revoke all on public.recepcion from anon, authenticated;

create function public.es_recepcion() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from recepcion where user_id = auth.uid())
$$;
revoke execute on function public.es_recepcion() from public;
grant execute on function public.es_recepcion() to authenticated;

-- Agendas.
create policy "recepción ve las reservas" on public.reservas for select to authenticated using (public.es_recepcion());
create policy "recepción crea reservas" on public.reservas for insert to authenticated with check (public.es_recepcion());
create policy "recepción cambia reservas" on public.reservas for update to authenticated using (public.es_recepcion()) with check (public.es_recepcion());
create policy "recepción borra reservas" on public.reservas for delete to authenticated using (public.es_recepcion());

-- Solicitudes.
create policy "recepción ve las solicitudes" on public.solicitudes for select to authenticated using (public.es_recepcion());
create policy "recepción contesta solicitudes" on public.solicitudes for update to authenticated using (public.es_recepcion()) with check (public.es_recepcion());

-- Horario y días cerrados.
create policy "recepción cambia horarios" on public.horarios for update to authenticated using (public.es_recepcion()) with check (public.es_recepcion());
create policy "recepción crea cierres" on public.cierres for insert to authenticated with check (public.es_recepcion());
create policy "recepción borra cierres" on public.cierres for delete to authenticated using (public.es_recepcion());

-- Clientes.
create policy "recepción ve los clientes" on public.clientes for select to authenticated using (public.es_recepcion());
create policy "recepción edita clientes" on public.clientes for update to authenticated using (public.es_recepcion()) with check (public.es_recepcion());

-- Cobros de cada cita (en el mostrador).
create policy "recepción ve los pagos" on public.pagos for select to authenticated using (public.es_recepcion());
create policy "recepción apunta pagos" on public.pagos for insert to authenticated
  with check (public.es_recepcion() and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = pagos.tatuador_id));
create policy "recepción quita pagos" on public.pagos for delete to authenticated using (public.es_recepcion());

-- Consentimientos: prepararlos, reutilizarlos, verlos e imprimirlos.
create policy "recepción ve los consentimientos" on public.consentimientos for select to authenticated using (public.es_recepcion());
create policy "recepción prepara consentimientos" on public.consentimientos for insert to authenticated
  with check (
    public.es_recepcion() and firmado_at is null
    and exists (select 1 from public.reservas r where r.id = consentimientos.reserva_id and r.tatuador_id = consentimientos.tatuador_id)
    and (consentimientos.reutiliza is null or exists (
      select 1 from public.consentimientos p join public.reservas r on r.id = consentimientos.reserva_id
      where p.id = consentimientos.reutiliza and p.firmado_at is not null and p.tatuador_id = consentimientos.tatuador_id
        and p.cliente_id is not null and p.cliente_id = r.cliente_id))
  );
create policy "recepción descarta sin firmar" on public.consentimientos for delete to authenticated using (public.es_recepcion() and firmado_at is null);

-- Fotos de referencia y del trabajo terminado.
create policy "referencias: recepción las ve" on storage.objects
  for select to authenticated using (bucket_id = 'referencias' and public.es_recepcion());

-- Dar cita desde una solicitud: también desde el mostrador.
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
  where id = p_solicitud and (tatuador_id = mi_tatuador() or es_recepcion()) and estado = 'pendiente'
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
