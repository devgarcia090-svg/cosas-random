'use client';

import { useState } from 'react';
import { diaLargo, hoy } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Cierre, Horario, Tatuador } from '@/lib/types';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Pestaña «Horario»: la semana tipo y los días cerrados (vacaciones, convenciones…). */
export function EditorHorario({ yo, horarios, cierres, soloLectura, onCambio }: {
  yo: Tatuador; horarios: Horario[]; cierres: Cierre[]; soloLectura: boolean; onCambio: () => void;
}) {
  const mios = cierres.filter((c) => c.tatuador_id === yo.id);
  return (
    <div className="flex flex-col gap-8">
      <Semana key={horarios.map((h) => `${h.dia}${h.abierto}${h.abre}${h.cierra}`).join()} yo={yo} horarios={horarios.filter((h) => h.tatuador_id === yo.id)} soloLectura={soloLectura} onCambio={onCambio} />
      <Cierres yo={yo} cierres={mios} soloLectura={soloLectura} onCambio={onCambio} />
    </div>
  );
}

function Semana({ yo, horarios, soloLectura, onCambio }: { yo: Tatuador; horarios: Horario[]; soloLectura: boolean; onCambio: () => void }) {
  const inicial = DIAS.map((_, i) => {
    const h = horarios.find((x) => x.dia === i + 1);
    return { dia: i + 1, abierto: h?.abierto ?? true, abre: h?.abre.slice(0, 5) ?? '10:00', cierra: h?.cierra.slice(0, 5) ?? '21:00' };
  });
  const [semana, setSemana] = useState(inicial);
  const [estado, setEstado] = useState<'' | 'guardando' | 'guardado'>('');
  const [error, setError] = useState('');
  const cambiar = (i: number, campo: Partial<(typeof semana)[number]>) => {
    setSemana((s) => s.map((d, j) => (j === i ? { ...d, ...campo } : d)));
    setEstado('');
  };

  async function guardar() {
    const mal = semana.find((d) => d.abierto && d.cierra <= d.abre);
    if (mal) return setError(`El ${DIAS[mal.dia - 1].toLowerCase()} la hora de cierre tiene que ser posterior a la de apertura.`);
    setError('');
    setEstado('guardando');
    const sb = supabase();
    const resultados = await Promise.all(
      semana.map((d) => sb.from('horarios').update({ abierto: d.abierto, abre: d.abre, cierra: d.cierra }).eq('tatuador_id', yo.id).eq('dia', d.dia)),
    );
    if (resultados.some((r) => r.error)) {
      setEstado('');
      return setError('No se pudo guardar el horario. Revisa la conexión y vuelve a intentarlo.');
    }
    setEstado('guardado');
    onCambio();
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="t-semana">
      <div className="flex flex-col gap-1">
        <h2 id="t-semana" className="font-display text-xl">Tu semana</h2>
        <p className="text-sm text-tenue">Los días que no abres salen como cerrados en tu agenda y nadie puede pedir cita en ellos.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {semana.map((d, i) => (
          <li key={d.dia} className={`flex flex-wrap items-center gap-3 rounded-2xl border border-borde p-3 ${d.abierto ? 'bg-superficie' : 'bg-noche'}`}>
            <label className="flex min-w-[8.5rem] items-center gap-3 font-semibold">
              <input
                id={`abierto-${d.dia}`}
                type="checkbox"
                checked={d.abierto}
                disabled={soloLectura}
                onChange={(e) => cambiar(i, { abierto: e.target.checked })}
                className="size-5 accent-[var(--color-rosa)]"
              />
              {DIAS[i]}
            </label>
            {d.abierto ? (
              <span className="flex flex-1 items-center gap-2 text-sm">
                <input id={`abre-${d.dia}`} type="time" step={900} value={d.abre} disabled={soloLectura} onChange={(e) => cambiar(i, { abre: e.target.value })} aria-label={`${DIAS[i]}, abre a las`} className="campo min-w-0 flex-1 !py-2" />
                <span className="text-tenue">a</span>
                <input id={`cierra-${d.dia}`} type="time" step={900} value={d.cierra} disabled={soloLectura} onChange={(e) => cambiar(i, { cierra: e.target.value })} aria-label={`${DIAS[i]}, cierra a las`} className="campo min-w-0 flex-1 !py-2" />
              </span>
            ) : (
              <span className="text-sm text-tenue">Cerrado</span>
            )}
          </li>
        ))}
      </ul>
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      {soloLectura ? null : (
        <button type="button" onClick={guardar} disabled={estado === 'guardando'} className="atardecer self-start rounded-xl px-5 py-3 font-semibold text-noche disabled:opacity-60">
          {estado === 'guardando' ? 'Guardando…' : estado === 'guardado' ? '✓ Horario guardado' : 'Guardar horario'}
        </button>
      )}
    </section>
  );
}

