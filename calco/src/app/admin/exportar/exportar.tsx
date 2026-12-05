'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { HojaConsentimiento, type Firmado } from '@/app/panel/consentimiento/documento';
import { aCsv } from '@/lib/csv';
import { borrarEstudio } from '@/lib/cuentas';
import type { Estudio } from '@/lib/estudio';
import { supabase } from '@/lib/supabase';
import { errorRpc } from '../estudios';

type Fila = Record<string, unknown>;
type Exportacion = {
  estudio: Estudio;
  reservas: Fila[];
  clientes: Fila[];
  pagos: Fila[];
  consentimientos: (Omit<Firmado, 'tatuadores' | 'reservas'> & { tatuador: string; fecha: string | null })[];
};
type Borrado = { fotos: number; cuentas: number; pendiente: string[] };

/** Céntimos → «12,50» (sin «€», para que Excel lo lea como número). */
const eur = (c: unknown) => (typeof c === 'number' ? (c / 100).toFixed(2).replace('.', ',') : null);
const enEuros = (filas: Fila[], claves: string[]) => filas.map((f) => ({ ...f, ...Object.fromEntries(claves.map((k) => [k, eur(f[k])])) }));
const plural = (n: number, una: string) => `${n} ${una}${n === 1 ? '' : 's'}`;

