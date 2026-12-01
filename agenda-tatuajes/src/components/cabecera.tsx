import Link from 'next/link';
import { ESTUDIO } from '@/lib/estudio';

export function Cabecera({ derecha }: { derecha?: React.ReactNode }) {
  return (
    <header className="gutter mx-auto flex w-full max-w-6xl items-center justify-between gap-4 py-4">
      <Link href="/" className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="" width={40} height={40} />
        <span className="font-display text-sm leading-tight tracking-wide uppercase">
          {ESTUDIO.nombre.replace(' Studio', '')}
          <span className="block text-[0.65rem] tracking-[0.3em] text-tenue">Studio</span>
        </span>
      </Link>
      {derecha}
    </header>
  );
}
