-- Calco: varios estudios en la misma base de datos.
--
-- 1. estudios: una fila por estudio (subdominio, datos, marca, módulos, activo).
--    Sustituye a la tabla «estudio» de una sola fila de 0015.
-- 2. miembros: quién trabaja en qué estudio y con qué rol (tatuador, recepción
--    o responsable). Sustituye a tatuadores.user_id, admins y recepcion.
--    superadmins: la gente de Calco (rol global).
-- 3. estudio_id en cada tabla de datos de un estudio. Lo pone un trigger a partir
--    del tatuador (nadie lo elige) y no se puede cambiar.
-- 4. mi_estudio(), es_responsable(), es_superadmin(); mi_tatuador() y
--    es_recepcion() leen de miembros. Si el estudio está inactivo, su personal no
--    es nadie (todo null/false), salvo la superadministración.
--
-- Las políticas siguen siendo las de Origin (se rehacen por estudio en 0017) y
-- las funciones públicas también (0018).

-- --------------------------------------------------------------- 1. estudios --
create table public.estudios (
  id               uuid primary key default gen_random_uuid(),
  subdominio       text not null unique,
  nombre           text not null check (char_length(nombre) between 1 and 80),
  nombre_corto     text,
  direccion        text,
  ciudad           text,
  region           text,
  normativa        text,
  telefono         text,
  instagram        text,
  mapa             text,
  titular          text,
  nif              text,
  resenas          text,
  logo             text,
  color_principal  text,
  color_secundario text,
  fondo            text not null default 'oscuro' check (fondo in ('oscuro', 'claro')),
  modulos          jsonb not null default
    '{"regalos":true,"bizum":true,"galeria":true,"consentimientos":true,"cuidados":true,"telegram":true}',
  activo           boolean not null default true,
  notas            text,
  created_at       timestamptz not null default now(),
  -- <subdominio>.calco.app: minúsculas, cifras y guiones, de 3 a 32.
  constraint estudios_subdominio_valido check (subdominio ~ '^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$'),
  -- Palabras reservadas. «demo» es el estudio de demostración de la plataforma (id fijo del seed).
  constraint estudios_subdominio_libre check (
    subdominio not in ('www', 'app', 'admin', 'api', 'panel', 'calco', 'demo', 'soporte', 'ayuda', 'correo', 'mail', 'static')
    or (subdominio = 'demo' and id = '00000000-0000-4000-8000-000000000d01'))
);
alter table public.estudios enable row level security;
revoke all on public.estudios from anon, authenticated;

-- Lo que había (el estudio de Origin) pasa a ser un estudio, si hay datos.
insert into public.estudios (subdominio, nombre)
select 'origin', e.nombre from public.estudio e
where exists (select 1 from public.tatuadores) or exists (select 1 from public.admins) or exists (select 1 from public.recepcion);

-- ------------------------------------------------------------- tatuadores --
alter table public.tatuadores
  add column estudio_id uuid references public.estudios (id),
  add column alta date not null default current_date,
  add column baja date;
update public.tatuadores set estudio_id = (select id from public.estudios limit 1);
alter table public.tatuadores
  alter column estudio_id set not null,
  drop constraint tatuadores_slug_key,
  add constraint tatuadores_slug_estudio unique (estudio_id, slug),
  add constraint tatuadores_id_estudio unique (id, estudio_id),  -- para la clave de miembros
  -- El slug va en la ruta (<subdominio>.calco.app/<slug>/): no puede ser una ruta de la app.
  add constraint tatuadores_slug_libre check (slug not in
    ('panel', 'cita', 'consentimiento', 'senal', 'privacidad', 'aviso-legal', 'tatuador', '_next', 'iconos', 'trabajos'));

-- ---------------------------------------------------------------- 2. miembros --
create table public.superadmins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.superadmins enable row level security;
revoke all on public.superadmins from anon, authenticated;

