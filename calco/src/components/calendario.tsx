'use client';

import { useEffect, useRef, useState } from 'react';
import { colorDe, JORNADA } from '@/lib/estudio';
import { diasDelMes, esTodoElDia, hoy, minutos, nombreMes, rango, diaLargo } from '@/lib/fechas';
import type { Ocupacion, Tatuador } from '@/lib/types';

const SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

type Marca = Ocupacion & { id?: string; cliente?: string };

type Props = {
  anio: number;
  mes: number;
  onMes: (anio: number, mes: number) => void;
  tatuadores: Tatuador[];
  ocupado: Marca[];
  dia: string;
  onDia: (fecha: string) => void;
  /** Panel: qué citas se pueden arrastrar a otro día y qué hacer al soltarlas. */
  puedeMover?: (o: Marca) => boolean;
  onSoltar?: (id: string, fecha: string) => void;
  /** Días que el tatuador no abre (horario o cierre): se pintan rayados. */
  cerrado?: (tatuadorId: string, fecha: string) => boolean;
};

type Arrastre = { id: string; etiqueta: string; desde: string; x: number; y: number; sobre: string | null };

/** Mes con una franja vertical por tatuador en cada día (de 10:00 a 21:00). */
export function Calendario({ anio, mes, onMes, tatuadores, ocupado, dia, onDia, puedeMover, onSoltar, cerrado }: Props) {
  const hoyStr = hoy();
  const arrastre = useArrastre(ocupado, puedeMover, onSoltar);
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
          const cerradoT = (t: Tatuador) => Boolean(cerrado?.(t.id, c.fecha));
          const todoCerrado = tatuadores.length > 0 && tatuadores.every(cerradoT);
          const lleno = !todoCerrado && tatuadores.length > 0 && tatuadores.every((t) => cerradoT(t) || delDia(t).some(esTodoElDia));
          const etiqueta = [diaLargo(c.fecha)]
            .concat(tatuadores.map((t) => {
              const os = delDia(t);
              if (cerradoT(t) && !os.length) return `${t.nombre}: cerrado`;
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
              data-fecha={c.fecha}
              onPointerDown={(e) => arrastre.pulsar(e, c.fecha)}
              onClick={() => {
                if (arrastre.acabaDeSoltar()) return;
                onDia(c.fecha);
              }}
              className={[
                'flex min-h-[4.5rem] flex-col gap-1 rounded-lg border p-1 text-left transition-colors sm:min-h-24 sm:p-1.5',
                arrastre.estado?.sobre === c.fecha ? 'border-texto bg-elevada ring-2 ring-rosa' : sel ? 'border-rosa bg-elevada' : 'border-borde bg-superficie hover:border-tenue',
                puedeMover ? 'select-none [-webkit-touch-callout:none]' : '',
              ].join(' ')}
            >
              <span className="flex items-center justify-between text-xs font-semibold tabular-nums sm:text-sm">
                {/* Días pasados o de otro mes: el número en gris (se sigue leyendo) y las franjas atenuadas. */}
                <span className={c.fecha === hoyStr ? 'atardecer rounded px-1 text-noche' : !c.delMes || c.fecha < hoyStr ? 'text-tenue' : ''}>{c.dia}</span>
                {!c.delMes ? null : todoCerrado ? <span className="hidden text-[0.6rem] tracking-wider text-tenue uppercase sm:inline">Cerrado</span>
                  : lleno ? <span className="hidden text-[0.6rem] tracking-wider text-tenue uppercase sm:inline">Completo</span> : null}
              </span>
              <span className={'flex flex-1 gap-0.5 sm:gap-1' + (!c.delMes ? ' opacity-35' : c.fecha < hoyStr ? ' opacity-55' : '')} aria-hidden>
                {tatuadores.map((t) => (
                  <span key={t.id} className={'relative flex-1 overflow-hidden rounded-sm ' + (cerradoT(t) ? 'carril-cerrado' : 'bg-libre')}>
                    {delDia(t).map((o, i) => {
                      const ini = Math.max(minutos(o.inicio), JORNADA.desde * 60);
                      const fin = Math.min(minutos(o.fin), JORNADA.hasta * 60);
                      if (fin <= ini) return null;
                      const movible = Boolean(o.id && puedeMover?.(o));
                      return (
                        <span
                          key={i}
                          data-id={movible ? o.id : undefined}
                          className={'absolute inset-x-0 rounded-[2px]' + (movible ? ' cursor-grab' : '') + (arrastre.estado?.id === o.id ? ' opacity-40' : '')}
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
        Cada franja es la jornada de {JORNADA.desde}:00 a {JORNADA.hasta}:00. Lo pintado está ocupado; lo oscuro, libre{cerrado ? '; lo rayado, cerrado' : ''}.
        {puedeMover ? ' Mantén pulsada una cita tuya y arrástrala a otro día para moverla.' : ''}
      </p>
      {arrastre.estado ? (
        <div
          className="pointer-events-none fixed z-50 truncate rounded-xl bg-texto px-3 py-2 text-sm font-semibold whitespace-nowrap text-noche shadow-2xl"
          style={{ left: Math.min(Math.max(arrastre.estado.x, 150), window.innerWidth - 150), top: arrastre.estado.y, transform: 'translate(-50%, -140%)', maxWidth: 'calc(100vw - 24px)' }}
        >
          {arrastre.estado.etiqueta}
          {arrastre.estado.sobre && arrastre.estado.sobre !== arrastre.estado.desde ? ` → ${diaLargo(arrastre.estado.sobre).replace(/ de [a-z]+$/, '')}` : ''}
        </div>
      ) : null}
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

/**
 * Arrastrar una cita a otro día: con el ratón, al moverlo; en el móvil, tras mantener
 * pulsado un momento (así deslizar el dedo sigue sirviendo para hacer scroll).
 */
function useArrastre(ocupado: Marca[], puedeMover?: (o: Marca) => boolean, onSoltar?: (id: string, fecha: string) => void) {
  const [estado, setEstado] = useState<Arrastre | null>(null);
  const pendiente = useRef<{ o: Marca; x0: number; y0: number; raton: boolean; timer: number } | null>(null);
  const actual = useRef<Arrastre | null>(null);
  const soltado = useRef(false);
  const tactil = useRef(false);

  useEffect(() => {
    const diaEn = (x: number, y: number) =>
      (document.elementFromPoint(x, y)?.closest('[data-fecha]') as HTMLElement | null)?.dataset.fecha ?? null;
    const iniciar = (x: number, y: number) => {
      const p = pendiente.current;
      if (!p) return;
      pendiente.current = null;
      actual.current = { id: p.o.id!, etiqueta: `${p.o.cliente || 'Cita'} · ${rango(p.o)}`, desde: p.o.fecha, x, y, sobre: diaEn(x, y) };
      setEstado(actual.current);
      navigator.vibrate?.(15);
    };
    const mover = (x: number, y: number) => {
      const p = pendiente.current;
      if (p) {
        const lejos = Math.hypot(x - p.x0, y - p.y0);
        if (p.raton && lejos > 5) { window.clearTimeout(p.timer); iniciar(x, y); }
        else if (!p.raton && lejos > 10) { window.clearTimeout(p.timer); pendiente.current = null; } // era un scroll
        return;
      }
      if (!actual.current) return;
      actual.current = { ...actual.current, x, y, sobre: diaEn(x, y) };
      setEstado(actual.current);
    };
    const terminar = () => {
      if (pendiente.current) { window.clearTimeout(pendiente.current.timer); pendiente.current = null; }
      const a = actual.current;
      if (!a) return;
      actual.current = null;
      setEstado(null);
      soltado.current = true;
      window.setTimeout(() => { soltado.current = false; }, 50);
      if (a.sobre && a.sobre !== a.desde) onSoltar?.(a.id, a.sobre);
    };
    const pm = (e: PointerEvent) => mover(e.clientX, e.clientY);
    // En el móvil el navegador cancela el puntero al deslizar el dedo: si ya estamos
    // arrastrando, seguimos con los eventos táctiles hasta que se levante el dedo.
    const cancelar = () => { if (actual.current && tactil.current) return; terminar(); };
    const tm = (e: TouchEvent) => { if (actual.current) { e.preventDefault(); const t = e.touches[0]; if (t) mover(t.clientX, t.clientY); } };
    window.addEventListener('pointermove', pm);
    window.addEventListener('touchmove', tm, { passive: false });
    window.addEventListener('pointerup', terminar);
    window.addEventListener('pointercancel', cancelar);
    window.addEventListener('touchend', terminar);
    return () => {
      window.removeEventListener('pointermove', pm);
      window.removeEventListener('touchmove', tm);
      window.removeEventListener('pointerup', terminar);
      window.removeEventListener('pointercancel', cancelar);
      window.removeEventListener('touchend', terminar);
    };
  }, [onSoltar]);

  function pulsar(e: React.PointerEvent, fecha: string) {
    if (!puedeMover || !onSoltar) return;
    const mias = ocupado.filter((o) => o.fecha === fecha && o.id && puedeMover(o));
    const bloque = (e.target as HTMLElement).closest('[data-id]') as HTMLElement | null;
    const o = bloque ? mias.find((x) => x.id === bloque.dataset.id) : mias.length === 1 ? mias[0] : undefined;
    if (!o) return;
    const raton = e.pointerType === 'mouse';
    tactil.current = !raton;
    const x = e.clientX, y = e.clientY;
    const timer = window.setTimeout(() => {
      if (pendiente.current) {
        const p = pendiente.current;
        pendiente.current = null;
        actual.current = { id: p.o.id!, etiqueta: `${p.o.cliente || 'Cita'} · ${rango(p.o)}`, desde: p.o.fecha, x, y, sobre: fecha };
        setEstado(actual.current);
        navigator.vibrate?.(15);
      }
    }, raton ? 10000 : 380);
    pendiente.current = { o, x0: x, y0: y, raton, timer };
  }

  return { estado, pulsar, acabaDeSoltar: () => soltado.current };
}
