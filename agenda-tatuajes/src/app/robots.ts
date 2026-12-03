import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';
const SITIO = process.env.NEXT_PUBLIC_SITE_URL || 'https://origin-tattoo.pages.dev';

/** Buscadores: la agenda pública sí; el panel y los enlaces de consentimiento, no. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/panel/', '/consentimiento/'] },
    sitemap: `${SITIO}/sitemap.xml`,
  };
}
