'use client';

import { useCallback, useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { supabase } from '@/lib/supabase';
import { Claves, crearCuenta, type Clave } from '../admin/estudios';

type Cuenta = { user_id: string; email: string; rol: 'responsable' | 'tatuador' | 'recepcion'; tatuador: string | null };
const ROL = { responsable: 'Responsable', tatuador: 'Tatuador', recepcion: 'Recepción' };

/** Responsable: las cuentas del estudio; crea y quita las de recepción (las demás, solo Calco). */
export function CuentasEstudio() {
  const { id } = useEstudio();
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null);
  const [claves, setClaves] = useState<Clave[]>([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(() => {
    supabase().rpc('cuentas_estudio', { p_estudio: id }).then(({ data, error }) => {
      if (error) return setError('No se pudo cargar la lista. Revisa la conexión y recarga la página.');
      setCuentas((data as Cuenta[]) ?? []);
    });
  }, [id]);
  useEffect(cargar, [cargar]);

  async function crear(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = ev.currentTarget;
    setOcupado(true);
    setError('');
    const r = await crearCuenta({ estudio_id: id, email: String(new FormData(form).get('email')).trim(), rol: 'recepcion' });
    setOcupado(false);
    if (typeof r === 'string') return setError(r);
    form.reset();
    setClaves((x) => [...x, r]);
    cargar();
  }

  return (
    <section aria-labelledby="t-cuentas" className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="t-cuentas" className="font-display text-lg">Cuentas del estudio</h2>
        <p className="text-sm text-tenue">Puedes crear y quitar las cuentas de recepción. Las de tatuadores y responsables las gestiona Calco.</p>
      </div>
      {cuentas ? (
        <ul aria-label="Cuentas del estudio" className="flex flex-col divide-y divide-borde rounded-xl border border-borde text-sm">
          {cuentas.map((c) => <FilaCuenta key={c.user_id} c={c} onQuitada={cargar} />)}
        </ul>
      ) : null}
      <Claves claves={claves} />
      <form onSubmit={crear} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Correo de la nueva cuenta de recepción
          <input id="cuenta-recepcion" name="email" type="email" required autoComplete="off" className="campo" />
        </label>
        {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
        <button type="submit" disabled={ocupado} className="self-start rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue disabled:opacity-60">
          Añadir cuenta de recepción
        </button>
      </form>
    </section>
  );
}

function FilaCuenta({ c, onQuitada }: { c: Cuenta; onQuitada: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState('');

  async function quitar() {
    setError('');
    const { error } = await supabase().functions.invoke('cuentas', { body: { accion: 'quitar', user_id: c.user_id } });
    setConfirmar(false);
    if (!error) return onQuitada();
    // Respuesta con error de la función ({error}); si no, no llegó.
    const motivo = await (error.context instanceof Response ? error.context.json().then((j: { error?: string }) => j.error ?? '').catch(() => '') : '');
    setError(motivo || 'No llegó al servidor. Revisa la conexión y vuelve a intentarlo.');
  }

  return (
    <li className="flex flex-col gap-1 px-4 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 break-all">{c.email}</span>
        <span className="flex items-center gap-3 text-xs">
          <span className="text-tenue">{ROL[c.rol]}{c.tatuador ? ` · ${c.tatuador}` : ''}</span>
          {c.rol !== 'recepcion' ? null : confirmar ? (
            <>
              <button type="button" onClick={quitar} className="font-semibold text-aviso">Sí, quitar</button>
              <button type="button" onClick={() => setConfirmar(false)} className="text-tenue">No</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmar(true)} className="text-tenue underline underline-offset-2">Quitar</button>
          )}
        </span>
      </div>
      {error ? <p role="alert" className="text-xs text-aviso">{error}</p> : null}
    </li>
  );
}
