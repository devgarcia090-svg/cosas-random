-- 1. Datos del estudio para los mensajes (nombre y web): así la app sirve tal
--    cual para otro estudio cambiando esta fila.
-- 2. Avisos en la app (notificaciones push del panel instalado), además de
--    Telegram: solicitud nueva, consentimiento firmado, resumen del día y señal
--    pagada por Bizum. Los manda la función «avisar» de Supabase (supabase/functions).
-- 3. Señal por Bizum: cada tatuador pone su número; desde la cita se pide la
--    señal con un enlace; el cliente avisa de que la ha enviado y el estudio la
--    confirma al verla en su banco (Bizum no permite comprobarlo solo).
-- 4. Tarjetas regalo del estudio: se venden en el mostrador y se canjean con
--    cualquier tatuador; cuentan como ingreso de quien la canjea.

-- --------------------------------------------------------------- 1. estudio --
create table public.estudio (
  id     boolean primary key default true check (id),
  nombre text not null,
  web    text not null  -- sin barra final
);
alter table public.estudio enable row level security;
revoke all on public.estudio from anon, authenticated;
insert into public.estudio (nombre, web) values ('Origin Tattoo Studio', 'https://origin-tattoo.pages.dev');

create function public.web_panel() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select web from estudio), '') || '/panel/'
$$;

