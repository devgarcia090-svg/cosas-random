-- Calco: permiso de soporte de 48 h.
--
-- La responsable de un estudio da permiso a Calco durante 48 h (y lo puede
-- retirar antes). Con el permiso vigente, la superadministración registra su
-- entrada y desde entonces LEE los datos del estudio; nunca los escribe.
-- Las políticas miran el permiso en cada consulta: si caduca o se retira, la
-- siguiente ya no devuelve nada. Un permiso nuevo pide una entrada nueva.
-- La responsable ve el registro de entradas.

-- ----------------------------------------------------------------- permiso --
-- Las dos null = sin permiso. Se leen como el resto del estudio; solo se
-- cambian con soporte_permitir() (no van en el grant update de 0017).
alter table public.estudios add column soporte_desde timestamptz, add column soporte_hasta timestamptz;
grant select (soporte_desde, soporte_hasta) on public.estudios to authenticated;

-- Nadie la escribe directamente: solo soporte_entrar().
create table public.soporte_entradas (
  id         bigint generated always as identity primary key,
  estudio_id uuid not null references public.estudios on delete cascade,
  user_id    uuid not null,
  email      text not null,
  entrada    timestamptz not null default now()
);
create index on public.soporte_entradas (estudio_id, user_id);
alter table public.soporte_entradas enable row level security;
revoke all on public.soporte_entradas from anon, authenticated;
grant select on public.soporte_entradas to authenticated;
create policy "la responsable ve las entradas" on public.soporte_entradas for select to authenticated
  using (estudio_id = public.mi_estudio() and public.es_responsable());

-- true: 48 h desde ahora (devuelve hasta cuándo); false: lo retira (null).
create function public.soporte_permitir(p_activar boolean) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if not es_responsable() then raise exception 'Solo el responsable del estudio' using errcode = '42501'; end if;
  update estudios set soporte_desde = case when p_activar then now() end,
                      soporte_hasta = case when p_activar then now() + interval '48 hours' end
  where id = mi_estudio()
  returning soporte_hasta into v;
  return v;
end
$$;

-- El superadmin entra en un estudio con permiso: queda apuntado. Si no, null y nada.
create function public.soporte_entrar(p_estudio uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if not es_superadmin() then return null; end if;
  select soporte_hasta into v from estudios where id = p_estudio and soporte_hasta > now();
  if v is null then return null; end if;
  insert into soporte_entradas (estudio_id, user_id, email)
  select p_estudio, u.id, u.email from auth.users u where u.id = auth.uid();
  return v;
end
$$;

-- Superadmin sin estudio propio (ni siquiera inactivo), permiso vigente y una
-- entrada suya desde que se dio este permiso.
create function public.soporte_vigente(p_estudio uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_superadmin() and not exists (select 1 from miembros where user_id = auth.uid()) and exists (
    select 1 from estudios e join soporte_entradas s on s.estudio_id = e.id
    where e.id = p_estudio and e.soporte_hasta > now()
      and s.user_id = auth.uid() and s.entrada >= e.soporte_desde)
$$;

revoke execute on function public.soporte_permitir(boolean), public.soporte_entrar(uuid), public.soporte_vigente(uuid)
  from public, anon;
grant execute on function public.soporte_permitir(boolean), public.soporte_entrar(uuid), public.soporte_vigente(uuid)
  to authenticated;

-- --------------------------------------------------------------- políticas --
-- La restrictiva de 0017 deja pasar el soporte al leer; para escribir sigue
-- pidiendo su estudio (y no hay ninguna permisiva de escritura para el soporte).
-- En un delete solo cuenta el using: otra restrictiva, solo de borrado, pide su
-- estudio (las permisivas de borrado de 0017 no miran el estudio).
-- es_superadmin() delante corta pronto para el resto de cuentas. Sin «(select …)»:
-- un sublink aquí da 42P17 en consentimientos, cuya política de alta se lee a sí misma.
-- suscripciones_push queda fuera: el soporte no ve los avisos.
do $$
declare t text;
begin
  foreach t in array array['reservas', 'solicitudes', 'pagos', 'horarios', 'cierres', 'clientes',
                           'consentimientos', 'galeria', 'senales', 'tarjetas_regalo'] loop
    execute format('drop policy "solo su estudio" on public.%I', t);
    execute format('create policy "solo su estudio" on public.%I as restrictive for all to authenticated
                    using (estudio_id = public.mi_estudio() or (public.es_superadmin() and public.soporte_vigente(estudio_id)))
                    with check (estudio_id = public.mi_estudio())', t);
    execute format('create policy "solo su estudio borra" on public.%I as restrictive for delete to authenticated
                    using (estudio_id = public.mi_estudio())', t);
    execute format('create policy "soporte de Calco lee" on public.%I for select to authenticated
                    using (public.es_superadmin() and public.soporte_vigente(estudio_id))', t);
  end loop;
end $$;

-- Storage: <estudio_id>/<tatuador_id>/<archivo>. Se compara como texto, sin
-- cast a uuid, para que una ruta rara no dé error.
create policy "soporte: ver fotos" on storage.objects for select to authenticated
  using (bucket_id in ('referencias', 'galeria') and (select public.es_superadmin())
         and exists (select 1 from public.estudios e
                     where e.id::text = (storage.foldername(name))[1] and public.soporte_vigente(e.id)));

-- ---------------------------------------------------------------- miembros --
-- El superadmin no se da de alta (ni se cambia) en un estudio: se saltaría el
-- permiso de soporte. Las altas van por la Edge Function «cuentas» (service_role).
-- Quitar miembros sigue como en 0017.
revoke insert, update on public.miembros from authenticated;
drop policy "superadmin da de alta miembros" on public.miembros;
drop policy "superadmin cambia miembros" on public.miembros;

-- ------------------------------------------------------- panel de Calco --
create or replace function public.admin_estudios(p_mes date)
returns table (id uuid, subdominio text, nombre text, activo boolean, notas text, created_at timestamptz,
               facturables integer, cuota_cents integer, soporte_hasta timestamptz, tatuadores jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco' using errcode = '42501'; end if;
  return query
  select e.id, e.subdominio, e.nombre, e.activo, e.notas, e.created_at,
         tatuadores_facturables(e.id, p_mes), cuota_mes(e.id, p_mes), e.soporte_hasta,
         coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre, 'slug', t.slug,
                                                       'alta', t.alta, 'baja', t.baja) order by t.alta, t.nombre)
                   from tatuadores t where t.estudio_id = e.id), '[]')
  from estudios e
  order by e.nombre;
end
$$;
