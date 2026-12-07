-- Baja de un estudio a una fecha (fin del mes pagado): da de baja en ese día a todos sus tatuadores
-- que siguen de alta, de un solo golpe. Los que ya tenían una baja igual o anterior no se tocan.
-- Devuelve cuántos tatuadores se han dado de baja.
create function public.admin_estudio_baja(p_estudio uuid, p_baja date) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  if not exists (select 1 from estudios where id = p_estudio) then raise exception 'Ese estudio no existe' using errcode = '22023'; end if;
  if p_baja is null or p_baja < current_date then raise exception 'La baja tiene que ser de hoy en adelante' using errcode = '22023'; end if;
  if exists (select 1 from tatuadores where estudio_id = p_estudio and alta > p_baja and (baja is null or baja > p_baja)) then
    raise exception 'La baja no puede ser anterior al alta' using errcode = '22023';
  end if;
  update tatuadores set baja = p_baja where estudio_id = p_estudio and (baja is null or baja > p_baja);
  get diagnostics n = row_count;
  return n;
end
$$;
revoke execute on function public.admin_estudio_baja(uuid, date) from public, anon;
grant execute on function public.admin_estudio_baja(uuid, date) to authenticated;
