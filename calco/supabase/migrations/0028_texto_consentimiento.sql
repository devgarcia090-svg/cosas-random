-- Calco: texto del consentimiento por comunidad autónoma (plan 3).
--
-- Plantillas globales (una genérica y las comunidades de los primeros clientes);
-- el estudio puede dejar la suya (solo las declaraciones; las preguntas de salud y
-- el consentimiento RGPD no se editan). Al firmar se guarda en el propio
-- consentimiento el texto que se firmó, para que cambiar el texto después no
-- cambie lo ya firmado.

create table public.plantillas_consentimiento (
  region        text primary key,           -- 'generica' o el nombre de la comunidad, en minúsculas
  normativa     text not null,
  declaraciones jsonb not null
);
alter table public.plantillas_consentimiento enable row level security;
revoke all on public.plantillas_consentimiento from anon, authenticated;  -- solo se lee por consentimiento_texto()

insert into public.plantillas_consentimiento (region, normativa, declaraciones) values
  ('generica', 'la normativa higiénico-sanitaria de tatuaje de su comunidad autónoma', '[
    "Me han explicado en qué consiste el tatuaje, que es permanente y que quitarlo es costoso y puede no ser completo.",
    "Me han informado de los riesgos (infección, reacción a las tintas, mala cicatrización) y de los cuidados posteriores, que me comprometo a seguir.",
    "Me han informado de que se usa material estéril o de un solo uso.",
    "He contestado con sinceridad a las preguntas de salud y no estoy bajo los efectos del alcohol ni de drogas.",
    "Doy mi consentimiento para que me hagan el tatuaje descrito."]'),
  ('región de murcia', 'el Decreto 17/2003 de la Región de Murcia (tatuaje y piercing)', '[
    "Me han explicado en qué consiste el tatuaje, que es permanente y que quitarlo es costoso y puede no ser completo.",
    "Me han informado de los riesgos (infección, reacción a las tintas, mala cicatrización) y de los cuidados posteriores, que me comprometo a seguir.",
    "Me han informado de que se usa material estéril o de un solo uso.",
    "He contestado con sinceridad a las preguntas de salud y no estoy bajo los efectos del alcohol ni de drogas.",
    "Doy mi consentimiento para que me hagan el tatuaje descrito."]');

-- Texto propio del estudio (null = el de la plantilla de su comunidad).
create function public.declaraciones_validas(p jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) between 1 and 12 and length(p::text) < 6000
     and not exists (select 1 from jsonb_array_elements(p) e
                     where jsonb_typeof(e) <> 'string' or length(trim(e #>> '{}')) = 0)
$$;
alter table public.estudios add column consentimiento_declaraciones jsonb
  check (consentimiento_declaraciones is null or public.declaraciones_validas(consentimiento_declaraciones));
grant select (consentimiento_declaraciones) on public.estudios to authenticated;
grant update (consentimiento_declaraciones) on public.estudios to authenticated;

-- {normativa, declaraciones} que rige hoy para un estudio. Sin grants: solo la usan
-- consentimiento_ver y el trigger de firma.
create function public.consentimiento_texto(p_estudio uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'normativa', coalesce(nullif(trim(e.normativa), ''), p.normativa),
    'declaraciones', coalesce(e.consentimiento_declaraciones, p.declaraciones))
  from estudios e
  join plantillas_consentimiento p on p.region = coalesce(
    (select region from plantillas_consentimiento where region = lower(trim(e.region))), 'generica')
  where e.id = p_estudio
$$;
revoke execute on function public.consentimiento_texto(uuid) from public, anon, authenticated;

-- Al firmar, el consentimiento guarda el texto que se firmó.
create function public.consentimiento_guarda_texto() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.firmado_at is null and new.firmado_at is not null then
    new.datos := new.datos || consentimiento_texto(new.estudio_id);
  end if;
  return new;
end
$$;
create trigger consentimientos_guarda_texto before update on public.consentimientos
  for each row execute function public.consentimiento_guarda_texto();

-- consentimiento_ver (0019) con el texto vigente.
create or replace function public.consentimiento_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not e.activo then '{"error": "no_disponible"}'::jsonb else jsonb_build_object(
    'subdominio', e.subdominio,
    'tatuador', t.nombre,
    'fecha', r.fecha,
    'cliente', r.cliente,
    'firmado', c.firmado_at is not null,
    'texto', consentimiento_texto(e.id),
    'previo', case when c.firmado_at is null and c.reutiliza is null and c.cliente_id is not null
                    and exists (select 1 from clientes k where k.id = c.cliente_id and k.clave not like 'nombre:%') then (
      select jsonb_build_object('nombre', p.datos -> 'nombre',
                                'dni_final', right(p.datos ->> 'dni', 4),
                                'nacimiento', p.datos -> 'nacimiento', 'telefono', p.datos -> 'telefono',
                                'tutor', case when p.datos -> 'tutor' is null or jsonb_typeof(p.datos -> 'tutor') <> 'object' then null
                                              else jsonb_build_object('nombre', p.datos -> 'tutor' -> 'nombre', 'relacion', p.datos -> 'tutor' -> 'relacion') end)
      from consentimientos p
      where p.cliente_id = c.cliente_id and p.tatuador_id = c.tatuador_id and p.firmado_at is not null
      order by p.firmado_at desc limit 1) end
  ) end
  from consentimientos c
  join tatuadores t on t.id = c.tatuador_id
  join estudios e on e.id = c.estudio_id
  left join reservas r on r.id = c.reserva_id
  where c.token = p_token and (c.firmado_at is not null or c.created_at > now() - interval '30 days')
$$;
