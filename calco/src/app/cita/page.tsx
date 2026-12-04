import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Cabecera } from '@/components/cabecera';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { Pie } from '@/components/pie';
import { hasSupabaseEnv } from '@/lib/env';
import { FormularioCita } from './formulario';

export const metadata: Metadata = { title: 'Pedir cita' };

export default function Cita() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;
  return (
    <>
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-xl flex-col gap-6 pt-4 pb-12">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-3xl">Pedir cita</h1>
          <p className="text-tenue">
            Cuéntanos tu idea y cuándo te viene bien. Tu tatuador te escribe para confirmar el día, la hora y el presupuesto.
          </p>
        </div>
        <Suspense>
          <FormularioCita />
        </Suspense>
      </main>
      <Pie />
    </>
  );
}
