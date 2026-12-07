'use client';

import Link from 'next/link';
import { useEstudioSiHay } from '@/components/estudio-contexto';

export function Cabecera({ derecha }: { derecha?: React.ReactNode }) {
  const estudio = useEstudioSiHay();
  return (
    <header className="gutter mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 py-4 text-xs sm:text-sm">
      {/* Fuera de un estudio (/admin/) no hay portada a la que volver. */}
      <Link href={estudio ? '/' : '/admin/'} className="flex min-w-0 items-center gap-2.5">
        {/* El logo es el del estudio; sin logo, solo el nombre. */}
        {estudio?.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={estudio.logo} alt="" width={40} height={40} className="size-10 object-contain" />
        ) : null}
        <span className="font-display text-[13px] max-[339px]:sr-only leading-tight tracking-wide uppercase sm:text-sm">
          {estudio?.nombre ?? 'Calco'}
        </span>
      </Link>
      {derecha}
    </header>
  );
}
