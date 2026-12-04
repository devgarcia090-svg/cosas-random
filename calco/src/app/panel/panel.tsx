'use client';

import Link from 'next/link';
import { useContext, useEffect, useRef, useState } from 'react';
import { Calendario } from '@/components/calendario';
import { Cabecera } from '@/components/cabecera';
import { estadoDia, rangoVisible, useHorarios, useTatuadores } from '@/lib/datos';
import { aCents, euros, estadoPago } from '@/lib/dinero';
import { AccionesPago, CampoForma, ERROR_IMPORTE, HistorialPagos } from './pagos';
import { Facturacion } from './facturacion';
import { Clientes } from './clientes';
import { ConsentimientoCita } from './consentimiento';
import { EnviarCuidados, Seguimiento } from './seguimiento';
import { InstalarApp } from './instalar';
import { AvisosApp } from './avisos-app';
import { AjusteBizum, SenalBizum } from './bizum';
import { TarjetasRegalo } from './regalos';
import { deIso, diaLargo, esTodoElDia, hoy, rango } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import type { Reserva, Solicitud, Tatuador } from '@/lib/types';
import { EnlacesContacto, numeroWhatsapp } from './contacto';
import { FotosReferencia } from './fotos';
import { useEstudio } from '@/components/estudio-contexto';
import { colorDe } from '@/lib/estudio';
import { AvisosTelegram } from './avisos';
import { AjustesEstudio } from './ajustes-estudio';
import { EditorHorario } from './horario';
import { CambiarClave } from './cambiar-clave';
import { Login } from './login';
import { useSesion } from './sesion';
import { BandaSoporte, SoloLectura, useEntradaSoporte } from './soporte';

export function Panel() {
  const sesion = useSesion();
  const estudio = useEstudio();

  if (sesion.cargando) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (!sesion.sesion) return <Login />;
  if (sesion.error) return <SinComprobar />;
  // Una cuenta solo entra en el panel de su estudio: en otro no se carga nada (salvo Calco con permiso de soporte).
  if (sesion.estudioId !== estudio.id) {
    if (sesion.superadmin) return <Soporte />;
    return (
      <>
        <Cabecera derecha={<Salir />} />
        <main className="gutter mx-auto flex max-w-lg flex-col gap-3 py-10">
          <h1 className="font-display text-2xl">Esta cuenta es de otro estudio</h1>
          <p className="text-tenue">
            Has entrado como {sesion.sesion.user.email}, que no es una cuenta de {estudio.nombre}. Cierra la sesión y entra con la
            cuenta de este estudio, o abre el panel desde la web de tu estudio.
          </p>
        </main>
      </>
    );
  }
  if (sesion.debeCambiarClave) return <CambiarClave email={sesion.sesion.user.email ?? ''} />;
  return <PanelEstudio tatuadorId={sesion.tatuadorId} responsable={sesion.responsable} recepcion={sesion.recepcion} />;
}

/** Calco en el panel de un estudio: con permiso de soporte, el del mostrador sin poder escribir; sin él, nada. */
function Soporte() {
  const estudio = useEstudio();
  const hasta = useEntradaSoporte(estudio.id);
  if (hasta === undefined) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (hasta === 'error') return <SinComprobar />;
  if (!hasta || hasta === 'caducado') {
    return (
      <>
        <Cabecera derecha={<Salir />} />
        <main className="gutter mx-auto flex max-w-lg flex-col gap-3 py-10">
          <h1 className="font-display text-2xl">
            {hasta ? 'El permiso de soporte ha caducado o se ha retirado' : `${estudio.nombre} no ha dado permiso de soporte`}
          </h1>
          <p className="text-tenue">El responsable lo activa en Ajustes durante 48 h.</p>
        </main>
      </>
    );
  }
  return (
    <SoloLectura.Provider value>
      <BandaSoporte hasta={hasta} />
      <MostradorSoporte />
    </SoloLectura.Provider>
  );
}

function MostradorSoporte() {
  const { id } = useEstudio();
  const { tatuadores } = useTatuadores(id);
  return <Mostrador tatuadores={tatuadores} responsable={false} />;
}

