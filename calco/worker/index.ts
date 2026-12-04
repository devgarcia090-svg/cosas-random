// Worker de <subdominio>.calco.app (ruta *.calco.app/*): busca el estudio, sirve la web estática de
// Cloudflare Pages (env.PAGES) y le pone el nombre, la descripción y la imagen del estudio para que
// las vistas previas de WhatsApp o Instagram salgan bien. Despliegue: README («Worker de subdominios»).
import { subdominioDe } from '../src/lib/subdominio.ts';
import { manifiesto, metadatos, rutaReal, type EstudioPublico } from './reglas.ts';

interface Env {
  /** Web estática en Pages, p. ej. https://calco.pages.dev */
  PAGES: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

function pagina(status: number, titulo: string, texto: string) {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${titulo}</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;background:#0d0c11;color:#f4f1ea;font:16px/1.5 system-ui,sans-serif}p{color:#a29fab}</style></head><body><main><h1>${titulo}</h1><p>${texto}</p></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/** estudio_publico por REST con la clave anónima, guardado 60 s en la caché del Worker (null incluido). */
async function buscarEstudio(sub: string, url: URL, env: Env, ctx: ExecutionContext): Promise<EstudioPublico | null> {
  const clave = new Request(new URL('/__calco/estudio', url));
  const guardado = await caches.default.match(clave);
  if (guardado) return guardado.json();
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/estudio_publico`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${env.SUPABASE_ANON_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p_subdominio: sub }),
  });
  if (!r.ok) throw new Error(`estudio_publico: ${r.status}`);
  const texto = await r.text();
  ctx.waitUntil(caches.default.put(clave, new Response(texto, { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=60' } })));
  return JSON.parse(texto);
}

const contenido = (v: string) => ({ element: (el: Element) => void el.setAttribute('content', v) });

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const sub = subdominioDe(url.hostname);
    if (!sub) return fetch(request); // www. y calco.app: tal cual

    let e: EstudioPublico | null;
    try {
      e = await buscarEstudio(sub, url, env, ctx);
    } catch {
      return pagina(503, 'No se pudo cargar la web', 'Vuelve a intentarlo dentro de un momento.');
    }
    if (!e) return pagina(404, 'Este estudio no está disponible', 'Revisa la dirección o pregunta al estudio por su web.');

    if (url.pathname === '/manifest.webmanifest') {
      return new Response(JSON.stringify(manifiesto(e)), {
        headers: { 'content-type': 'application/manifest+json', 'cache-control': 'max-age=300' },
      });
    }

    // Solo las carpetas de los tatuadores de este estudio no existen en out/ (los slugs no pueden
    // ser rutas de la app: 0016). Un slug de otro estudio no cambia y Pages da 404.
    const tatuadores = new Set(e.tatuadores.map((t) => `/${t.slug}/index.html`));
    if (tatuadores.has(`${url.pathname}/index.html`)) return Response.redirect(new URL(`${url.pathname}/${url.search}`, url).href, 308);
    const real = rutaReal(url.pathname, (p) => !tatuadores.has(p));
    const r = await fetch(new Request(new URL(real + url.search, env.PAGES), request));
    if (!r.headers.get('content-type')?.includes('text/html')) return r;

    const m = metadatos(e, url.pathname);
    let reescritor = new HTMLRewriter()
      .on('title', { element: (el) => void el.setInnerContent(m.title) })
      .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', contenido(m.description))
      .on('meta[property="og:title"], meta[name="twitter:title"], meta[name="apple-mobile-web-app-title"]', contenido(m.title))
      .on('meta[property="og:image"], meta[name="twitter:image"]', contenido(m.image))
      .on('link[rel="icon"]', { element: (el) => void el.setAttribute('href', m.icon).removeAttribute('sizes').removeAttribute('type') });
    // El logo no mide 1200×630 como og.jpg.
    if (e.logo) reescritor = reescritor.on('meta[property^="og:image:"], meta[name^="twitter:image:"]', { element: (el) => void el.remove() });
    // <link rel="manifest"> ya apunta a /manifest.webmanifest, que sale de arriba.
    return reescritor.transform(r);
  },
} satisfies ExportedHandler<Env>;
