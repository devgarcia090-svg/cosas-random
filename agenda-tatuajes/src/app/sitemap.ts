import type { MetadataRoute } from 'next';
import { TATUADORES } from '@/lib/estudio';

export const dynamic = 'force-static';
const SITIO = process.env.NEXT_PUBLIC_SITE_URL || 'https://origin-tattoo.pages.dev';

export default function sitemap(): MetadataRoute.Sitemap {
  const pagina = (ruta: string, prioridad: number) => ({ url: `${SITIO}${ruta}`, changeFrequency: 'weekly' as const, priority: prioridad });
  return [
    pagina('/', 1),
    ...TATUADORES.map((t) => pagina(`/${t.slug}/`, 0.9)),
    pagina('/cita/', 0.8),
    pagina('/privacidad/', 0.2),
    pagina('/aviso-legal/', 0.2),
  ];
}
