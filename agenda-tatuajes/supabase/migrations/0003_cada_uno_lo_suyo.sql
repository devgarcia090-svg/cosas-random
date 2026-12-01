-- Cada tatuador sólo lee sus reservas (clientes, notas y dinero).
-- Las horas ocupadas del compañero las ve con ocupacion(), igual que el público.

drop policy "el estudio ve todas las reservas" on public.reservas;

create policy "cada uno ve las suyas" on public.reservas
  for select to authenticated using (tatuador_id = public.mi_tatuador());
