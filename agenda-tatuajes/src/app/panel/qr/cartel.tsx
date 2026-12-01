'use client';

import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { colorDe, ESTUDIO, TATUADORES } from '@/lib/estudio';

const destinos: { ruta: string; nombre: string; slug?: string }[] = [
  { ruta: '/', nombre: 'Agenda del estudio' },
  ...TATUADORES.map((t) => ({ ruta: `/${t.slug}/`, nombre: t.nombre, slug: t.slug })),
];

/** Cartel para imprimir: un QR grande al estudio y uno por tatuador. */
export function Cartel() {
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [base, setBase] = useState('');

  useEffect(() => {
    const origen = (process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, '');
    Promise.all(
      destinos.map(async (d) => [d.ruta, await QRCode.toDataURL(origen + d.ruta, { width: 600, margin: 1 })] as const),
    ).then((pares) => {
      setBase(origen);
      setQrs(Object.fromEntries(pares));
    });
  }, []);

  const [principal, ...porTatuador] = destinos;

  return (
    <main className="gutter mx-auto flex w-full max-w-3xl flex-col gap-6 py-8 print:max-w-none print:p-0">
      <div className="no-imprimir flex flex-wrap items-center justify-between gap-3">
        <Link href="/panel/" className="text-sm text-tenue hover:text-texto">← Volver al panel</Link>
        <button type="button" onClick={() => window.print()} className="atardecer rounded-xl px-5 py-2.5 font-semibold text-noche">
          Imprimir cartel
        </button>
      </div>

      <section className="flex flex-col items-center gap-6 rounded-3xl border border-borde bg-superficie px-6 py-10 text-center print:border-0 print:bg-white print:text-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-blanco.png" alt="" width={88} height={88} className="print:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-negro.png" alt="" width={88} height={88} className="hidden print:block" />
        <div className="flex flex-col gap-2">
          <p className="font-display text-sm tracking-[0.3em] uppercase">{ESTUDIO.nombre}</p>
          <h1 className="font-display text-4xl text-balance sm:text-5xl">Escanea y pide tu cita</h1>
          <p className="text-tenue print:text-neutral-600">Mira los huecos libres de Sergio y Josan desde el móvil.</p>
        </div>
        <Qr src={qrs[principal.ruta]} alt="QR de la agenda del estudio" tam="w-64 sm:w-72" />
        <div className="grid w-full max-w-md grid-cols-2 gap-6">
          {porTatuador.map((d) => (
            <div key={d.ruta} className="flex flex-col items-center gap-2">
              <Qr src={qrs[d.ruta]} alt={`QR de la agenda de ${d.nombre}`} tam="w-32" />
              <span className="flex items-center gap-2 font-display">
                <span className="size-2.5 rounded-sm" style={{ background: colorDe(d.slug ?? '') }} />
                {d.nombre}
              </span>
            </div>
          ))}
        </div>
        <p className="text-sm text-tenue tabular-nums print:text-neutral-600">{base.replace(/^https?:\/\//, '')} · {ESTUDIO.telefono}</p>
      </section>
    </main>
  );
}

function Qr({ src, alt, tam }: { src?: string; alt: string; tam: string }) {
  return (
    <div className={`${tam} aspect-square max-w-full rounded-2xl bg-white p-3`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={alt} className="size-full" /> : null}
    </div>
  );
}
