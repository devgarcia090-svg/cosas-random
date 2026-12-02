'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ESTUDIO } from '@/lib/estudio';
import { diaLargo } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Consentimiento, Reserva, Tatuador } from '@/lib/types';
import { numeroWhatsapp } from './contacto';

const enlace = (token: string) => `${window.location.origin}/consentimiento/?t=${token}`;
export const fechaFirma = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

/** Consentimiento informado de una cita: prepararlo, mandarlo o firmarlo aquí, y verlo una vez firmado. */
export function ConsentimientoCita({ r, tatuador, soloLectura }: { r: Reserva; tatuador: Tatuador; soloLectura: boolean }) {
  const [c, setC] = useState<Consentimiento | null | undefined>(undefined);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState('');

  const [version, setVersion] = useState(0);
  const cargar = () => setVersion((v) => v + 1);
  useEffect(() => {
    supabase().from('consentimientos').select('*').eq('reserva_id', r.id).order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => setC(((data as Consentimiento[]) ?? [])[0] ?? null));
  }, [r.id, version]);

  async function preparar() {
    setError('');
    const { error } = await supabase().from('consentimientos').insert({ tatuador_id: r.tatuador_id, reserva_id: r.id });
    if (error) return setError('No se pudo preparar. Revisa la conexión e inténtalo de nuevo.');
    cargar();
  }

  if (c === undefined) return null;
  const clase = 'flex items-center justify-center rounded-xl border border-borde px-3 py-2.5 text-center text-sm font-semibold hover:border-tenue';

  if (c?.firmado_at) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-ok/40 px-3 py-2.5 text-sm">
        <span className="text-ok">✓ Consentimiento firmado <span className="text-tenue">· {fechaFirma(c.firmado_at)}</span></span>
        <Link href={`/panel/consentimiento/?id=${c.id}`} className="shrink-0 font-semibold underline underline-offset-2">Ver</Link>
      </div>
    );
  }
  if (soloLectura) return c ? <p className="text-sm text-tenue">Consentimiento pendiente de firmar.</p> : null;
  if (!c) {
    return (
      <>
        <button type="button" onClick={preparar} className={clase}>Consentimiento informado</button>
        {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
      </>
    );
  }

  const wa = numeroWhatsapp(r.contacto);
  const texto =
    `Hola${r.cliente ? ` ${r.cliente.split(' ')[0]}` : ''}, antes de tu cita del ${diaLargo(r.fecha).toLowerCase()} con ${tatuador.nombre} ` +
    `necesitamos que rellenes y firmes el consentimiento informado. Son dos minutos desde el móvil: ${enlace(c.token)} — ${ESTUDIO.nombre}`;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-borde p-3 text-sm">
      <span className="font-semibold">Consentimiento <span className="font-normal text-naranja">· sin firmar</span></span>
      <div className="grid grid-cols-2 gap-2">
        {wa ? (
          <a href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className={clase}>Enviar por WhatsApp</a>
        ) : (
          <button type="button" onClick={() => navigator.clipboard.writeText(enlace(c.token)).then(() => setCopiado(true))} className={clase}>
            {copiado ? 'Enlace copiado' : 'Copiar enlace'}
          </button>
        )}
        <a href={`/consentimiento/?t=${c.token}`} target="_blank" rel="noreferrer" className={clase}>Firmar aquí</a>
      </div>
      <button type="button" onClick={cargar} className="self-start text-xs text-tenue underline underline-offset-2">¿Ya lo ha firmado? Actualizar</button>
    </div>
  );
}
