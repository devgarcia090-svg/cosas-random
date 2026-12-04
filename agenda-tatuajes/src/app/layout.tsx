import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
import { ESTUDIO, NOMBRES_TATUADORES } from '@/lib/estudio';
import './globals.css';

const SITIO = process.env.NEXT_PUBLIC_SITE_URL || ESTUDIO.web;
const DESCRIPCION = `Consulta los huecos libres de ${NOMBRES_TATUADORES} y pide tu cita en ${ESTUDIO.nombre}, ${ESTUDIO.ciudad}.`;

export const metadata: Metadata = {
  metadataBase: new URL(SITIO),
  title: { default: `Agenda · ${ESTUDIO.nombre}`, template: `%s · ${ESTUDIO.nombre}` },
  description: DESCRIPCION,
  alternates: { canonical: './' },
  // Vista previa al compartir el enlace (WhatsApp, Instagram, Telegram…).
  openGraph: {
    type: 'website',
    locale: 'es_ES',
    siteName: ESTUDIO.nombre,
    title: `${ESTUDIO.nombre} · Pide tu cita`,
    description: DESCRIPCION,
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: `${ESTUDIO.nombre}, ${ESTUDIO.ciudad}` }],
  },
  twitter: { card: 'summary_large_image' },
  // Instalada en la pantalla de inicio del iPhone o iPad: nombre corto y barra de estado oscura.
  appleWebApp: { capable: true, title: ESTUDIO.nombreCorto, statusBarStyle: 'black' },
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
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
