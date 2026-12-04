import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

/**
 * App instalable (iPhone, iPad y Android): se abre directamente en el panel, a pantalla completa.
 * Nombre genérico: el Worker sirve el de cada estudio (Task 7).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/panel/',
    name: 'Panel del estudio',
    short_name: 'Estudio',
    description: 'Agenda, clientes, consentimientos y cobros del estudio.',
    lang: 'es',
    start_url: '/panel/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0d0c11',
    theme_color: '#0d0c11',
    icons: [
      { src: '/iconos/icono-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/iconos/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/iconos/icono-adaptable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
