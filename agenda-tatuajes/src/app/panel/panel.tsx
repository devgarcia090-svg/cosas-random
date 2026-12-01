'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Calendario } from '@/components/calendario';
import { Cabecera } from '@/components/cabecera';
import { estadoDia, rangoVisible, useHorarios, useTatuadores } from '@/lib/datos';
import { colorDe } from '@/lib/estudio';
import { aCents, euros, estadoPago } from '@/lib/dinero';
import { deIso, diaLargo, esTodoElDia, hoy, nombreMes, rango } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Reserva, Solicitud, Tatuador } from '@/lib/types';
import { EnlacesContacto, numeroWhatsapp } from './contacto';
import { FotosReferencia } from './fotos';
import { ESTUDIO } from '@/lib/estudio';
import { AvisosTelegram, ConfigurarTelegram } from './avisos';
import { EditorHorario } from './horario';
import { CambiarClave } from './cambiar-clave';
import { Login } from './login';
import { useSesion } from './sesion';

export function Panel() {
  const sesion = useSesion();
  const { tatuadores } = useTatuadores();

  if (sesion.cargando) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (!sesion.sesion) return <Login />;

  if (sesion.debeCambiarClave) return <CambiarClave email={sesion.sesion.user.email ?? ''} />;
  if (sesion.admin && !sesion.tatuadorId) return <Administracion tatuadores={tatuadores} />;

  const yo = tatuadores.find((t) => t.id === sesion.tatuadorId);
  if (!sesion.tatuadorId) {
    return (
      <>
        <Cabecera derecha={<Salir />} />
        <main className="gutter mx-auto flex max-w-lg flex-col gap-3 py-10">
          <h1 className="font-display text-2xl">Tu cuenta no tiene agenda</h1>
          <p className="text-tenue">
            Has entrado como {sesion.sesion.user.email}, pero esta cuenta no está vinculada a ningún tatuador.
            Vincúlala con <code>supabase/vincular_tatuador.sql</code> (lo explica el README).
          </p>
        </main>
      </>
    );
  }
  if (!yo) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  return <Escritorio yo={yo} />;
}

/** Cuenta de administración: ve la agenda, solicitudes y facturación de cada tatuador, sin poder cambiar nada. */
function Administracion({ tatuadores }: { tatuadores: Tatuador[] }) {
  const [slug, setSlug] = useState<string | null>(null);
  const actual = tatuadores.find((t) => t.slug === slug) ?? tatuadores[0];
  if (!actual) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  const selector = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ver el panel de">
      <span className="text-sm text-tenue">Ver el panel de</span>
      {tatuadores.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={t.id === actual.id}
          onClick={() => setSlug(t.slug)}
          className="flex items-center gap-2 rounded-full border border-borde px-4 py-1.5 text-sm font-semibold aria-pressed:border-texto aria-pressed:bg-elevada"
        >
          <span className="size-2.5 rounded-sm" style={{ background: colorDe(t.slug) }} />
          {t.nombre}
        </button>
      ))}
    </div>
  );
  return <Escritorio key={actual.id} yo={actual} lectura={selector} />;
}

function Salir() {
  return (
    <button type="button" onClick={() => supabase().auth.signOut()} className="text-sm text-tenue hover:text-texto">
      Cerrar sesión
    </button>
  );
}

