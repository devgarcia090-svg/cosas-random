import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AgendaPublica } from '@/components/agenda-publica';
import { Cabecera } from '@/components/cabecera';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { Pie } from '@/components/pie';
import { Trabajos } from '@/components/trabajos';
import { CambiarCita } from '@/components/cambiar-cita';
import { hasSupabaseEnv } from '@/lib/env';
import { ARTISTAS, colorDe, ESTUDIO, TATUADORES } from '@/lib/estudio';

export const dynamicParams = false;

export function generateStaticParams() {
  return TATUADORES.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const t = TATUADORES.find((x) => x.slug === slug);
  return { title: t ? `Agenda de ${t.nombre}` : 'Agenda' };
}

export default async function AgendaTatuador({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = TATUADORES.find((x) => x.slug === slug);
  if (!t) notFound();
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;
  const otro = TATUADORES.find((x) => x.slug !== slug);

  return (
    <>
      <Cabecera
        derecha={otro ? (
          <Link href={`/${otro.slug}/`} className="text-sm text-tenue hover:text-texto">Agenda de {otro.nombre} →</Link>
        ) : null}
      />
      <main className="gutter mx-auto flex w-full max-w-6xl flex-col gap-6 pt-4 pb-12">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Tatuador en {ESTUDIO.nombreCorto}</p>
          <h1 className="flex items-center gap-3 font-display text-4xl sm:text-5xl">
            <span className="size-4 rounded" style={{ background: colorDe(slug) }} />
            {t.nombre}
          </h1>
          <p className="text-tenue">
            {ARTISTAS[slug].estilo} ·{' '}
            <a href={`https://instagram.com/${ARTISTAS[slug].instagram}`} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-texto hover:underline">
              @{ARTISTAS[slug].instagram}
            </a>
          </p>
        </div>
        <Trabajos slug={slug} prioridad />
        <div className="flex flex-col gap-1 pt-2">
          <h2 className="font-display text-2xl">Su agenda</h2>
          <p className="text-tenue">Toca un día para ver sus horas libres y pedir cita.</p>
        </div>
        <AgendaPublica slug={slug} />
        <CambiarCita tatuador={t.nombre} />
      </main>
      <Pie />
    </>
  );
}
