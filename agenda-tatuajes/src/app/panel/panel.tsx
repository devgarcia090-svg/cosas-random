'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Calendario, Leyenda } from '@/components/calendario';
import { Cabecera } from '@/components/cabecera';
import { rangoVisible, useTatuadores } from '@/lib/datos';
import { colorDe } from '@/lib/estudio';
import { aCents, euros, estadoPago } from '@/lib/dinero';
import { diaLargo, hoy, rango } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Reserva, Solicitud, Tatuador } from '@/lib/types';
import { EnlacesContacto } from './contacto';
import { Login } from './login';
import { useSesion } from './sesion';

export function Panel() {
  const sesion = useSesion();
  const { tatuadores } = useTatuadores();

  if (sesion.cargando) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (!sesion.sesion) return <Login />;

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
  return <Escritorio yo={yo} tatuadores={tatuadores} />;
}

function Salir() {
  return (
    <button type="button" onClick={() => supabase().auth.signOut()} className="text-sm text-tenue hover:text-texto">
      Cerrar sesión
    </button>
  );
}

function Escritorio({ yo, tatuadores }: { yo: Tatuador; tatuadores: Tatuador[] }) {
  const ahora = new Date();
  const [anio, setAnio] = useState(ahora.getFullYear());
  const [mes, setMes] = useState(ahora.getMonth());
  const [dia, setDia] = useState(hoy());
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    const { desde, hasta } = rangoVisible(anio, mes);
    const sb = supabase();
    sb.from('reservas').select('*').gte('fecha', desde).lte('fecha', hasta).order('inicio')
      .then(({ data }) => setReservas((data as Reserva[]) ?? []));
    sb.from('solicitudes').select('*').eq('estado', 'pendiente').order('created_at')
      .then(({ data }) => setSolicitudes((data as Solicitud[]) ?? []));
  }, [anio, mes, version]);

  return (
    <>
      <Cabecera
        derecha={
          <span className="flex items-center gap-4">
            <Link href="/panel/qr/" className="text-sm text-tenue hover:text-texto">Cartel QR</Link>
            <Salir />
          </span>
        }
      />
      <main className="gutter mx-auto flex w-full max-w-6xl flex-col gap-8 pt-2 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="flex items-center gap-3 font-display text-3xl">
            <span className="size-3.5 rounded" style={{ background: colorDe(yo.slug) }} />
            Hola, {yo.nombre}
          </h1>
          <Link href={`/${yo.slug}/`} className="text-sm text-tenue hover:text-texto">Ver mi agenda pública →</Link>
        </div>

        <Solicitudes solicitudes={solicitudes} onCambio={recargar} />

        <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <Calendario
            anio={anio}
            mes={mes}
            onMes={(a, m) => {
              setAnio(a);
              setMes(m);
            }}
            tatuadores={tatuadores}
            ocupado={reservas}
            dia={dia}
            onDia={setDia}
          />
          <aside className="flex flex-col gap-5 rounded-2xl border border-borde bg-superficie p-5" aria-label="Día seleccionado">
            <div className="flex flex-col gap-2">
              <h2 className="font-display text-lg">{diaLargo(dia)}</h2>
              <Leyenda tatuadores={tatuadores} />
            </div>
            {tatuadores.map((t) => (
              <ReservasDelDia
                key={t.id}
                tatuador={t}
                mia={t.id === yo.id}
                reservas={reservas.filter((r) => r.fecha === dia && r.tatuador_id === t.id)}
                onCambio={recargar}
              />
            ))}
            <hr className="border-borde" />
            <NuevaReserva key={`${dia}-${version}`} yo={yo} dia={dia} onCreada={(f) => { setDia(f); recargar(); }} />
          </aside>
        </section>
      </main>
    </>
  );
}

// ------------------------------------------------------------- solicitudes --

function Solicitudes({ solicitudes, onCambio }: { solicitudes: Solicitud[]; onCambio: () => void }) {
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
          {solicitudes.map((s) => <TarjetaSolicitud key={s.id} s={s} onCambio={onCambio} />)}
        </div>
      ) : (
        <p className="text-sm text-tenue">No tienes solicitudes pendientes. Cuando un cliente pida cita desde la web, aparecerá aquí.</p>
      )}
    </section>
  );
}

