'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { euros } from '@/lib/dinero';
import { supabase } from '@/lib/supabase';
import type { TarjetaRegalo } from '@/lib/types';

const fecha = (f: string) => f.split('-').reverse().join('/');

/** Tarjeta regalo para imprimir: tamaño A6 apaisado (148 × 105 mm) arriba de un A4, con línea de corte. */
export function Tarjeta() {
  const estudio = useEstudio();
  const id = useSearchParams().get('id') ?? '';
  const [t, setT] = useState<TarjetaRegalo | null | 'no'>(null);

  useEffect(() => {
    if (!id) return;
    supabase().from('tarjetas_regalo').select('*').eq('id', id).maybeSingle().then(({ data }) => setT((data as TarjetaRegalo | null) ?? 'no'));
  }, [id]);

  const vista = id ? t : 'no';
  if (vista === null) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (vista === 'no') {
    return (
      <main className="gutter mx-auto flex max-w-lg flex-col gap-3 py-10">
        <h1 className="font-display text-2xl">No se encuentra</h1>
        <p className="text-tenue">Esta tarjeta no existe o no tienes acceso. Entra en el <Link href="/panel/" className="underline">panel</Link> con tu cuenta.</p>
      </main>
    );
  }

  return (
    <main className="flex flex-col items-center gap-6 py-6 print:block print:py-0">
      <div className="no-imprimir gutter flex w-full max-w-[160mm] items-center justify-between gap-3">
        <Link href="/panel/" className="text-sm text-tenue hover:text-texto">← Volver al panel</Link>
        <button type="button" onClick={() => window.print()} className="atardecer rounded-xl px-4 py-2.5 text-sm font-semibold text-noche">Imprimir o guardar PDF</button>
      </div>

      <div className="regalo-escala">
        <div className="regalo-corte">
          <article className="regalo relative flex h-[105mm] w-[148mm] flex-col justify-between overflow-hidden bg-noche p-[9mm] text-texto">
            <div aria-hidden className="atardecer absolute -top-[22mm] -right-[22mm] size-[70mm] rounded-full opacity-90" />
            <header className="relative flex items-center gap-[3mm]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-blanco.png" alt="" width={44} height={44} className="size-[11mm]" />
              <div className="font-display text-[4mm] leading-tight uppercase">{estudio.nombre}</div>
            </header>
            <div className="relative flex flex-col gap-[1.5mm]">
              <span className="text-[3mm] font-semibold tracking-[0.3em] text-tenue uppercase">Tarjeta regalo</span>
              <span className="font-display text-[15mm] leading-none tabular-nums">{euros(vista.importe_cents)}</span>
              {vista.para || vista.comprador ? (
                <span className="text-[3.6mm]">{vista.para ? `Para ${vista.para}` : ''}{vista.para && vista.comprador ? ' · ' : ''}{vista.comprador ? `De ${vista.comprador}` : ''}</span>
              ) : null}
            </div>
            <footer className="relative flex items-end justify-between gap-[4mm] text-[2.8mm] leading-snug">
              <div className="flex flex-col">
                <span className="text-tenue">Código</span>
                <span className="font-mono text-[5mm] font-semibold tracking-[0.15em]">{vista.codigo}</span>
                <span className="text-tenue">Válida hasta el {fecha(vista.caduca)} con cualquier tatuador del estudio.</span>
              </div>
              <div className="shrink-0 text-right text-tenue">
                {estudio.direccion ? <div className="font-semibold text-texto">{estudio.direccion}</div> : null}
                <div>{[estudio.telefono, estudio.instagram && `@${estudio.instagram}`].filter(Boolean).join(' · ')}</div>
              </div>
            </footer>
          </article>
        </div>
      </div>
      <p className="no-imprimir gutter max-w-[148mm] text-center text-sm text-tenue">Se imprime en A4 con una línea para recortarla. Queda mejor en cartulina.</p>
    </main>
  );
}
