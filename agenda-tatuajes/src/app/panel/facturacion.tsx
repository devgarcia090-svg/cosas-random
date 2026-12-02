'use client';

import { useEffect, useState } from 'react';
import { euros, FORMAS, nombreForma } from '@/lib/dinero';
import { deIso, hoy, nombreMes } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Pago, Reserva, Tatuador } from '@/lib/types';
import { AccionesPago, HistorialPagos, RecordarPago } from './pagos';

// Colores de la gráfica (validados sobre el fondo oscuro, también con daltonismo).
const COLOR_FACTURADO = '#8f86d8';
const COLOR_COBRADO = '#53a87a';
const MESES = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

const diaCorto = (f: string) => deIso(f).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' });
const diaYMes = (f: string) => deIso(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

type Props = {
  yo: Tatuador;
  anio: number;
  mes: number;
  onMes: (anio: number, mes: number) => void;
  version: number;
  onCambio: (fecha?: string) => void;
  soloLectura: boolean;
  editar: (r: Reserva, cerrar: () => void) => React.ReactNode;
};

/** Datos del año del mes elegido y lo que le deben (de cualquier fecha pasada). */
function useDatosFacturacion(tatuadorId: string, anio: number, version: number) {
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [deudas, setDeudas] = useState<Reserva[]>([]);
  useEffect(() => {
    const sb = supabase();
    const desde = `${anio}-01-01`;
    const hasta = `${anio}-12-31`;
    sb.from('reservas').select('*').eq('tatuador_id', tatuadorId).gte('fecha', desde).lte('fecha', hasta).order('fecha').order('inicio')
      .then(({ data }) => setReservas((data as Reserva[]) ?? []));
    sb.from('pagos').select('*, reservas(cliente, fecha)').eq('tatuador_id', tatuadorId).gte('fecha', desde).lte('fecha', hasta).order('fecha').order('created_at')
      .then(({ data }) => setPagos((data as Pago[]) ?? []));
    sb.from('reservas').select('*').eq('tatuador_id', tatuadorId).gt('falta_cents', 0).lte('fecha', hoy()).order('falta_cents', { ascending: false })
      .then(({ data }) => setDeudas((data as Reserva[]) ?? []));
  }, [tatuadorId, anio, version]);
  return { reservas, pagos, deudas };
}

export function Facturacion({ yo, anio, mes, onMes, version, onCambio, soloLectura, editar }: Props) {
  const { reservas, pagos, deudas } = useDatosFacturacion(yo.id, anio, version);
  const [editando, setEditando] = useState<string | null>(null);
  const prefijo = `${anio}-${String(mes + 1).padStart(2, '0')}-`;
  const delMes = reservas.filter((r) => r.fecha.startsWith(prefijo));
  const pagosMes = pagos.filter((p) => p.fecha.startsWith(prefijo));
  const estimado = delMes.reduce((t, r) => t + (r.precio_cents ?? 0), 0);
  const cobrado = pagosMes.reduce((t, p) => t + p.importe_cents, 0);
  const pendiente = delMes.reduce((t, r) => t + (r.falta_cents ?? 0), 0);
  const sinPrecio = delMes.filter((r) => r.precio_cents === null).length;
  const conPrecio = delMes.length - sinPrecio;
  const mover = (n: number) => {
    const d = new Date(anio, mes + n, 1);
    onMes(d.getFullYear(), d.getMonth());
  };

  return (
    <section className="flex min-w-0 flex-col gap-8" aria-labelledby="t-facturacion">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="t-facturacion" className="font-display text-xl">{nombreMes(anio, mes)}</h2>
          <div className="flex gap-1.5">
            <button type="button" aria-label="Mes anterior" onClick={() => mover(-1)} className="grid size-9 place-items-center rounded-full border border-borde text-lg hover:border-tenue">‹</button>
            <button type="button" aria-label="Mes siguiente" onClick={() => mover(1)} className="grid size-9 place-items-center rounded-full border border-borde text-lg hover:border-tenue">›</button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Cifra titulo="Estimado" valor={euros(estimado)} detalle={`Precio de ${conPrecio} cita${conPrecio === 1 ? '' : 's'} del mes`} />
          <Cifra titulo="Cobrado" valor={euros(cobrado)} detalle="Pagos recibidos este mes" tono="text-ok" />
          <Cifra titulo="Falta" valor={euros(pendiente)} detalle="Por cobrar de las citas del mes" tono="text-naranja" />
        </div>
        {sinPrecio ? (
          <p className="text-sm text-aviso">
            {sinPrecio} cita{sinPrecio === 1 ? '' : 's'} sin precio: no cuenta{sinPrecio === 1 ? '' : 'n'} en el estimado hasta que le pongas uno.
          </p>
        ) : null}
        <DesgloseFormas pagos={pagosMes} />
      </div>

      <Deudas deudas={deudas} yo={yo} soloLectura={soloLectura} onCambio={() => onCambio()} />

      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Citas del mes</h3>
        {delMes.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {delMes.map((r) => (
              <li key={r.id} className="flex flex-col gap-2.5 rounded-2xl border border-borde bg-superficie p-4 text-sm tabular-nums">
                {editando === r.id ? editar(r, () => setEditando(null)) : (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{diaCorto(r.fecha)} · {r.cliente || 'Sin nombre'}</span>
                      {soloLectura ? null : <button type="button" onClick={() => setEditando(r.id)} className="text-xs font-semibold underline underline-offset-2">Editar</button>}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-tenue">{r.precio_cents === null ? 'Sin precio' : `${euros(r.precio_cents)} − ${euros(r.entregado_cents)}`}</span>
                      <span className="font-semibold">
                        {r.precio_cents === null ? <span className="text-aviso">Ponle precio</span>
                          : (r.falta_cents ?? 0) <= 0 ? <span className="text-ok">Pagado</span>
                          : <span className="text-naranja">Falta {euros(r.falta_cents ?? 0)}</span>}
                      </span>
                    </div>
                    {soloLectura ? null : <AccionesPago r={r} onHecho={() => onCambio()} />}
                    <HistorialPagos key={`${r.id}-${r.entregado_cents}`} r={r} tatuador={yo} soloLectura={soloLectura} onCambio={() => onCambio()} />
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-tenue">No hay citas este mes. Cuando añadas citas con precio, aquí verás lo que vas a facturar.</p>
        )}
      </div>

      <PagosDelMes pagos={pagosMes} yo={yo} anio={anio} mes={mes} />

      <ResumenAnual anio={anio} mes={mes} reservas={reservas} pagos={pagos} onMes={onMes} />

      <p className="text-xs text-tenue">
        «Estimado» y «Falta» cuentan las citas de este mes; «Cobrado», los pagos recibidos este mes (aunque sean de citas de otro).{' '}
        {soloLectura ? 'Son los números de este tatuador.' : 'Sólo ves tus números: los de tu compañero son suyos.'}
      </p>
    </section>
  );
}

function Cifra({ titulo, valor, detalle, tono = '' }: { titulo: string; valor: string; detalle: string; tono?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-2xl border border-borde bg-superficie p-3 sm:p-5">
      <span className="text-[10px] leading-tight font-semibold tracking-wider text-tenue uppercase sm:text-xs">{titulo}</span>
      <span className={`font-display text-lg tabular-nums sm:text-3xl ${tono}`}>{valor}</span>
      <span className="hidden text-xs text-tenue sm:block">{detalle}</span>
    </div>
  );
}

/** Lo cobrado este mes, separado por efectivo, tarjeta, Bizum y transferencia. */
function DesgloseFormas({ pagos }: { pagos: Pago[] }) {
  if (!pagos.length) return null;
  const formas = [...FORMAS.map((f) => f.id), null] as const;
  const filas = formas
    .map((f) => ({ f, total: pagos.filter((p) => p.forma === f).reduce((t, p) => t + p.importe_cents, 0) }))
    .filter((x) => x.total > 0);
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-2xl border border-borde bg-superficie p-4 text-sm tabular-nums sm:grid-cols-4">
      {filas.map(({ f, total }) => (
        <div key={f ?? 'sin'} className="flex flex-col gap-0.5">
          <dt className="text-tenue">{nombreForma(f)}</dt>
          <dd className="font-semibold">{euros(total)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Citas ya pasadas que no están pagadas enteras, de cualquier mes. */
function Deudas({ deudas, yo, soloLectura, onCambio }: { deudas: Reserva[]; yo: Tatuador; soloLectura: boolean; onCambio: () => void }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  if (!deudas.length) return null;
  const total = deudas.reduce((t, r) => t + (r.falta_cents ?? 0), 0);
  return (
    <div className="flex flex-col gap-3">
      <h3 className="flex items-baseline justify-between gap-3 text-xs font-semibold tracking-[0.3em] text-tenue uppercase">
        Te deben
        <span className="font-display text-base tracking-normal text-naranja normal-case tabular-nums">{euros(total)}</span>
      </h3>
      <ul className="flex flex-col divide-y divide-borde rounded-2xl border border-borde bg-superficie text-sm tabular-nums">
        {deudas.map((r) => (
          <li key={r.id} className="flex flex-col gap-2.5 px-4 py-3">
            <button type="button" onClick={() => setAbierta(abierta === r.id ? null : r.id)} aria-expanded={abierta === r.id}
              className="flex items-center justify-between gap-3 text-left">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{r.cliente || 'Sin nombre'}</span>
                <span className="text-xs text-tenue">Cita del {diaYMes(r.fecha)} · ha dado {euros(r.entregado_cents)} de {euros(r.precio_cents ?? 0)}</span>
              </span>
              <span className="shrink-0 font-semibold text-naranja">{euros(r.falta_cents ?? 0)}</span>
            </button>
            {abierta === r.id && !soloLectura ? (
              <>
                <div className="flex gap-2"><RecordarPago r={r} tatuador={yo} /></div>
                <AccionesPago r={r} onHecho={onCambio} />
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lista de cobros del mes y descarga en hoja de cálculo para la gestoría. */
function PagosDelMes({ pagos, yo, anio, mes }: { pagos: Pago[]; yo: Tatuador; anio: number; mes: number }) {
  if (!pagos.length) return null;
  const ordenados = [...pagos].sort((a, b) => a.fecha.localeCompare(b.fecha));

  function descargar() {
    const celda = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const filas = [
      ['Fecha del pago', 'Cliente', 'Fecha de la cita', 'Forma de pago', 'Importe (€)'],
      ...ordenados.map((p) => [
        p.fecha.split('-').reverse().join('/'),
        p.reservas?.cliente || 'Sin nombre',
        p.reservas ? p.reservas.fecha.split('-').reverse().join('/') : '',
        nombreForma(p.forma),
        (p.importe_cents / 100).toFixed(2).replace('.', ','),
      ]),
    ];
    // Punto y coma y coma decimal: es lo que abre bien Excel en español.
    const csv = '﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `pagos-${yo.slug}-${anio}-${String(mes + 1).padStart(2, '0')}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Pagos recibidos</h3>
        <button type="button" onClick={descargar} className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold hover:border-tenue">
          Descargar para la gestoría
        </button>
      </div>
      <ul className="flex flex-col divide-y divide-borde rounded-2xl border border-borde bg-superficie text-sm tabular-nums">
        {ordenados.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="min-w-0">
              <span className="block truncate">{p.reservas?.cliente || 'Sin nombre'}</span>
              <span className="text-xs text-tenue">{diaYMes(p.fecha)} · {nombreForma(p.forma)}</span>
            </span>
            <span className="shrink-0 font-semibold">{euros(p.importe_cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Facturado (precio de las citas) frente a cobrado (pagos) mes a mes, con el resumen del año. */
function ResumenAnual({ anio, mes, reservas, pagos, onMes }: {
  anio: number; mes: number; reservas: Reserva[]; pagos: Pago[]; onMes: (anio: number, mes: number) => void;
}) {
  const meses = MESES.map((_, m) => {
    const p = `${anio}-${String(m + 1).padStart(2, '0')}-`;
    return {
      facturado: reservas.filter((r) => r.fecha.startsWith(p)).reduce((t, r) => t + (r.precio_cents ?? 0), 0),
      cobrado: pagos.filter((x) => x.fecha.startsWith(p)).reduce((t, x) => t + x.importe_cents, 0),
    };
  });
  const facturado = meses.reduce((t, m) => t + m.facturado, 0);
  const cobrado = meses.reduce((t, m) => t + m.cobrado, 0);
  const citasConPrecio = reservas.filter((r) => r.precio_cents !== null).length;
  if (!facturado && !cobrado) return null;
  const mejor = meses.reduce((b, m, i) => (m.cobrado > meses[b].cobrado ? i : b), 0);
  const max = Math.max(...meses.map((m) => Math.max(m.facturado, m.cobrado)), 1);

  // Geometría: 12 grupos de dos barras finas con 2 px de separación.
  const W = 360, H = 150, base = H - 18, alto = base - 8, grupo = W / 12, barra = 10;
  const barraPath = (x: number, v: number) => {
    const h = Math.max((v / max) * alto, v > 0 ? 2 : 0);
    if (!h) return '';
    const r = Math.min(4, h, barra / 2);
    const y = base - h;
    return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + barra - r}Q${x + barra},${y} ${x + barra},${y + r}V${base}Z`;
  };
  const sel = meses[mes];

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Resumen de {anio}</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Cifra titulo="Facturado" valor={euros(facturado)} detalle="Precio de las citas del año" />
        <Cifra titulo="Cobrado" valor={euros(cobrado)} detalle="Pagos recibidos en el año" tono="text-ok" />
        <Cifra titulo="Mejor mes" valor={meses[mejor].cobrado ? nombreMes(anio, mejor).split(' ')[0] : '—'} detalle={meses[mejor].cobrado ? `${euros(meses[mejor].cobrado)} cobrados` : 'Aún sin cobros'} />
        <Cifra titulo="Media por cita" valor={citasConPrecio ? euros(Math.round(facturado / citasConPrecio / 100) * 100) : '—'} detalle={`${citasConPrecio} cita${citasConPrecio === 1 ? '' : 's'} con precio`} />
      </div>

      <figure className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4">
        <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tenue">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: COLOR_FACTURADO }} />Facturado</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: COLOR_COBRADO }} />Cobrado</span>
          <span className="ml-auto">Toca un mes para verlo</span>
        </figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Facturado y cobrado por mes en ${anio}`}>
          <line x1="0" x2={W} y1={base} y2={base} stroke="var(--color-borde)" strokeWidth="1" />
          {meses.map((m, i) => {
            const x = i * grupo + (grupo - (barra * 2 + 2)) / 2;
            const activo = i === mes;
            return (
              <g key={i} onClick={() => onMes(anio, i)} className="cursor-pointer">
                <title>{`${nombreMes(anio, i).split(' ')[0]}: facturado ${euros(m.facturado)}, cobrado ${euros(m.cobrado)}`}</title>
                {activo ? <rect x={i * grupo + 1} y="0" width={grupo - 2} height={base} rx="6" fill="var(--color-elevada)" /> : null}
                <rect x={i * grupo} y="0" width={grupo} height={H} fill="transparent" />
                <path d={barraPath(x, m.facturado)} fill={COLOR_FACTURADO} />
                <path d={barraPath(x + barra + 2, m.cobrado)} fill={COLOR_COBRADO} />
                <text x={i * grupo + grupo / 2} y={H - 4} textAnchor="middle" fontSize="10"
                  fill={activo ? 'var(--color-texto)' : 'var(--color-tenue)'} fontWeight={activo ? 700 : 400}>{MESES[i]}</text>
              </g>
            );
          })}
        </svg>
        <p className="flex flex-wrap justify-between gap-x-4 text-sm tabular-nums" aria-live="polite">
          <b>{nombreMes(anio, mes).split(' ')[0]}</b>
          <span><span className="text-tenue">Facturado</span> {euros(sel.facturado)} · <span className="text-tenue">Cobrado</span> {euros(sel.cobrado)}</span>
        </p>
      </figure>
    </div>
  );
}
