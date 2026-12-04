-- Vincula una cuenta de acceso (creada en Authentication → Users) con su agenda.
--
--   psql "$DATABASE_URL" -v email="'ana@correo.com'" -v slug="'ana'" -v estudio="'demo'" \
--     -f supabase/vincular_tatuador.sql
--
-- También vale pegarlo en el SQL Editor cambiando :email, :slug y :estudio (subdominio) por los valores.

insert into public.miembros (user_id, estudio_id, rol, tatuador_id)
select u.id, t.estudio_id, 'tatuador', t.id
from auth.users u, public.tatuadores t join public.estudios e on e.id = t.estudio_id
where u.email = :email and t.slug = :slug and e.subdominio = :estudio
returning user_id, tatuador_id;
