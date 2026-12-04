-- Calco: cada estudio ve y escribe solo lo suyo.
--
-- 1. En cada tabla de un estudio, una política restrictiva: con sesión, solo
--    las filas de mi_estudio(). Se suma (AND) a las de cada rol, que siguen
--    como en Origin: el tatuador, lo suyo; recepción, todo el estudio.
--    La superadministración no es de ningún estudio: no ve datos de clientes.
--    Si el estudio está inactivo, mi_estudio() es null y su personal no ve nada.
-- 2. La responsable lee y escribe todo su estudio (lo mismo que recepción).
-- 3. estudios, tatuadores y miembros: cada cuenta ve los de su estudio; los
--    escribe la superadministración. La responsable cambia los datos, la marca,
--    los textos legales y los módulos de su estudio (permiso de columna).
-- 4. Storage: <estudio_id>/<tatuador_id>/<archivo> en referencias y galería.
-- 5. Arreglos: tarjeta regalo de otro estudio, fijar_estudio al actualizar,
--    push_guardar y senal_confirmar.
--
-- Lo anónimo (lecturas públicas, ocupacion, consentimientos, señales) es de 0018.

-- ------------------------------------------------------ 1. solo su estudio --
do $$
declare t text;
begin
  foreach t in array array['reservas', 'solicitudes', 'pagos', 'horarios', 'cierres', 'clientes',
                           'consentimientos', 'galeria', 'senales', 'tarjetas_regalo', 'suscripciones_push'] loop
    execute format('drop policy if exists "solo su estudio" on public.%I', t);
    execute format('create policy "solo su estudio" on public.%I as restrictive for all to authenticated
                    using (estudio_id = public.mi_estudio()) with check (estudio_id = public.mi_estudio())', t);
  end loop;
end $$;

-- ----------------------------------------- 2. recepción y responsable --
-- reservas
drop policy "administración lee las reservas" on public.reservas;
drop policy "recepción ve las reservas" on public.reservas;
drop policy "recepción crea reservas" on public.reservas;
drop policy "recepción cambia reservas" on public.reservas;
drop policy "recepción borra reservas" on public.reservas;
create policy "recepción y responsable ven las reservas" on public.reservas for select to authenticated
  using (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable crean reservas" on public.reservas for insert to authenticated
  with check (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable cambian reservas" on public.reservas for update to authenticated
  using (public.es_recepcion() or public.es_responsable()) with check (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable borran reservas" on public.reservas for delete to authenticated
  using (public.es_recepcion() or public.es_responsable());

-- solicitudes
drop policy "administración lee las solicitudes" on public.solicitudes;
drop policy "recepción ve las solicitudes" on public.solicitudes;
drop policy "recepción contesta solicitudes" on public.solicitudes;
create policy "recepción y responsable ven las solicitudes" on public.solicitudes for select to authenticated
  using (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable contestan solicitudes" on public.solicitudes for update to authenticated
  using (public.es_recepcion() or public.es_responsable()) with check (public.es_recepcion() or public.es_responsable());
-- Las fotos van en <estudio_id>/<tatuador_id>/ (estudio_id ya lo ha puesto el trigger).
drop policy "cualquiera pide cita" on public.solicitudes;
create policy "cualquiera pide cita" on public.solicitudes
  for insert to anon, authenticated
  with check (
    estado = 'pendiente' and reserva_id is null and acepta_privacidad
    and (fecha_preferida is null
         or (fecha_preferida >= current_date and public.dia_abierto(tatuador_id, fecha_preferida)))
    and not exists (select 1 from unnest(fotos) f
                    where f !~ ('^' || estudio_id::text || '/' || tatuador_id::text || '/[0-9a-f-]{36}\.jpg$'))
  );

-- pagos
drop policy "cada uno ve sus pagos" on public.pagos;
create policy "cada uno ve sus pagos" on public.pagos for select to authenticated
  using (tatuador_id = public.mi_tatuador());
drop policy "recepción ve los pagos" on public.pagos;
drop policy "recepción apunta pagos" on public.pagos;
drop policy "recepción quita pagos" on public.pagos;
create policy "recepción y responsable ven los pagos" on public.pagos for select to authenticated
  using (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable apuntan pagos" on public.pagos for insert to authenticated
  with check ((public.es_recepcion() or public.es_responsable())
              and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = pagos.tatuador_id));
create policy "recepción y responsable quitan pagos" on public.pagos for delete to authenticated
  using (public.es_recepcion() or public.es_responsable());

-- horarios
drop policy "recepción cambia horarios" on public.horarios;
create policy "recepción y responsable cambian horarios" on public.horarios for update to authenticated
  using (public.es_recepcion() or public.es_responsable()) with check (public.es_recepcion() or public.es_responsable());

-- cierres
drop policy "recepción crea cierres" on public.cierres;
drop policy "recepción borra cierres" on public.cierres;
create policy "recepción y responsable crean cierres" on public.cierres for insert to authenticated
  with check (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable borran cierres" on public.cierres for delete to authenticated
  using (public.es_recepcion() or public.es_responsable());

-- clientes
drop policy "cada uno ve sus clientes" on public.clientes;
create policy "cada uno ve sus clientes" on public.clientes for select to authenticated
  using (tatuador_id = public.mi_tatuador());
drop policy "recepción ve los clientes" on public.clientes;
drop policy "recepción edita clientes" on public.clientes;
create policy "recepción y responsable ven los clientes" on public.clientes for select to authenticated
  using (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable editan clientes" on public.clientes for update to authenticated
  using (public.es_recepcion() or public.es_responsable()) with check (public.es_recepcion() or public.es_responsable());

-- consentimientos
drop policy "cada uno ve sus consentimientos" on public.consentimientos;
create policy "cada uno ve sus consentimientos" on public.consentimientos for select to authenticated
  using (tatuador_id = public.mi_tatuador());
drop policy "recepción ve los consentimientos" on public.consentimientos;
drop policy "recepción prepara consentimientos" on public.consentimientos;
drop policy "recepción descarta sin firmar" on public.consentimientos;
create policy "recepción y responsable ven los consentimientos" on public.consentimientos for select to authenticated
  using (public.es_recepcion() or public.es_responsable());
create policy "recepción y responsable preparan consentimientos" on public.consentimientos for insert to authenticated
  with check (
    (public.es_recepcion() or public.es_responsable()) and firmado_at is null
    and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = consentimientos.tatuador_id)
    and (reutiliza is null or exists (
      select 1 from public.consentimientos p join public.reservas r on r.id = consentimientos.reserva_id
      where p.id = consentimientos.reutiliza and p.firmado_at is not null
        and p.tatuador_id = consentimientos.tatuador_id and p.cliente_id is not null and p.cliente_id = r.cliente_id))
  );
create policy "recepción y responsable descartan sin firmar" on public.consentimientos for delete to authenticated
  using ((public.es_recepcion() or public.es_responsable()) and firmado_at is null);

-- galería: la ruta pasa a <estudio_id>/<tatuador_id>/…; la responsable puede quitar fotos.
drop policy "cada uno publica con permiso" on public.galeria;
create policy "cada uno publica con permiso" on public.galeria
  for insert to authenticated
  with check (
    tatuador_id = public.mi_tatuador()
    and public.puede_publicar(reserva_id)
    and ruta like estudio_id::text || '/' || tatuador_id::text || '/%'
    and origen = any (coalesce((select fotos_final from public.reservas where id = reserva_id), array[]::text[]))
  );
drop policy if exists "la responsable quita fotos" on public.galeria;
create policy "la responsable quita fotos" on public.galeria for delete to authenticated
  using (public.es_responsable());

-- señales
drop policy "el estudio pide señales" on public.senales;
drop policy "el estudio quita señales" on public.senales;
create policy "el estudio pide señales" on public.senales for insert to authenticated
  with check ((tatuador_id = public.mi_tatuador() or public.es_recepcion() or public.es_responsable())
              and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = senales.tatuador_id));
create policy "el estudio quita señales" on public.senales for delete to authenticated
  using (tatuador_id = public.mi_tatuador() or public.es_recepcion() or public.es_responsable());

-- tarjetas regalo
drop policy "el estudio vende tarjetas" on public.tarjetas_regalo;
drop policy "el estudio cambia tarjetas" on public.tarjetas_regalo;
create policy "el estudio vende tarjetas" on public.tarjetas_regalo for insert to authenticated
  with check (public.mi_tatuador() is not null or public.es_recepcion() or public.es_responsable());
create policy "el estudio cambia tarjetas" on public.tarjetas_regalo for update to authenticated
  using (public.mi_tatuador() is not null or public.es_recepcion() or public.es_responsable())
  with check (public.mi_tatuador() is not null or public.es_recepcion() or public.es_responsable());

-- ------------------------------------------- 3. estudios, tatuadores, miembros --
-- estudios: cada cuenta ve el suyo (menos las notas internas de Calco).
grant select (id, subdominio, nombre, nombre_corto, direccion, ciudad, region, normativa, telefono, instagram,
              mapa, titular, nif, resenas, logo, color_principal, color_secundario, fondo, modulos, activo, created_at)
  on public.estudios to authenticated;
-- Datos, marca, textos legales y módulos. El subdominio, activo y las notas
-- solo se cambian con la clave de servicio (la superadministración, en el plan 2).
grant update (nombre, nombre_corto, direccion, ciudad, region, normativa, telefono, instagram,
              mapa, titular, nif, resenas, logo, color_principal, color_secundario, fondo, modulos)
  on public.estudios to authenticated;
grant insert, delete on public.estudios to authenticated;
drop policy if exists "cada uno ve su estudio" on public.estudios;
drop policy if exists "superadmin crea estudios" on public.estudios;
drop policy if exists "responsable cambia su estudio" on public.estudios;
drop policy if exists "superadmin borra estudios" on public.estudios;
create policy "cada uno ve su estudio" on public.estudios for select to authenticated
  using (id = public.mi_estudio() or public.es_superadmin());
create policy "superadmin crea estudios" on public.estudios for insert to authenticated
  with check (public.es_superadmin());
create policy "responsable cambia su estudio" on public.estudios for update to authenticated
  using ((id = public.mi_estudio() and public.es_responsable()) or public.es_superadmin())
  with check ((id = public.mi_estudio() and public.es_responsable()) or public.es_superadmin());
create policy "superadmin borra estudios" on public.estudios for delete to authenticated
  using (public.es_superadmin());

-- tatuadores: con sesión, los de su estudio. Altas, cambios y bajas: superadmin.
-- (La lectura anónima, «todos ven a los tatuadores», la limita 0018.)
grant select (estudio_id) on public.tatuadores to authenticated;
grant insert, update, delete on public.tatuadores to authenticated;
drop policy if exists "solo su estudio" on public.tatuadores;
drop policy if exists "superadmin da de alta tatuadores" on public.tatuadores;
drop policy if exists "superadmin cambia tatuadores" on public.tatuadores;
drop policy if exists "superadmin da de baja tatuadores" on public.tatuadores;
create policy "solo su estudio" on public.tatuadores as restrictive for all to authenticated
  using (estudio_id = public.mi_estudio() or public.es_superadmin())
  with check (estudio_id = public.mi_estudio() or public.es_superadmin());
create policy "superadmin da de alta tatuadores" on public.tatuadores for insert to authenticated
  with check (public.es_superadmin());
create policy "superadmin cambia tatuadores" on public.tatuadores for update to authenticated
  using (public.es_superadmin()) with check (public.es_superadmin());
create policy "superadmin da de baja tatuadores" on public.tatuadores for delete to authenticated
  using (public.es_superadmin());

-- miembros: cada uno ve su fila; la responsable, las de su estudio. Escribe: superadmin.
grant select, insert, update, delete on public.miembros to authenticated;
drop policy if exists "solo su estudio" on public.miembros;
drop policy if exists "cada uno ve su cuenta" on public.miembros;
drop policy if exists "superadmin da de alta miembros" on public.miembros;
drop policy if exists "superadmin cambia miembros" on public.miembros;
drop policy if exists "superadmin quita miembros" on public.miembros;
create policy "solo su estudio" on public.miembros as restrictive for all to authenticated
  using (estudio_id = public.mi_estudio() or public.es_superadmin())
  with check (estudio_id = public.mi_estudio() or public.es_superadmin());
create policy "cada uno ve su cuenta" on public.miembros for select to authenticated
  using (user_id = auth.uid() or public.es_responsable() or public.es_superadmin());
create policy "superadmin da de alta miembros" on public.miembros for insert to authenticated
  with check (public.es_superadmin());
create policy "superadmin cambia miembros" on public.miembros for update to authenticated
  using (public.es_superadmin()) with check (public.es_superadmin());
create policy "superadmin quita miembros" on public.miembros for delete to authenticated
  using (public.es_superadmin());

-- ------------------------------------------------------------- 4. Storage --
-- Rutas <estudio_id>/<tatuador_id>/<archivo>.
-- ¿Es <estudio_id>/<tatuador_id>/ la carpeta de un tatuador de ese estudio, y está activo?
-- (security definer: anon no puede leer tatuadores.estudio_id ni estudios.)
create or replace function public.carpeta_valida(p_ruta text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tatuadores t join estudios e on e.id = t.estudio_id
                 where e.activo and e.id::text = (storage.foldername(p_ruta))[1]
                   and t.id::text = (storage.foldername(p_ruta))[2])
$$;
revoke execute on function public.carpeta_valida(text) from public;
grant execute on function public.carpeta_valida(text) to anon, authenticated;

-- referencias: cualquiera sube a la carpeta de un tatuador de un estudio activo; no puede leer nada.
drop policy "referencias: subir" on storage.objects;
create policy "referencias: subir" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'referencias' and public.carpeta_valida(name));
-- Las ve el tatuador de esa carpeta, y recepción y la responsable de ese estudio.
drop policy "referencias: ver" on storage.objects;
create policy "referencias: ver" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'referencias' and (storage.foldername(name))[1] = public.mi_estudio()::text
    and ((storage.foldername(name))[2] = public.mi_tatuador()::text or public.es_responsable())
  );
drop policy "referencias: recepción las ve" on storage.objects;
create policy "referencias: recepción las ve" on storage.objects
  for select to authenticated
  using (bucket_id = 'referencias' and (storage.foldername(name))[1] = public.mi_estudio()::text and public.es_recepcion());

-- galería: el tatuador sube a su carpeta lo que ha publicado; él y la responsable lo quitan.
drop policy "galeria: subir" on storage.objects;
create policy "galeria: subir" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'galeria' and (storage.foldername(name))[1] = public.mi_estudio()::text
    and (storage.foldername(name))[2] = public.mi_tatuador()::text
    and exists (select 1 from public.galeria g where g.ruta = objects.name and g.tatuador_id = public.mi_tatuador())
  );
drop policy "galeria: borrar" on storage.objects;
create policy "galeria: borrar" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'galeria' and (storage.foldername(name))[1] = public.mi_estudio()::text
    and ((storage.foldername(name))[2] = public.mi_tatuador()::text or public.es_responsable())
  );
-- (Para borrar un archivo, Supabase pide también poder verlo.)
drop policy "galeria: ver lo suyo" on storage.objects;
create policy "galeria: ver lo suyo" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'galeria' and (storage.foldername(name))[1] = public.mi_estudio()::text
    and ((storage.foldername(name))[2] = public.mi_tatuador()::text or public.es_responsable())
  );

