'use client';

import Link from 'next/link';
import { AgendaPublica } from '@/components/agenda-publica';
import { Cabecera } from '@/components/cabecera';
import { Pie } from '@/components/pie';
import { Estilo, Trabajos } from '@/components/galeria';
import { CambiarCita } from '@/components/cambiar-cita';
import { useEstudio } from '@/components/estudio-contexto';
import { colorDe } from '@/lib/estudio';
import { useDireccion } from '@/lib/direccion';

export function AgendaTatuador() {
  const estudio = useEstudio();
  const direccion = useDireccion();
  if (!direccion) return null;
  // /<slug>/ (el Worker sirve esta página) o, en local, /tatuador/?t=<slug>.
  const primero = direccion.pathname.split('/')[1];
  const slug = primero && primero !== 'tatuador' ? primero : direccion.searchParams.get('t') ?? '';
  const t = estudio.tatuadores.find((x) => x.slug === slug);
  if (!t) {
    return (
      <main className="gutter mx-auto flex max-w-lg flex-1 flex-col justify-center gap-3 py-10">
        <h1 className="font-display text-2xl">Esta página no existe</h1>
        <Link href="/" className="text-sm font-semibold underline underline-offset-4">Ir a la agenda del estudio</Link>
      </main>
    );
  }
  const otros = estudio.tatuadores.filter((x) => x.slug !== slug);

  return (
    <>
      <Cabecera
        derecha={otros.length ? (
          <nav aria-label="Otros tatuadores" className="flex w-full flex-wrap gap-x-4 gap-y-1 sm:w-auto sm:justify-end">
            {otros.map((o) => (
              <a key={o.slug} href={`/${o.slug}/`} className="text-sm text-tenue hover:text-texto">Agenda de {o.nombre} →</a>
            ))}
          </nav>
        ) : null}
      />
      <main className="gutter mx-auto flex w-full max-w-6xl flex-col gap-6 pt-4 pb-12">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Tatuador en {estudio.nombre_corto}</p>
          <h1 className="flex items-center gap-3 font-display text-4xl sm:text-5xl">
            <span className="size-4 rounded" style={{ background: colorDe(t) }} />
            {t.nombre}
          </h1>
          <Estilo tatuador={t} />
        </div>
        <Trabajos tatuador={t} prioridad />
        <div className="flex flex-col gap-1 pt-2">
          <h2 className="font-display text-2xl">Agenda de {t.nombre}</h2>
          <p className="text-tenue">Toca un día para ver sus horas libres y pedir cita.</p>
        </div>
        <AgendaPublica slug={slug} />
        <CambiarCita tatuador={t.nombre} />
      </main>
      <Pie />
    </>
  );
}
