'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** Miniaturas de las fotos de referencia (enlaces privados que caducan en una hora). */
export function FotosReferencia({ rutas, nombre = 'Foto de referencia' }: { rutas?: string[]; nombre?: string }) {
  const [urls, setUrls] = useState<string[]>([]);
  const clave = (rutas ?? []).join('|');
  useEffect(() => {
    const lista = clave ? clave.split('|') : [];
    if (!lista.length) return;
    let vivo = true;
    supabase().storage.from('referencias').createSignedUrls(lista, 3600).then(({ data }) => {
      if (vivo) setUrls((data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[]);
    });
    return () => { vivo = false; };
  }, [clave]);
  if (!rutas?.length) return null;
  return (
    <div className="flex flex-wrap gap-2" aria-label={`${nombre}s`}>
      {urls.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" className="block size-20 overflow-hidden rounded-xl border border-borde">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={u} alt={`${nombre} ${i + 1}`} className="size-full object-cover" />
        </a>
      ))}
      {!urls.length ? <span className="text-xs text-tenue">Cargando {rutas.length} foto{rutas.length === 1 ? '' : 's'}…</span> : null}
    </div>
  );
}
