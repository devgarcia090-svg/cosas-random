'use client';

import { useContext, useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { aCents, euros } from '@/lib/dinero';
import { diaLargo, hoy } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Reserva, Senal, Tatuador } from '@/lib/types';
import { ERROR_IMPORTE } from './pagos';
import { numeroWhatsapp } from './contacto';
import { SoloLectura } from './soporte';

const enlace = (token: string) => `${window.location.origin}/senal/?t=${token}`;

/** Ajustes: el número de Bizum del tatuador, al que los clientes mandan la señal. */
export function AjusteBizum({ yo }: { yo: Tatuador }) {
  return conModulo(useEstudio(), 'bizum') ? <NumeroBizum yo={yo} /> : null;
}

function NumeroBizum({ yo }: { yo: Tatuador }) {
  const [numero, setNumero] = useState<string | null>(null);
  const [estado, setEstado] = useState('');

  useEffect(() => {
    supabase().rpc('bizum_de', { p_tatuador: yo.id }).then(({ data }) => setNumero((data as string | null) ?? ''));
  }, [yo.id]);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = String(new FormData(e.currentTarget).get('bizum') ?? '').trim();
    if (n && !/^\+?[0-9 ]{9,16}$/.test(n)) return setEstado('Escribe el número de móvil de tu Bizum, por ejemplo 600 123 456.');
    const { error } = await supabase().rpc('guardar_bizum', { p_numero: n });
    setEstado(error ? 'No se pudo guardar. Inténtalo de nuevo.' : n ? 'Guardado.' : 'Quitado.');
  }

  if (numero === null) return null;
  return (
    <section aria-labelledby="t-bizum" className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="t-bizum" className="font-display text-lg">Tu Bizum para las señales</h2>
        <p className="text-sm text-tenue">Lo verá el cliente cuando le pidas la señal desde una cita. Solo con el enlace de esa señal.</p>
      </div>
      <form onSubmit={guardar} className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">
          Móvil del Bizum
          <input id="bizum" name="bizum" type="tel" inputMode="tel" maxLength={16} defaultValue={numero} placeholder="600 123 456" className="campo" />
        </label>
        <button type="submit" className="rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue">Guardar</button>
      </form>
      {estado ? <p role="status" className="text-sm text-tenue">{estado}</p> : null}
    </section>
  );
}

/** Señal por Bizum de una cita: pedirla con un enlace, ver si el cliente dice que la ha enviado y confirmarla al verla en el banco. */
export function SenalBizum(props: { r: Reserva; tatuador: Tatuador; onHecho: () => void }) {
  // En soporte no se pide ni se confirma nada.
  const soloLectura = useContext(SoloLectura);
  return conModulo(useEstudio(), 'bizum') && !soloLectura ? <PedirSenal {...props} /> : null;
}

