-- Pagos de cada reserva: precio total y lo que el cliente ha entregado (señal y
-- pagos posteriores). En céntimos para no arrastrar decimales.
-- El público no lo ve nunca: ocupacion() sólo devuelve horas.

alter table public.reservas
  add column precio_cents    int check (precio_cents >= 0),       -- null = sin precio cerrado
  add column entregado_cents int not null default 0 check (entregado_cents >= 0);

-- aceptar_solicitud() pasa a admitir precio y señal.
drop function public.aceptar_solicitud(uuid, date, time, time, text);

create function public.aceptar_solicitud(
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
                        precio_cents, entregado_cents)
  values (s.tatuador_id, p_fecha, p_inicio, p_fin, s.nombre, s.contacto,
          coalesce(nullif(p_nota, ''), s.idea), p_precio_cents, coalesce(p_entregado_cents, 0))
  returning id into nueva;

  update solicitudes set estado = 'aceptada', reserva_id = nueva where id = s.id;
  return nueva;
end
$$;

revoke execute on function public.aceptar_solicitud(uuid, date, time, time, text, int, int) from public;
grant execute on function public.aceptar_solicitud(uuid, date, time, time, text, int, int) to authenticated;
