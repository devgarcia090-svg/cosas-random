import Link from 'next/link';
import { ESTUDIO } from '@/lib/estudio';

export function Pie() {
  return (
    <footer className="gutter mx-auto mt-auto flex w-full max-w-6xl flex-wrap gap-x-6 gap-y-2 border-t border-borde py-6 text-sm text-tenue">
      <a href={ESTUDIO.mapa} target="_blank" rel="noreferrer" className="hover:text-texto">{ESTUDIO.direccion}</a>
      <a href={`tel:${ESTUDIO.telefono.replace(/\s/g, '')}`} className="tabular-nums hover:text-texto">{ESTUDIO.telefono}</a>
      <a href={`https://instagram.com/${ESTUDIO.instagram}`} target="_blank" rel="noreferrer" className="hover:text-texto">@{ESTUDIO.instagram}</a>
      <Link href="/privacidad/" className="ml-auto text-xs opacity-80 hover:text-texto hover:opacity-100">Privacidad</Link>
      <Link href="/aviso-legal/" className="text-xs opacity-80 hover:text-texto hover:opacity-100">Aviso legal</Link>
      <Link href="/panel/" className="text-xs opacity-80 hover:text-texto hover:opacity-100">Acceso estudio</Link>
    </footer>
  );
}