function PanelEstudio({ tatuadorId, responsable, recepcion }: { tatuadorId: string | null; responsable: boolean; recepcion: boolean }) {
  const { id: estudioId } = useEstudio();
  const { tatuadores } = useTatuadores(estudioId);
  if (responsable || recepcion) return <Mostrador tatuadores={tatuadores} responsable={responsable} />;
  // Sin tatuador vinculado (p. ej. dado de baja): no hay agenda que enseñar.
  if (!tatuadorId) {
    return (
      <>
        <Cabecera derecha={<Salir />} />
        <main className="gutter mx-auto flex max-w-lg flex-col gap-3 py-10">
          <h1 className="font-display text-2xl">Tu cuenta ya no está activa en este estudio</h1>
          <p className="text-tenue">Si crees que es un error, habla con la responsable del estudio.</p>
        </main>
      </>
    );
  }
  const yo = tatuadores.find((t) => t.id === tatuadorId);
  if (!yo) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  return <Escritorio yo={yo} />;
}

/**
 * Mostrador y responsable: gestionan la agenda de cada tatuador (citas, clientes, consentimientos y cobros).
 * El mostrador no ve su facturación; la responsable sí, y además los ajustes del estudio.
 */
function Mostrador({ tatuadores, responsable }: { tatuadores: Tatuador[]; responsable: boolean }) {
  const [slug, setSlug] = useState<string | null>(null);
  const actual = tatuadores.find((t) => t.slug === slug) ?? tatuadores[0];
  if (!actual) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  const selector = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Agenda de">
      {tatuadores.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={t.id === actual.id}
          onClick={() => setSlug(t.slug)}
          className="flex items-center gap-2 rounded-full border border-borde px-4 py-2 text-sm font-semibold aria-pressed:border-texto aria-pressed:bg-elevada"
        >
          <span className="size-2.5 rounded-sm" style={{ background: colorDe(t) }} />
          {t.nombre}
        </button>
      ))}
    </div>
  );
  return <Escritorio key={actual.id} yo={actual} mostrador={selector} responsable={responsable} />;
}

/** Alguna consulta de la sesión falló (red, servidor): no se sabe de quién es la cuenta. */
export function SinComprobar() {
  return (
    <>
      <Cabecera derecha={<Salir />} />
      <main className="gutter mx-auto flex max-w-lg flex-col items-start gap-3 py-10">
        <h1 className="font-display text-2xl">No se pudo comprobar tu cuenta</h1>
        <p className="text-tenue">Revisa la conexión y vuelve a intentarlo.</p>
        <button type="button" onClick={() => location.reload()} className="atardecer rounded-xl px-5 py-3 font-semibold text-noche">
          Reintentar
        </button>
      </main>
    </>
  );
}

export function Salir() {
  return (
    <button type="button" onClick={() => supabase().auth.signOut()} className="rounded-full border border-borde shrink-0 px-3 py-1.5 font-semibold hover:border-tenue">
      Cerrar sesión
    </button>
  );
}

