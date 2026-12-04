import type { Metadata } from 'next';
import Link from 'next/link';
import { Cabecera } from '@/components/cabecera';
import { Pie } from '@/components/pie';
import { ESTUDIO } from '@/lib/estudio';

export const metadata: Metadata = { title: 'Aviso legal' };

/** Aviso legal (art. 10 de la LSSI-CE). Completar ESTUDIO.titular y ESTUDIO.nif en src/lib/estudio.ts. */
export default function AvisoLegal() {
  return (
    <>
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-2xl flex-col gap-6 pt-4 pb-12 leading-relaxed">
        <h1 className="font-display text-3xl">Aviso legal</h1>
        <Bloque titulo="Quién está detrás de esta web">
          <ul className="flex flex-col gap-1">
            <li>Titular: {ESTUDIO.titular || ESTUDIO.nombre}</li>
            {ESTUDIO.nif ? <li>NIF: {ESTUDIO.nif}</li> : null}
            <li>Nombre comercial: {ESTUDIO.nombre}</li>
            <li>Domicilio: {ESTUDIO.direccion}</li>
            <li>Teléfono: <span className="tabular-nums">{ESTUDIO.telefono}</span> · Instagram: @{ESTUDIO.instagram}</li>
          </ul>
        </Bloque>
        <Bloque titulo="Para qué sirve">
          <p>
            Esta web enseña la agenda de los tatuadores de {ESTUDIO.nombre} y permite pedir cita y firmar el
            consentimiento informado. No se vende nada en ella ni se cobra a través de ella.
          </p>
        </Bloque>
        <Bloque titulo="Contenidos e imágenes">
          <p>
            Los diseños y las fotos de los trabajos son de sus autores y del estudio. No se pueden copiar ni usar sin
            su permiso.
          </p>
        </Bloque>
        <Bloque titulo="Tus datos">
          <p>
            Cómo tratamos tus datos lo explica la{' '}
            <Link href="/privacidad/" className="underline underline-offset-2">política de privacidad</Link>.
          </p>
        </Bloque>
      </main>
      <Pie />
    </>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-lg">{titulo}</h2>
      <div className="text-tenue">{children}</div>
    </section>
  );
}
