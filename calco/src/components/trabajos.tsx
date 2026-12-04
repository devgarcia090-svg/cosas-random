import Link from 'next/link';
import { ARTISTAS, colorDe, TATUADORES } from '@/lib/estudio';
import { TrabajosPublicados } from './galeria';

/** Los tres trabajos de un tatuador: cuadrícula en escritorio, carrusel deslizable en el móvil. */
export function Trabajos({ slug, prioridad = false }: { slug: string; prioridad?: boolean }) {
  const a = ARTISTAS[slug];
  if (!a) return null;
  return (
    <ul tabIndex={0} aria-label={`Trabajos de ${TATUADORES.find((t) => t.slug === slug)?.nombre ?? ''}`} className="trabajos -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
      <TrabajosPublicados slug={slug} nombre={TATUADORES.find((t) => t.slug === slug)?.nombre ?? ''} />
      {a.trabajos.map((t) => (
        <li key={t.img} className="trabajo relative w-[78%] shrink-0 snap-center overflow-hidden rounded-2xl border border-borde bg-superficie sm:w-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={t.img}
            srcSet={`${t.img.replace('.webp', '-600.webp')} 600w, ${t.img} 900w`}
            sizes="(min-width: 640px) 33vw, 78vw"
            alt={t.alt}
            loading={prioridad ? 'eager' : 'lazy'}
            className="aspect-[4/5] w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-noche via-noche/80 to-transparent p-4 pt-14">
            <span className="font-display text-base">{t.titulo}</span>
            <span className="text-xs text-tenue">{t.detalle}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Portada: los dos artistas con su estilo, sus trabajos y su agenda. */
export function Artistas() {
  return (
    <section className="flex flex-col gap-10" aria-labelledby="t-artistas">
      <h2 id="t-artistas" className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Los artistas</h2>
      {TATUADORES.map((t) => {
        const a = ARTISTAS[t.slug];
        return (
          <article key={t.slug} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h3 className="flex items-center gap-3 font-display text-3xl sm:text-4xl">
                  <span className="size-3.5 rounded" style={{ background: colorDe(t.slug) }} />
                  {t.nombre}
                </h3>
                <p className="text-tenue">
                  {a.estilo} ·{' '}
                  <a href={`https://instagram.com/${a.instagram}`} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-texto hover:underline">
                    @{a.instagram}
                  </a>
                </p>
              </div>
              <Link href={`/${t.slug}/`} className="rounded-full border border-borde px-4 py-2 text-sm font-semibold hover:border-tenue">
                Ver agenda de {t.nombre} →
              </Link>
            </div>
            <Trabajos slug={t.slug} />
          </article>
        );
      })}
    </section>
  );
}
