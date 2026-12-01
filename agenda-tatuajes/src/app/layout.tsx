import type { Metadata, Viewport } from 'next';
import { Manrope, Unbounded } from 'next/font/google';
import { ESTUDIO } from '@/lib/estudio';
import './globals.css';

const unbounded = Unbounded({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-unbounded' });
const manrope = Manrope({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-manrope' });

export const metadata: Metadata = {
  title: { default: `Agenda · ${ESTUDIO.nombre}`, template: `%s · ${ESTUDIO.nombre}` },
  description: `Consulta los huecos libres de Sergio y Josan y pide tu cita en ${ESTUDIO.nombre}, Cartagena.`,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0d0c11',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${unbounded.variable} ${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
