import type { Metadata } from 'next';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { hasSupabaseEnv } from '@/lib/env';
import { AgendaTatuador } from './agenda-tatuador';

// Una sola página para todos los tatuadores (out/tatuador/): el slug se lee de la dirección.
// (El Worker sirve /tatuador/ para /<slug>/, Task 7; en local, /tatuador/?t=<slug>.)
// Los enlaces a /<slug>/ son <a> y no <Link>: Next no tiene datos de esa ruta y la navegación
// en cliente fallaría (y useDireccion no se entera de ella).
export const metadata: Metadata = { title: 'Agenda' };

export default function PaginaTatuador() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;
  return <AgendaTatuador />;
}
