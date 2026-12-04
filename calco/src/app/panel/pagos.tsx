'use client';

import { useContext, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo, type Estudio } from '@/lib/estudio';
import { aCents, euros, FORMAS, nombreForma } from '@/lib/dinero';
import { diaLargo, hoy } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Pago, Reserva, Tatuador } from '@/lib/types';
import { numeroWhatsapp } from './contacto';
import { SoloLectura } from './soporte';

/** «abcd2345», «ABCD 2345»… → «ABCD-2345». */
export const normalizarCodigo = (c: string) => {
  const s = c.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4)}` : s;
};

export const ERROR_IMPORTE = 'Escribe los importes en euros, por ejemplo 150 o 49,90.';

const fechaCorta = (f: string) => f.split('-').reverse().join('/');

/** Cómo ha pagado: efectivo, tarjeta, Bizum, transferencia y, al cobrar una cita, tarjeta regalo. */
export function CampoForma({ prefijo, onForma }: { prefijo: string; onForma?: (forma: string) => void }) {
  const regalos = conModulo(useEstudio(), 'regalos');
  const formas = FORMAS.filter((f) => f.id !== 'regalo' || (onForma && regalos));
  return (
    <fieldset className="flex flex-col gap-1.5" onChange={(e) => { if (e.target instanceof HTMLInputElement) onForma?.(e.target.value); }}>
      <legend className="mb-1.5 text-sm font-semibold">¿Cómo ha pagado?</legend>
      <div className="grid grid-cols-2 gap-1.5">
        {formas.map((f, i) => (
          <label key={f.id} className={`cursor-pointer rounded-lg border border-borde px-3 py-2 text-center text-sm has-checked:border-texto has-checked:bg-elevada has-checked:font-semibold${formas.length % 2 && i === formas.length - 1 ? ' col-span-2' : ''}`}>
            <input id={`${prefijo}-forma-${f.id}`} type="radio" name="forma" value={f.id} defaultChecked={i === 0} className="sr-only" />
            {f.nombre}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Cobros rápidos: apuntar lo que entrega ahora o lo que le falta, con su forma y su día. */
export function AccionesPago({ r, onHecho }: { r: Reserva; onHecho: () => void }) {
  const [abierto, setAbierto] = useState<'mas' | 'resto' | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [forma, setForma] = useState('efectivo');
  const soloLectura = useContext(SoloLectura);
  const falta = r.precio_cents === null ? null : r.precio_cents - r.entregado_cents;
  if (soloLectura || (falta !== null && falta <= 0)) return null;

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const importe = aCents(f.get('importe'));
    if (importe === null || Number.isNaN(importe) || importe <= 0) return setError(ERROR_IMPORTE);
    setOcupado(true);
    setError('');
    const sb = supabase();
    let tarjeta: string | null = null;
    if (f.get('forma') === 'regalo') {
      const { data } = await sb.from('tarjetas_regalo').select('id').eq('codigo', normalizarCodigo(String(f.get('codigo') ?? ''))).maybeSingle();
      if (!data) {
        setOcupado(false);
        return setError('No hay ninguna tarjeta regalo con ese código. Revísalo.');
      }
      tarjeta = data.id;
    }
    const { error } = await sb.from('pagos').insert({
      reserva_id: r.id,
      tatuador_id: r.tatuador_id,
      importe_cents: importe,
      forma: f.get('forma'),
      fecha: f.get('fecha') || hoy(),
      tarjeta_id: tarjeta,
    });
    setOcupado(false);
    // Los errores de la tarjeta (anulada, caducada, sin saldo) ya vienen explicados.
    if (error) return setError(error.code?.startsWith('P000') ? error.message : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.');
    setAbierto(null);
    setForma('efectivo');
    onHecho();
  }

  if (abierto) {
    const resto = abierto === 'resto' && falta !== null;
    return (
      <form onSubmit={guardar} className="flex flex-col gap-3 rounded-xl border border-borde bg-noche p-3">
        <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {resto ? 'Lo que faltaba (€)' : 'Lo que da ahora (€)'}
            <input id={`pago-${r.id}-importe`} name="importe" inputMode="decimal" required placeholder="Ej.: 100" autoFocus={!resto}
              defaultValue={resto ? String(falta / 100).replace('.', ',') : ''} className="campo" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Día del pago
            <input id={`pago-${r.id}-fecha`} name="fecha" type="date" required defaultValue={hoy()} className="campo" />
          </label>
        </div>
        <CampoForma prefijo={`pago-${r.id}`} onForma={setForma} />
        {forma === 'regalo' ? (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Código de la tarjeta regalo
            <input id={`pago-${r.id}-codigo`} name="codigo" required autoCapitalize="characters" autoComplete="off" placeholder="ABCD-2345" maxLength={12} className="campo uppercase" />
          </label>
        ) : null}
        {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
        <div className="flex gap-2">
          <button type="submit" disabled={ocupado} className="atardecer flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-noche disabled:opacity-60">
            {ocupado ? 'Guardando…' : resto ? '✓ Marcar pagado' : 'Apuntar pago'}
          </button>
          <button type="button" onClick={() => { setAbierto(null); setError(''); setForma('efectivo'); }} className="rounded-xl px-3 py-3 text-sm text-tenue">Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => setAbierto('mas')} className="flex-1 rounded-xl border border-borde px-3 py-2.5 text-sm font-semibold hover:border-tenue">
        + Ha dado más
      </button>
      {falta !== null ? (
        <button type="button" onClick={() => setAbierto('resto')} className="flex-1 rounded-xl border border-ok px-3 py-2.5 text-sm font-semibold text-ok">
          ✓ Pagado
        </button>
      ) : null}
    </div>
  );
}

/** Texto del recibo para mandar al cliente. */
function textoRecibo(estudio: Estudio, r: Reserva, pagos: Pago[], tatuador: Tatuador) {
  const falta = r.precio_cents === null ? null : r.precio_cents - r.entregado_cents;
  return [
    `Hola${r.cliente ? ` ${r.cliente.split(' ')[0]}` : ''}, te mandamos el resumen de pagos de tu tatuaje en ${estudio.nombre}.`,
    '',
    `Cita: ${diaLargo(r.fecha).toLowerCase()} con ${tatuador.nombre}`,
    r.precio_cents !== null ? `Precio: ${euros(r.precio_cents)}` : null,
    ...pagos.map((p) => `· ${fechaCorta(p.fecha)} — ${euros(p.importe_cents)}${p.forma ? ` (${nombreForma(p.forma).toLowerCase()})` : ''}`),
    `Total pagado: ${euros(r.entregado_cents)}`,
    falta === null ? null : falta > 0 ? `Pendiente: ${euros(falta)}` : 'Pagado entero. ¡Gracias!',
    '',
    `${estudio.nombre} · ${estudio.direccion}`,
  ].filter((l) => l !== null).join('\n');
}

/** Pagos de una reserva (se cargan al abrirlo), con opción de borrar uno y de mandar el recibo. */
export function HistorialPagos({ r, tatuador, onCambio }: { r: Reserva; tatuador: Tatuador; onCambio: () => void }) {
  const estudio = useEstudio();
  const [pagos, setPagos] = useState<Pago[] | null>(null);
  const [borrar, setBorrar] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const soloLectura = useContext(SoloLectura);

  async function cargar() {
    const { data } = await supabase().from('pagos').select('*').eq('reserva_id', r.id).order('fecha').order('created_at');
    setPagos((data as Pago[]) ?? []);
  }

  async function confirmarBorrado(id: string) {
    await supabase().from('pagos').delete().eq('id', id);
    setBorrar(null);
    await cargar();
    onCambio();
  }

  if (!pagos) {
    if (r.entregado_cents <= 0) return null;
    return (
      <button type="button" onClick={cargar} className="self-start text-xs font-semibold text-tenue underline underline-offset-2">
        Ver pagos y recibo
      </button>
    );
  }

  const recibo = textoRecibo(estudio, r, pagos, tatuador);
  const wa = numeroWhatsapp(r.contacto);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-borde p-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-tenue uppercase">Pagos</span>
        <button type="button" onClick={() => setPagos(null)} className="text-xs text-tenue">Ocultar</button>
      </div>
      {pagos.length ? (
        <ul className="flex flex-col divide-y divide-borde tabular-nums">
          {pagos.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
              <span>{fechaCorta(p.fecha)} · <span className="text-tenue">{nombreForma(p.forma)}</span></span>
              <span className="flex items-center gap-3">
                <b>{euros(p.importe_cents)}</b>
                {soloLectura ? null : borrar === p.id ? (
                  <span className="flex gap-2 text-xs">
                    <button type="button" onClick={() => confirmarBorrado(p.id)} className="font-semibold text-aviso">Borrar</button>
                    <button type="button" onClick={() => setBorrar(null)} className="text-tenue">No</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setBorrar(p.id)} aria-label={`Quitar el pago de ${euros(p.importe_cents)}`} className="text-tenue">✕</button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-tenue">Sin pagos apuntados.</p>
      )}
      {!pagos.length || soloLectura ? null : wa ? (
        <a href={`https://wa.me/${wa}?text=${encodeURIComponent(recibo)}`} target="_blank" rel="noreferrer"
          className="rounded-xl border border-borde px-3 py-2.5 text-center font-semibold hover:border-tenue">
          Mandar recibo por WhatsApp
        </a>
      ) : (
        <button type="button" onClick={() => navigator.clipboard.writeText(recibo).then(() => setCopiado(true))}
          className="rounded-xl border border-borde px-3 py-2.5 font-semibold hover:border-tenue">
          {copiado ? 'Recibo copiado' : 'Copiar recibo'}
        </button>
      )}
    </div>
  );
}

/** WhatsApp al cliente que debe dinero, con el mensaje ya escrito. */
export function RecordarPago({ r, tatuador }: { r: Reserva; tatuador: Tatuador }) {
  const estudio = useEstudio();
  const wa = numeroWhatsapp(r.contacto);
  if (!wa || r.precio_cents === null) return null;
  const texto =
    `Hola${r.cliente ? ` ${r.cliente.split(' ')[0]}` : ''}, te escribimos de ${estudio.nombre}. ` +
    `Del tatuaje del ${diaLargo(r.fecha).toLowerCase()} con ${tatuador.nombre} quedan pendientes ${euros(r.precio_cents - r.entregado_cents)}. ` +
    'Puedes pagarlo en el estudio, por Bizum o por transferencia; si ya lo has hecho, avísanos y lo apuntamos. ¡Gracias!';
  return (
    <a href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer"
      className="flex-1 rounded-xl border border-borde px-3 py-2.5 text-center text-sm font-semibold hover:border-tenue">
      Recordar pago
    </a>
  );
}