function Escritorio({ yo, lectura }: { yo: Tatuador; lectura?: React.ReactNode }) {
  const soloLectura = Boolean(lectura);
  const ahora = new Date();
  const [vista, setVista] = useState<'agenda' | 'facturacion' | 'horario'>('agenda');
  const { horarios, cierres, recargar: recargarHorario } = useHorarios(true);
  const [anio, setAnio] = useState(ahora.getFullYear());
  const [mes, setMes] = useState(ahora.getMonth());
  const [dia, setDia] = useState(hoy());
  const [mias, setMias] = useState<Reserva[]>([]);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [version, setVersion] = useState(0);
  const recargar = () => setVersion((v) => v + 1);
  /** Tras guardar, muestra el día de la reserva (aunque se haya movido de mes). */
  const irA = (fecha?: string) => {
    if (fecha) {
      const d = deIso(fecha);
      setAnio(d.getFullYear());
      setMes(d.getMonth());
      setDia(fecha);
    }
    recargar();
  };

  useEffect(() => {
    const { desde, hasta } = rangoVisible(anio, mes);
    const sb = supabase();
    // Cada tatuador ve solo su agenda.
    sb.from('reservas').select('*').eq('tatuador_id', yo.id).gte('fecha', desde).lte('fecha', hasta).order('inicio')
      .then(({ data }) => setMias((data as Reserva[]) ?? []));
    sb.from('solicitudes').select('*').eq('tatuador_id', yo.id).eq('estado', 'pendiente').order('created_at')
      .then(({ data }) => setSolicitudes((data as Solicitud[]) ?? []));
  }, [anio, mes, version, yo.id]);

  const todas = mias;
  const [hoja, setHoja] = useState(false);
  const [anadir, setAnadir] = useState(false);
  const [mover, setMover] = useState<Reserva | null>(null);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(''), 3500);
    return () => window.clearTimeout(t);
  }, [aviso]);

  /** Mueve una cita a otro día con la misma hora; la base de datos impide que se pise con otra. */
  async function moverA(r: Reserva, fecha: string) {
    if (fecha === r.fecha) return;
    const { error } = await supabase().from('reservas').update({ fecha }).eq('id', r.id);
    if (error) {
      setAviso(error.code === '23P01'
        ? `El ${diaLargo(fecha).toLowerCase()} ya tienes otra cita a esa hora. No se ha movido.`
        : 'No se pudo mover la cita. Revisa la conexión e inténtalo de nuevo.');
      return;
    }
    setAviso(`${r.cliente || 'La cita'} pasa al ${diaLargo(fecha).toLowerCase()}, ${rango(r)}.`);
    irA(fecha);
  }
  const cambiarMes = (a: number, m: number) => {
    setAnio(a);
    setMes(m);
  };

  return (
    <>
      <Cabecera
        derecha={
          <span className="flex items-center gap-4 whitespace-nowrap">
            <Link href="/panel/qr/" className="text-sm text-tenue hover:text-texto">Cartel QR</Link>
            <Salir />
          </span>
        }
      />
      <main className="gutter mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-8 pt-2 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="flex items-center gap-3 font-display text-3xl">
            <span className="size-3.5 rounded" style={{ background: colorDe(yo.slug) }} />
            {soloLectura ? `Panel de ${yo.nombre}` : `Hola, ${yo.nombre}`}
          </h1>
          <Link href={`/${yo.slug}/`} className="text-sm text-tenue hover:text-texto">
            {soloLectura ? 'Ver su agenda pública →' : 'Ver mi agenda pública →'}
          </Link>
        </div>
        {soloLectura ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4">
            <p className="text-sm"><b>Administración · solo lectura.</b> <span className="text-tenue">Ves todo lo de cada tatuador, pero solo él puede cambiarlo.</span></p>
            {lectura}
            <ConfigurarTelegram />
          </div>
        ) : null}

        <div className="flex gap-1 self-start rounded-full border border-borde p-1" role="tablist" aria-label="Secciones del panel">
          {([['agenda', 'Agenda'], ['facturacion', 'Facturación'], ['horario', 'Ajustes']] as const).map(([id, nombre]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={vista === id}
              onClick={() => setVista(id)}
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-tenue aria-selected:bg-elevada aria-selected:text-texto sm:px-4"
            >
              {nombre}
              {id === 'agenda' && solicitudes.length ? (
                <span className="atardecer ml-2 rounded-full px-1.5 text-xs text-noche">{solicitudes.length}</span>
              ) : null}
            </button>
          ))}
        </div>

        {vista === 'horario' ? (
          <div className="flex flex-col gap-8">
            {soloLectura ? null : <AvisosTelegram />}
            <EditorHorario yo={yo} horarios={horarios} cierres={cierres} soloLectura={soloLectura} onCambio={recargarHorario} />
          </div>
        ) : vista === 'facturacion' ? (
          <Facturacion anio={anio} mes={mes} onMes={cambiarMes} reservas={mias} onCambio={irA} soloLectura={soloLectura} />
        ) : (
          <>
            {soloLectura ? null : <AvisosTelegram compacto />}
            <Solicitudes solicitudes={solicitudes} onCambio={recargar} soloLectura={soloLectura} />

            <section className="flex flex-col gap-4">
              {mover ? (
                <div className="sticky top-[env(safe-area-inset-top)] z-20 flex items-center justify-between gap-3 rounded-2xl border border-rosa bg-elevada p-3 text-sm shadow-xl">
                  <span>Toca el día al que quieres mover <b>{mover.cliente || 'la cita'} · {rango(mover)}</b></span>
                  <button type="button" onClick={() => setMover(null)} className="shrink-0 text-tenue underline underline-offset-2">Cancelar</button>
                </div>
              ) : null}
              <Calendario
                anio={anio}
                mes={mes}
                onMes={cambiarMes}
                tatuadores={[yo]}
                ocupado={todas}
                dia={dia}
                onDia={(f) => {
                  if (mover) {
                    const r = mover;
                    setMover(null);
                    moverA(r, f);
                    return;
                  }
                  setDia(f);
                  setAnadir(false);
                  setHoja(true);
                }}
                puedeMover={soloLectura ? undefined : (o) => o.tatuador_id === yo.id}
                cerrado={(id, f) => estadoDia(horarios, cierres, id, f).cerrado}
                onSoltar={(id, f) => {
                  const r = mias.find((x) => x.id === id);
                  if (r) moverA(r, f);
                }}
              />
            </section>

            {hoja ? (
              <HojaDia titulo={diaLargo(dia)} onCerrar={() => setHoja(false)}>
                {estadoDia(horarios, cierres, yo.id, dia).cerrado ? (
                  <p className="rounded-xl border border-borde bg-noche px-4 py-3 text-sm text-tenue">
                    Este día lo tienes cerrado: los clientes no pueden pedir cita. Tú sí puedes apuntar una si quieres.
                  </p>
                ) : null}
                {soloLectura ? null : anadir ? (
                  <div className="rounded-2xl border border-borde bg-noche p-4">
                    <NuevaReserva key={`${dia}-${version}`} yo={yo} dia={dia} onCreada={(f) => { setHoja(false); setAviso('Cita añadida.'); irA(f); }} />
                  </div>
                ) : (
                  <button type="button" onClick={() => setAnadir(true)} className="atardecer rounded-xl px-5 py-3.5 font-semibold text-noche">
                    + Añadir cita este día
                  </button>
                )}
                <ReservasDelDia
                  tatuador={yo}
                  mia
                  soloLectura={soloLectura}
                  reservas={todas.filter((r) => r.fecha === dia)}
                  onCambio={irA}
                  onMover={(r) => { setHoja(false); setMover(r); }}
                />
              </HojaDia>
            ) : null}

            {aviso ? (
              <div role="status" className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl bg-texto px-4 py-3 text-center text-sm font-semibold text-noche shadow-2xl">
                {aviso}
              </div>
            ) : null}
          </>
        )}
      </main>
    </>
  );
}

