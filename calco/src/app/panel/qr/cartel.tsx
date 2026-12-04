'use client';

import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';

const PASOS = ['Escanea el código con la cámara', 'Mira los huecos libres', 'Cuéntanos tu idea y te escribimos'];

/** Cartel A4 para imprimir: un QR grande al estudio y uno por tatuador. */
export function Cartel() {
  const estudio = useEstudio();
  const destinos: { ruta: string; nombre: string; slug?: string }[] = useMemo(() => [
    { ruta: '/', nombre: 'Agenda del estudio' },
    ...estudio.tatuadores.map((t) => ({ ruta: `/${t.slug}/`, nombre: t.nombre, slug: t.slug })),
  ], [estudio.tatuadores]);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [base, setBase] = useState('');

  useEffect(() => {
    // El panel se abre en <subdominio>.calco.app: el QR lleva a la web de este estudio.
    const origen = window.location.origin;
    Promise.all(
      destinos.map(async (d) => [d.ruta, await QRCode.toDataURL(origen + d.ruta, { width: 800, margin: 0, color: { dark: '#0d0c11', light: '#ffffff' } })] as const),
    ).then((pares) => {
      setBase(origen);
      setQrs(Object.fromEntries(pares));
    });
  }, [destinos]);

  const [principal, ...porTatuador] = destinos;
  const web = base.replace(/^https?:\/\//, '');

  return (
    <main className="gutter mx-auto flex w-full max-w-3xl flex-col items-center gap-6 py-8 print:m-0 print:block print:max-w-none print:p-0">
      <div className="no-imprimir flex w-full flex-wrap items-center justify-between gap-3">
        <Link href="/panel/" className="text-sm text-tenue hover:text-texto">← Volver al panel</Link>
        <button type="button" onClick={() => window.print()} className="atardecer rounded-xl px-5 py-2.5 font-semibold text-noche">
          Imprimir cartel
        </button>
      </div>
      <p className="no-imprimir text-sm text-tenue">Tamaño A4. En la ventana de impresión, desactiva «Encabezados y pies de página».</p>

      {/* Vista previa a escala en pantalla; al imprimir ocupa la hoja entera. */}
      <div className="cartel-marco">
        <section className="cartel-hoja">
          <div className="atardecer h-[6mm] w-full" />

          <div className="flex flex-1 flex-col items-center justify-between px-[16mm] pt-[11mm] pb-[10mm] text-center">
            <div className="flex flex-col items-center gap-[3mm]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-negro.png" alt="" className="h-[22mm] w-[22mm]" />
              <p className="font-display text-[3.4mm] tracking-[0.42em] uppercase">{estudio.nombre}</p>
            </div>

            <h1 className="font-display text-[15mm] leading-[1.02] font-bold">
              Pide tu cita
              <span className="block text-[8.5mm] font-medium">desde el móvil</span>
            </h1>

            <div className="relative">
              <div className="atardecer absolute -inset-[3mm] rounded-[6mm]" aria-hidden />
              <div className="relative rounded-[4mm] bg-white p-[4mm]">
                <Qr src={qrs[principal.ruta]} alt="QR de la agenda del estudio" className="h-[76mm] w-[76mm]" />
              </div>
            </div>

            <ol className="flex w-full justify-between gap-[4mm] text-left">
              {PASOS.map((paso, i) => (
                <li key={paso} className="flex flex-1 items-start gap-[2.5mm]">
                  <span className="atardecer grid size-[7mm] shrink-0 place-items-center rounded-full font-display text-[3.6mm] font-bold text-[#0d0c11]">
                    {i + 1}
                  </span>
                  <span className="text-[3.6mm] leading-[1.3] font-semibold">{paso}</span>
                </li>
              ))}
            </ol>

            <div className="flex w-full items-center gap-[4mm]">
              <span className="h-px flex-1 bg-[#0d0c11]/25" />
              <span className="text-[3.4mm] font-semibold tracking-[0.2em] uppercase">¿Ya sabes con quién?</span>
              <span className="h-px flex-1 bg-[#0d0c11]/25" />
            </div>

            <div className="flex justify-center gap-[18mm]">
              {porTatuador.map((d) => (
                <div key={d.ruta} className="flex flex-col items-center gap-[2.5mm]">
                  <Qr src={qrs[d.ruta]} alt={`QR de la agenda de ${d.nombre}`} className="h-[38mm] w-[38mm]" />
                  <span className="font-display text-[5mm] font-bold">{d.nombre}</span>
                </div>
              ))}
            </div>
          </div>

          <footer className="flex flex-wrap items-center justify-center gap-x-[6mm] gap-y-[1.5mm] bg-[#0d0c11] px-[12mm] py-[5mm] text-[3.3mm] text-white">
            <span>{estudio.direccion}</span>
            <span className="tabular-nums">{estudio.telefono}</span>
            <span>@{estudio.instagram}</span>
            {web ? <span className="font-semibold">{web}</span> : null}
          </footer>
        </section>
      </div>
    </main>
  );
}

function Qr({ src, alt, className }: { src?: string; alt: string; className: string }) {
  // El QR es un data URL generado en el navegador: next/image no aporta aquí.
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} className={className} /> : <div className={className} />;
}
