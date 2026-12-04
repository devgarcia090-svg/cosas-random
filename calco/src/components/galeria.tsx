'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Publicada = { id: string; ruta: string; titulo: string; created_at: string };

const url = (ruta: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/galeria/${ruta}`;

/** Los últimos trabajos que el tatuador ha publicado desde su panel, delante de los destacados. */
export function TrabajosPublicados({ slug, nombre }: { slug: string; nombre: string }) {
  const [fotos, setFotos] = useState<Publicada[]>([]);
  useEffect(() => {
    supabase().from('galeria').select('id, ruta, titulo, created_at, tatuadores!inner(slug)').eq('tatuadores.slug', slug)
      .order('created_at', { ascending: false }).limit(6)
      .then(({ data }) => setFotos((data as Publicada[] | null) ?? []));
  }, [slug]);

  // Al llegar las fotos nuevas, el carrusel vuelve al principio para que se vean primero.
  const alInicio = (el: HTMLLIElement | null) => { el?.parentElement?.scrollTo({ left: 0 }); };
  return fotos.map((f, i) => (
    <li key={f.id} ref={i === 0 ? alInicio : undefined} className="trabajo relative w-[78%] shrink-0 snap-center overflow-hidden rounded-2xl border border-borde bg-superficie sm:w-auto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url(f.ruta)} alt={f.titulo ? `Tatuaje de ${nombre}: ${f.titulo}` : `Tatuaje reciente de ${nombre}`} loading="lazy" className="aspect-[4/5] w-full object-cover" />
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-noche via-noche/80 to-transparent p-4 pt-14">
        <span className="font-display text-base">{f.titulo || 'Trabajo reciente'}</span>
        <span className="text-xs text-tenue">{new Date(f.created_at).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</span>
      </div>
    </li>
  ));
}
