-- Calco: los enlaces del estudio (mapa, reseñas y logo) son https:// (o están vacíos).
-- Salen como href/src en la web, en el manifest y en el Worker: nada de javascript:
-- ni de http:// que el navegador bloquee como contenido mixto.
alter table public.estudios
  add constraint estudios_mapa_https check (mapa is null or mapa = '' or mapa ~* '^https://'),
  add constraint estudios_resenas_https check (resenas is null or resenas = '' or resenas ~* '^https://'),
  add constraint estudios_logo_https check (logo is null or logo = '' or logo ~* '^https://');
