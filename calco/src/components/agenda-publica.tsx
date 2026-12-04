'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { verEnMovil } from '@/lib/movil';
import { Calendario, Leyenda } from '@/components/calendario';
import { useEstudio } from '@/components/estudio-contexto';
import { estadoDia, useHorarios, useOcupacion } from '@/lib/datos';
import { colorDe } from '@/lib/estudio';
import { diaLargo, hoy, rango } from '@/lib/fechas';

/** Calendario público: sólo horas ocupadas. Con `slug`, el de un tatuador. */
export function AgendaPublica({ slug }: { slug?: string }) {
  const ahora = new Date();
  const [anio, setAnio] = useState(ahora.getFullYear());
  const [mes, setMes] = useState(ahora.getMonth());
  const [dia, setDia] = useState(hoy());
  const [filtro, setFiltro] = useState(slug ?? 'todos');
  const detalle = useRef<HTMLElement>(null);
  const { id: estudioId, tatuadores } = useEstudio();
  const { ocupado, cargando, error } = useOcupacion(estudioId, anio, mes);
  const { horarios, cierres } = useHorarios(estudioId);

  const visibles = tatuadores.filter((t) => filtro === 'todos' || t.slug === filtro);
  const pasado = dia < hoy();

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {!slug ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Ver agenda de">
            {[{ slug: 'todos', nombre: tatuadores.length === 2 ? 'Los dos' : 'Todos', color: '' }, ...tatuadores].map((t) => (
              <button
                key={t.slug}
                type="button"
                aria-pressed={filtro === t.slug}
                onClick={() => setFiltro(t.slug)}
                className="flex items-center gap-2 rounded-full border border-borde px-4 py-1.5 text-sm font-medium aria-pressed:border-texto aria-pressed:bg-elevada"
              >
                {t.slug === 'todos' ? (
                  <span className="atardecer size-2.5 rounded-sm" />
                ) : (
                  <span className="size-2.5 rounded-sm" style={{ background: colorDe(t) }} />
                )}
                {t.nombre}
              </button>
            ))}
          </div>
        ) : null}
        <Calendario
          anio={anio}
          mes={mes}
          onMes={(a, m) => {
            setAnio(a);
            setMes(m);
          }}
          tatuadores={visibles}
          ocupado={ocupado}
          dia={dia}
          onDia={(f) => {
            setDia(f);
            verEnMovil(detalle.current);
          }}
          cerrado={(id, f) => estadoDia(horarios, cierres, id, f).cerrado}
        />
        {error ? (
          <p role="alert" className="text-sm text-aviso">No se pudo cargar la agenda. Revisa la conexión y recarga la página.</p>
        ) : cargando ? (
          <p className="text-sm text-tenue">Cargando huecos…</p>
        ) : null}
      </div>

      <aside ref={detalle} className="flex scroll-mt-4 flex-col gap-5 rounded-2xl border border-borde bg-superficie p-5" aria-label="Día seleccionado">
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-lg">{diaLargo(dia)}</h2>
          {visibles.length > 1 ? <Leyenda tatuadores={visibles} /> : null}
        </div>
        {visibles.map((t) => {
          const os = ocupado.filter((o) => o.fecha === dia && o.tatuador_id === t.id);
          const est = estadoDia(horarios, cierres, t.id, dia);
          if (est.cerrado) {
            return (
              <div key={t.id} className="flex flex-col gap-2">
                <h3 className="flex items-center gap-2 font-semibold">
                  <span className="size-2.5 rounded-sm" style={{ background: colorDe(t) }} />
                  {t.nombre}
                </h3>
                <p className="text-sm text-tenue">{est.cierre ? 'No está en el estudio estos días.' : 'Este día no abre.'} Elige otro día.</p>
              </div>
            );
          }
          return (
            <div key={t.id} className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2 font-semibold">
                <span className="size-2.5 rounded-sm" style={{ background: colorDe(t) }} />
                {t.nombre}
                <span className="ml-auto text-xs font-normal text-tenue tabular-nums">{est.abre} – {est.cierra}</span>
              </h3>
              {os.length ? (
                <ul className="flex flex-col gap-1.5">
                  {os.map((o, i) => (
                    <li key={i} className="flex justify-between rounded-lg bg-noche px-3 py-2 text-sm tabular-nums">
                      <span className="font-semibold">{rango(o)}</span>
                      <span className="text-tenue">Ocupado</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ok">Libre todo el día</p>
              )}
              {!pasado ? (
                <Link
                  href={`/cita/?t=${t.slug}&f=${dia}`}
                  className="rounded-xl border border-borde px-4 py-2.5 text-center text-sm font-semibold hover:border-tenue"
                >
                  Pedir cita con {t.nombre}
                </Link>
              ) : null}
            </div>
          );
        })}
        {pasado ? <p className="text-sm text-tenue">Elige un día a partir de hoy para pedir cita.</p> : null}
      </aside>
    </div>
  );
}
