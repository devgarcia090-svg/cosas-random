-- Calco: cuota del mes y funciones del panel de Calco (superadministración).

-- -------------------------------------------------------- tatuador_de_alta --
-- (0021) Tampoco cuenta si su estudio está inactivo, como dia_abierto y carpeta_valida.
create or replace function public.tatuador_de_alta(p_tatuador uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tatuadores t join estudios e on e.id = t.estudio_id
                 where t.id = p_tatuador and e.activo and de_alta(t.alta, t.baja))
$$;
