-- Diseño del tatuaje: el boceto que prepara el tatuador para la cita, guardado en la ficha del cliente.
-- Mismas reglas que las fotos del trabajo terminado (hasta 6, privadas, las edita quien lleva la cita).
alter table public.reservas
  add column fotos_diseno text[] not null default '{}' check (cardinality(fotos_diseno) <= 6);

grant update (fotos_diseno) on public.reservas to authenticated;