-- ------------------------------------------------------------- 5. arreglos --
-- Una tarjeta regalo solo se gasta en su estudio. El estudio del pago sale de su
-- tatuador (no de new.estudio_id, que puede no estar puesto aún).
create or replace function public.pago_con_tarjeta() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t tarjetas_regalo;
begin
  if tg_op = 'INSERT' then
    select * into t from tarjetas_regalo where id = new.tarjeta_id for update;
    if not found or t.anulada or t.estudio_id is distinct from (select estudio_id from tatuadores where id = new.tatuador_id) then
      raise exception 'Tarjeta regalo no válida' using errcode = 'P0002';
    end if;
    if t.caduca < new.fecha then raise exception 'La tarjeta regalo caducó el %', to_char(t.caduca, 'DD/MM/YYYY') using errcode = 'P0003'; end if;
    if t.saldo_cents < new.importe_cents then raise exception 'A la tarjeta regalo solo le quedan % €', replace(replace(to_char(t.saldo_cents / 100.0, 'FM999990.00'), '.', ','), ',00', '') using errcode = 'P0004'; end if;
    update tarjetas_regalo set saldo_cents = saldo_cents - new.importe_cents where id = t.id;
    return new;
  end if;
  update tarjetas_regalo set saldo_cents = saldo_cents + old.importe_cents where id = old.tarjeta_id;
  return old;
