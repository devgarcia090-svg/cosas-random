'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CONSIENTO_SALUD, DECLARACIONES, PERMISO_FOTOS, PERMISO_FOTOS_V1, SALUD, type DatosConsentimiento } from '@/lib/consentimiento';
import { useEstudio } from '@/components/estudio-contexto';
import type { Estudio } from '@/lib/estudio';
import { diaLargo } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';

export type Firmado = {
  id: string;
  firmado_at: string;
  datos: DatosConsentimiento;
  firma: string;
  tatuadores: { nombre: string } | null;
  reservas: { fecha: string } | null;
};

const fecha = (f: string) => f.split('-').reverse().join('/');

/** Copia del consentimiento firmado, en papel blanco, lista para imprimir o guardar en PDF. */
export function Documento() {
  const estudio = useEstudio();
  const id = useSearchParams().get('id') ?? '';
  const [doc, setDoc] = useState<Firmado | null | 'no'>(null);

  useEffect(() => {
    if (!id) return;
    supabase().from('consentimientos').select('id, firmado_at, datos, firma, tatuadores(nombre), reservas(fecha)').eq('id', id).not('firmado_at', 'is', null).maybeSingle()
      .then(({ data }) => setDoc((data as Firmado | null) ?? 'no'));
  }, [id]);

  const vista = id ? doc : 'no';
  if (vista === null) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (vista === 'no') {
    return (
      <main className="gutter mx-auto flex max-w-lg flex-col gap-3 py-10">
        <h1 className="font-display text-2xl">No se encuentra</h1>
        <p className="text-tenue">Este consentimiento no existe, no está firmado o no es tuyo. Entra en el <Link href="/panel/" className="underline">panel</Link> con tu cuenta.</p>
      </main>
    );
  }
  return (
    <main className="flex flex-col items-center gap-4 py-6 print:py-0">
      <div className="no-imprimir gutter flex w-full max-w-[210mm] items-center justify-between gap-3">
        <Link href="/panel/" className="text-sm text-tenue hover:text-texto">← Volver al panel</Link>
        <button type="button" onClick={() => window.print()} className="atardecer rounded-xl px-4 py-2.5 text-sm font-semibold text-noche">Imprimir o guardar PDF</button>
      </div>

      <HojaConsentimiento doc={vista} estudio={estudio} />
    </main>
  );
}

/** La hoja del consentimiento firmado, en papel blanco (también en la exportación de /admin/). */
export function HojaConsentimiento({ doc, estudio }: { doc: Firmado; estudio: Estudio }) {
  const d = doc.datos;
  const firmadoEl = new Date(doc.firmado_at);
  return (
    <article className="w-full max-w-[210mm] bg-white p-6 text-[13px] leading-relaxed text-neutral-900 sm:p-12 print:max-w-none print:px-[14mm] print:py-[10mm] print:text-[11px] print:leading-snug">
      <header className="flex items-start justify-between gap-4 border-b border-neutral-300 pb-4 print:pb-2">
        <div>
          <h1 className="font-display text-xl">Consentimiento informado para tatuaje</h1>
          <p className="text-neutral-600">{estudio.nombre} · {estudio.direccion} · {estudio.telefono}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-negro.png" alt="" width={48} height={48} />
      </header>

      <Apartado titulo="Cliente">
        <Dato k="Nombre y apellidos" v={d.nombre} />
        <Dato k="DNI / NIE" v={d.dni} />
        <Dato k="Fecha de nacimiento" v={fecha(d.nacimiento)} />
        <Dato k="Teléfono" v={d.telefono} />
      </Apartado>

      {d.tutor ? (
        <Apartado titulo="Madre, padre o tutor (cliente menor de edad)">
          <Dato k="Nombre y apellidos" v={d.tutor.nombre} />
          <Dato k="DNI / NIE" v={d.tutor.dni} />
          <Dato k="Relación" v={d.tutor.relacion} />
        </Apartado>
      ) : null}

      <Apartado titulo="Tatuaje">
        <Dato k="Tatuador" v={doc.tatuadores?.nombre ?? ''} />
        <Dato k="Cita" v={doc.reservas ? `${diaLargo(doc.reservas.fecha)} de ${doc.reservas.fecha.slice(0, 4)}` : '—'} />
        <Dato k="Zona" v={d.zona} />
        {d.descripcion ? <Dato k="Descripción" v={d.descripcion} /> : null}
      </Apartado>

      <Apartado titulo="Salud">
        <ul className="col-span-2 grid gap-x-6 sm:grid-cols-2 print:grid-cols-2">
          {SALUD.map((s) => (
            <li key={s.id} className="flex gap-2">
              <b className="w-6 shrink-0">{d.salud.includes(s.id) ? 'Sí' : 'No'}</b>
              {s.texto}
            </li>
          ))}
        </ul>
        {d.salud_detalle ? <p className="col-span-2 mt-2"><b>Observaciones:</b> {d.salud_detalle}</p> : null}
      </Apartado>

      <Apartado titulo="Declara que">
        <ul className="col-span-2 flex flex-col gap-1 print:gap-0.5">
          {(d.declaraciones ?? DECLARACIONES).map((t) => <li key={t}>☑ {t}</li>)}
          {d.version >= 2 ? <li>☑ {CONSIENTO_SALUD}</li> : null}
          <li>{d.fotos ? '☑' : '☐'} {d.version >= 2 ? PERMISO_FOTOS : PERMISO_FOTOS_V1}</li>
        </ul>
      </Apartado>

      <section className="mt-6 flex break-inside-avoid items-end justify-between gap-6 border-t border-neutral-300 pt-4 print:mt-3 print:pt-2">
        <div>
          <p className="text-neutral-600">Firma {d.tutor ? `de ${d.tutor.nombre} (${d.tutor.relacion.toLowerCase()})` : `de ${d.nombre}`}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={doc.firma} alt="Firma" className="h-24 w-auto print:h-16" />
        </div>
        <p className="text-right text-neutral-600">
          Firmado electrónicamente el<br />
          {firmadoEl.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })} a las {firmadoEl.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </section>
      <p className="mt-4 text-[11px] text-neutral-500 print:mt-2 print:text-[9px]">
        Documento conservado por {estudio.nombre} conforme a {d.normativa ?? estudio.normativa}. Referencia {doc.id}.
      </p>
    </article>
  );
}

function Apartado({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mt-5 break-inside-avoid print:mt-3">
      <h2 className="mb-2 print:mb-1 text-[11px] font-bold tracking-[0.2em] text-neutral-500 uppercase">{titulo}</h2>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1">{children}</div>
    </section>
  );
}

function Dato({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-neutral-500">{k}</p>
      <p className="font-semibold break-words">{v || '—'}</p>
    </div>
  );
}
