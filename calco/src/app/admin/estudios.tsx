'use client';

import { useCallback, useEffect, useState } from 'react';
import { deIso, hoy, iso } from '@/lib/fechas';
import { supabase } from '@/lib/supabase';
import { Claves } from '@/components/claves';
import { crearCuenta, type Clave } from '@/lib/cuentas';
import { Alta } from './alta';

type TatuadorAdmin = { id: string; nombre: string; slug: string; alta: string; baja: string | null };
export type EstudioAdmin = {
  id: string; subdominio: string; nombre: string; activo: boolean; notas: string | null;
  facturables: number; cuota_cents: number; soporte_hasta: string | null; tatuadores: TatuadorAdmin[];
};

// La cuota es un importe de factura: siempre con céntimos («39,00 €»), al contrario que euros().
const formatoCuota = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });
const cuota = (cents: number) => formatoCuota.format(cents / 100);
const fecha = (f: string) => deIso(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
/** Fin del mes ya pagado: el próximo día del mes en que se dio de alta (si fue el 31 y el mes es corto, el último día). */
function finDeCiclo(alta: string) {
  const dia = deIso(alta).getDate();
  const t = deIso(hoy());
  for (let m = 0; m < 2; m++) {
    const ultimo = new Date(t.getFullYear(), t.getMonth() + m + 1, 0).getDate();
    const c = new Date(t.getFullYear(), t.getMonth() + m, Math.min(dia, ultimo));
    if (c > t) return iso(c);
  }
  return hoy();
}
const mesActual = () => hoy().slice(0, 7);

/**
 * El mensaje de un error de RPC: con código, lo rechazó la base de datos; sin él, no llegó.
 * 23505 y 23514 son del subdominio al guardar o crear un estudio, y del slug al dar de alta un tatuador.
 */
export function errorRpc(error: { code?: string; message: string }, de: 'estudio' | 'tatuador' = 'estudio') {
  if (error.code === '23505') return de === 'estudio' ? 'Ese subdominio ya lo usa otro estudio' : 'Ese slug ya lo usa otro tatuador del estudio';
  if (error.code === '23514') return de === 'estudio' ? 'Subdominio no válido o reservado' : 'Slug no válido o reservado';
  return error.code ? error.message : 'No llegó al servidor. Revisa la conexión y vuelve a intentarlo.';
}

/** Lista de estudios con la cuota del mes elegido, su edición y el alta de estudios nuevos. */
export function Estudios() {
  const [mes, setMes] = useState(mesActual);
  const [estudios, setEstudios] = useState<EstudioAdmin[] | null>(null);
  const [sinCargar, setSinCargar] = useState(false);
  const [alta, setAlta] = useState(false);
  const cargar = useCallback(() => {
    supabase().rpc('admin_estudios', { p_mes: `${mes}-01` }).then(({ data, error }) => {
      setSinCargar(Boolean(error));
      if (!error) setEstudios(data as EstudioAdmin[]);
    });
  }, [mes]);
  useEffect(cargar, [cargar]);
  const total = (estudios ?? []).reduce((t, e) => t + e.cuota_cents, 0);

  return (
    <section aria-labelledby="t-estudios" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="t-estudios" className="font-display text-lg">Estudios</h2>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Cuota de
          <input id="mes" type="month" required value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} className="campo" />
        </label>
      </div>

      {alta ? <Alta onCambio={cargar} onCerrar={() => setAlta(false)} /> : (
        <button type="button" onClick={() => setAlta(true)} className="self-start rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue">
          Nuevo estudio
        </button>
      )}

      {sinCargar ? <p role="alert" className="text-sm text-aviso">No se pudo cargar la lista. Revisa la conexión y recarga la página.</p>
        : !estudios ? <p className="text-sm text-tenue">Cargando…</p>
        : !estudios.length ? <p className="text-sm text-tenue">Todavía no hay estudios.</p>
        : (
          <>
            <ul className="flex flex-col gap-3">
              {estudios.map((e) => <li key={e.id}><TarjetaEstudio e={e} onCambio={cargar} /></li>)}
            </ul>
            <div className="flex items-baseline justify-between gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
              <span className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Total del mes</span>
              <span className="font-display text-2xl tabular-nums">{cuota(total)}</span>
            </div>
            <p className="text-xs text-tenue">Sin IVA. Cuenta cada tatuador que estuvo de alta algún día del mes.</p>
          </>
        )}
    </section>
  );
}