-- Una cuenta es de un solo estudio. Si es tatuador, su tatuador es de ese estudio.
create table public.miembros (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  estudio_id  uuid not null references public.estudios (id) on delete cascade,
  rol         text not null check (rol in ('tatuador', 'recepcion', 'responsable')),
  tatuador_id uuid unique,
  check ((rol = 'tatuador') = (tatuador_id is not null)),
  foreign key (tatuador_id, estudio_id) references public.tatuadores (id, estudio_id) on delete cascade
);
create index miembros_estudio on public.miembros (estudio_id);
alter table public.miembros enable row level security;
revoke all on public.miembros from anon, authenticated;

-- Las cuentas de Origin: tatuadores, administración (→ responsable) y recepción.
-- (Si una cuenta tenía dos papeles, se queda con el primero, como hacía el panel.)
insert into public.miembros (user_id, estudio_id, rol, tatuador_id)
select user_id, estudio_id, 'tatuador', id from public.tatuadores where user_id is not null;
insert into public.miembros (user_id, estudio_id, rol)
select user_id, (select id from public.estudios limit 1), 'responsable' from public.admins
on conflict (user_id) do nothing;
insert into public.miembros (user_id, estudio_id, rol)
select user_id, (select id from public.estudios limit 1), 'recepcion' from public.recepcion
on conflict (user_id) do nothing;

-- ------------------------------------------------------------- 4. funciones --
-- (van antes de borrar admins, recepcion y tatuadores.user_id, que leían las de antes)

-- El estudio de quien tiene la sesión (null si no es de ninguno o está inactivo).
create function public.mi_estudio() returns uuid
language sql stable security definer set search_path = public as $$
  select m.estudio_id from miembros m join estudios e on e.id = m.estudio_id
  where m.user_id = auth.uid() and e.activo
$$;

create or replace function public.mi_tatuador() returns uuid
language sql stable security definer set search_path = public as $$
  select m.tatuador_id from miembros m join estudios e on e.id = m.estudio_id
  where m.user_id = auth.uid() and m.rol = 'tatuador' and e.activo
$$;

create or replace function public.es_recepcion() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros m join estudios e on e.id = m.estudio_id
                 where m.user_id = auth.uid() and m.rol = 'recepcion' and e.activo)
$$;

-- es_admin() pasa a llamarse es_responsable(): al renombrarla, las políticas de
-- Origin que la usaban (leer reservas, solicitudes, pagos, clientes…) usan ya
-- es_responsable(). 0017 las rehace por estudio.
alter function public.es_admin() rename to es_responsable;
create or replace function public.es_responsable() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from miembros m join estudios e on e.id = m.estudio_id
                 where m.user_id = auth.uid() and m.rol = 'responsable' and e.activo)
$$;

create function public.es_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from superadmins where user_id = auth.uid())
$$;

revoke execute on function public.mi_estudio(), public.mi_tatuador(), public.es_recepcion(),
  public.es_responsable(), public.es_superadmin() from public, anon, authenticated;
grant execute on function public.mi_estudio(), public.mi_tatuador(), public.es_recepcion(),
  public.es_responsable(), public.es_superadmin() to authenticated;

