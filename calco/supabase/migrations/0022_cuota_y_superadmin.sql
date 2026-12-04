-- Calco: cuota del mes y funciones del panel de Calco (superadministración).

-- -------------------------------------------------------- tatuador_de_alta --
-- (0021) Tampoco cuenta si su estudio está inactivo, como dia_abierto y carpeta_valida.
create or replace function public.tatuador_de_alta(p_tatuador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tatuadores t join estudios e on e.id = t.estudio_id
                 where t.id = p_tatuador and e.activo and de_alta(t.alta, t.baja))
$$;

-- -------------------------------------------------------------------- cuota --
-- Facturable: de alta algún día del mes de p_mes (cualquier día del mes).
create function public.tatuadores_facturables(p_estudio uuid, p_mes date) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from tatuadores t
  where t.estudio_id = p_estudio
    and t.alta <= (date_trunc('month', p_mes) + interval '1 month - 1 day')::date
    and (t.baja is null or t.baja > date_trunc('month', p_mes)::date)
$$;

-- En céntimos, sin IVA: 19 € el primer tatuador y 10 € cada uno más.
create function public.cuota_mes(p_estudio uuid, p_mes date) returns integer
language sql stable security definer set search_path = public as $$
  select case when n = 0 then 0 else 1900 + 1000 * (n - 1) end
  from tatuadores_facturables(p_estudio, p_mes) n
$$;

-- ------------------------------------------------------ panel de Calco --
-- Todas: solo la superadministración (42501 si no).
-- (soporte_hasta sale null hasta la migración del permiso de soporte.)
create function public.admin_estudios(p_mes date)
returns table (id uuid, subdominio text, nombre text, activo boolean, notas text, created_at timestamptz,
               facturables integer, cuota_cents integer, soporte_hasta timestamptz, tatuadores jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  return query
  select e.id, e.subdominio, e.nombre, e.activo, e.notas, e.created_at,
         tatuadores_facturables(e.id, p_mes), cuota_mes(e.id, p_mes), null::timestamptz,
         coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'slug', t.slug,
                                                       'alta', t.alta, 'baja', t.baja) order by t.alta, t.nombre)
                   from tatuadores t where t.estudio_id = e.id), '[]')
  from estudios e
  order by e.nombre;
end
$$;

create function public.admin_estudio_guardar(p_estudio uuid, p_subdominio text, p_activo boolean, p_notas text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  update estudios set subdominio = lower(trim(p_subdominio)), activo = p_activo, notas = p_notas where id = p_estudio;
end
$$;

-- p_baja null anula la baja.
create function public.admin_tatuador_baja(p_tatuador uuid, p_baja date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  update tatuadores set baja = p_baja where id = p_tatuador;
end
$$;

-- El bot de Telegram de la plataforma, sin la clave.
create function public.admin_telegram() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  return jsonb_build_object('bot_usuario', (select bot_usuario from avisos_config),
                            'configurado', exists (select 1 from avisos_config));
end
$$;

revoke execute on function public.tatuadores_facturables(uuid, date), public.cuota_mes(uuid, date),
  public.admin_estudios(date), public.admin_estudio_guardar(uuid, text, boolean, text),
  public.admin_tatuador_baja(uuid, date), public.admin_telegram() from public, anon;
grant execute on function public.tatuadores_facturables(uuid, date), public.cuota_mes(uuid, date),
  public.admin_estudios(date), public.admin_estudio_guardar(uuid, text, boolean, text),
  public.admin_tatuador_baja(uuid, date), public.admin_telegram() to authenticated;
