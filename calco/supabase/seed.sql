-- Dos estudios de prueba. Ids fijos para que las pruebas los conozcan.
--   demo: Ana y Leo.   otro: Rita.
insert into public.estudios (id, subdominio, nombre, nombre_corto, ciudad) values
  ('00000000-0000-4000-8000-000000000d01', 'demo', 'Estudio Demo', 'Demo', 'Madrid'),
  ('00000000-0000-4000-8000-000000000d02', 'otro', 'Otro Estudio', 'Otro', 'Valencia')
on conflict (id) do nothing;

insert into public.tatuadores (id, estudio_id, slug, nombre, orden) values
  ('00000000-0000-4000-8000-000000000a01', '00000000-0000-4000-8000-000000000d01', 'ana',  'Ana',  1),
  ('00000000-0000-4000-8000-000000000a02', '00000000-0000-4000-8000-000000000d01', 'leo',  'Leo',  2),
  ('00000000-0000-4000-8000-000000000a03', '00000000-0000-4000-8000-000000000d02', 'rita', 'Rita', 1)
on conflict (id) do nothing;
