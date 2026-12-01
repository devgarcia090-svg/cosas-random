import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AgendaPublica } from '@/components/agenda-publica';
import { Cabecera } from '@/components/cabecera';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { Pie } from '@/components/pie';
import { hasSupabaseEnv } from '@/lib/env';
import { colorDe, TATUADORES } from '@/lib/estudio';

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
          <p className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Agenda de</p>
          <h1 className="flex items-center gap-3 font-display text-4xl sm:text-5xl">
            <span className="size-4 rounded" style={{ background: colorDe(slug) }} />
            {t.nombre}
          </h1>
          <p className="text-tenue">Toca un día para ver sus horas libres y pedir cita.</p>
        </div>
        <AgendaPublica slug={slug} />
      </main>
      <Pie />
    </>
  );
}
