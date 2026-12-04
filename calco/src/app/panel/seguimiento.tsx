'use client';

import { useContext, useEffect, useState } from 'react';
import { mensajeCuidados, mensajeSeguimiento } from '@/lib/cuidados';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { deIso, hoy, iso } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Reserva, Tatuador } from '@/lib/types';
import { numeroWhatsapp } from './contacto';
import { SoloLectura } from './soporte';

const wa = (numero: string, texto: string) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
const diaYMes = (f: string) => deIso(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const marcar = (id: string, campo: 'cuidados_at' | 'seguimiento_at') =>
  supabase().from('reservas').update({ [campo]: new Date().toISOString() }).eq('id', id);

/** En una cita de hoy o pasada: mandar los cuidados del tatuaje por WhatsApp (queda apuntado). */
export function EnviarCuidados({ r, tatuador, onHecho }: { r: Reserva; tatuador: Tatuador; onHecho: () => void }) {
  const estudio = useEstudio();
  const soloLectura = useContext(SoloLectura);
  const numero = numeroWhatsapp(r.contacto);
  if (soloLectura || !conModulo(estudio, 'cuidados') || !numero || r.fecha > hoy()) return null;
  const enlace = wa(numero, mensajeCuidados(estudio, r.cliente, tatuador.nombre));
  if (r.cuidados_at) {
    return (
      <p className="text-sm text-tenue">
        ✓ Cuidados enviados el {new Date(r.cuidados_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} ·{' '}
        <a href={enlace} target="_blank" rel="noreferrer" className="underline underline-offset-2">Volver a enviar</a>
      </p>
    );
  }
  return (
    <a
      href={enlace}
      target="_blank"
      rel="noreferrer"
      onClick={() => { marcar(r.id, 'cuidados_at').then(onHecho); }}
      className="rounded-xl border border-borde px-3 py-2.5 text-center text-sm font-semibold hover:border-tenue"
    >
      Enviar cuidados por WhatsApp
    </a>
  );
}

/** Clientes tatuados hace 1–3 semanas a los que aún no se ha preguntado por la curación. */
export function Seguimiento(props: { yo: Tatuador; version: number; onCambio: () => void }) {
  return conModulo(useEstudio(), 'cuidados') ? <Curacion {...props} /> : null;
}

function Curacion({ yo, version, onCambio }: { yo: Tatuador; version: number; onCambio: () => void }) {
  const estudio = useEstudio();
  const [lista, setLista] = useState<Reserva[]>([]);
  const soloLectura = useContext(SoloLectura);

  useEffect(() => {
    const d = (n: number) => { const x = deIso(hoy()); x.setDate(x.getDate() - n); return iso(x); };
    supabase().from('reservas').select('*').eq('tatuador_id', yo.id).is('seguimiento_at', null)
      .gte('fecha', d(21)).lte('fecha', d(7)).order('fecha')
      .then(({ data }) => setLista(((data as Reserva[]) ?? []).filter((r) => numeroWhatsapp(r.contacto))));
  }, [yo.id, version]);

  if (!lista.length) return null;
  const hecho = (r: Reserva) => marcar(r.id, 'seguimiento_at').then(onCambio);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="t-seguimiento">
      <h2 id="t-seguimiento" className="flex items-center gap-2 text-xs font-semibold tracking-[0.3em] text-tenue uppercase">
        {estudio.resenas ? 'Curación y reseña' : 'Preguntar por la curación'}
        <span className="rounded-full bg-elevada px-2 py-0.5 tracking-normal text-texto">{lista.length}</span>
      </h2>
      <ul className="flex flex-col divide-y divide-borde rounded-2xl border border-borde bg-superficie text-sm">
        {lista.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{r.cliente || r.contacto}</span>
              <span className="text-xs text-tenue">Tatuado el {diaYMes(r.fecha)}</span>
            </span>
            {soloLectura ? null : <span className="flex shrink-0 items-center gap-3">
              <button type="button" onClick={() => hecho(r)} className="text-xs text-tenue underline underline-offset-2">Ya está</button>
              <a
                href={wa(numeroWhatsapp(r.contacto)!, mensajeSeguimiento(estudio, r.cliente, yo.nombre))}
                target="_blank"
                rel="noreferrer"
                onClick={() => { hecho(r); }}
                className="rounded-xl border border-borde px-3 py-2 text-sm font-semibold hover:border-tenue"
              >
                Preguntar por WhatsApp
              </a>
            </span>}
          </li>
        ))}
      </ul>
      {soloLectura ? null : <p className="text-xs text-tenue">
        A la semana de tatuar: un mensaje para ver qué tal cicatriza{estudio.resenas ? ' y pedirle una reseña en Google' : ''}. Desaparece al enviarlo.
      </p>}
    </section>
  );
}