function TarjetaSolicitud({ s, onCambio }: { s: Solicitud; onCambio: () => void }) {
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
      <EnlacesContacto contacto={s.contacto} />

      {modo === 'dar' ? (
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

function ReservasDelDia({ tatuador, mia, reservas, onCambio }: {
  tatuador: Tatuador; mia: boolean; reservas: Reserva[]; onCambio: () => void;
}) {
  const [borrar, setBorrar] = useState<string | null>(null);
  const [pago, setPago] = useState<string | null>(null);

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
        {mia ? <span className="text-xs font-normal text-tenue">(tú)</span> : null}
      </h3>
      {reservas.length ? (
        <ul className="flex flex-col gap-2">
          {reservas.map((r) => (
            <li key={r.id} className="flex flex-col gap-1.5 rounded-lg bg-noche px-3 py-2.5 text-sm" style={{ borderLeft: `3px solid ${colorDe(tatuador.slug)}` }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold tabular-nums">{rango(r)}</span>
                {mia ? (
                  borrar === r.id ? (
                    <span className="flex gap-2 text-xs">
                      <button type="button" onClick={() => confirmarBorrado(r.id)} className="font-semibold text-aviso">Sí, borrar</button>
                      <button type="button" onClick={() => setBorrar(null)} className="text-tenue">No</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setBorrar(r.id)} className="text-xs text-tenue underline underline-offset-2">Borrar</button>
                  )
                ) : null}
              </div>
              {r.cliente ? <span>{r.cliente}</span> : null}
              {mia && r.contacto ? <EnlacesContacto contacto={r.contacto} /> : null}
              {r.nota ? <span className="text-tenue whitespace-pre-line">{r.nota}</span> : null}
              {mia ? (
                pago === r.id ? (
                  <EditarPago r={r} onHecho={(cambiado) => { setPago(null); if (cambiado) onCambio(); }} />
                ) : (
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <EtiquetaPago r={r} />
                    <button type="button" onClick={() => setPago(r.id)} className="text-xs text-tenue underline underline-offset-2">
                      Apuntar pago
                    </button>
                  </span>
                )
              ) : null}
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
    const form = e.currentTarget;
    const f = new FormData(form);
    const todo = f.get('todo') === 'on';
    const precio = aCents(f.get('precio'));
    const entregado = aCents(f.get('entregado')) ?? 0;
    if (Number.isNaN(precio) || Number.isNaN(entregado)) return setError(ERROR_IMPORTE);
    setEnviando(true);
    setError('');
    const { error } = await supabase().from('reservas').insert({
      precio_cents: precio,
      entregado_cents: entregado,
      tatuador_id: yo.id,
      fecha: f.get('fecha'),
      inicio: todo ? '00:00' : f.get('inicio'),
      fin: todo ? '24:00' : f.get('fin'),
      cliente: String(f.get('cliente') ?? '').trim(),
      contacto: String(f.get('contacto') ?? '').trim(),
      nota: String(f.get('nota') ?? '').trim(),
    });
    setEnviando(false);
    if (error) return setError(mensajeError(error.code));
    form.reset();
    onCreada(String(f.get('fecha')));
  }

  return (
    <form onSubmit={crear} className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Nueva reserva</h3>
      <CamposHorario fecha={dia} prefijo="nueva" />
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Cliente
        <input id="nueva-cliente" name="cliente" maxLength={80} className="campo" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Teléfono o Instagram
        <input id="nueva-contacto" name="contacto" maxLength={80} className="campo" />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Nota
        <input id="nueva-nota" name="nota" maxLength={500} placeholder="Ej.: antebrazo, 2ª sesión" className="campo" />
      </label>
      <CamposPago prefijo="nueva" />
      <p className="text-xs text-tenue">Los clientes sólo ven que la hora está ocupada. Cliente, nota y pagos sólo se ven en el panel.</p>
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <button type="submit" disabled={enviando} className="atardecer rounded-xl px-5 py-3 font-semibold text-noche disabled:opacity-60">
        {enviando ? 'Guardando…' : 'Añadir reserva'}
      </button>
    </form>
  );
}

function CamposHorario({ fecha, prefijo }: { fecha: string; prefijo: string }) {
  const [todo, setTodo] = useState(false);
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
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Desde
            <input id={`${prefijo}-inicio`} name="inicio" type="time" required defaultValue="11:00" step={900} className="campo" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Hasta
            <input id={`${prefijo}-fin`} name="fin" type="time" required defaultValue="14:00" step={900} className="campo" />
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
      <div className="grid grid-cols-2 gap-2">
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

function EditarPago({ r, onHecho }: { r: Reserva; onHecho: (cambiado: boolean) => void }) {
  const [error, setError] = useState('');
  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const precio = aCents(f.get('precio'));
    const entregado = aCents(f.get('entregado')) ?? 0;
    if (Number.isNaN(precio) || Number.isNaN(entregado)) return setError(ERROR_IMPORTE);
    const { error } = await supabase().from('reservas').update({ precio_cents: precio, entregado_cents: entregado }).eq('id', r.id);
    if (error) return setError('No se pudo guardar el pago. Inténtalo de nuevo.');
    onHecho(true);
  }
  return (
    <form onSubmit={guardar} className="flex flex-col gap-2 border-t border-borde pt-2">
      <CamposPago prefijo={`pago-${r.id}`} precio={r.precio_cents} entregado={r.entregado_cents} />
      <p className="text-xs text-tenue">En «Ya ha entregado» pon todo lo que ha pagado hasta ahora, señal incluida.</p>
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <span className="flex gap-2">
        <button type="submit" className="atardecer rounded-lg px-3 py-1.5 text-xs font-semibold text-noche">Guardar pago</button>
        <button type="button" onClick={() => onHecho(false)} className="text-xs text-tenue">Cancelar</button>
      </span>
    </form>
  );
}

function mensajeError(code?: string) {
  if (code === '23P01') return 'Se pisa con otra reserva tuya ese día. Cambia la hora o borra la otra.';
  if (code === '23514') return 'La hora de fin tiene que ser posterior a la de inicio.';
  if (code === 'P0001') return 'Esta solicitud ya estaba contestada.';
  return 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.';
}