function PedirSenal({ r, tatuador, onHecho }: { r: Reserva; tatuador: Tatuador; onHecho: () => void }) {
  const estudio = useEstudio();
  const [s, setS] = useState<Senal | null | undefined>(undefined);
  const [bizum, setBizum] = useState<string | null>(null);
  const [pedir, setPedir] = useState(false);
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [version, setVersion] = useState(0);
  const cargar = () => setVersion((v) => v + 1);

  useEffect(() => {
    const sb = supabase();
    sb.from('senales').select('*').eq('reserva_id', r.id).maybeSingle().then(({ data }) => setS((data as Senal | null) ?? null));
    sb.rpc('bizum_de', { p_tatuador: r.tatuador_id }).then(({ data }) => setBizum((data as string | null) ?? ''));
  }, [r.id, r.tatuador_id, version]);

  if (s === undefined || bizum === null) return null;
  const clase = 'flex items-center justify-center rounded-xl border border-borde px-3 py-2.5 text-center text-sm font-semibold hover:border-tenue';

  if (s?.pago_id) return <p className="text-sm text-ok">✓ Señal por Bizum cobrada · {euros(s.importe_cents)}</p>;
  // Sin señal pedida: solo tiene sentido si aún no ha pagado nada y la cita no ha pasado.
  if (!s && (r.entregado_cents > 0 || r.fecha < hoy())) return null;

  async function crear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const importe = aCents(new FormData(e.currentTarget).get('importe'));
    if (importe === null || Number.isNaN(importe) || importe <= 0) return setError(ERROR_IMPORTE);
    setError('');
    const { error } = await supabase().from('senales').insert({ reserva_id: r.id, tatuador_id: r.tatuador_id, importe_cents: importe });
    if (error) return setError('No se pudo preparar. Revisa la conexión e inténtalo de nuevo.');
    setPedir(false);
    cargar();
  }

  async function confirmar(id: string) {
    const { error } = await supabase().rpc('senal_confirmar', { p_senal: id });
    if (error) return setError('No se pudo apuntar. Inténtalo de nuevo.');
    onHecho();
    cargar();
  }

  async function quitar(id: string) {
    await supabase().from('senales').delete().eq('id', id);
    cargar();
  }

  if (!s) {
    if (!bizum) {
      return <p className="text-xs text-tenue">Para pedir la señal por Bizum, {tatuador.nombre} tiene que poner su número en Ajustes.</p>;
    }
    if (!pedir) return <button type="button" onClick={() => setPedir(true)} className={clase}>Pedir señal por Bizum</button>;
    return (
      <form onSubmit={crear} className="flex flex-col gap-2 rounded-xl border border-borde bg-noche p-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Señal (€)
          <input id={`senal-${r.id}`} name="importe" inputMode="decimal" required autoFocus placeholder="Ej.: 50" className="campo" />
        </label>
        {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
        <div className="flex gap-2">
          <button type="submit" className="atardecer flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-noche">Preparar el enlace</button>
          <button type="button" onClick={() => { setPedir(false); setError(''); }} className="rounded-xl px-3 py-2.5 text-sm text-tenue">Cancelar</button>
        </div>
      </form>
    );
  }

  const wa = numeroWhatsapp(r.contacto);
  const texto =
    `Hola${r.cliente ? ` ${r.cliente.split(' ')[0]}` : ''}, para reservar tu cita del ${diaLargo(r.fecha).toLowerCase()} con ${tatuador.nombre} ` +
    `necesitamos una señal de ${euros(s.importe_cents)} por Bizum. Aquí tienes el número y el concepto: ${enlace(s.token)} — ${estudio.nombre}`;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-borde p-3 text-sm">
      <span className="font-semibold">
        Señal por Bizum · {euros(s.importe_cents)}{' '}
        {s.avisada_at
          ? <span className="font-normal text-ok">· dice que ya la ha enviado</span>
          : <span className="font-normal text-naranja">· pendiente</span>}
      </span>
      {s.avisada_at ? (
        <button type="button" onClick={() => confirmar(s.id)} className="rounded-xl border border-ok px-3 py-2.5 text-sm font-semibold text-ok">
          ✓ Ha llegado: apuntar {euros(s.importe_cents)} por Bizum
        </button>
      ) : null}
      <div className={s.avisada_at ? 'grid gap-2' : 'grid grid-cols-2 gap-2'}>
        {wa ? (
          <a href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className={clase}>Enviar por WhatsApp</a>
        ) : (
          <button type="button" onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiado(true))} className={clase}>
            {copiado ? 'Mensaje copiado' : 'Copiar mensaje'}
          </button>
        )}
        {s.avisada_at ? null : <button type="button" onClick={() => confirmar(s.id)} className={clase}>Ya la tengo</button>}
      </div>
      <span className="flex gap-4 text-xs">
        <button type="button" onClick={cargar} className="text-tenue underline underline-offset-2">Actualizar</button>
        <button type="button" onClick={() => quitar(s.id)} className="text-tenue underline underline-offset-2">Quitar</button>
      </span>
      {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
    </div>
  );
}
