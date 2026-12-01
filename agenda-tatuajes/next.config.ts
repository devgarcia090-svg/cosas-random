import type { NextConfig } from 'next';

// Web estática (carpeta out/) para Cloudflare Pages: el navegador habla
// directamente con Supabase, no hace falta servidor.
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
