-- Ficha de cliente y consentimiento informado firmado en el móvil.
--
-- Clientes: cada tatuador tiene los suyos. No hay que darlos de alta: al guardar
-- una cita se enlaza sola con el cliente del mismo teléfono o Instagram (o, si
-- no hay contacto, del mismo nombre), y si no existe se crea.
--
-- Consentimientos: el tatuador genera un enlace secreto para una cita; el cliente
-- lo abre (en su móvil o en el del estudio), rellena y firma. Una vez firmado no
-- se puede cambiar ni volver a abrir el formulario. Contiene datos de salud: solo
-- lo ven su tatuador y la administración. Se conserva aunque se borre la cita.

-- ---------------------------------------------------------------- clientes --
create table public.clientes (
  id          uuid primary key default gen_random_uuid(),
  tatuador_id uuid not null references public.tatuadores (id),
  nombre      text not null default '',
  contacto    text not null default '',
  clave       text not null,
  notas       text not null default '' check (length(notas) <= 2000),
  created_at  timestamptz not null default now(),
  unique (tatuador_id, clave)
);

-- Clave para reconocer al mismo cliente: los 9 últimos dígitos del teléfono
-- (quita el +34 y los espacios), el Instagram sin @, o el nombre.
create function public.clave_cliente(p_contacto text, p_nombre text) returns text
language sql immutable as $$
  select case
    when length(regexp_replace(coalesce(p_contacto, ''), '\D', '', 'g')) >= 9
      then 'tel:' || right(regexp_replace(p_contacto, '\D', '', 'g'), 9)
    when trim(coalesce(p_contacto, '')) <> ''
      then 'ig:' || lower(trim(leading '@' from trim(p_contacto)))
    when trim(coalesce(p_nombre, '')) <> ''
      then 'nombre:' || lower(trim(p_nombre))
  end
$$;

alter table public.reservas
  add column cliente_id uuid references public.clientes (id) on delete set null,
  add column fotos_final text[] not null default '{}' check (cardinality(fotos_final) <= 6);
create index reservas_cliente on public.reservas (cliente_id);

create function public.enlazar_cliente() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k text := clave_cliente(new.contacto, new.cliente);
begin
  if new.cliente_id is null and k is not null then
    insert into clientes (tatuador_id, nombre, contacto, clave)
    values (new.tatuador_id, trim(new.cliente), trim(new.contacto), k)
    on conflict (tatuador_id, clave) do update
      set nombre = case when clientes.nombre = '' then excluded.nombre else clientes.nombre end
    returning id into new.cliente_id;
  end if;
  return new;
end
$$;
revoke execute on function public.enlazar_cliente() from public;
create trigger reservas_cliente before insert or update on public.reservas
  for each row execute function public.enlazar_cliente();

-- Las citas que ya había se enlazan ahora.
update public.reservas set cliente = cliente where cliente_id is null;

alter table public.clientes enable row level security;
revoke all on public.clientes from anon, authenticated;
grant select, update (nombre, contacto, notas) on public.clientes to authenticated;
create policy "cada uno ve sus clientes" on public.clientes
  for select to authenticated using (tatuador_id = public.mi_tatuador() or public.es_admin());
create policy "cada uno edita sus clientes" on public.clientes
  for update to authenticated using (tatuador_id = public.mi_tatuador()) with check (tatuador_id = public.mi_tatuador());

-- ------------------------------------------------------- consentimientos ----
create table public.consentimientos (
  id          uuid primary key default gen_random_uuid(),
  tatuador_id uuid not null references public.tatuadores (id),
  reserva_id  uuid references public.reservas (id) on delete set null,
  cliente_id  uuid references public.clientes (id) on delete set null,
  token       text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  created_at  timestamptz not null default now(),
  firmado_at  timestamptz,
  datos       jsonb,
  firma       text
);
create index consentimientos_reserva on public.consentimientos (reserva_id);
create index consentimientos_cliente on public.consentimientos (cliente_id);

alter table public.consentimientos enable row level security;
revoke all on public.consentimientos from anon, authenticated;
grant select, delete on public.consentimientos to authenticated;
grant insert (tatuador_id, reserva_id) on public.consentimientos to authenticated;

create policy "cada uno ve sus consentimientos" on public.consentimientos
  for select to authenticated using (tatuador_id = public.mi_tatuador() or public.es_admin());
create policy "cada uno prepara consentimientos de sus citas" on public.consentimientos
  for insert to authenticated
  with check (
    tatuador_id = public.mi_tatuador() and firmado_at is null
    and exists (select 1 from public.reservas r where r.id = reserva_id and r.tatuador_id = public.mi_tatuador())
  );
-- Uno sin firmar se puede descartar; uno firmado se conserva.
create policy "cada uno descarta los suyos sin firmar" on public.consentimientos
  for delete to authenticated using (tatuador_id = public.mi_tatuador() and firmado_at is null);

-- El cliente de la cita se copia al preparar el consentimiento.
create function public.consentimiento_cliente() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select cliente_id into new.cliente_id from reservas where id = new.reserva_id;
  return new;
end
$$;
revoke execute on function public.consentimiento_cliente() from public;
create trigger consentimientos_cliente before insert on public.consentimientos
  for each row execute function public.consentimiento_cliente();

-- Público, con el enlace: lo mínimo para mostrar el formulario.
create function public.consentimiento_ver(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tatuador', t.nombre,
    'fecha', r.fecha,
    'cliente', r.cliente,
    'firmado', c.firmado_at is not null
  )
  from consentimientos c
  join tatuadores t on t.id = c.tatuador_id
  left join reservas r on r.id = c.reserva_id
  where c.token = p_token
$$;

-- Público, con el enlace: firmar (una sola vez).
create function public.consentimiento_firmar(p_token text, p_datos jsonb, p_firma text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  c consentimientos;
  chat bigint;
begin
  if coalesce(trim(p_datos ->> 'nombre'), '') = '' or coalesce(trim(p_datos ->> 'dni'), '') = '' then
    raise exception 'Faltan el nombre o el DNI';
  end if;
  if p_firma is null or p_firma not like 'data:image/png;base64,%' or length(p_firma) > 400000 then
    raise exception 'Firma no válida';
  end if;
  if length(p_datos::text) > 20000 then
    raise exception 'Datos demasiado largos';
  end if;

  update consentimientos set datos = p_datos, firma = p_firma, firmado_at = now()
  where token = p_token and firmado_at is null
  returning * into c;
  if not found then return false; end if;

  select telegram_chat_id into chat from tatuadores where id = c.tatuador_id;
  perform enviar_telegram(chat, (p_datos ->> 'nombre') || ' ha firmado el consentimiento informado. Lo tienes en su ficha del panel.');
  return true;
end
$$;

revoke execute on function public.consentimiento_ver(text), public.consentimiento_firmar(text, jsonb, text) from public;
grant execute on function public.consentimiento_ver(text), public.consentimiento_firmar(text, jsonb, text) to anon, authenticated;
