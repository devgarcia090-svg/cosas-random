'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { colorDe, conModulo, type TatuadorPublico } from '@/lib/estudio';
import { publico } from '@/lib/supabase';

type Publicada = { id: string; ruta: string; titulo: string; created_at: string };

const url = (ruta: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/galeria/${ruta}`;

/** Los últimos trabajos que el tatuador ha publicado desde su panel: cuadrícula en escritorio, carrusel deslizable en el móvil. */
export function Trabajos(props: { tatuador: TatuadorPublico; prioridad?: boolean }) {
  return conModulo(useEstudio(), 'galeria') ? <Fotos {...props} /> : null;
}

function Fotos({ tatuador, prioridad = false }: { tatuador: TatuadorPublico; prioridad?: boolean }) {
  const estudio = useEstudio();
  const [fotos, setFotos] = useState<Publicada[]>([]);
  useEffect(() => {
    publico().from('galeria').select('id, ruta, titulo, created_at').eq('estudio_id', estudio.id).eq('tatuador_id', tatuador.id)
      .order('created_at', { ascending: false }).limit(6)
      .then(({ data }) => setFotos((data as Publicada[] | null) ?? []));
  }, [estudio.id, tatuador.id]);

  if (!fotos.length) return null;
  return (
    <ul tabIndex={0} aria-label={`Trabajos de ${tatuador.nombre}`} className="trabajos -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
      {fotos.map((f) => (
        <li key={f.id} className="trabajo relative w-[78%] shrink-0 snap-center overflow-hidden rounded-2xl border border-borde bg-superficie sm:w-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url(f.ruta)} alt={f.titulo ? `Tatuaje de ${tatuador.nombre}: ${f.titulo}` : `Tatuaje reciente de ${tatuador.nombre}`} loading={prioridad ? 'eager' : 'lazy'} className="aspect-[4/5] w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-noche via-noche/80 to-transparent p-4 pt-14">
            <span className="font-display text-base">{f.titulo || 'Trabajo reciente'}</span>
            <span className="text-xs text-tenue">{new Date(f.created_at).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Portada: los artistas con su estilo, sus trabajos y su agenda. */
export function Artistas() {
  const { tatuadores } = useEstudio();
  return (
    <section className="flex flex-col gap-10" aria-labelledby="t-artistas">
      <h2 id="t-artistas" className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Los artistas</h2>
      {tatuadores.map((t) => (
        <article key={t.slug} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h3 className="flex items-center gap-3 font-display text-3xl sm:text-4xl">
                <span className="size-3.5 rounded" style={{ background: colorDe(t) }} />
                {t.nombre}
              </h3>
              <Estilo tatuador={t} />
            </div>
            <Link href={`/${t.slug}/`} className="rounded-full border border-borde px-4 py-2 text-sm font-semibold hover:border-tenue">
              Ver agenda de {t.nombre} →
            </Link>
          </div>
          <Trabajos tatuador={t} />
        </article>
      ))}
    </section>
  );
}

/** «Fine line · @ana.tattoo» (lo que tenga). */
export function Estilo({ tatuador: t }: { tatuador: TatuadorPublico }) {
  if (!t.estilo && !t.instagram) return null;
  return (
    <p className="text-tenue">
      {t.estilo}
      {t.estilo && t.instagram ? ' · ' : null}
      {t.instagram ? (
        <a href={`https://instagram.com/${t.instagram}`} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-texto hover:underline">
          @{t.instagram}
        </a>
      ) : null}
    </p>
  );
}
