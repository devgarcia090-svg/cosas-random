-- Los dos tatuadores del estudio. Ids fijos para que las pruebas los conozcan.
insert into public.tatuadores (id, slug, nombre, orden) values
  ('00000000-0000-4000-8000-00000000000a', 'sergio', 'Sergio', 1),
  ('00000000-0000-4000-8000-00000000000b', 'josan',  'Josan',  2)
on conflict (id) do nothing;