-- Las que llamaban a es_admin() por su nombre.
-- La clave del bot de Telegram es de toda la plataforma: la cambia la superadministración.
create or replace function public.configurar_telegram(p_token text, p_usuario text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_superadmin() then raise exception 'Solo la administración de Calco puede configurar los avisos'; end if;
  insert into avisos_config (id, bot_token, bot_usuario) values (true, trim(p_token), trim(leading '@' from trim(p_usuario)))
  on conflict (id) do update set bot_token = excluded.bot_token, bot_usuario = excluded.bot_usuario;
end
$$;

create or replace function public.bizum_de(p_tatuador uuid) returns text
language sql stable security definer set search_path = public as $$
  select bizum from tatuadores
  where id = p_tatuador and (id = mi_tatuador() or (estudio_id = mi_estudio() and (es_recepcion() or es_responsable())))
$$;

drop table public.admins, public.recepcion;
alter table public.tatuadores drop column user_id;

-- ------------------------------------------------------------ 3. estudio_id --
-- En cada tabla de un estudio, el estudio de la fila. Lo que había es del único estudio.
do $$
declare t text;
begin
  foreach t in array array['reservas', 'solicitudes', 'pagos', 'horarios', 'cierres', 'clientes',
                           'consentimientos', 'galeria', 'senales', 'tarjetas_regalo', 'suscripciones_push'] loop
    execute format('alter table public.%I add column estudio_id uuid references public.estudios (id)', t);
    execute format('update public.%I set estudio_id = (select id from public.estudios limit 1)', t);
    execute format('alter table public.%I alter column estudio_id set not null', t);
    execute format('create index on public.%I (estudio_id)', t);
  end loop;
end $$;

-- El estudio sale del tatuador; si no hay tatuador (tarjetas regalo, avisos del
-- mostrador), del de quien tiene la sesión. No se puede cambiar, ni pasar la
-- fila a un tatuador de otro estudio.
create function public.fijar_estudio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e uuid;
begin
  if tg_table_name <> 'tarjetas_regalo' then  -- (la única sin tatuador_id)
    if new.tatuador_id is not null then
      select estudio_id into e from tatuadores where id = new.tatuador_id;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if new.estudio_id is distinct from old.estudio_id then
      raise exception 'No se puede cambiar el estudio';
    end if;
    if e <> old.estudio_id then
      raise exception 'Ese tatuador es de otro estudio';
    end if;
    return new;
  end if;
  new.estudio_id := coalesce(e, mi_estudio(), new.estudio_id);
  return new;
end
$$;
revoke execute on function public.fijar_estudio() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['reservas', 'solicitudes', 'pagos', 'horarios', 'cierres', 'clientes',
                           'consentimientos', 'galeria', 'senales', 'tarjetas_regalo', 'suscripciones_push'] loop
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.fijar_estudio()',
                   t || '_estudio', t);
  end loop;
end $$;

-- ------------------------------------------- 1. adiós a la tabla «estudio» --
-- El enlace del panel es el del subdominio de cada estudio.
drop function public.web_panel();
create function public.web_panel(p_estudio uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select 'https://' || subdominio || '.calco.app' from estudios where id = p_estudio), '') || '/panel/'
$$;
revoke execute on function public.web_panel(uuid) from public, anon, authenticated;

drop table public.estudio;

-- Las que leían «estudio» (igual que en 0015, con el estudio de la fila).
create or replace function public.avisar_solicitud() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform avisar(new.tatuador_id, 'Nueva solicitud de cita', new.nombre || ': ' || left(new.idea, 140),
    'Nueva solicitud de cita' || chr(10) || chr(10) ||
    'Nombre: ' || new.nombre || chr(10) ||
    'Contacto: ' || new.contacto || chr(10) ||
    'Idea: ' || left(new.idea, 400) || chr(10) ||
    'Prefiere: ' || coalesce(to_char(new.fecha_preferida, 'DD/MM/YYYY'), 'sin fecha') ||
      case when new.franja <> 'indiferente' then ', por la ' || new.franja else '' end || chr(10) ||
    case when cardinality(new.fotos) > 0
      then 'Fotos de referencia: ' || cardinality(new.fotos) || ' (míralas en el panel)' || chr(10) else '' end ||
    chr(10) || 'Contéstala en tu panel: ' || web_panel(new.estudio_id));
  return new;
end
$$;

