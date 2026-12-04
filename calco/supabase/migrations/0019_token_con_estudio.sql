-- Calco: los enlaces de consentimiento y de señal dicen de qué estudio son.
--
-- consentimiento_ver y senal_ver devuelven además el subdominio del estudio, para
-- que la web no enseñe con la marca y los textos de un estudio el enlace de otro
-- (un enlace de X abierto en Y.calco.app). El resto queda igual que en 0018.

create or replace function public.consentimiento_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not e.activo then '{"error": "no_disponible"}'::jsonb else jsonb_build_object(
    'subdominio', e.subdominio,
    'tatuador', t.nombre,
    'fecha', r.fecha,
    'cliente', r.cliente,
    'firmado', c.firmado_at is not null,
    'previo', case when c.firmado_at is null and c.reutiliza is null and c.cliente_id is not null
                    and exists (select 1 from clientes k where k.id = c.cliente_id and k.clave not like 'nombre:%') then (
      select jsonb_build_object('nombre', p.datos -> 'nombre',
                                'dni_final', right(p.datos ->> 'dni', 4),
                                'nacimiento', p.datos -> 'nacimiento', 'telefono', p.datos -> 'telefono',
                                'tutor', case when p.datos -> 'tutor' is null or jsonb_typeof(p.datos -> 'tutor') <> 'object' then null
                                              else jsonb_build_object('nombre', p.datos -> 'tutor' -> 'nombre', 'relacion', p.datos -> 'tutor' -> 'relacion') end)
      from consentimientos p
      where p.cliente_id = c.cliente_id and p.tatuador_id = c.tatuador_id and p.firmado_at is not null
      order by p.firmado_at desc limit 1) end
  ) end
  from consentimientos c
  join tatuadores t on t.id = c.tatuador_id
  join estudios e on e.id = c.estudio_id
  left join reservas r on r.id = c.reserva_id
  where c.token = p_token and (c.firmado_at is not null or c.created_at > now() - interval '30 days')
$$;

create or replace function public.senal_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not e.activo then '{"error": "no_disponible"}'::jsonb else jsonb_build_object(
    'subdominio', e.subdominio, 'tatuador', t.nombre, 'bizum', t.bizum, 'importe_cents', s.importe_cents,
    'fecha', r.fecha, 'inicio', r.inicio, 'fin', r.fin,
    'concepto', 'Señal ' || coalesce(nullif(split_part(trim(r.cliente), ' ', 1), ''), 'tatuaje') || ' ' || to_char(r.fecha, 'DD/MM'),
    'avisada', s.avisada_at is not null, 'pagada', s.pago_id is not null) end
  from senales s join reservas r on r.id = s.reserva_id join tatuadores t on t.id = s.tatuador_id
  join estudios e on e.id = s.estudio_id
  where s.token = p_token
$$;
