// Reglas del Worker de subdominios (funciones puras, se prueban con npm run test:worker).

/** Lo que devuelve estudio_publico (supabase/migrations/0018) y usa el Worker. */
export type EstudioPublico = {
  subdominio: string;
  nombre: string;
  nombre_corto: string | null;
  ciudad: string | null;
  logo: string | null;
  color_principal: string | null;
  tatuadores: { slug: string; nombre: string; estilo: string | null }[];
};

/**
 * Qué fichero de out/ sirve la ruta: /<slug>/ es la página del tatuador (/tatuador/) si no hay
 * una carpeta de verdad con ese nombre. El resto no cambia (y lo que no existe da 404 en Pages).
 */
export function rutaReal(pathname: string, existe: (p: string) => boolean): string {
  return /^\/[a-z0-9-]+\/$/.test(pathname) && !existe(`${pathname}index.html`) ? '/tatuador/' : pathname;
}

function tatuadorDe(e: EstudioPublico, pathname: string) {
  return e.tatuadores.find((t) => pathname === `/${t.slug}/`);
}

/** Color de la barra del navegador y de la app instalada (meta theme-color y theme_color). */
export const colorTema = (e: EstudioPublico) => e.color_principal || '#0d0c11';

/** Título, descripción, imagen para compartir e icono de cada página del estudio. */
export function metadatos(e: EstudioPublico, pathname: string) {
  const t = tatuadorDe(e, pathname);
  const donde = e.ciudad ? ` en ${e.ciudad}` : '';
  return {
    title: t ? `${t.nombre} · ${e.nombre}` : pathname === '/' ? `${e.nombre} · Pide tu cita` : e.nombre,
    description: t
      ? `Agenda de ${t.nombre}${t.estilo ? ` (${t.estilo})` : ''} en ${e.nombre}: mira los huecos libres y pide tu cita.`
      : `Agenda de ${e.nombre}${donde}: mira los huecos libres y pide tu cita.`,
    image: e.logo || `https://${e.subdominio}.calco.app/og.jpg`,
    icon: e.logo || '/icon.png',
  };
}

/** La app instalable con el nombre y el color del estudio (lo demás, como src/app/manifest.ts). */
export function manifiesto(e: EstudioPublico): object {
  return {
    id: '/panel/',
    name: e.nombre,
    short_name: e.nombre_corto || e.nombre,
    description: `Agenda, clientes, consentimientos y cobros de ${e.nombre}.`,
    lang: 'es',
    start_url: '/panel/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0d0c11',
    theme_color: colorTema(e),
    icons: [
      ...(e.logo ? [{ src: e.logo, sizes: 'any', purpose: 'any' }] : []),
      { src: '/iconos/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/iconos/icono-adaptable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
