-- Avisos por Telegram: cuando llega una solicitud, el bot del estudio escribe al
-- tatuador. La clave del bot la guarda la administración y nadie puede leerla
-- desde la web; cada tatuador conecta su Telegram con un enlace propio.

create extension if not exists pg_net with schema extensions;

create table public.avisos_config (
  id          boolean primary key default true check (id),
  bot_token   text not null,
  bot_usuario text not null
);
alter table public.avisos_config enable row level security;
revoke all on public.avisos_config from anon, authenticated;

alter table public.tatuadores
  add column telegram_chat_id bigint,
  add column telegram_codigo  text not null default replace(gen_random_uuid()::text, '-', '');
-- (las columnas nuevas no se conceden a anon ni authenticated: solo las leen estas funciones)

-- Envío de un mensaje (asíncrono, por pg_net).
create function public.enviar_telegram(p_chat bigint, p_texto text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  cfg avisos_config;
begin
  select * into cfg from avisos_config;
  if cfg is null or p_chat is null then return; end if;
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || cfg.bot_token || '/sendMessage',
    body := jsonb_build_object('chat_id', p_chat, 'text', p_texto, 'disable_web_page_preview', true),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
exception when others then
  null;  -- un aviso que falla nunca debe impedir guardar la solicitud
end
$$;
revoke execute on function public.enviar_telegram(bigint, text) from public;

-- Aviso al tatuador cuando entra una solicitud.
create function public.avisar_solicitud() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  chat bigint;
begin
  select telegram_chat_id into chat from tatuadores where id = new.tatuador_id;
  perform enviar_telegram(chat,
    'Nueva solicitud de cita' || chr(10) || chr(10) ||
    'Nombre: ' || new.nombre || chr(10) ||
    'Contacto: ' || new.contacto || chr(10) ||
    'Idea: ' || left(new.idea, 400) || chr(10) ||
    'Prefiere: ' || coalesce(to_char(new.fecha_preferida, 'DD/MM/YYYY'), 'sin fecha') ||
      case when new.franja <> 'indiferente' then ', por la ' || new.franja else '' end || chr(10) || chr(10) ||
    'Contéstala en tu panel: https://origin-tattoo.pages.dev/panel/');
  return new;
end
$$;
create trigger solicitudes_aviso after insert on public.solicitudes
  for each row execute function public.avisar_solicitud();

-- Administración: guarda la clave del bot (no se puede volver a leer).
create function public.configurar_telegram(p_token text, p_usuario text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not es_admin() then raise exception 'Solo la administración puede configurar los avisos'; end if;
  insert into avisos_config (id, bot_token, bot_usuario) values (true, trim(p_token), trim(leading '@' from trim(p_usuario)))
  on conflict (id) do update set bot_token = excluded.bot_token, bot_usuario = excluded.bot_usuario;
end
$$;

-- Estado para el panel: ¿hay bot?, ¿está conectado este tatuador?, enlace para conectarlo.
create function public.telegram_estado() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'bot', (select bot_usuario from avisos_config),
    'conectado', (select telegram_chat_id is not null from tatuadores where id = mi_tatuador()),
    'enlace', (select 'https://t.me/' || c.bot_usuario || '?start=' || t.telegram_codigo
               from avisos_config c, tatuadores t where t.id = mi_tatuador())
  )
$$;

-- Conectar: pide a Telegram los últimos mensajes del bot…
create function public.telegram_buscar() returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare
  cfg avisos_config;
begin
  if mi_tatuador() is null then raise exception 'Solo los tatuadores conectan su Telegram'; end if;
  select * into cfg from avisos_config;
  if cfg is null then raise exception 'El bot del estudio aún no está configurado'; end if;
  return net.http_get('https://api.telegram.org/bot' || cfg.bot_token || '/getUpdates?allowed_updates=%5B%22message%22%5D');
end
$$;

-- …y busca el «/start <código>» de este tatuador para guardar su chat.
create function public.telegram_comprobar(p_peticion bigint) returns text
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
  perform enviar_telegram(chat, 'Listo: a partir de ahora te aviso aquí de cada solicitud de cita nueva. — Origin Tattoo Studio');
  return 'conectado';
end
$$;

create function public.telegram_desconectar() returns void
language sql security definer set search_path = public as $$
  update tatuadores set telegram_chat_id = null, telegram_codigo = replace(gen_random_uuid()::text, '-', '') where id = mi_tatuador()
$$;

revoke execute on function public.avisar_solicitud(), public.configurar_telegram(text, text), public.telegram_estado(),
  public.telegram_buscar(), public.telegram_comprobar(bigint), public.telegram_desconectar() from public;
grant execute on function public.configurar_telegram(text, text), public.telegram_estado(), public.telegram_buscar(),
  public.telegram_comprobar(bigint), public.telegram_desconectar() to authenticated;
