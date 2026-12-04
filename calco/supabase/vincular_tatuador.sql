-- Vincula una cuenta de acceso (creada en Authentication → Users) con su agenda.
--
--   psql "$DATABASE_URL" -v email="'sergio@correo.com'" -v slug="'sergio'" \
--     -f supabase/vincular_tatuador.sql
--
-- También vale pegarlo en el SQL Editor cambiando :email y :slug por los valores.

update public.tatuadores
set user_id = (select id from auth.users where email = :email)
where slug = :slug
returning nombre, user_id;
