// Avisos en la app (notificaciones push del panel instalado).
// La llama la base de datos (enviar_push y push_probar) con la clave AVISO_SECRETO;
// manda el aviso a cada dispositivo y borra los que ya no existen.
//
// Secretos de la función: AVISO_SECRETO, VAPID_PUBLICA, VAPID_PRIVADA y VAPID_CONTACTO
// (la web del estudio). SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase.
import webpush from 'npm:web-push@3.6.7';

type Sub = { endpoint: string; p256dh: string; auth: string };

const SECRETO = Deno.env.get('AVISO_SECRETO') ?? '';
webpush.setVapidDetails(Deno.env.get('VAPID_CONTACTO') ?? '', Deno.env.get('VAPID_PUBLICA') ?? '', Deno.env.get('VAPID_PRIVADA') ?? '');

Deno.serve(async (req) => {
  if (req.method !== 'POST' || !SECRETO || req.headers.get('x-aviso-secreto') !== SECRETO) {
    return new Response('No autorizado', { status: 401 });
  }
  const { subs, titulo, texto, url } = (await req.json()) as { subs: Sub[]; titulo: string; texto: string; url?: string };
  const carga = JSON.stringify({ titulo, texto, url: url ?? '/panel/' });
  const caducadas: string[] = [];
  const fallos: number[] = [];
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 86400, urgency: 'high' });
      } catch (e) {
        const codigo = (e as { statusCode?: number }).statusCode ?? 0;
        if (codigo === 404 || codigo === 410) caducadas.push(s.endpoint);
        else fallos.push(codigo);
      }
    }),
  );
  // El dispositivo ya no existe (se desinstaló la app o se quitó el permiso): se olvida.
  if (caducadas.length) {
    const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const lista = caducadas.map((e) => `"${e.replaceAll('"', '')}"`).join(',');
    await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/suscripciones_push?endpoint=in.(${encodeURIComponent(lista)})`, {
      method: 'DELETE',
      headers: { apikey: clave, Authorization: `Bearer ${clave}` },
    });
  }
  return Response.json({ enviados: (subs?.length ?? 0) - caducadas.length - fallos.length, caducadas: caducadas.length, fallos });
});
