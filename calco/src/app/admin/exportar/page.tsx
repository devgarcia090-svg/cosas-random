import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { hasSupabaseEnv } from '@/lib/env';
import { Admin } from '../admin';
import { Exportar } from './exportar';

export const metadata: Metadata = { title: 'Calco · Exportar y borrar', robots: { index: false } };

export default function PaginaExportar() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;
  return (
    <Admin>
      <Suspense>
        <Exportar />
      </Suspense>
    </Admin>
  );
}