-- ------------------------------------------------------------ 2. avisos push --
create table public.push_config (
  id      boolean primary key default true check (id),
  url     text not null,  -- la función «avisar» de Supabase
  secreto text not null   -- la misma clave que tiene la función: sin ella no envía nada
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;

-- Cada dispositivo donde alguien del estudio ha activado los avisos.
create table public.suscripciones_push (
  endpoint    text primary key,
  p256dh      text not null,
  auth        text not null,
  user_id     uuid not null references auth.users (id) on delete cascade,
  tatuador_id uuid references public.tatuadores (id) on delete cascade,
  mostrador   boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.suscripciones_push enable row level security;
revoke all on public.suscripciones_push from anon, authenticated;

create function public.push_guardar(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or (mi_tatuador() is null and not es_recepcion()) then
    raise exception 'Solo el equipo del estudio activa los avisos';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'Suscripción no válida';
  end if;
  insert into suscripciones_push (endpoint, p256dh, auth, user_id, tatuador_id, mostrador)
  values (p_endpoint, p_p256dh, p_auth, auth.uid(), mi_tatuador(), es_recepcion())
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, user_id = excluded.user_id,
        tatuador_id = excluded.tatuador_id, mostrador = excluded.mostrador;
end
$$;

create function public.push_quitar(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from suscripciones_push where endpoint = p_endpoint and user_id = auth.uid()
$$;

create function public.push_activo(p_endpoint text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from suscripciones_push where endpoint = p_endpoint and user_id = auth.uid())
$$;

-- Manda un aviso a los dispositivos del tatuador (y, si p_mostrador, a los del mostrador).
create function public.enviar_push(p_tatuador uuid, p_titulo text, p_texto text, p_mostrador boolean default true) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  cfg push_config;
  subs jsonb;
begin
  select * into cfg from push_config;
  if cfg is null then return; end if;
  select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) into subs
  from suscripciones_push where tatuador_id = p_tatuador or (p_mostrador and mostrador);
  if subs is null then return; end if;
  perform net.http_post(
    url := cfg.url,
    body := jsonb_build_object('subs', subs, 'titulo', p_titulo, 'texto', p_texto, 'url', '/panel/'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso-secreto', cfg.secreto)
  );
exception when others then
  null;  -- un aviso que falla nunca debe impedir lo demás
end
$$;

-- Aviso de prueba al dispositivo desde el que se pide (para comprobar que llegan).
create function public.push_probar(p_endpoint text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare
  cfg push_config;
  s suscripciones_push;
begin
  select * into cfg from push_config;
  select * into s from suscripciones_push where endpoint = p_endpoint and user_id = auth.uid();
  if cfg is null or s is null then return false; end if;
  perform net.http_post(
    url := cfg.url,
    body := jsonb_build_object('subs', jsonb_build_array(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)),
                               'titulo', 'Avisos activados', 'texto', 'Así te llegarán las solicitudes, las firmas y las señales.', 'url', '/panel/'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso-secreto', cfg.secreto)
  );
  return true;
end
$$;

-- Aviso por Telegram (texto largo, con enlace) y en la app (título y texto corto).
create function public.avisar(p_tatuador uuid, p_titulo text, p_texto text, p_telegram text, p_mostrador boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform enviar_telegram((select telegram_chat_id from tatuadores where id = p_tatuador), p_telegram);
  perform enviar_push(p_tatuador, p_titulo, p_texto, p_mostrador);
end
$$;

-- Solicitud nueva.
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
    chr(10) || 'Contéstala en tu panel: ' || web_panel());
  return new;
end
$$;

-- Consentimiento firmado (igual que en 0014, con el aviso por los dos canales).
create or replace function public.consentimiento_firmar(p_token text, p_datos jsonb, p_firma text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c consentimientos;
begin
  if jsonb_typeof(p_datos) <> 'object'
     or exists (select 1 from jsonb_object_keys(p_datos) k where k not in
          ('version', 'nombre', 'dni', 'nacimiento', 'telefono', 'tutor', 'zona', 'descripcion', 'salud', 'salud_detalle', 'fotos'))
     or jsonb_typeof(p_datos -> 'nombre') is distinct from 'string' or jsonb_typeof(p_datos -> 'dni') is distinct from 'string'
     or jsonb_typeof(coalesce(p_datos -> 'version', '0')) <> 'number'
     or jsonb_typeof(coalesce(p_datos -> 'salud', '[]')) <> 'array'
     or exists (select 1 from jsonb_array_elements(coalesce(p_datos -> 'salud', '[]')) e where jsonb_typeof(e) <> 'string')
     or jsonb_typeof(coalesce(p_datos -> 'fotos', 'false')) <> 'boolean'
     or jsonb_typeof(coalesce(p_datos -> 'tutor', 'null')) not in ('object', 'null')
     or exists (select 1 from jsonb_each(p_datos) e where e.key in ('nacimiento', 'telefono', 'zona', 'descripcion', 'salud_detalle')
                and jsonb_typeof(e.value) not in ('string', 'null')) then
    raise exception 'Datos no válidos';
  end if;
  if trim(p_datos ->> 'nombre') = '' or trim(p_datos ->> 'dni') = '' then
    raise exception 'Faltan el nombre o el DNI';
  end if;
  if p_firma is null or p_firma not like 'data:image/png;base64,%' or length(p_firma) > 400000 then
    raise exception 'Firma no válida';
  end if;
  if length(p_datos::text) > 20000 then
    raise exception 'Datos demasiado largos';
  end if;

  update consentimientos set datos = p_datos, firma = p_firma, firmado_at = now()
  where token = p_token and firmado_at is null and reutiliza is null and created_at > now() - interval '30 days'
  returning * into c;
  if not found then return false; end if;

  perform avisar(c.tatuador_id, 'Consentimiento firmado', (p_datos ->> 'nombre') || ' ha firmado el consentimiento informado.',
    (p_datos ->> 'nombre') || ' ha firmado el consentimiento informado. Lo tienes en su ficha del panel.');
  return true;
end
$$;

-- Resumen del día: también a quien solo tiene los avisos de la app.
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

  for t in select id, nombre from tatuadores tt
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
      'Buenos días, ' || t.nombre || '.' || chr(10) || cuerpo || chr(10) || chr(10) || 'Tu panel: ' || web_panel(), false);
    enviados := enviados + 1;
  end loop;
  return enviados;
end
$$;

-- El mensaje de bienvenida de Telegram lleva el nombre del estudio.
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
  perform enviar_telegram(chat, 'Listo: a partir de ahora te aviso aquí de cada solicitud de cita nueva. — ' || (select nombre from estudio));
  return 'conectado';
end
$$;

-- --------------------------------------------------------- 3. señal por Bizum --
alter table public.tatuadores add column bizum text check (bizum ~ '^\+?[0-9 ]{9,16}$');
-- (no se concede a anon ni authenticated: se lee con bizum_de y con el enlace de la señal)

create function public.bizum_de(p_tatuador uuid) returns text
language sql stable security definer set search_path = public as $$
  select bizum from tatuadores where id = p_tatuador and (id = mi_tatuador() or es_recepcion() or es_admin())
$$;

create function public.guardar_bizum(p_numero text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if mi_tatuador() is null then raise exception 'Solo cada tatuador cambia su Bizum'; end if;
  update tatuadores set bizum = nullif(trim(p_numero), '') where id = mi_tatuador();
end
$$;

create table public.senales (
  id            uuid primary key default gen_random_uuid(),
  reserva_id    uuid not null unique references public.reservas (id) on delete cascade,
  tatuador_id   uuid not null references public.tatuadores (id),
  importe_cents int  not null check (importe_cents > 0 and importe_cents <= 100000),
  token         text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  avisada_at    timestamptz,  -- el cliente dice que ya la ha enviado
  pago_id       uuid references public.pagos (id) on delete set null,  -- el estudio la ha visto en su banco
  created_at    timestamptz not null default now()
);
alter table public.senales enable row level security;
revoke all on public.senales from anon, authenticated;
grant select, delete on public.senales to authenticated;
grant insert (reserva_id, tatuador_id, importe_cents) on public.senales to authenticated;

create policy "el estudio ve las señales" on public.senales for select to authenticated
  using (tatuador_id = public.mi_tatuador() or public.es_recepcion() or public.es_admin());
create policy "el estudio pide señales" on public.senales for insert to authenticated
  with check ((tatuador_id = public.mi_tatuador() or public.es_recepcion())
              and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = senales.tatuador_id));
create policy "el estudio quita señales" on public.senales for delete to authenticated
  using (tatuador_id = public.mi_tatuador() or public.es_recepcion());

-- Lo que ve el cliente con su enlace.
create function public.senal_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tatuador', t.nombre, 'bizum', t.bizum, 'importe_cents', s.importe_cents,
    'fecha', r.fecha, 'inicio', r.inicio, 'fin', r.fin,
    'concepto', 'Señal ' || coalesce(nullif(split_part(trim(r.cliente), ' ', 1), ''), 'tatuaje') || ' ' || to_char(r.fecha, 'DD/MM'),
    'avisada', s.avisada_at is not null, 'pagada', s.pago_id is not null)
  from senales s join reservas r on r.id = s.reserva_id join tatuadores t on t.id = s.tatuador_id
  where s.token = p_token
$$;

-- «Ya he hecho el Bizum»: avisa una sola vez.
create function public.senal_avisar(p_token text) returns boolean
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
    quien || ' dice que ha enviado la señal de ' || cuanto || ' por Bizum. Compruébalo en tu banco y confírmala en la cita: ' || web_panel());
  return true;
end
$$;

-- El estudio la ha visto en su banco: se apunta como pago por Bizum.
create function public.senal_confirmar(p_senal uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s senales;
  pago uuid;
begin
  select * into s from senales where id = p_senal and pago_id is null
    and (tatuador_id = mi_tatuador() or es_recepcion()) for update;
  if not found then raise exception 'La señal no existe o ya está confirmada'; end if;
  insert into pagos (reserva_id, tatuador_id, importe_cents, forma)
  values (s.reserva_id, s.tatuador_id, s.importe_cents, 'bizum') returning id into pago;
  update senales set pago_id = pago, avisada_at = coalesce(avisada_at, now()) where id = s.id;
end
$$;

-- --------------------------------------------------------- 4. tarjetas regalo --
create function public.codigo_regalo() returns text
language plpgsql volatile set search_path = public as $$
declare
  letras text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- sin 0/O ni 1/I
  b bytea := uuid_send(gen_random_uuid());
  s text := '';
  i int;
begin
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10] loop  -- bytes sin los bits fijos de versión y variante
    s := s || substr(letras, get_byte(b, i) % 32 + 1, 1);
    if length(s) = 4 then s := s || '-'; end if;
  end loop;
  return s;
end
$$;

create table public.tarjetas_regalo (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique default public.codigo_regalo(),
  importe_cents int  not null check (importe_cents > 0 and importe_cents <= 500000),
  saldo_cents   int  not null check (saldo_cents >= 0),
  comprador     text not null default '' check (length(comprador) <= 80),
  para          text not null default '' check (length(para) <= 80),
  forma         text check (forma in ('efectivo', 'tarjeta', 'bizum', 'transferencia')),  -- cómo se pagó al comprarla
  caduca        date not null default (current_date + interval '1 year')::date,
  anulada       boolean not null default false,
  creada_por    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
alter table public.tarjetas_regalo enable row level security;
revoke all on public.tarjetas_regalo from anon, authenticated;
grant select on public.tarjetas_regalo to authenticated;
grant insert (importe_cents, comprador, para, forma, caduca) on public.tarjetas_regalo to authenticated;
grant update (comprador, para, caduca, anulada) on public.tarjetas_regalo to authenticated;

create policy "el estudio ve las tarjetas" on public.tarjetas_regalo for select to authenticated
  using (public.mi_tatuador() is not null or public.es_recepcion() or public.es_admin());
create policy "el estudio vende tarjetas" on public.tarjetas_regalo for insert to authenticated
  with check (public.mi_tatuador() is not null or public.es_recepcion());
create policy "el estudio cambia tarjetas" on public.tarjetas_regalo for update to authenticated
  using (public.mi_tatuador() is not null or public.es_recepcion())
  with check (public.mi_tatuador() is not null or public.es_recepcion());

-- Al venderla, el saldo es el importe.
create function public.tarjeta_nueva() returns trigger
language plpgsql set search_path = public as $$
begin
  new.saldo_cents := new.importe_cents;
  return new;
end
$$;
create trigger tarjetas_saldo_inicial before insert on public.tarjetas_regalo
  for each row execute function public.tarjeta_nueva();

-- Canjear: un pago con forma «regalo» que descuenta del saldo.
alter table public.pagos drop constraint pagos_forma_check;
alter table public.pagos
  add column tarjeta_id uuid references public.tarjetas_regalo (id),
  add constraint pagos_forma_check check (forma in ('efectivo', 'tarjeta', 'bizum', 'transferencia', 'regalo')),
  add constraint pagos_regalo_con_tarjeta check ((forma = 'regalo') = (tarjeta_id is not null));
create index pagos_tarjeta on public.pagos (tarjeta_id) where tarjeta_id is not null;

create function public.pago_con_tarjeta() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t tarjetas_regalo;
begin
  if tg_op = 'INSERT' then
    select * into t from tarjetas_regalo where id = new.tarjeta_id for update;
    if not found or t.anulada then raise exception 'Tarjeta regalo no válida' using errcode = 'P0002'; end if;
    if t.caduca < new.fecha then raise exception 'La tarjeta regalo caducó el %', to_char(t.caduca, 'DD/MM/YYYY') using errcode = 'P0003'; end if;
    if t.saldo_cents < new.importe_cents then raise exception 'A la tarjeta regalo solo le quedan % €', replace(replace(to_char(t.saldo_cents / 100.0, 'FM999990.00'), '.', ','), ',00', '') using errcode = 'P0004'; end if;
    update tarjetas_regalo set saldo_cents = saldo_cents - new.importe_cents where id = t.id;
    return new;
  end if;
  update tarjetas_regalo set saldo_cents = saldo_cents + old.importe_cents where id = old.tarjeta_id;
  return old;
end
$$;
create trigger pagos_tarjeta_canje before insert on public.pagos
  for each row when (new.tarjeta_id is not null) execute function public.pago_con_tarjeta();
create trigger pagos_tarjeta_devolver after delete on public.pagos
  for each row when (old.tarjeta_id is not null) execute function public.pago_con_tarjeta();

-- ------------------------------------------------------------------ permisos --
revoke execute on function public.web_panel(), public.push_guardar(text, text, text), public.push_quitar(text), public.push_activo(text), public.push_probar(text),
  public.enviar_push(uuid, text, text, boolean), public.avisar(uuid, text, text, text, boolean), public.bizum_de(uuid), public.guardar_bizum(text),
  public.senal_ver(text), public.senal_avisar(text), public.senal_confirmar(uuid), public.codigo_regalo(), public.tarjeta_nueva(),
  public.pago_con_tarjeta() from public, anon, authenticated;
grant execute on function public.senal_ver(text), public.senal_avisar(text) to anon, authenticated;
grant execute on function public.push_guardar(text, text, text), public.push_quitar(text), public.push_activo(text), public.push_probar(text),
  public.bizum_de(uuid), public.guardar_bizum(text), public.senal_confirmar(uuid) to authenticated;
-- codigo_regalo es el valor por defecto del código: lo ejecuta quien inserta la tarjeta.
grant execute on function public.codigo_regalo() to authenticated;
