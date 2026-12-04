-- Calco: cuentas_estudio() devuelve también el id del tatuador de cada cuenta.
--
-- El panel de Calco no ofrece «Añadir cuenta → Tatuador» a quien ya tiene cuenta;
-- con el nombre, dos tatuadores que se llamen igual se confundirían.
-- Cambia lo que devuelve: hay que borrarla y crearla otra vez (con sus permisos).

drop function public.cuentas_estudio(uuid);

create function public.cuentas_estudio(p_estudio uuid)
returns table (user_id uuid, email text, rol text, tatuador_id uuid, tatuador text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (es_superadmin() or (es_responsable() and mi_estudio() = p_estudio)) then
    raise exception 'Solo el responsable del estudio' using errcode = '42501';
  end if;
  return query
  select m.user_id, u.email::text, m.rol, m.tatuador_id, t.nombre
  from miembros m join auth.users u on u.id = m.user_id left join tatuadores t on t.id = m.tatuador_id
  where m.estudio_id = p_estudio
  order by m.rol, u.email;
end
$$;

revoke execute on function public.cuentas_estudio(uuid) from public, anon;
grant execute on function public.cuentas_estudio(uuid) to authenticated;
