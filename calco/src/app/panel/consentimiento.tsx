'use client';

import Link from 'next/link';
import { useContext, useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { diaLargo } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Consentimiento, Reserva, Tatuador } from '@/lib/types';
import { numeroWhatsapp } from './contacto';
import { SoloLectura } from './soporte';

const enlace = (token: string) => `${window.location.origin}/consentimiento/?t=${token}`;
export const fechaFirma = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

/** Consentimiento informado de una cita: prepararlo, mandarlo o firmarlo aquí, y verlo una vez firmado. */
export function ConsentimientoCita(props: { r: Reserva; tatuador: Tatuador }) {
  return conModulo(useEstudio(), 'consentimientos') ? <ConsentimientoDeCita {...props} /> : null;
}

function ConsentimientoDeCita({ r, tatuador }: { r: Reserva; tatuador: Tatuador }) {
  const estudio = useEstudio();
  const [c, setC] = useState<Consentimiento | null | undefined>(undefined);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState('');
  const soloLectura = useContext(SoloLectura);

  /** El último firmado de este cliente (en otra cita), para reutilizarlo en otra sesión de la misma pieza. */
  const [anterior, setAnterior] = useState<Consentimiento | null>(null);

  const [version, setVersion] = useState(0);
  const cargar = () => setVersion((v) => v + 1);
  useEffect(() => {
    const sb = supabase();
    sb.from('consentimientos').select('*').eq('reserva_id', r.id).order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => setC(((data as Consentimiento[]) ?? [])[0] ?? null));
    if (r.cliente_id) {
      sb.from('consentimientos').select('*').eq('cliente_id', r.cliente_id).not('firmado_at', 'is', null)
        .order('firmado_at', { ascending: false }).limit(1)
        .then(({ data }) => setAnterior(((data as Consentimiento[]) ?? []).find((x) => x.reserva_id !== r.id) ?? null));
    }
  }, [r.id, r.cliente_id, version]);

  async function preparar(reutiliza?: string) {
    setError('');
    const { error } = await supabase().from('consentimientos').insert({ tatuador_id: r.tatuador_id, reserva_id: r.id, ...(reutiliza ? { reutiliza } : {}) });
    if (error) return setError('No se pudo preparar. Revisa la conexión e inténtalo de nuevo.');
    cargar();
  }

  async function quitar(id: string) {
    await supabase().from('consentimientos').delete().eq('id', id);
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
  if (c?.reutiliza) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-ok/40 px-3 py-2.5 text-sm">
        <span className="text-ok">✓ Cubierto por el consentimiento de la sesión anterior</span>
        <span className="flex gap-3">
          <Link href={`/panel/consentimiento/?id=${c.reutiliza}`} className="font-semibold underline underline-offset-2">Ver</Link>
          {soloLectura ? null : <button type="button" onClick={() => quitar(c.id)} className="text-tenue underline underline-offset-2">Quitar</button>}
        </span>
      </div>
    );
  }
  // En soporte solo se ve en qué punto está.
  if (soloLectura) {
    return <p className="text-sm text-tenue">Consentimiento: {c ? <span className="text-naranja">sin firmar</span> : 'sin preparar'}</p>;
  }
  if (!c) {
    return (
      <>
        <button type="button" onClick={() => preparar()} className={clase}>Consentimiento informado</button>
        {anterior?.firmado_at ? (
          <button type="button" onClick={() => preparar(anterior.id)} className="self-start text-xs font-semibold text-tenue underline underline-offset-2">
            Misma pieza: usar el firmado el {fechaFirma(anterior.firmado_at)}
          </button>
        ) : null}
        {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
      </>
    );
  }

  const wa = numeroWhatsapp(r.contacto);
  const texto =
    `Hola${r.cliente ? ` ${r.cliente.split(' ')[0]}` : ''}, antes de tu cita del ${diaLargo(r.fecha).toLowerCase()} con ${tatuador.nombre} ` +
    `necesitamos que rellenes y firmes el consentimiento informado. Son dos minutos desde el móvil: ${enlace(c.token)} — ${estudio.nombre}`;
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