function TarjetaEstudio({ e, onCambio }: { e: EstudioAdmin; onCambio: () => void }) {
  const [editando, setEditando] = useState(false);
  const [claves, setClaves] = useState<Clave[]>([]);
  const soporte = e.soporte_hasta && new Date(e.soporte_hasta) > new Date();
  const enlaceSoporte = location.hostname === 'localhost' ? `/panel/?estudio=${e.subdominio}` : `https://${e.subdominio}.calco.app/panel/`;
  const t = `t-estudio-${e.id}`;
  const enlace = 'rounded-full border border-borde px-3 py-1.5 text-xs font-semibold hover:border-tenue';

  return (
    <article aria-labelledby={t} className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-col">
          <h3 id={t} className="font-semibold">{e.nombre}</h3>
          <span className="text-sm break-all text-tenue">{e.subdominio}.calco.app</span>
        </div>
        <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${e.activo ? 'border-ok/50 text-ok' : 'border-borde text-tenue'}`}>
          {e.activo ? 'Activo' : 'Inactivo'}
        </span>
      </div>
      <p className="text-sm tabular-nums">
        {e.facturables} tatuador{e.facturables === 1 ? '' : 'es'} facturable{e.facturables === 1 ? '' : 's'} · <span className="font-semibold">{cuota(e.cuota_cents)}</span>
      </p>
      {e.notas ? <p className="text-sm whitespace-pre-line text-tenue">{e.notas}</p> : null}
      <Claves claves={claves} />
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-expanded={editando} onClick={() => setEditando(!editando)} className={enlace}>
          {editando ? 'Cerrar' : 'Editar'}
        </button>
        {soporte ? <a href={enlaceSoporte} className={enlace}>Entrar en soporte</a> : null}
        <a href={`/admin/exportar/?e=${e.id}`} className={enlace}>Exportar y borrar</a>
      </div>
      <BajaDelEstudio e={e} onCambio={onCambio} />
      {editando ? (
        <div className="flex flex-col gap-5 border-t border-borde pt-4">
          <DatosEstudio e={e} onCambio={onCambio} />
          <Tatuadores e={e} onCambio={onCambio} onClave={(c) => setClaves((x) => [...x, c])} />
          <NuevaCuenta e={e} onClave={(c) => setClaves((x) => [...x, c])} />
        </div>
      ) : null}
    </article>
  );
}

/** Baja de todo el estudio al vencer el mes pagado (contado desde el alta más antigua de sus tatuadores). */
function BajaDelEstudio({ e, onCambio }: { e: EstudioAdmin; onCambio: () => void }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const vivos = e.tatuadores.filter((t) => !t.baja || t.baja > hoy());
  if (!vivos.length) return null;
  const dia = finDeCiclo(e.tatuadores.map((t) => t.alta).sort()[0]);

  async function dar() {
    if (!confirm(`¿Dar de baja a todo el estudio el ${fecha(dia)}? Hasta ese día seguirá funcionando.`)) return;
    setOcupado(true);
    setError('');
    const { error } = await supabase().rpc('admin_estudio_baja', { p_estudio: e.id, p_baja: dia });
    setOcupado(false);
    if (error) return setError(errorRpc(error));
    onCambio();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <button type="button" onClick={dar} disabled={ocupado} className="self-start rounded-full border border-aviso/60 px-3 py-1.5 text-xs font-semibold text-aviso disabled:opacity-60">
        {ocupado ? 'Dando de baja…' : `Baja del estudio a fin de mes (${fecha(dia)})`}
      </button>
      {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
    </div>
  );
}

function DatosEstudio({ e, onCambio }: { e: EstudioAdmin; onCambio: () => void }) {
  const [error, setError] = useState('');
  const [guardado, setGuardado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function guardar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    setGuardando(true);
    setError('');
    setGuardado(false);
    const { error } = await supabase().rpc('admin_estudio_guardar', {
      p_estudio: e.id, p_subdominio: String(f.get('subdominio')), p_activo: f.get('activo') === 'on', p_notas: String(f.get('notas')).trim() || null,
    });
    setGuardando(false);
    if (error) return setError(errorRpc(error));
    setGuardado(true);
    onCambio();
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Subdominio
        <input name="subdominio" required defaultValue={e.subdominio} autoCapitalize="none" autoComplete="off" className="campo" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input name="activo" type="checkbox" defaultChecked={e.activo} className="size-5 shrink-0 accent-[var(--color-rosa)]" />
        Activo
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Notas
        <textarea name="notas" rows={2} defaultValue={e.notas ?? ''} className="campo" />
      </label>
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      {guardado ? <p role="status" className="text-sm text-ok">Guardado</p> : null}
      <button type="submit" disabled={guardando} className="atardecer self-start rounded-xl px-5 py-2.5 font-semibold text-noche disabled:opacity-60">
        {guardando ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </form>
  );
}

function Tatuadores({ e, onCambio, onClave }: { e: EstudioAdmin; onCambio: () => void; onClave: (c: Clave) => void }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [bajando, setBajando] = useState<string | null>(null);

  async function baja(ev: React.FormEvent<HTMLFormElement>, id: string) {
    ev.preventDefault();
    setOcupado(true);
    setError('');
    const { error } = await supabase().rpc('admin_tatuador_baja', { p_tatuador: id, p_baja: String(new FormData(ev.currentTarget).get('baja')) });
    setOcupado(false);
    if (error) return setError(errorRpc(error));
    setBajando(null);
    onCambio();
  }

  async function anadir(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const f = new FormData(form);
    const email = String(f.get('email')).trim();
    setOcupado(true);
    setError('');
    const { data, error } = await supabase().rpc('admin_tatuador_alta', { p_estudio: e.id, p_nombre: String(f.get('nombre')), p_slug: String(f.get('slug')) });
    if (error) {
      setOcupado(false);
      return setError(errorRpc(error, 'tatuador'));
    }
    form.reset();
    onCambio();
    if (email) {
      const r = await crearCuenta({ estudio_id: e.id, email, rol: 'tatuador', tatuador_id: data as string });
      if (typeof r === 'string') setError(`El tatuador está dado de alta, pero su cuenta no: ${r}`);
      else onClave(r);
    }
    setOcupado(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Tatuadores</h4>
      {e.tatuadores.length ? (
        <ul className="flex flex-col divide-y divide-borde rounded-xl border border-borde">
          {e.tatuadores.map((x) => (
            <li key={x.id} className="flex flex-col gap-2 px-3 py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="font-semibold">{x.nombre}</span> <span className="text-tenue">/{x.slug}/</span>
                  <span className="block text-xs text-tenue">Alta {fecha(x.alta)}{x.baja ? ` · Baja ${fecha(x.baja)}` : ''}</span>
                </span>
                {!x.baja && bajando !== x.id ? (
                  <button type="button" onClick={() => setBajando(x.id)} className="rounded-full border border-borde px-3 py-1.5 text-xs font-semibold hover:border-tenue">
                    Dar de baja
                  </button>
                ) : null}
              </div>
              {bajando === x.id ? (
                <form onSubmit={(ev) => baja(ev, x.id)} className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1 text-xs font-semibold">
                    Fecha de baja
                    <input name="baja" type="date" required defaultValue={finDeCiclo(x.alta)} className="campo" />
                  </label>
                  <p className="basis-full text-xs text-tenue">Por defecto, al vencer el mes pagado ({fecha(finDeCiclo(x.alta))}). Cambia la fecha para otra.</p>
                  <button type="submit" disabled={ocupado} className="rounded-xl border border-aviso/60 px-3 py-2.5 text-sm font-semibold text-aviso disabled:opacity-60">
                    Confirmar la baja
                  </button>
                  <button type="button" onClick={() => setBajando(null)} className="px-2 py-2.5 text-sm font-semibold text-tenue">Cancelar</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-tenue">Sin tatuadores.</p>}
      <form onSubmit={anadir} className="grid gap-2 sm:grid-cols-3 [&>*]:min-w-0">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Nombre
          <input name="nombre" required className="campo" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Slug (su web)
          <input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" autoCapitalize="none" autoComplete="off" placeholder="ana" className="campo" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Correo (opcional)
          <input name="email" type="email" autoComplete="off" className="campo" />
        </label>
        <button type="submit" disabled={ocupado} className="justify-self-start rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue disabled:opacity-60 sm:col-span-3">
          Añadir tatuador
        </button>
      </form>
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
    </div>
  );
}

function NuevaCuenta({ e, onClave }: { e: EstudioAdmin; onClave: (c: Clave) => void }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [rol, setRol] = useState('responsable');
  // Tatuadores que ya tienen cuenta: no se ofrecen. Si la lista no llega, no se ofrece ninguno.
  const [conCuenta, setConCuenta] = useState<string[] | null>(null);
  const [sinCuentas, setSinCuentas] = useState(false);
  const cargarCuentas = useCallback(() => {
    supabase().rpc('cuentas_estudio', { p_estudio: e.id }).then(({ data, error }) => {
      setSinCuentas(Boolean(error));
      if (!error) setConCuenta(((data as { tatuador_id: string | null }[] | null) ?? []).flatMap((c) => (c.tatuador_id ? [c.tatuador_id] : [])));
    });
  }, [e.id]);
  useEffect(cargarCuentas, [cargarCuentas]);
  const activos = conCuenta ? e.tatuadores.filter((t) => (!t.baja || t.baja > hoy()) && !conCuenta.includes(t.id)) : [];

  async function crear(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    const f = new FormData(form);
    setOcupado(true);
    setError('');
    const tatuador = rol === 'tatuador' ? { tatuador_id: String(f.get('tatuador')) } : {};
    const r = await crearCuenta({ estudio_id: e.id, email: String(f.get('email')).trim(), rol, ...tatuador });
    setOcupado(false);
    if (typeof r === 'string') return setError(r);
    form.reset();
    setRol('responsable');
    onClave(r);
    cargarCuentas();
  }

  return (
    <form onSubmit={crear} className="flex flex-col gap-3">
      <h4 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Cuentas</h4>
      <div className={`grid gap-2 [&>*]:min-w-0 ${rol === 'tatuador' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Correo
          <input name="email" type="email" required autoComplete="off" className="campo" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Rol
          <select name="rol" value={rol} onChange={(ev) => setRol(ev.target.value)} className="campo">
            <option value="responsable">Responsable</option>
            <option value="recepcion">Recepción</option>
            {activos.length ? <option value="tatuador">Tatuador</option> : null}
          </select>
        </label>
        {rol === 'tatuador' ? (
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Tatuador
            <select name="tatuador" required className="campo">
              {activos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
            </select>
          </label>
        ) : null}
      </div>
      {sinCuentas ? <p role="alert" className="text-sm text-aviso">No se pudo saber qué tatuadores tienen ya cuenta: recarga la página para crear la de un tatuador.</p> : null}
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <button type="submit" disabled={ocupado} className="self-start rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue disabled:opacity-60">
        Añadir cuenta
      </button>
    </form>
  );
}