function Escritorio({ yo, mostrador, responsable = false }: { yo: Tatuador; mostrador?: React.ReactNode; responsable?: boolean }) {
  const esMostrador = Boolean(mostrador);
  const soloLectura = useContext(SoloLectura);
  const ahora = new Date();
  const [vista, setVista] = useState<'agenda' | 'clientes' | 'facturacion' | 'horario'>('agenda');
  const [ficha, setFicha] = useState<string | null>(null);
  const { id: estudioId } = useEstudio();
  const { horarios, cierres, recargar: recargarHorario } = useHorarios(estudioId, true);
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

  // La agenda y las solicitudes se vuelven a pedir al volver a la app y cada 30 s mientras está a la vista,
  // para que lo nuevo (una solicitud de la web, un cambio desde otro móvil) salga sin cerrarla.
  const [refresco, setRefresco] = useState(0);
  useEffect(() => {
    const pedir = () => { if (document.visibilityState === 'visible') setRefresco((v) => v + 1); };
    document.addEventListener('visibilitychange', pedir);
    window.addEventListener('focus', pedir);
    const cada = window.setInterval(pedir, 30_000);
    return () => { document.removeEventListener('visibilitychange', pedir); window.removeEventListener('focus', pedir); window.clearInterval(cada); };
  }, []);

  useEffect(() => {
    const { desde, hasta } = rangoVisible(anio, mes);
    const sb = supabase();
    // Cada tatuador ve solo su agenda.
    sb.from('reservas').select('*').eq('tatuador_id', yo.id).gte('fecha', desde).lte('fecha', hasta).order('inicio')
      .then(({ data }) => setMias((data as Reserva[]) ?? []));
    sb.from('solicitudes').select('*').eq('tatuador_id', yo.id).eq('estado', 'pendiente').order('created_at')
      .then(({ data }) => setSolicitudes((data as Solicitud[]) ?? []));
  }, [anio, mes, version, refresco, yo.id]);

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
      <Cabecera derecha={<Salir />} />
      <main className="gutter mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-8 pt-2 pb-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="flex items-center gap-3 font-display text-3xl">
            <span className="size-3.5 rounded" style={{ background: colorDe(yo) }} />
            {esMostrador ? `Agenda de ${yo.nombre}` : `Hola, ${yo.nombre}`}
          </h1>
          <span className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-tenue">
            <a href={`/${yo.slug}/`} className="hover:text-texto">
              {esMostrador ? 'Ver su agenda pública →' : 'Ver mi agenda pública →'}
            </a>
            <Link href="/panel/qr/" className="hover:text-texto">Cartel QR →</Link>
          </span>
        </div>
        {esMostrador ? (
          <div className="flex flex-col gap-2 rounded-2xl border border-borde bg-superficie p-4">
            {soloLectura ? (
              <p className="text-sm"><b>Soporte de Calco.</b> <span className="text-tenue">Ves el panel como el mostrador, sin poder cambiar nada.</span></p>
            ) : responsable ? (
              <p className="text-sm"><b>Responsable.</b> <span className="text-tenue">Gestionas la agenda de cada tatuador y, en «Ajustes», los datos del estudio.</span></p>
            ) : (
              <p className="text-sm"><b>Mostrador.</b> <span className="text-tenue">Gestionas citas, clientes, consentimientos y cobros de cada tatuador. Su facturación es solo suya.</span></p>
            )}
            {mostrador}
          </div>
        ) : null}

        <div className="flex w-full gap-0.5 overflow-x-auto rounded-full border border-borde p-1 sm:w-auto sm:gap-1 sm:self-start" role="tablist" aria-label="Secciones del panel">
          {([['agenda', 'Agenda'], ['clientes', 'Clientes'], ['facturacion', 'Facturación'], ['horario', 'Ajustes']] as const).filter(([id]) => !(esMostrador && !responsable && id === 'facturacion')).map(([id, nombre]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={vista === id}
              onClick={() => setVista(id)}
              className="flex-1 shrink-0 rounded-full px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-tenue hover:text-texto aria-selected:bg-elevada aria-selected:text-texto sm:flex-none sm:px-4"
            >
              {nombre}
              {id === 'agenda' && solicitudes.length ? (
                <span className="atardecer ml-1.5 rounded-full px-1.5 text-xs text-noche">{solicitudes.length}</span>
              ) : null}
            </button>
          ))}
        </div>

        {vista === 'clientes' ? (
          <div className="flex flex-col gap-8">
            <TarjetasRegalo />
            <Clientes yo={yo} publicar={!esMostrador} abierto={ficha} onAbrir={setFicha} version={version} onCambio={recargar} />
          </div>
        ) : vista === 'horario' ? (
          <div className="flex flex-col gap-8">
            {responsable ? <AjustesEstudio /> : null}
            {soloLectura ? null : <InstalarApp />}
            {soloLectura ? null : <AvisosApp />}
            {esMostrador ? null : <AjusteBizum yo={yo} />}
            {esMostrador ? null : <AvisosTelegram />}
            <fieldset disabled={soloLectura} className="contents">
              <EditorHorario yo={yo} horarios={horarios} cierres={cierres} onCambio={recargarHorario} />
            </fieldset>
          </div>
        ) : vista === 'facturacion' ? (
          <Facturacion
            yo={yo} anio={anio} mes={mes} onMes={cambiarMes} version={version} onCambio={irA}
            editar={(r, cerrar) => <EditarReserva r={r} onHecho={(fecha) => { cerrar(); if (fecha) irA(fecha); }} />}
          />
        ) : (
          <>
            {soloLectura ? null : <InstalarApp compacto />}
            {soloLectura ? null : <AvisosApp compacto />}
            {esMostrador ? null : <AvisosTelegram compacto />}
            <fieldset disabled={soloLectura} className="contents">
              <Solicitudes solicitudes={solicitudes} onCambio={recargar} />
              <Seguimiento yo={yo} version={version} onCambio={recargar} />
            </fieldset>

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
                    Este día lo tienes cerrado: los clientes no pueden pedir cita.{soloLectura ? '' : ' Tú sí puedes apuntar una si quieres.'}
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
                  reservas={todas.filter((r) => r.fecha === dia)}
                  onCambio={irA}
                  onMover={(r) => { setHoja(false); setMover(r); }}
                  onFicha={(id) => { setHoja(false); setFicha(id); setVista('clientes'); window.scrollTo({ top: 0 }); }}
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
  const caja = useRef<HTMLDivElement>(null);
  // Al abrirse, el foco entra en la hoja (teclado y lector de pantalla); al cerrarse, vuelve a donde estaba.
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    caja.current?.focus();
    return () => previo?.focus();
  }, []);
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
      <div ref={caja} tabIndex={-1} className="hoja relative flex max-h-[88dvh] outline-none w-full flex-col gap-5 overflow-y-auto rounded-t-3xl border border-borde bg-superficie px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-3xl sm:pt-5">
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
      p_forma: f.get('forma'),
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

      {modo === 'dar' ? (
        <form onSubmit={darCita} className="flex flex-col gap-3 rounded-xl bg-noche p-3">
          <CamposHorario fecha={s.fecha_preferida ?? hoy()} prefijo={`s-${s.id}`} />
          <CamposPago prefijo={`s-${s.id}`} conSenal />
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

function ReservasDelDia({ tatuador, mia, reservas, onCambio, onMover, onFicha }: {
  tatuador: Tatuador; mia: boolean; reservas: Reserva[]; onCambio: (fecha?: string) => void;
  onMover?: (r: Reserva) => void; onFicha?: (clienteId: string) => void;
}) {
  const [borrar, setBorrar] = useState<string | null>(null);
  const [editar, setEditar] = useState<string | null>(null);
  const soloLectura = useContext(SoloLectura);

  async function confirmarBorrado(id: string) {
    await supabase().from('reservas').delete().eq('id', id);
    setBorrar(null);
    onCambio();
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 font-semibold">
        <span className="size-2.5 rounded-sm" style={{ background: colorDe(tatuador) }} />
        {tatuador.nombre}
      </h3>
      {reservas.length ? (
        <ul className="flex flex-col gap-2">
          {reservas.map((r) => editar === r.id ? (
            <li key={r.id} className="rounded-lg bg-noche p-3" style={{ borderLeft: `3px solid ${colorDe(tatuador)}` }}>
              <EditarReserva r={r} onHecho={(fecha) => { setEditar(null); if (fecha) onCambio(fecha); }} />
            </li>
          ) : (
            <li key={r.id} className="flex flex-col gap-1.5 rounded-lg bg-noche px-3 py-2.5 text-sm" style={{ borderLeft: `3px solid ${colorDe(tatuador)}` }}>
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
              {r.cliente || r.cliente_id ? (
                <span className="flex items-center justify-between gap-3">
                  <span>{r.cliente}</span>
                  {mia && r.cliente_id && onFicha ? (
                    <button type="button" onClick={() => onFicha(r.cliente_id!)} className="shrink-0 text-xs font-semibold underline underline-offset-2">Ficha del cliente</button>
                  ) : null}
                </span>
              ) : null}
              {mia && r.contacto ? <EnlacesContacto contacto={r.contacto} /> : null}
              {r.nota ? <span className="text-tenue whitespace-pre-line">{r.nota}</span> : null}
              {mia ? <FotosReferencia rutas={r.fotos} /> : null}
              {mia ? <EtiquetaPago r={r} /> : null}
              {mia ? <Recordatorio r={r} tatuador={tatuador} /> : null}
              {mia ? <EnviarCuidados r={r} tatuador={tatuador} onHecho={() => onCambio()} /> : null}
              {mia ? <SenalBizum r={r} tatuador={tatuador} onHecho={() => onCambio()} /> : null}
              {mia ? <AccionesPago r={r} onHecho={() => onCambio()} /> : null}
              {mia ? <ConsentimientoCita r={r} tatuador={tatuador} /> : null}
              {mia ? <HistorialPagos key={`${r.id}-${r.entregado_cents}`} r={r} tatuador={tatuador} onCambio={() => onCambio()} /> : null}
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
    const { reserva, senal, forma } = datos;
    const sb = supabase();
    const { data, error } = await sb.from('reservas').insert({ ...reserva, tatuador_id: yo.id }).select('id').single();
    if (!error && senal > 0) {
      await sb.from('pagos').insert({ reserva_id: data.id, tatuador_id: yo.id, importe_cents: senal, forma });
    }
    setEnviando(false);
    if (error) return setError(mensajeError(error.code));
    onCreada(reserva.fecha);
  }

  return (
    <form onSubmit={crear} className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Nueva reserva</h3>
      <CamposReserva prefijo="nueva" fecha={dia} conSenal />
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
    const { error } = await supabase().from('reservas').update(datos.reserva).eq('id', r.id);
    setEnviando(false);
    if (error) return setError(mensajeError(error.code));
    onHecho(datos.reserva.fecha);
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

function CamposReserva({ prefijo, fecha, r, conSenal }: { prefijo: string; fecha: string; r?: Reserva; conSenal?: boolean }) {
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
      <CamposPago prefijo={prefijo} precio={r?.precio_cents} entregado={r?.entregado_cents} conSenal={conSenal} />
    </>
  );
}

/** Datos de una reserva desde su formulario, o el mensaje de error. */
function leerReserva(f: FormData) {
  const todo = f.get('todo') === 'on';
  const precio = aCents(f.get('precio'));
  const senal = aCents(f.get('entregado')) ?? 0;
  if (Number.isNaN(precio) || Number.isNaN(senal)) return ERROR_IMPORTE;
  const reserva = {
    fecha: String(f.get('fecha')),
    inicio: todo ? '00:00' : String(f.get('inicio')),
    fin: todo ? '24:00' : String(f.get('fin')),
    cliente: String(f.get('cliente') ?? '').trim(),
    contacto: String(f.get('contacto') ?? '').trim(),
    nota: String(f.get('nota') ?? '').trim(),
    precio_cents: precio,
  };
  // La señal de una cita nueva se apunta como pago, con su forma.
  return { reserva, senal, forma: f.get('forma') };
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

/** Precio y, en una cita nueva, la señal con su forma. En una cita ya hecha, lo entregado sale de sus pagos. */
function CamposPago({ prefijo, precio, entregado = 0, conSenal }: { prefijo: string; precio?: number | null; entregado?: number; conSenal?: boolean }) {
  const inicial = (c?: number | null) => (c ? String(c / 100).replace('.', ',') : '');
  const [p, setP] = useState(inicial(precio));
  const [e, setE] = useState('');
  const pc = aCents(p);
  const ec = conSenal ? aCents(e) ?? 0 : entregado;
  const cuentaValida = pc !== null && !Number.isNaN(pc) && !Number.isNaN(ec);
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Precio del tatuaje (€)
          <input id={`${prefijo}-precio`} name="precio" inputMode="decimal" placeholder="Ej.: 200" value={p} onChange={(ev) => setP(ev.target.value)} className="campo" />
        </label>
        {conSenal ? (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Señal (€)
            <input id={`${prefijo}-entregado`} name="entregado" inputMode="decimal" placeholder="Ej.: 50" value={e} onChange={(ev) => setE(ev.target.value)} className="campo" />
          </label>
        ) : (
          <span className="flex flex-col gap-1 text-sm font-semibold">
            Ya ha entregado
            <span className="py-2.5 font-normal tabular-nums">{euros(entregado)}</span>
          </span>
        )}
      </div>
      {conSenal && ec > 0 ? <CampoForma prefijo={prefijo} /> : null}
      {cuentaValida ? (
        <p className="flex justify-between rounded-lg bg-elevada px-3 py-2 text-sm tabular-nums" aria-live="polite">
          <span className="text-tenue">{euros(pc)} − {euros(ec)}</span>
          <span className="font-semibold">
            {ec >= pc ? 'Pagado entero' : `Falta por cobrar: ${euros(pc - ec)}`}
          </span>
        </p>
      ) : null}
      {conSenal ? null : <p className="text-xs text-tenue">Los pagos se apuntan con «+ Ha dado más» o «✓ Pagado», y se quitan desde «Ver pagos».</p>}
    </div>
  );
}

/** Abre el WhatsApp del cliente con el recordatorio de la cita ya escrito. */
function Recordatorio({ r, tatuador }: { r: Reserva; tatuador: Tatuador }) {
  const estudio = useEstudio();
  const soloLectura = useContext(SoloLectura);
  const wa = numeroWhatsapp(r.contacto);
  if (soloLectura || !wa || r.fecha < hoy()) return null;
  const cuando = esTodoElDia(r) ? `el ${diaLargo(r.fecha).toLowerCase()}` : `el ${diaLargo(r.fecha).toLowerCase()} a las ${r.inicio.slice(0, 5)}`;
  const texto =
    `Hola${r.cliente ? ` ${r.cliente.split(' ')[0]}` : ''}, te recordamos tu cita en ${estudio.nombre} ${cuando} con ${tatuador.nombre}. ` +
    `${estudio.direccion ? `Estamos en ${estudio.direccion}. ` : ''}Si necesitas cambiarla, avísanos por aquí; recuerda que si cancelas, la señal no se devuelve. ¡Te esperamos!`;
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