/** Hoja que sube desde abajo en el móvil (ventana centrada en escritorio) con lo de un día. */
function HojaDia({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = antes; };
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={titulo}>
      <button type="button" aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 bg-noche/75 backdrop-blur-sm" />
      <div className="hoja relative flex max-h-[88dvh] w-full flex-col gap-5 overflow-y-auto rounded-t-3xl border border-borde bg-superficie px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-3xl sm:pt-5">
        <span className="mx-auto h-1.5 w-10 shrink-0 rounded-full bg-borde sm:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-xl">{titulo}</h2>
          <button type="button" onClick={onCerrar} className="text-sm text-tenue hover:text-texto">Cerrar</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------- facturación --

function Facturacion({ anio, mes, onMes, reservas, onCambio, soloLectura }: {
  anio: number; mes: number; onMes: (anio: number, mes: number) => void; reservas: Reserva[]; onCambio: (fecha?: string) => void; soloLectura: boolean;
}) {
  const [editar, setEditar] = useState<string | null>(null);
  const prefijo = `${anio}-${String(mes + 1).padStart(2, '0')}-`;
  const delMes = reservas
    .filter((r) => r.fecha.startsWith(prefijo))
    .sort((a, b) => (a.fecha + a.inicio).localeCompare(b.fecha + b.inicio));
  const estimado = delMes.reduce((t, r) => t + (r.precio_cents ?? 0), 0);
  const cobrado = delMes.reduce((t, r) => t + r.entregado_cents, 0);
  const pendiente = delMes.reduce((t, r) => t + Math.max((r.precio_cents ?? 0) - r.entregado_cents, 0), 0);
  const sinPrecio = delMes.filter((r) => r.precio_cents === null).length;
  const mover = (n: number) => {
    const d = new Date(anio, mes + n, 1);
    onMes(d.getFullYear(), d.getMonth());
  };

  return (
    <section className="flex min-w-0 flex-col gap-6" aria-labelledby="t-facturacion">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="t-facturacion" className="font-display text-xl">Facturación de {nombreMes(anio, mes).toLowerCase()}</h2>
        <div className="flex gap-1.5">
          <button type="button" aria-label="Mes anterior" onClick={() => mover(-1)} className="grid size-9 place-items-center rounded-full border border-borde text-lg hover:border-tenue">‹</button>
          <button type="button" aria-label="Mes siguiente" onClick={() => mover(1)} className="grid size-9 place-items-center rounded-full border border-borde text-lg hover:border-tenue">›</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Cifra titulo="Estimado del mes" valor={euros(estimado)} detalle={`Precio de ${delMes.length - sinPrecio} reserva${delMes.length - sinPrecio === 1 ? '' : 's'}`} />
        <Cifra titulo="Cobrado" valor={euros(cobrado)} detalle="Señales y pagos entregados" tono="text-ok" />
        <Cifra titulo="Falta por cobrar" valor={euros(pendiente)} detalle={estimado ? `${Math.round((cobrado / estimado) * 100)} % cobrado` : 'Sin precios este mes'} tono="text-naranja" />
      </div>
      {estimado > 0 ? (
        <div className="h-2 overflow-hidden rounded-full bg-libre" aria-hidden>
          <div className="atardecer h-full rounded-full" style={{ width: `${Math.min(100, (cobrado / estimado) * 100)}%` }} />
        </div>
      ) : null}
      {sinPrecio ? (
        <p className="text-sm text-aviso">
          {sinPrecio} reserva{sinPrecio === 1 ? '' : 's'} sin precio: no cuenta{sinPrecio === 1 ? '' : 'n'} en el estimado hasta que le pongas uno.
        </p>
      ) : null}

      {delMes.length ? (
        <>
        {/* Móvil: una tarjeta por reserva con la resta a la vista. */}
        <ul className="flex flex-col gap-2 sm:hidden">
          {delMes.map((r) => editar === r.id ? (
            <li key={r.id} className="rounded-2xl border border-borde bg-superficie p-4">
              <EditarReserva r={r} onHecho={(fecha) => { setEditar(null); if (fecha) onCambio(fecha); }} />
            </li>
          ) : (
            <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-borde bg-superficie p-4 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">
                  {deIso(r.fecha).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })} · {r.cliente || 'Sin nombre'}
                </span>
                {soloLectura ? null : <button type="button" onClick={() => setEditar(r.id)} className="text-xs font-semibold underline underline-offset-2">Editar</button>}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-tenue">
                  {r.precio_cents === null ? 'Sin precio' : `${euros(r.precio_cents)} − ${euros(r.entregado_cents)}`}
                </span>
                <span className="font-semibold">
                  {r.precio_cents === null ? <span className="text-aviso">Ponle precio</span> : r.entregado_cents >= r.precio_cents
                    ? <span className="text-ok">Pagado</span>
                    : <span className="text-naranja">Falta {euros(r.precio_cents - r.entregado_cents)}</span>}
                </span>
              </div>
              {soloLectura ? null : <AccionesPago r={r} onHecho={() => onCambio()} />}
            </li>
          ))}
        </ul>
        <div className="relative hidden min-w-0 overflow-x-auto rounded-2xl border border-borde sm:block">
          <table className="w-full min-w-[36rem] text-sm tabular-nums">
            <thead className="bg-superficie text-left text-xs tracking-wider text-tenue uppercase">
              <tr>
                <th className="px-4 py-3 font-semibold">Día</th>
                <th className="px-4 py-3 font-semibold">Cliente</th>
                <th className="px-4 py-3 text-right font-semibold">Precio</th>
                <th className="px-4 py-3 text-right font-semibold">Entregado</th>
                <th className="px-4 py-3 text-right font-semibold">Falta</th>
                <th className="px-4 py-3"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {delMes.map((r) => editar === r.id ? (
                <tr key={r.id} className="border-t border-borde">
                  <td colSpan={6} className="p-4">
                    <div className="max-w-md">
                      <EditarReserva r={r} onHecho={(fecha) => { setEditar(null); if (fecha) onCambio(fecha); }} />
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={r.id} className="border-t border-borde">
                  <td className="px-4 py-3 whitespace-nowrap">{deIso(r.fecha).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' })}</td>
                  <td className="px-4 py-3">{r.cliente || <span className="text-tenue">Sin nombre</span>}</td>
                  <td className="px-4 py-3 text-right">{r.precio_cents === null ? <span className="text-aviso">Sin precio</span> : euros(r.precio_cents)}</td>
                  <td className="px-4 py-3 text-right">{euros(r.entregado_cents)}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {r.precio_cents === null ? '—' : r.entregado_cents >= r.precio_cents
                      ? <span className="text-ok">Pagado</span>
                      : <span className="text-naranja">{euros(r.precio_cents - r.entregado_cents)}</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {soloLectura ? null : (
                      <span className="flex justify-end gap-3">
                        {r.precio_cents !== null && r.entregado_cents < r.precio_cents ? (
                          <button type="button" onClick={() => marcarPagado(r).then(() => onCambio())} className="text-xs font-semibold text-ok underline underline-offset-2">Pagado</button>
                        ) : null}
                        <button type="button" onClick={() => setEditar(r.id)} className="text-xs font-semibold underline underline-offset-2">Editar</button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      ) : (
        <p className="text-sm text-tenue">No tienes reservas este mes. Cuando añadas reservas con precio, aquí verás lo que vas a facturar.</p>
      )}
      <p className="text-xs text-tenue">
        Cuenta las reservas con fecha en este mes. «Cobrado» incluye las señales de esas citas aunque las dieran antes.{' '}
        {soloLectura ? 'Son las reservas de este tatuador.' : 'Sólo ves tus reservas: los números de tu compañero son suyos.'}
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

// ------------------------------------------------------------- solicitudes --

function Solicitudes({ solicitudes, onCambio, soloLectura }: { solicitudes: Solicitud[]; onCambio: () => void; soloLectura: boolean }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="t-solicitudes">
      <h2 id="t-solicitudes" className="flex items-center gap-2 text-xs font-semibold tracking-[0.3em] text-tenue uppercase">
        Solicitudes de cita
        {solicitudes.length ? (
          <span className="atardecer rounded-full px-2 py-0.5 tracking-normal text-noche">{solicitudes.length}</span>
        ) : null}
      </h2>
      {solicitudes.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          {solicitudes.map((s) => <TarjetaSolicitud key={s.id} s={s} onCambio={onCambio} soloLectura={soloLectura} />)}
        </div>
      ) : (
        <p className="text-sm text-tenue">No tienes solicitudes pendientes. Cuando un cliente pida cita desde la web, aparecerá aquí.</p>
      )}
    </section>
  );
}

function TarjetaSolicitud({ s, onCambio, soloLectura }: { s: Solicitud; onCambio: () => void; soloLectura: boolean }) {
  const [modo, setModo] = useState<'ver' | 'dar' | 'rechazar'>('ver');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function darCita(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const todo = f.get('todo') === 'on';
    const precio = aCents(f.get('precio'));
    const entregado = aCents(f.get('entregado')) ?? 0;
    if (Number.isNaN(precio) || Number.isNaN(entregado)) return setError(ERROR_IMPORTE);
    setOcupado(true);
    setError('');
    const { error } = await supabase().rpc('aceptar_solicitud', {
      p_solicitud: s.id,
      p_fecha: f.get('fecha'),
      p_inicio: todo ? '00:00' : f.get('inicio'),
      p_fin: todo ? '24:00' : f.get('fin'),
      p_precio_cents: precio,
      p_entregado_cents: entregado,
    });
    setOcupado(false);
    if (error) return setError(mensajeError(error.code));
    onCambio();
  }

  async function rechazar() {
    setOcupado(true);
    const { error } = await supabase().from('solicitudes').update({ estado: 'rechazada' }).eq('id', s.id);
    setOcupado(false);
    if (error) return setError('No se pudo rechazar. Inténtalo de nuevo.');
    onCambio();
  }

  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">{s.nombre}</h3>
        <span className="text-xs text-tenue">
          {s.fecha_preferida ? `Prefiere el ${diaLargo(s.fecha_preferida).toLowerCase()}` : 'Sin fecha preferida'}
          {s.franja !== 'indiferente' ? `, por la ${s.franja}` : ''}
        </span>
      </div>
      <p className="text-sm whitespace-pre-line text-tenue">{s.idea}</p>
      <FotosReferencia rutas={s.fotos} />
      <EnlacesContacto contacto={s.contacto} />

      {soloLectura ? null : modo === 'dar' ? (
        <form onSubmit={darCita} className="flex flex-col gap-3 rounded-xl bg-noche p-3">
          <CamposHorario fecha={s.fecha_preferida ?? hoy()} prefijo={`s-${s.id}`} />
          <CamposPago prefijo={`s-${s.id}`} />
          <div className="flex gap-2">
            <button type="submit" disabled={ocupado} className="atardecer rounded-lg px-4 py-2 text-sm font-semibold text-noche disabled:opacity-60">
              Guardar cita
            </button>
            <button type="button" onClick={() => setModo('ver')} className="rounded-lg px-3 py-2 text-sm text-tenue">Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setModo('dar')} className="atardecer rounded-lg px-4 py-2 text-sm font-semibold text-noche">
            Dar cita
          </button>
          {modo === 'rechazar' ? (
            <button type="button" onClick={rechazar} disabled={ocupado} className="rounded-lg border border-aviso px-4 py-2 text-sm font-semibold text-aviso">
              Sí, rechazar
            </button>
          ) : (
            <button type="button" onClick={() => setModo('rechazar')} className="rounded-lg border border-borde px-4 py-2 text-sm">
              Rechazar
            </button>
          )}
        </div>
      )}
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
    </article>
  );
}

// ---------------------------------------------------------------- reservas --

function ReservasDelDia({ tatuador, mia, soloLectura, reservas, onCambio, onMover }: {
  tatuador: Tatuador; mia: boolean; soloLectura: boolean; reservas: Reserva[]; onCambio: (fecha?: string) => void; onMover?: (r: Reserva) => void;
}) {
  const [borrar, setBorrar] = useState<string | null>(null);
  const [editar, setEditar] = useState<string | null>(null);

  async function confirmarBorrado(id: string) {
    await supabase().from('reservas').delete().eq('id', id);
    setBorrar(null);
    onCambio();
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 font-semibold">
        <span className="size-2.5 rounded-sm" style={{ background: colorDe(tatuador.slug) }} />
        {tatuador.nombre}
      </h3>
      {reservas.length ? (
        <ul className="flex flex-col gap-2">
          {reservas.map((r) => editar === r.id ? (
            <li key={r.id} className="rounded-lg bg-noche p-3" style={{ borderLeft: `3px solid ${colorDe(tatuador.slug)}` }}>
              <EditarReserva r={r} onHecho={(fecha) => { setEditar(null); if (fecha) onCambio(fecha); }} />
            </li>
          ) : (
            <li key={r.id} className="flex flex-col gap-1.5 rounded-lg bg-noche px-3 py-2.5 text-sm" style={{ borderLeft: `3px solid ${colorDe(tatuador.slug)}` }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold tabular-nums">{rango(r)}</span>
                {mia && !soloLectura ? (
                  borrar === r.id ? (
                    <span className="flex gap-2 text-xs">
                      <button type="button" onClick={() => confirmarBorrado(r.id)} className="font-semibold text-aviso">Sí, borrar</button>
                      <button type="button" onClick={() => setBorrar(null)} className="text-tenue">No</button>
                    </span>
                  ) : (
                    <span className="flex gap-3 text-xs">
                      <button type="button" onClick={() => setEditar(r.id)} className="font-semibold underline underline-offset-2">Editar</button>
                      {onMover ? <button type="button" onClick={() => onMover(r)} className="font-semibold underline underline-offset-2">Mover</button> : null}
                      <button type="button" onClick={() => setBorrar(r.id)} className="text-tenue underline underline-offset-2">Borrar</button>
                    </span>
                  )
                ) : null}
              </div>
              {!mia ? <span className="text-tenue">Ocupado</span> : null}
              {r.cliente ? <span>{r.cliente}</span> : null}
              {mia && r.contacto ? <EnlacesContacto contacto={r.contacto} /> : null}
              {r.nota ? <span className="text-tenue whitespace-pre-line">{r.nota}</span> : null}
              {mia ? <FotosReferencia rutas={r.fotos} /> : null}
              {mia ? <EtiquetaPago r={r} /> : null}
              {mia && !soloLectura ? <Recordatorio r={r} tatuador={tatuador} /> : null}
              {mia && !soloLectura ? <AccionesPago r={r} onHecho={() => onCambio()} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ok">Libre</p>
      )}
    </div>
  );
}

function NuevaReserva({ yo, dia, onCreada }: { yo: Tatuador; dia: string; onCreada: (fecha: string) => void }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function crear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = leerReserva(new FormData(e.currentTarget));
    if (typeof datos === 'string') return setError(datos);
    setEnviando(true);
    setError('');
    const { error } = await supabase().from('reservas').insert({ ...datos, tatuador_id: yo.id });
    setEnviando(false);
    if (error) return setError(mensajeError(error.code));
    onCreada(datos.fecha);
  }

  return (
    <form onSubmit={crear} className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Nueva reserva</h3>
      <CamposReserva prefijo="nueva" fecha={dia} />
      <p className="text-xs text-tenue">Los clientes sólo ven que la hora está ocupada. Cliente, nota y pagos sólo se ven en el panel.</p>
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <button type="submit" disabled={enviando} className="atardecer rounded-xl px-5 py-3 font-semibold text-noche disabled:opacity-60">
        {enviando ? 'Guardando…' : 'Añadir reserva'}
      </button>
    </form>
  );
}

/** Cambiar cualquier dato de una reserva: día, horas, cliente, nota o pagos. */
function EditarReserva({ r, onHecho }: { r: Reserva; onHecho: (fechaGuardada?: string) => void }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = leerReserva(new FormData(e.currentTarget));
    if (typeof datos === 'string') return setError(datos);
    setEnviando(true);
    setError('');
    const { error } = await supabase().from('reservas').update(datos).eq('id', r.id);
    setEnviando(false);
    if (error) return setError(mensajeError(error.code));
    onHecho(datos.fecha);
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3">
      <h4 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Editar reserva</h4>
      <CamposReserva prefijo={`ed-${r.id}`} fecha={r.fecha} r={r} />
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <span className="flex gap-2">
        <button type="submit" disabled={enviando} className="atardecer rounded-lg px-4 py-2 text-sm font-semibold text-noche disabled:opacity-60">
          {enviando ? 'Guardando…' : 'Guardar cambios'}
        </button>
        <button type="button" onClick={() => onHecho()} className="rounded-lg px-3 py-2 text-sm text-tenue">Cancelar</button>
      </span>
    </form>
  );
}

function CamposReserva({ prefijo, fecha, r }: { prefijo: string; fecha: string; r?: Reserva }) {
  return (
    <>
      <CamposHorario fecha={fecha} prefijo={prefijo} r={r} />
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Cliente
        <input id={`${prefijo}-cliente`} name="cliente" maxLength={80} defaultValue={r?.cliente} className="campo" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Teléfono o Instagram
        <input id={`${prefijo}-contacto`} name="contacto" maxLength={80} defaultValue={r?.contacto} className="campo" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Nota
        <textarea id={`${prefijo}-nota`} name="nota" maxLength={500} rows={2} placeholder="Ej.: antebrazo, 2ª sesión" defaultValue={r?.nota} className="campo" />
      </label>
      <CamposPago prefijo={prefijo} precio={r?.precio_cents} entregado={r?.entregado_cents} />
    </>
  );
}

/** Datos de una reserva desde su formulario, o el mensaje de error. */
function leerReserva(f: FormData) {
  const todo = f.get('todo') === 'on';
  const precio = aCents(f.get('precio'));
  const entregado = aCents(f.get('entregado')) ?? 0;
  if (Number.isNaN(precio) || Number.isNaN(entregado)) return ERROR_IMPORTE;
  return {
    fecha: String(f.get('fecha')),
    inicio: todo ? '00:00' : String(f.get('inicio')),
    fin: todo ? '24:00' : String(f.get('fin')),
    cliente: String(f.get('cliente') ?? '').trim(),
    contacto: String(f.get('contacto') ?? '').trim(),
    nota: String(f.get('nota') ?? '').trim(),
    precio_cents: precio,
    entregado_cents: entregado,
  };
}

function CamposHorario({ fecha, prefijo, r }: { fecha: string; prefijo: string; r?: Reserva }) {
  const [todo, setTodo] = useState(r ? esTodoElDia(r) : false);
  const todoAntes = r && esTodoElDia(r);
  return (
    <>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Fecha
        <input id={`${prefijo}-fecha`} name="fecha" type="date" required defaultValue={fecha} className="campo" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input id={`${prefijo}-todo`} name="todo" type="checkbox" checked={todo} onChange={(e) => setTodo(e.target.checked)} />
        Todo el día (sesión larga, vacaciones…)
      </label>
      {!todo ? (
        <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Desde
            <input id={`${prefijo}-inicio`} name="inicio" type="time" required defaultValue={r && !todoAntes ? r.inicio.slice(0, 5) : '11:00'} step={900} className="campo" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Hasta
            <input id={`${prefijo}-fin`} name="fin" type="time" required defaultValue={r && !todoAntes ? r.fin.slice(0, 5) : '14:00'} step={900} className="campo" />
          </label>
        </div>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------------- pagos --

const ERROR_IMPORTE = 'Escribe los importes en euros, por ejemplo 150 o 49,90.';

function CamposPago({ prefijo, precio, entregado }: { prefijo: string; precio?: number | null; entregado?: number }) {
  const inicial = (c?: number | null) => (c ? String(c / 100).replace('.', ',') : '');
  const [p, setP] = useState(inicial(precio));
  const [e, setE] = useState(inicial(entregado));
  const pc = aCents(p);
  const ec = aCents(e) ?? 0;
  const cuentaValida = pc !== null && !Number.isNaN(pc) && !Number.isNaN(ec);
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Precio del tatuaje (€)
          <input id={`${prefijo}-precio`} name="precio" inputMode="decimal" placeholder="Ej.: 200" value={p} onChange={(ev) => setP(ev.target.value)} className="campo" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Ya ha entregado (€)
          <input id={`${prefijo}-entregado`} name="entregado" inputMode="decimal" placeholder="Señal, ej.: 50" value={e} onChange={(ev) => setE(ev.target.value)} className="campo" />
        </label>
      </div>
      {cuentaValida ? (
        <p className="flex justify-between rounded-lg bg-elevada px-3 py-2 text-sm tabular-nums" aria-live="polite">
          <span className="text-tenue">{euros(pc)} − {euros(ec)}</span>
          <span className="font-semibold">
            {ec >= pc ? 'Pagado entero' : `Falta por cobrar: ${euros(pc - ec)}`}
          </span>
        </p>
      ) : null}
    </div>
  );
}

/** Abre el WhatsApp del cliente con el recordatorio de la cita ya escrito. */
function Recordatorio({ r, tatuador }: { r: Reserva; tatuador: Tatuador }) {
  const wa = numeroWhatsapp(r.contacto);
  if (!wa || r.fecha < hoy()) return null;
  const cuando = esTodoElDia(r) ? `el ${diaLargo(r.fecha).toLowerCase()}` : `el ${diaLargo(r.fecha).toLowerCase()} a las ${r.inicio.slice(0, 5)}`;
  const texto =
    `Hola${r.cliente ? ` ${r.cliente.split(' ')[0]}` : ''}, te recordamos tu cita en ${ESTUDIO.nombre} ${cuando} con ${tatuador.nombre}. ` +
    `Estamos en ${ESTUDIO.direccion.replace(' · ', ' (')}). Si necesitas cambiarla, avísanos por aquí; recuerda que si cancelas, la señal no se devuelve. ¡Te esperamos!`;
  return (
    <a
      href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`}
      target="_blank"
      rel="noreferrer"
      className="rounded-xl border border-borde px-3 py-2.5 text-center text-sm font-semibold hover:border-tenue"
    >
      Recordar cita por WhatsApp
    </a>
  );
}

async function marcarPagado(r: Reserva) {
  if (r.precio_cents === null) return null;
  return supabase().from('reservas').update({ entregado_cents: r.precio_cents }).eq('id', r.id);
}

/** Cobros rápidos: sumar lo que entrega ahora o dejarla pagada de un toque. */
function AccionesPago({ r, onHecho }: { r: Reserva; onHecho: () => void }) {
  const [sumando, setSumando] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (r.precio_cents !== null && r.entregado_cents >= r.precio_cents) return null;

  async function guardar(entregado: number) {
    setOcupado(true);
    setError('');
    const { error } = await supabase().from('reservas').update({ entregado_cents: entregado }).eq('id', r.id);
    setOcupado(false);
    if (error) return setError('No se pudo guardar. Revisa la conexión y vuelve a intentarlo.');
    setSumando(false);
    onHecho();
  }

  async function sumar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const c = aCents(new FormData(e.currentTarget).get('importe'));
    if (c === null || Number.isNaN(c) || c <= 0) return setError(ERROR_IMPORTE);
    guardar(r.entregado_cents + c);
  }

  return (
    <div className="flex flex-col gap-2">
      {sumando ? (
        <form onSubmit={sumar} className="flex items-center gap-2">
          <input id={`sumar-${r.id}`} name="importe" inputMode="decimal" placeholder="Lo que da ahora, ej.: 100" autoFocus aria-label="Importe que entrega ahora, en euros" className="campo min-w-0 flex-1" />
          <button type="submit" disabled={ocupado} className="atardecer shrink-0 rounded-xl px-4 py-3 text-sm font-semibold text-noche disabled:opacity-60">Sumar</button>
          <button type="button" onClick={() => setSumando(false)} aria-label="Cancelar" className="shrink-0 px-2 text-tenue">✕</button>
        </form>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => setSumando(true)} className="flex-1 rounded-xl border border-borde px-3 py-2.5 text-sm font-semibold hover:border-tenue">
            + Ha dado más
          </button>
          {r.precio_cents !== null ? (
            <button type="button" disabled={ocupado} onClick={() => guardar(r.precio_cents!)} className="flex-1 rounded-xl border border-ok px-3 py-2.5 text-sm font-semibold text-ok disabled:opacity-60">
              ✓ Pagado
            </button>
          ) : null}
        </div>
      )}
      {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
    </div>
  );
}

function EtiquetaPago({ r }: { r: Reserva }) {
  const e = estadoPago(r.precio_cents, r.entregado_cents);
  const color = e.tipo === 'pagado' ? 'text-ok' : e.tipo === 'sin-senal' ? 'text-aviso' : 'text-naranja';
  return (
    <span className="flex min-w-0 flex-col gap-0.5 tabular-nums">
      {r.precio_cents !== null ? (
        <span className="text-xs text-tenue">
          Precio {euros(r.precio_cents)} − entregado {euros(r.entregado_cents)}
        </span>
      ) : null}
      <span className={`text-sm font-semibold ${color}`}>{e.texto}</span>
    </span>
  );
}

function mensajeError(code?: string) {
  if (code === '23P01') return 'Se pisa con otra reserva tuya ese día. Cambia la hora o borra la otra.';
  if (code === '23514') return 'La hora de fin tiene que ser posterior a la de inicio.';
  if (code === 'P0001') return 'Esta solicitud ya estaba contestada.';
  return 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.';
}