function descargar(nombre: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const tarjeta = 'flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5';
const boton = 'rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue';
const volver = <a href="/admin/" className="self-start text-sm text-tenue hover:text-texto">← Estudios</a>;

/** Baja de un estudio desactivado: sus datos en CSV, los consentimientos para imprimir y el borrado. */
export function Exportar() {
  const id = useSearchParams().get('e') ?? '';
  const [datos, setDatos] = useState<Exportacion | { error: string; inactivo?: boolean } | null>(null);
  const [borrado, setBorrado] = useState<Borrado | null>(null);

  useEffect(() => {
    if (!id) return;
    supabase().rpc('exportar_estudio', { p_estudio: id }).then(({ data, error }) => {
      if (!error) return setDatos(data as Exportacion);
      const inactivo = error.code === '55000';
      setDatos({ error: inactivo ? 'Desactiva el estudio antes de exportarlo' : errorRpc(error), inactivo });
    });
  }, [id]);

  const vista = id ? datos : { error: 'Falta el estudio: entra desde la lista.' };
  if (vista === null) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if ('error' in vista) {
    return (
      <main className="gutter mx-auto flex w-full max-w-3xl flex-col gap-3 py-6">
        {volver}
        <h1 className="font-display text-2xl">Exportar y borrar</h1>
        <p role="alert" className="text-aviso">{vista.error}</p>
        {vista.inactivo ? <p className="text-sm text-tenue">Se exporta y se borra con el estudio desactivado: desactívalo en «Editar» de la lista.</p> : null}
      </main>
    );
  }
  const e = vista.estudio;
  if (borrado) {
    return (
      <main className="gutter mx-auto flex w-full max-w-3xl flex-col gap-3 py-6">
        <h1 className="font-display text-2xl">{e.nombre}</h1>
        <p role="status" className="text-ok">Estudio borrado: {plural(borrado.fotos, 'foto')} y {plural(borrado.cuentas, 'cuenta')}</p>
        {borrado.pendiente.length ? (
          <div role="alert" className="flex flex-col gap-1 text-sm text-aviso">
            <p>El estudio ya está borrado; queda limpieza manual:</p>
            <ul className="list-disc pl-5">{borrado.pendiente.map((x) => <li key={x} className="break-all">{x}</li>)}</ul>
          </div>
        ) : null}
        <a href="/admin/" className={`${boton} self-start`}>Volver a la lista</a>
      </main>
    );
  }

  const clientes = vista.clientes.map((c) => ({ ...c, created_at: typeof c.created_at === 'string' ? c.created_at.slice(0, 10) : c.created_at }));
  const csv: [string, Fila[], [string, string][]][] = [
    ['citas', enEuros(vista.reservas, ['precio_cents', 'entregado_cents']), [
      ['fecha', 'Fecha'], ['inicio', 'Inicio'], ['fin', 'Fin'], ['tatuador', 'Tatuador'], ['cliente', 'Cliente'],
      ['contacto', 'Contacto'], ['nota', 'Nota'], ['precio_cents', 'Precio (€)'], ['entregado_cents', 'Entregado (€)'],
    ]],
    ['clientes', clientes, [['nombre', 'Nombre'], ['contacto', 'Contacto'], ['notas', 'Notas'], ['tatuador', 'Tatuador'], ['created_at', 'Alta']]],
    ['pagos', enEuros(vista.pagos, ['importe_cents']), [['fecha', 'Fecha'], ['tatuador', 'Tatuador'], ['cliente', 'Cliente'], ['importe_cents', 'Importe (€)'], ['forma', 'Forma de pago']]],
  ];
  const hojas: Firmado[] = vista.consentimientos.map(({ tatuador, fecha, ...c }) => ({ ...c, tatuadores: { nombre: tatuador }, reservas: fecha ? { fecha } : null }));

  return (
    <main className="flex flex-col items-center gap-6 py-6 print:py-0">
      <div className="no-imprimir gutter flex w-full max-w-3xl flex-col gap-6">
        {volver}
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl">{e.nombre}</h1>
          <span className="text-sm break-all text-tenue">{e.subdominio}.calco.app · desactivado</span>
        </div>

        <section aria-labelledby="t-exportar" className={tarjeta}>
          <h2 id="t-exportar" className="font-display text-lg">Exportación</h2>
          <div className="flex flex-wrap gap-2">
            {csv.map(([n, filas, columnas]) => (
              <button key={n} type="button" onClick={() => descargar(`${n}-${e.subdominio}.csv`, aCsv(filas, columnas))} className={boton}>
                {n}-{e.subdominio}.csv
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde pt-3">
            <span className="text-sm font-semibold">Consentimientos firmados ({hojas.length})</span>
            {hojas.length ? (
              <button type="button" onClick={() => window.print()} className="atardecer rounded-xl px-4 py-2.5 text-sm font-semibold text-noche">
                Imprimir / Guardar PDF
              </button>
            ) : null}
          </div>
          <p className="text-xs text-tenue">Cada exportación queda apuntada en el registro de soporte del estudio. No incluye las fotos ni las tarjetas regalo.</p>
          {hojas.length ? <p className="text-xs text-tenue">Salen debajo, una por página. En la ventana de impresión, elige «Guardar como PDF».</p> : null}
        </section>

        <Borrar estudio={e} onBorrado={setBorrado} />
      </div>

      {hojas.map((h) => (
        <div key={h.id} className="flex w-full justify-center break-after-page last:break-after-auto">
          <HojaConsentimiento doc={h} estudio={e} />
        </div>
      ))}
    </main>
  );
}

function Borrar({ estudio, onBorrado }: { estudio: Estudio; onBorrado: (b: Borrado) => void }) {
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState('');
  const [borrando, setBorrando] = useState(false);

  async function borrar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setBorrando(true);
    setError('');
    const r = await borrarEstudio(estudio.id, confirmacion);
    setBorrando(false);
    if (typeof r === 'string') return setError(r);
    onBorrado(r);
  }

  return (
    <form onSubmit={borrar} aria-labelledby="t-borrar" className={`${tarjeta} border-aviso/40`}>
      <h2 id="t-borrar" className="font-display text-lg">Borrar estudio</h2>
      <p className="text-sm text-tenue">
        Se borran todos los datos, fotos y cuentas de {estudio.nombre}. No se puede deshacer. Calco guarda los datos 90 días tras la baja: borra después de entregar la exportación.
      </p>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Escribe {estudio.subdominio} para confirmar
        <input value={confirmacion} onChange={(ev) => setConfirmacion(ev.target.value)} autoCapitalize="none" autoComplete="off" spellCheck={false} className="campo" />
      </label>
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <button type="submit" disabled={borrando || confirmacion !== estudio.subdominio}
        className="self-start rounded-xl border border-aviso/60 px-4 py-2.5 text-sm font-semibold text-aviso disabled:opacity-60">
        {borrando ? 'Borrando…' : 'Borrar estudio'}
      </button>
    </form>
  );
}
