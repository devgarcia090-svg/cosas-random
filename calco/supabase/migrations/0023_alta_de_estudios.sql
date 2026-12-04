-- Calco: alta de estudios, tatuadores y cuentas (con la Edge Function «cuentas»).

-- ------------------------------------------------------- arreglos de 0022 --
-- La cuota solo la calcula admin_estudios (security definer): nadie con sesión la llama.
revoke execute on function public.tatuadores_facturables(uuid, date), public.cuota_mes(uuid, date)
  from public, anon, authenticated;

-- Un id que no existe es un dato no válido (22023), no un «hecho» sin más.
create or replace function public.admin_estudio_guardar(p_estudio uuid, p_subdominio text, p_activo boolean, p_notas text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  update estudios set subdominio = lower(trim(p_subdominio)), activo = p_activo, notas = p_notas where id = p_estudio;
  if not found then raise exception 'Ese estudio no existe' using errcode = '22023'; end if;
end
$$;

-- p_baja null anula la baja.
create or replace function public.admin_tatuador_baja(p_tatuador uuid, p_baja date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  update tatuadores set baja = p_baja where id = p_tatuador;
  if not found then raise exception 'Ese tatuador no existe' using errcode = '22023'; end if;
end
$$;

-- ---------------------------------------------------------------- estudios --
-- Nace inactivo: se activa al terminar el alta (panel de Calco).
create function public.admin_crear_estudio(p_datos jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  if coalesce(trim(p_datos ->> 'nombre'), '') = '' then raise exception 'Falta el nombre' using errcode = '22023'; end if;
  insert into estudios (subdominio, nombre, nombre_corto, ciudad, region, telefono, activo)
  values (lower(trim(p_datos ->> 'subdominio')), trim(p_datos ->> 'nombre'), nullif(trim(p_datos ->> 'nombre_corto'), ''),
          nullif(trim(p_datos ->> 'ciudad'), ''), nullif(trim(p_datos ->> 'region'), ''),
          nullif(trim(p_datos ->> 'telefono'), ''), false)
  returning id into v;
  return v;
end
$$;

-- -------------------------------------------------------------- tatuadores --
create function public.admin_tatuador_alta(p_estudio uuid, p_nombre text, p_slug text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  if not exists (select 1 from estudios where id = p_estudio) then
    raise exception 'Ese estudio no existe' using errcode = '22023';
  end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'Falta el nombre' using errcode = '22023'; end if;
  insert into tatuadores (estudio_id, nombre, slug, alta)
  values (p_estudio, trim(p_nombre), lower(trim(p_slug)), current_date)
  returning id into v;
  return v;
end
$$;

-- ----------------------------------------------------------------- cuentas --
-- Las cuentas de un estudio con su correo: para su responsable o el superadmin.
create function public.cuentas_estudio(p_estudio uuid)
returns table (user_id uuid, email text, rol text, tatuador text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (es_superadmin() or (es_responsable() and mi_estudio() = p_estudio)) then
    raise exception 'Solo el responsable del estudio' using errcode = '42501';
  end if;
  return query
  select m.user_id, u.email::text, m.rol, t.nombre
  from miembros m join auth.users u on u.id = m.user_id left join tatuadores t on t.id = m.tatuador_id
  where m.estudio_id = p_estudio
  order by m.rol, u.email;
end
$$;

revoke execute on function public.admin_crear_estudio(jsonb), public.admin_tatuador_alta(uuid, text, text),
  public.cuentas_estudio(uuid) from public, anon;
grant execute on function public.admin_crear_estudio(jsonb), public.admin_tatuador_alta(uuid, text, text),
  public.cuentas_estudio(uuid) to authenticated;
