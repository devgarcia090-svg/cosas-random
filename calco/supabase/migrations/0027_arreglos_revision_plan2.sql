-- Calco: arreglos de la revisión final del plan 2.

-- ------------------------------------------- soporte sin tokens vivos --
-- Con el token de un consentimiento sin firmar o de una señal sin avisar, el
-- soporte podría firmar o avisar por las funciones públicas. Solo ve los cerrados.
drop policy "soporte de Calco lee" on public.consentimientos;
create policy "soporte de Calco lee" on public.consentimientos for select to authenticated
  using (public.es_superadmin() and public.soporte_vigente(estudio_id) and firmado_at is not null);
drop policy "soporte de Calco lee" on public.senales;
create policy "soporte de Calco lee" on public.senales for select to authenticated
  using (public.es_superadmin() and public.soporte_vigente(estudio_id) and (avisada_at is not null or pago_id is not null));

-- ------------------------------------------- exportación apuntada --
-- Cada exportación queda en el registro que ve la responsable (si el estudio vuelve).
alter table public.soporte_entradas add column tipo text not null default 'soporte'
  check (tipo in ('soporte', 'exportacion'));

-- Una exportación no abre el soporte.
create or replace function public.soporte_vigente(p_estudio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_superadmin() and not exists (select 1 from miembros where user_id = auth.uid()) and exists (
    select 1 from estudios e join soporte_entradas s on s.estudio_id = e.id
    where e.id = p_estudio and e.soporte_hasta > now() and s.tipo = 'soporte'
      and s.user_id = auth.uid() and s.entrada >= e.soporte_desde)
$$;

alter function public.exportar_estudio(uuid) rename to exportar_estudio_datos;
revoke execute on function public.exportar_estudio_datos(uuid) from public, anon, authenticated;

create function public.exportar_estudio(p_estudio uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb := exportar_estudio_datos(p_estudio);
begin
  insert into soporte_entradas (estudio_id, user_id, email, tipo)
  select p_estudio, u.id, u.email, 'exportacion' from auth.users u where u.id = auth.uid();
  return r;
end
$$;
revoke execute on function public.exportar_estudio(uuid) from public, anon;
grant execute on function public.exportar_estudio(uuid) to authenticated;

-- ------------------------------------------- el superadmin no escribe a mano --
-- Quitar cuentas va por la Edge Function «cuentas» (borra también la de Auth),
-- y la baja de tatuadores por admin_tatuador_baja.
drop policy "superadmin quita miembros" on public.miembros;
drop policy "superadmin cambia tatuadores" on public.tatuadores;

-- La baja no puede ser anterior al alta.
create or replace function public.admin_tatuador_baja(p_tatuador uuid, p_baja date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  if p_baja is not null and p_baja < (select alta from tatuadores where id = p_tatuador) then
    raise exception 'La baja no puede ser anterior al alta' using errcode = '22023';
  end if;
  update tatuadores set baja = p_baja where id = p_tatuador;
  if not found then raise exception 'Ese tatuador no existe' using errcode = '22023'; end if;
end
$$;
