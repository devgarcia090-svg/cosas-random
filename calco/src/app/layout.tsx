import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
import { EstudioProvider } from '@/components/estudio-contexto';
import './globals.css';

// Metadatos genéricos: el Worker pone los del estudio en cada subdominio (Task 7).
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://calco.app'),
  title: { default: 'Citas', template: '%s' },
  description: 'Consulta los huecos libres y pide tu cita.',
  openGraph: {
    type: 'website',
    locale: 'es_ES',
    title: 'Pide tu cita',
    description: 'Consulta los huecos libres y pide tu cita.',
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: '' }],
  },
  twitter: { card: 'summary_large_image' },
  // Instalada en la pantalla de inicio del iPhone o iPad: barra de estado oscura.
  appleWebApp: { capable: true, title: 'Citas', statusBarStyle: 'black' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0d0c11',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <EstudioProvider>{children}</EstudioProvider>
      </body>
    </html>
  );
}
