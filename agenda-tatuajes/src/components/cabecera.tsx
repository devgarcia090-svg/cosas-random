import Link from 'next/link';
import { ESTUDIO } from '@/lib/estudio';

export function Cabecera({ derecha }: { derecha?: React.ReactNode }) {
  return (
    <header className="gutter mx-auto flex w-full max-w-6xl items-center justify-between gap-3 py-4 text-xs sm:text-sm">
      <Link href="/" aria-label={ESTUDIO.nombre} className="flex shrink-0 items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="" width={40} height={40} />
        <span className="font-display text-[13px] max-[339px]:hidden leading-tight tracking-wide whitespace-nowrap uppercase sm:text-sm">
          {ESTUDIO.nombre.replace(' Studio', '')}
          <span className="block text-[0.65rem] tracking-[0.3em] text-tenue">Studio</span>
        </span>
      </Link>
      {derecha}
    </header>
  );
}
