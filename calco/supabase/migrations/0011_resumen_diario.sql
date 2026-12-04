-- Resumen diario por Telegram: cada mañana a las 8:00 (hora de Madrid), a cada
-- tatuador con Telegram conectado, sus citas de hoy (con lo que falta cobrar y
-- si el consentimiento está firmado) y los clientes de mañana que aún no han
-- firmado. Si no hay nada que contar, no escribe.

create or replace function public.resumen_diario(p_forzar boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare
  ahora timestamp := now() at time zone 'Europe/Madrid';
  hoy date := ahora::date;
  t record;
  r record;
  texto text;
  manana text;
  enviados int := 0;
begin
  if not p_forzar and extract(hour from ahora) <> 8 then return 0; end if;

  for t in select id, nombre, telegram_chat_id from tatuadores where telegram_chat_id is not null loop
    texto := '';
    for r in
      select re.inicio, re.fin, coalesce(nullif(re.cliente, ''), 'Sin nombre') cliente, re.falta_cents, re.precio_cents,
             (select max(c.firmado_at) from consentimientos c where c.reserva_id = re.id) firmado,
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
      and not exists (select 1 from consentimientos c where c.reserva_id = re.id and c.firmado_at is not null);

    if texto = '' and manana is null then continue; end if;

    perform enviar_telegram(t.telegram_chat_id,
      'Buenos días, ' || t.nombre || '.' || chr(10) ||
      case when texto = '' then 'Hoy no tienes citas.' else 'Hoy tienes:' || texto end ||
      case when manana is null then '' else chr(10) || chr(10) || 'Mañana aún no han firmado el consentimiento: ' || manana || '. Mándales el enlace desde la cita.' end ||
      chr(10) || chr(10) || 'Tu panel: https://origin-tattoo.pages.dev/panel/');
    enviados := enviados + 1;
  end loop;
  return enviados;
end
$$;
revoke execute on function public.resumen_diario(boolean) from public;

-- Cada hora en punto; la función solo escribe cuando en Madrid son las 8.
create extension if not exists pg_cron;
select cron.schedule('resumen-diario', '0 * * * *', 'select public.resumen_diario()');