function Cierres({ yo, cierres, soloLectura, onCambio }: { yo: Tatuador; cierres: Cierre[]; soloLectura: boolean; onCambio: () => void }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [borrar, setBorrar] = useState<string | null>(null);

  async function crear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const desde = String(f.get('desde'));
    const hasta = String(f.get('hasta') || desde);
    if (hasta < desde) return setError('El último día no puede ser anterior al primero.');
    setEnviando(true);
    setError('');
    const { error } = await supabase().from('cierres').insert({ tatuador_id: yo.id, desde, hasta, motivo: String(f.get('motivo') ?? '').trim() });
    setEnviando(false);
    if (error) return setError('No se pudo guardar. Revisa las fechas y vuelve a intentarlo.');
    form.reset();
    onCambio();
  }

  async function quitar(id: string) {
    await supabase().from('cierres').delete().eq('id', id);
    setBorrar(null);
    onCambio();
  }

  const rango = (c: Cierre) => (c.desde === c.hasta ? diaLargo(c.desde) : `Del ${diaLargo(c.desde).toLowerCase()} al ${diaLargo(c.hasta).toLowerCase()}`);

  return (
    <section className="flex flex-col gap-4" aria-labelledby="t-cierres">
      <div className="flex flex-col gap-1">
        <h2 id="t-cierres" className="font-display text-xl">Días cerrados</h2>
        <p className="text-sm text-tenue">Vacaciones, convenciones o un día suelto. El motivo solo lo ves tú; el cliente solo ve que ese día no hay citas.</p>
      </div>
      {cierres.length ? (
        <ul className="flex flex-col gap-2">
          {cierres.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-2xl border border-borde bg-superficie p-3 text-sm">
              <span className="flex flex-col">
                <b>{rango(c)}</b>
                {c.motivo ? <span className="text-tenue">{c.motivo}</span> : null}
              </span>
              {soloLectura ? null : borrar === c.id ? (
                <span className="flex shrink-0 gap-3 text-xs">
                  <button type="button" onClick={() => quitar(c.id)} className="font-semibold text-aviso">Sí, quitar</button>
                  <button type="button" onClick={() => setBorrar(null)} className="text-tenue">No</button>
                </span>
              ) : (
                <button type="button" onClick={() => setBorrar(c.id)} className="shrink-0 text-xs text-tenue underline underline-offset-2">Quitar</button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tenue">No tienes días cerrados próximamente.</p>
      )}
      {soloLectura ? null : (
        <form onSubmit={crear} className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4">
          <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Cerrar días</h3>
          <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Desde
              <input id="cierre-desde" name="desde" type="date" required min={hoy()} className="campo" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Hasta (incluido)
              <input id="cierre-hasta" name="hasta" type="date" min={hoy()} className="campo" />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Motivo (solo lo ves tú)
            <input id="cierre-motivo" name="motivo" maxLength={80} placeholder="Ej.: vacaciones, convención de Ibiza" className="campo" />
          </label>
          <p className="text-xs text-tenue">Para un solo día, deja «Hasta» vacío.</p>
          {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
          <button type="submit" disabled={enviando} className="atardecer self-start rounded-xl px-5 py-3 font-semibold text-noche disabled:opacity-60">
            {enviando ? 'Guardando…' : 'Cerrar estos días'}
          </button>
        </form>
      )}
    </section>
  );
}
