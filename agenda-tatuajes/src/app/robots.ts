import type { MetadataRoute } from 'next';
import { ESTUDIO } from '@/lib/estudio';

export const dynamic = 'force-static';
const SITIO = process.env.NEXT_PUBLIC_SITE_URL || ESTUDIO.web;

/** Buscadores: la agenda pública sí; el panel y los enlaces de consentimiento y de señal, no. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/panel/', '/consentimiento/', '/senal/'] },
    sitemap: `${SITIO}/sitemap.xml`,
  };
}
