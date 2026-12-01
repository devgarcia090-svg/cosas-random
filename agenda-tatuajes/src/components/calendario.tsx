'use client';

import { colorDe, JORNADA } from '@/lib/estudio';
import { diasDelMes, esTodoElDia, hoy, minutos, nombreMes, rango, diaLargo } from '@/lib/fechas';
import type { Ocupacion, Tatuador } from '@/lib/types';

const SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

type Props = {
  anio: number;
  mes: number;
  onMes: (anio: number, mes: number) => void;
  tatuadores: Tatuador[];
  ocupado: Ocupacion[];
  dia: string;
  onDia: (fecha: string) => void;
};

/** Mes con una franja vertical por tatuador en cada día (de 10:00 a 21:00). */
export function Calendario({ anio, mes, onMes, tatuadores, ocupado, dia, onDia }: Props) {
  const hoyStr = hoy();
  const span = (JORNADA.hasta - JORNADA.desde) * 60;
  const mover = (n: number) => {
    const d = new Date(anio, mes + n, 1);
    onMes(d.getFullYear(), d.getMonth());
  };

  return (
    <section aria-label="Calendario" className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg sm:text-xl" aria-live="polite">
          {nombreMes(anio, mes)}
        </h2>
        <div className="flex gap-1.5">
          <BotonMes onClick={() => mover(-1)} etiqueta="Mes anterior">‹</BotonMes>
          <button
            type="button"
            onClick={() => {
              const d = new Date();
              onMes(d.getFullYear(), d.getMonth());
              onDia(hoyStr);
            }}
            className="rounded-full border border-borde px-3 text-sm hover:border-tenue"
          >
            Hoy
          </button>
          <BotonMes onClick={() => mover(1)} etiqueta="Mes siguiente">›</BotonMes>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[0.7rem] font-semibold tracking-widest text-tenue" aria-hidden>
        {SEMANA.map((d) => <span key={d}>{d}</span>)}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {diasDelMes(anio, mes).map((c) => {
          const delDia = (t: Tatuador) => ocupado.filter((o) => o.fecha === c.fecha && o.tatuador_id === t.id);
          const lleno = tatuadores.length > 0 && tatuadores.every((t) => delDia(t).some(esTodoElDia));
          const etiqueta = [diaLargo(c.fecha)]
            .concat(tatuadores.map((t) => {
              const os = delDia(t);
              return `${t.nombre}: ${os.length ? 'ocupado ' + os.map(rango).join(', ') : 'libre'}`;
            }))
            .join('. ');
          const sel = c.fecha === dia;
          return (
            <button
              key={c.fecha}
              type="button"
              aria-label={etiqueta}
              aria-pressed={sel}
              onClick={() => onDia(c.fecha)}
              className={[
                'flex min-h-[4.5rem] flex-col gap-1 rounded-lg border p-1 text-left transition-colors sm:min-h-24 sm:p-1.5',
                sel ? 'border-rosa bg-elevada' : 'border-borde bg-superficie hover:border-tenue',
                !c.delMes ? 'opacity-35' : c.fecha < hoyStr ? 'opacity-55' : '',
              ].join(' ')}
            >
              <span className="flex items-center justify-between text-xs font-semibold tabular-nums sm:text-sm">
                <span className={c.fecha === hoyStr ? 'atardecer rounded px-1 text-noche' : ''}>{c.dia}</span>
                {lleno ? <span className="hidden text-[0.6rem] tracking-wider text-tenue uppercase sm:inline">Completo</span> : null}
              </span>
              <span className="flex flex-1 gap-0.5 sm:gap-1" aria-hidden>
                {tatuadores.map((t) => (
                  <span key={t.id} className="relative flex-1 overflow-hidden rounded-sm bg-libre">
                    {delDia(t).map((o, i) => {
                      const ini = Math.max(minutos(o.inicio), JORNADA.desde * 60);
                      const fin = Math.min(minutos(o.fin), JORNADA.hasta * 60);
                      if (fin <= ini) return null;
                      return (
                        <span
                          key={i}
                          className="absolute inset-x-0 rounded-[2px]"
                          style={{
                            top: `${((ini - JORNADA.desde * 60) / span) * 100}%`,
                            height: `${((fin - ini) / span) * 100}%`,
                            background: colorDe(t.slug),
                          }}
                        />
                      );
                    })}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-tenue">
        Cada franja es la jornada de {JORNADA.desde}:00 a {JORNADA.hasta}:00. Lo pintado está ocupado; lo oscuro, libre.
      </p>
    </section>
  );
}

function BotonMes({ onClick, etiqueta, children }: { onClick: () => void; etiqueta: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      className="grid size-9 place-items-center rounded-full border border-borde text-lg hover:border-tenue"
    >
      {children}
    </button>
  );
}

export function Leyenda({ tatuadores }: { tatuadores: Tatuador[] }) {
  return (
    <span className="flex flex-wrap gap-3 text-sm">
      {tatuadores.map((t) => (
        <span key={t.id} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: colorDe(t.slug) }} />
          {t.nombre}
        </span>
      ))}
    </span>
  );
}
