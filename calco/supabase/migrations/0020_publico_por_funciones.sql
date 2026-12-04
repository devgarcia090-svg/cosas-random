-- Calco: el público no lee tablas, solo pide lo de un estudio.
--
-- Con 0018 anon podía hacer SELECT de tatuadores, galeria, horarios y cierres de
-- todos los estudios activos (y ver sus estudio_id). Ahora anon no lee esas
-- tablas; la web pública lo pide por estudio con funciones, como ocupacion():
--   - tatuadores: estudio_publico(subdominio) (0018), solo los dados de alta.
--   - galeria_publica(estudio), horarios_publicos(estudio), cierres_publicos(estudio):
--     solo de un estudio activo y con las mismas columnas que veía la web.
-- Con sesión (panel) todo sigue igual: las políticas quedan solo para authenticated.
--
-- (dia_abierto, estudio_activo, carpeta_valida, los triggers de solicitudes y los
-- enlaces son security definer: no dependen de que anon lea estas tablas.)

-- ------------------------------------------------------------ sin lectura --
revoke select on public.tatuadores, public.galeria, public.horarios, public.cierres from anon;

drop policy "todos ven a los tatuadores" on public.tatuadores;
create policy "todos ven a los tatuadores" on public.tatuadores
  for select to authenticated using (public.estudio_activo(estudio_id));

drop policy "todos ven la galería" on public.galeria;
create policy "todos ven la galería" on public.galeria
  for select to authenticated using (public.estudio_activo(estudio_id));

drop policy "todos ven los horarios" on public.horarios;
create policy "todos ven los horarios" on public.horarios
  for select to authenticated using (public.estudio_activo(estudio_id));

drop policy "todos ven los cierres" on public.cierres;
create policy "todos ven los cierres" on public.cierres
  for select to authenticated using (public.estudio_activo(estudio_id));

-- ------------------------------------------------------------- funciones --
-- Las fotos publicadas de un estudio activo, de la más nueva a la más antigua.
create function public.galeria_publica(p_estudio uuid)
returns table (id uuid, tatuador_id uuid, ruta text, titulo text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.tatuador_id, g.ruta, g.titulo, g.created_at
  from galeria g join estudios e on e.id = g.estudio_id
  where g.estudio_id = p_estudio and e.activo
  order by g.created_at desc
$$;

-- El horario semanal de los tatuadores de un estudio activo.
create function public.horarios_publicos(p_estudio uuid)
returns table (tatuador_id uuid, dia smallint, abierto boolean, abre time, cierra time)
language sql stable security definer set search_path = public as $$
  select h.tatuador_id, h.dia, h.abierto, h.abre, h.cierra
  from horarios h join estudios e on e.id = h.estudio_id
  where h.estudio_id = p_estudio and e.activo
$$;

-- Los días cerrados que aún no han pasado (sin el motivo), de un estudio activo.
-- (current_date va en UTC, como mucho un día por detrás de Madrid: sobra alguno, no falta.)
create function public.cierres_publicos(p_estudio uuid)
returns table (id uuid, tatuador_id uuid, desde date, hasta date)
language sql stable security definer set search_path = public as $$
  select c.id, c.tatuador_id, c.desde, c.hasta
  from cierres c join estudios e on e.id = c.estudio_id
  where c.estudio_id = p_estudio and e.activo and c.hasta >= current_date
  order by c.desde
$$;

revoke execute on function public.galeria_publica(uuid), public.horarios_publicos(uuid), public.cierres_publicos(uuid)
  from public, anon, authenticated;
grant execute on function public.galeria_publica(uuid), public.horarios_publicos(uuid), public.cierres_publicos(uuid)
  to anon, authenticated;
