import type { Metadata } from 'next';
import { Raiz } from './raiz';

// Los de la web de venta (calco.app). En el subdominio de un estudio, el Worker los cambia por los suyos.
export const metadata: Metadata = {
  title: 'Calco · Agenda de citas para estudios de tatuaje',
  description: 'Tus clientes piden cita en tu propia web, con tu logo y tus colores. Agenda, consentimientos, señales y cobros en el móvil. Desde 19 € al mes.',
  openGraph: {
    title: 'Calco · Agenda de citas para estudios de tatuaje',
    description: 'Tu web de citas con tu marca, y toda la gestión del estudio en el móvil. Desde 19 € al mes.',
  },
};

export default function Pagina() {
  return <Raiz />;
}
