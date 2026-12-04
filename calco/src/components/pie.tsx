'use client';

import Link from 'next/link';
import { useEstudio } from '@/components/estudio-contexto';

export function Pie() {
  const estudio = useEstudio();
  return (
    <footer className="gutter mx-auto mt-auto flex w-full max-w-6xl flex-wrap gap-x-6 gap-y-2 border-t border-borde py-6 text-sm text-tenue">
      {estudio.direccion ? (
        estudio.mapa ? (
          <a href={estudio.mapa} target="_blank" rel="noreferrer" className="hover:text-texto">{estudio.direccion}</a>
        ) : (
          <span>{estudio.direccion}</span>
        )
      ) : null}
      {estudio.telefono ? <a href={`tel:${estudio.telefono.replace(/\s/g, '')}`} className="tabular-nums hover:text-texto">{estudio.telefono}</a> : null}
      {estudio.instagram ? <a href={`https://instagram.com/${estudio.instagram}`} target="_blank" rel="noreferrer" className="hover:text-texto">@{estudio.instagram}</a> : null}
      <Link href="/privacidad/" className="ml-auto text-xs opacity-80 hover:text-texto hover:opacity-100">Privacidad</Link>
      <Link href="/aviso-legal/" className="text-xs opacity-80 hover:text-texto hover:opacity-100">Aviso legal</Link>
      <Link href="/panel/" className="text-xs opacity-80 hover:text-texto hover:opacity-100">Acceso estudio</Link>
    </footer>
  );
}
