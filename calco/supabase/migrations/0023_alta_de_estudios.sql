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
