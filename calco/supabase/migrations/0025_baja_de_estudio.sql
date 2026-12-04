-- Calco: baja de un estudio (exportar y borrar).
--
-- Solo la superadministración y solo con el estudio desactivado: primero se
-- desactiva (la web y el panel dejan de funcionar), luego se exporta y, si se
-- quiere, se borra. El borrado de la base de datos va aquí; las fotos de
-- Storage y las cuentas de Auth las borra después la Edge Function «cuentas».

-- Comprobaciones comunes: superadmin (42501) y estudio inactivo (55000).
-- «for update»: nadie lo reactiva mientras se exporta o se borra.
create function public.estudio_para_baja(p_estudio uuid) returns public.estudios
language plpgsql security definer set search_path = public as $$
declare e estudios;
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  select * into e from estudios where id = p_estudio for update;
  if not found then raise exception 'Ese estudio no existe' using errcode = '22023'; end if;
  if e.activo then raise exception 'Desactiva el estudio antes' using errcode = '55000'; end if;
  return e;
end
$$;

-- Todo lo del estudio en un jsonb, con los nombres en vez de los ids.
create function public.exportar_estudio(p_estudio uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e estudios := estudio_para_baja(p_estudio);
begin
  return jsonb_build_object(
    'estudio', jsonb_build_object(
      'id', e.id, 'subdominio', e.subdominio, 'nombre', e.nombre, 'nombre_corto', e.nombre_corto,
      'direccion', e.direccion, 'ciudad', e.ciudad, 'region', e.region, 'normativa', e.normativa,
      'telefono', e.telefono, 'instagram', e.instagram, 'mapa', e.mapa, 'titular', e.titular, 'nif', e.nif,
      'resenas', e.resenas, 'logo', e.logo, 'color_principal', e.color_principal,
      'color_secundario', e.color_secundario, 'fondo', e.fondo, 'modulos', e.modulos,
      'tatuadores', coalesce((
        select jsonb_agg(jsonb_build_object('id', t.id, 'slug', t.slug, 'nombre', t.nombre, 'color', t.color,
                                            'estilo', t.estilo, 'instagram', t.instagram) order by t.orden, t.nombre)
        from tatuadores t where t.estudio_id = e.id), '[]')),
    'reservas', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', r.fecha, 'inicio', r.inicio, 'fin', r.fin, 'tatuador', t.nombre,
                                          'cliente', r.cliente, 'contacto', r.contacto, 'nota', r.nota,
                                          'precio_cents', r.precio_cents, 'entregado_cents', r.entregado_cents)
                       order by r.fecha, r.inicio)
      from reservas r join tatuadores t on t.id = r.tatuador_id where r.estudio_id = e.id), '[]'),
    'clientes', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', c.nombre, 'contacto', c.contacto, 'notas', c.notas,
                                          'tatuador', t.nombre, 'created_at', c.created_at) order by c.nombre)
      from clientes c join tatuadores t on t.id = c.tatuador_id where c.estudio_id = e.id), '[]'),
    'pagos', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', p.fecha, 'tatuador', t.nombre, 'cliente', r.cliente,
                                          'importe_cents', p.importe_cents, 'forma', p.forma) order by p.fecha, p.created_at)
      from pagos p join tatuadores t on t.id = p.tatuador_id join reservas r on r.id = p.reserva_id
      where p.estudio_id = e.id), '[]'),
    'consentimientos', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'firmado_at', c.firmado_at, 'datos', c.datos, 'firma', c.firma,
                                          'tatuador', t.nombre, 'fecha', r.fecha) order by c.firmado_at)
      from consentimientos c join tatuadores t on t.id = c.tatuador_id left join reservas r on r.id = c.reserva_id
      where c.estudio_id = e.id and c.firmado_at is not null), '[]'));
end
$$;

-- Borra el estudio entero. p_confirmacion: el subdominio, tal cual (22023 si no).
-- Devuelve las cuentas de sus miembros (sin superadmins) para borrarlas de Auth.
create function public.admin_borrar_estudio(p_estudio uuid, p_confirmacion text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  e estudios := estudio_para_baja(p_estudio);
  v_usuarios jsonb;
begin
  if p_confirmacion is distinct from e.subdominio then
    raise exception 'Escribe el subdominio del estudio para confirmarlo' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(m.user_id), '[]') into v_usuarios
  from miembros m where m.estudio_id = e.id and not exists (select 1 from superadmins s where s.user_id = m.user_id);

  -- En el orden de las claves foráneas (las de tatuador_id no borran en cascada).
  delete from senales where estudio_id = e.id;
  delete from pagos where estudio_id = e.id;
  update consentimientos set reutiliza = null where estudio_id = e.id and reutiliza is not null;
  delete from consentimientos where estudio_id = e.id;
  delete from galeria where estudio_id = e.id;
  delete from solicitudes where estudio_id = e.id;
  delete from reservas where estudio_id = e.id;
  delete from clientes where estudio_id = e.id;
  delete from horarios where estudio_id = e.id;
  delete from cierres where estudio_id = e.id;
  delete from tarjetas_regalo where estudio_id = e.id;
  delete from suscripciones_push where estudio_id = e.id;
  delete from miembros where estudio_id = e.id;  -- su trigger quita también sus otras suscripciones
  delete from tatuadores where estudio_id = e.id;
  delete from soporte_entradas where estudio_id = e.id;
  delete from estudios where id = e.id;
  return jsonb_build_object('usuarios', v_usuarios);
end
$$;

revoke execute on function public.estudio_para_baja(uuid) from public, anon, authenticated;
revoke execute on function public.exportar_estudio(uuid), public.admin_borrar_estudio(uuid, text) from public, anon;
grant execute on function public.exportar_estudio(uuid), public.admin_borrar_estudio(uuid, text) to authenticated;