end
$$;

-- Al actualizar, además: nadie con sesión toca una fila de otro estudio (tampoco
-- desde una función security definer).
create or replace function public.fijar_estudio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e uuid;
begin
  if tg_table_name <> 'tarjetas_regalo' then  -- (la única sin tatuador_id)
    if new.tatuador_id is not null then
      select estudio_id into e from tatuadores where id = new.tatuador_id;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if new.estudio_id is distinct from old.estudio_id then
      raise exception 'No se puede cambiar el estudio';
    end if;
    if e <> old.estudio_id then
      raise exception 'Ese tatuador es de otro estudio';
    end if;
    if mi_estudio() <> old.estudio_id then
      raise exception 'Esa fila es de otro estudio';
    end if;
    return new;
  end if;
  new.estudio_id := coalesce(e, mi_estudio(), new.estudio_id);
  return new;
end
$$;

-- Si el navegador ya estaba suscrito con otra cuenta (quizá de otro estudio), la
-- suscripción se rehace para la cuenta nueva, en su estudio.
create or replace function public.push_guardar(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or (mi_tatuador() is null and not es_recepcion()) then
    raise exception 'Solo el equipo del estudio activa los avisos';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'Suscripción no válida';
  end if;
  delete from suscripciones_push where endpoint = p_endpoint;
  insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id, mostrador)
  values (p_endpoint, p_p256dh, p_auth, auth.uid(), mi_tatuador(), es_recepcion());
end
$$;

-- Solo las señales del propio estudio.
create or replace function public.senal_confirmar(p_senal uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s senales;
  pago uuid;
begin
  select * into s from senales where id = p_senal and pago_id is null and estudio_id = mi_estudio()
    and (tatuador_id = mi_tatuador() or es_recepcion()) for update;
  if not found then raise exception 'La señal no existe o ya está confirmada'; end if;
  insert into pagos (reserva_id, tatuador_id, importe_cents, forma)
  values (s.reserva_id, s.tatuador_id, s.importe_cents, 'bizum') returning id into pago;
  update senales set pago_id = pago, avisada_at = coalesce(avisada_at, now()) where id = s.id;
end
$$;
