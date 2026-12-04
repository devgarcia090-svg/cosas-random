import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Cabecera } from '@/components/cabecera';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { hasSupabaseEnv } from '@/lib/env';
import { PagarSenal } from './pagar';

export const metadata: Metadata = { title: 'Señal por Bizum', robots: { index: false } };

export default function Senal() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;
  return (
    <>
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-xl flex-col gap-6 pt-4 pb-16">
        <Suspense>
          <PagarSenal />
        </Suspense>
      </main>
    </>
  );
}
