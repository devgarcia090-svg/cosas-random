import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

/** Buscadores: la agenda pública sí; el panel y los enlaces de consentimiento y de señal, no. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/panel/', '/consentimiento/', '/senal/'] },
  };
}
