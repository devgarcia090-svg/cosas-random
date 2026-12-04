import type { MetadataRoute } from 'next';
import { ESTUDIO } from '@/lib/estudio';

export const dynamic = 'force-static';

/** App instalable (iPhone, iPad y Android): se abre directamente en el panel, a pantalla completa. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/panel/',
    name: `${ESTUDIO.nombre} · Panel`,
    short_name: ESTUDIO.nombreCorto,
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