create or replace function public.resumen_diario(p_forzar boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare
  ahora timestamp := now() at time zone 'Europe/Madrid';
  hoy date := ahora::date;
  t record;
  r record;
  texto text;
  manana text;
  cuerpo text;
  enviados int := 0;
begin
  if not p_forzar and extract(hour from ahora) <> 8 then return 0; end if;

  for t in select id, nombre, estudio_id from tatuadores tt
           where telegram_chat_id is not null or exists (select 1 from suscripciones_push s where s.tatuador_id = tt.id) loop
    texto := '';
    for r in
      select re.inicio, re.fin, coalesce(nullif(re.cliente, ''), 'Sin nombre') cliente, re.falta_cents, re.precio_cents,
             (select max(coalesce(c.firmado_at, p.firmado_at)) from consentimientos c left join consentimientos p on p.id = c.reutiliza where c.reserva_id = re.id) firmado,
             exists (select 1 from consentimientos c where c.reserva_id = re.id) preparado
      from reservas re where re.tatuador_id = t.id and re.fecha = hoy order by re.inicio
    loop
      texto := texto || chr(10) || '· ' ||
        case when r.fin = '24:00' then 'Todo el día' else to_char(r.inicio, 'HH24:MI') || '–' || to_char(r.fin, 'HH24:MI') end ||
        ' ' || r.cliente ||
        case when r.precio_cents is null then ' — sin precio'
             when r.falta_cents > 0 then ' — falta ' || replace(replace(to_char(r.falta_cents / 100.0, 'FM999990.00'), '.', ','), ',00', '') || ' €'
             else ' — pagado' end ||
        case when r.firmado is not null then '' when r.preparado then ' — consentimiento sin firmar' else ' — sin consentimiento' end;
    end loop;

    select string_agg(coalesce(nullif(re.cliente, ''), 'Sin nombre') || ' (' || to_char(re.inicio, 'HH24:MI') || ')', ', ' order by re.inicio) into manana
    from reservas re
    where re.tatuador_id = t.id and re.fecha = hoy + 1
      and not exists (select 1 from consentimientos c where c.reserva_id = re.id and (c.firmado_at is not null or c.reutiliza is not null));

    if texto = '' and manana is null then continue; end if;

    cuerpo := case when texto = '' then 'Hoy no tienes citas.' else 'Hoy tienes:' || texto end ||
      case when manana is null then '' else chr(10) || chr(10) || 'Mañana aún no han firmado el consentimiento: ' || manana || '. Mándales el enlace desde la cita.' end;
    perform avisar(t.id, 'Buenos días, ' || t.nombre, cuerpo,
      'Buenos días, ' || t.nombre || '.' || chr(10) || cuerpo || chr(10) || chr(10) || 'Tu panel: ' || web_panel(t.estudio_id), false);
    enviados := enviados + 1;
  end loop;
  return enviados;
end
$$;

create or replace function public.telegram_comprobar(p_peticion bigint) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  yo uuid := mi_tatuador();
  codigo text;
  respuesta jsonb;
  chat bigint;
begin
  if yo is null then raise exception 'Solo los tatuadores conectan su Telegram'; end if;
  select content::jsonb into respuesta from net._http_response where id = p_peticion;
  if respuesta is null then return 'esperando'; end if;
  select telegram_codigo into codigo from tatuadores where id = yo;
  select (u -> 'message' -> 'chat' ->> 'id')::bigint into chat
  from jsonb_array_elements(respuesta -> 'result') u
  where u -> 'message' ->> 'text' = '/start ' || codigo
  order by (u ->> 'update_id')::bigint desc limit 1;
  if chat is null then return 'no_encontrado'; end if;
  update tatuadores set telegram_chat_id = chat where id = yo;
  perform enviar_telegram(chat, 'Listo: a partir de ahora te aviso aquí de cada solicitud de cita nueva. — '
    || (select e.nombre from estudios e join tatuadores t on t.estudio_id = e.id where t.id = yo));
  return 'conectado';
end
$$;

create or replace function public.senal_avisar(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  s senales;
  quien text;
  cuanto text;
begin
  update senales set avisada_at = now() where token = p_token and avisada_at is null and pago_id is null returning * into s;
  if not found then return false; end if;
  select coalesce(nullif(trim(cliente), ''), 'Un cliente') into quien from reservas where id = s.reserva_id;
  cuanto := replace(replace(to_char(s.importe_cents / 100.0, 'FM999990.00'), '.', ','), ',00', '') || ' €';
  perform avisar(s.tatuador_id, 'Señal por Bizum', quien || ' dice que ha enviado la señal de ' || cuanto || '. Compruébalo y confírmala en la cita.',
    quien || ' dice que ha enviado la señal de ' || cuanto || ' por Bizum. Compruébalo en tu banco y confírmala en la cita: ' || web_panel(s.estudio_id));
  return true;
end
$$;
