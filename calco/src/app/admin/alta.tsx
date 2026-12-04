'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Claves } from '@/components/claves';
import { crearCuenta, type Clave } from '@/lib/cuentas';
import { errorRpc } from './estudios';

type Paso = { que: string; hacer: () => Promise<string | null> }; // null si fue bien; si no, el motivo

/** «Nuevo estudio»: lo crea inactivo, da de alta tatuadores y cuentas y, si todo va bien, lo activa. */
export function Alta({ onCambio, onCerrar }: { onCambio: () => void; onCerrar: () => void }) {
  const [filas, setFilas] = useState([0]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ motivo: string; falta: string[] } | null>(null);
  const [claves, setClaves] = useState<Clave[]>([]);
  const [hecho, setHecho] = useState(false);

  async function crear(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const v = (k: string) => String(f.get(k) ?? '').trim();
    const tatuadores = filas.map((k) => ({ nombre: v(`t${k}-nombre`), slug: v(`t${k}-slug`), email: v(`t${k}-email`), id: '' }));
    const responsable = v('responsable');
    let estudio = '';

    const pasos: Paso[] = [
      { que: 'crear el estudio', hacer: async () => {
        const datos = Object.fromEntries(['subdominio', 'nombre', 'ciudad', 'region', 'telefono'].map((k) => [k, v(k)]));
        const { data, error } = await supabase().rpc('admin_crear_estudio', { p_datos: datos });
        estudio = data as string;
        return error ? errorRpc(error) : null;
      } },
      ...tatuadores.map((t) => ({ que: `dar de alta a ${t.nombre}`, hacer: async () => {
        const { data, error } = await supabase().rpc('admin_tatuador_alta', { p_estudio: estudio, p_nombre: t.nombre, p_slug: t.slug });
        t.id = data as string;
        return error ? errorRpc(error, 'tatuador') : null;
      } })),
      ...[
        ...tatuadores.filter((t) => t.email).map((t) => ({ email: t.email, rol: 'tatuador', t })),
        ...(responsable ? [{ email: responsable, rol: 'responsable', t: null }] : []),
      ].map((c) => ({ que: `crear la cuenta de ${c.email}`, hacer: async () => {
        const r = await crearCuenta({ estudio_id: estudio, email: c.email, rol: c.rol, ...(c.t ? { tatuador_id: c.t.id } : {}) });
        if (typeof r === 'string') return r;
        setClaves((x) => [...x, r]);
        return null;
      } })),
      { que: 'activar el estudio', hacer: async () => {
        const { error } = await supabase().rpc('admin_estudio_guardar', { p_estudio: estudio, p_subdominio: v('subdominio'), p_activo: true, p_notas: null });
        return error ? errorRpc(error) : null;
      } },
    ];

    setEnviando(true);
    setError(null);
    for (const [i, p] of pasos.entries()) {
      const motivo = await p.hacer();
      if (motivo) {
        setError({ motivo: `No se pudo ${p.que}: ${motivo}`, falta: i ? pasos.slice(i).map((x) => x.que) : [] });
        setEnviando(false);
        if (i) onCambio(); // ya existe, inactivo: se completa desde la lista
        return;
      }
    }
    setEnviando(false);
    setHecho(true);
    onCambio();
  }

  const campo = (k: string, nombre: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {nombre}
      <input id={`alta-${k}`} name={k} autoComplete="off" className="campo" {...extra} />
    </label>
  );

  return (
    <section aria-labelledby="t-alta" className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <h3 id="t-alta" className="font-display text-lg">Nuevo estudio</h3>
      {hecho ? (
        <>
          <p role="status" className="text-sm text-ok">Estudio creado y activado. Pasa a cada uno su contraseña: no se vuelve a mostrar.</p>
          <Claves claves={claves} />
          <button type="button" onClick={onCerrar} className="self-start rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue">Cerrar</button>
        </>
      ) : (
        <form onSubmit={crear} className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
            {campo('subdominio', 'Subdominio', { required: true, autoCapitalize: 'none', placeholder: 'estudio' })}
            {campo('nombre', 'Nombre', { required: true, maxLength: 80 })}
            {campo('ciudad', 'Ciudad')}
            {campo('region', 'Comunidad autónoma')}
            {campo('telefono', 'Teléfono', { type: 'tel' })}
          </div>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Tatuadores</legend>
            {filas.map((k) => (
              <div key={k} className="grid gap-2 sm:grid-cols-3 [&>*]:min-w-0">
                {campo(`t${k}-nombre`, 'Nombre', { required: true })}
                {campo(`t${k}-slug`, 'Slug (su web)', { required: true, pattern: '[a-z0-9]+(-[a-z0-9]+)*', autoCapitalize: 'none' })}
                {campo(`t${k}-email`, 'Correo (opcional)', { type: 'email' })}
              </div>
            ))}
            <button type="button" onClick={() => setFilas((x) => [...x, x[x.length - 1] + 1])}
              className="self-start rounded-full border border-borde px-3 py-1.5 text-xs font-semibold hover:border-tenue">
              Otro tatuador
            </button>
          </fieldset>
          {campo('responsable', 'Correo del responsable', { type: 'email', required: true })}
          {error ? (
            <div role="alert" className="flex flex-col gap-1 text-sm text-aviso">
              <p>{error.motivo}</p>
              {error.falta.length ? (
                <p>
                  Falta {error.falta.join(', ')}. El estudio queda inactivo en la lista: complétalo desde «Editar».
                  {claves.length ? ' Copia antes las contraseñas de abajo: al cerrar no se vuelven a ver.' : ''}
                </p>
              ) : null}
            </div>
          ) : null}
          <Claves claves={claves} />
          <div className="flex flex-wrap gap-2">
            {/* Tras un fallo a medias el estudio ya existe: no se vuelve a crear desde aquí. */}
            <button type="submit" disabled={enviando || Boolean(error?.falta.length)} className="atardecer rounded-xl px-5 py-2.5 font-semibold text-noche disabled:opacity-60">
              {enviando ? 'Creando…' : 'Crear estudio'}
            </button>
            <button type="button" onClick={onCerrar} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-tenue hover:text-texto">
              {error?.falta.length ? 'Cerrar' : 'Cancelar'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
