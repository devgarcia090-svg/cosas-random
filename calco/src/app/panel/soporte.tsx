'use client';

import { createContext, useEffect, useRef, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { supabase } from '@/lib/supabase';

/** true en el modo soporte de Calco: el panel se ve sin botones para escribir (la base de datos tampoco deja). */
export const SoloLectura = createContext(false);

/** «las 14:30» si es hoy; si no, «el jueves 6 de diciembre a las 14:30». */
export function hastaCuando(iso: string) {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return `las ${hora}`;
  return `el ${d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} a las ${hora}`;
}

/**
 * La administración de Calco entra en el panel de un estudio: soporte_entrar() apunta la entrada (una sola vez, al abrir)
 * y da hasta cuándo dura el permiso. undefined = comprobando; null = sin permiso; 'error' = no llegó;
 * 'caducado' = el permiso se acabó o se retiró con el panel abierto.
 */
export function useEntradaSoporte(estudioId: string) {
  const [hasta, setHasta] = useState<string | null | 'error' | 'caducado'>();
  const pedida = useRef(false);
  useEffect(() => {
    if (pedida.current) return;
    pedida.current = true;
    supabase().rpc('soporte_entrar', { p_estudio: estudioId })
      .then(({ data, error }) => setHasta(error ? 'error' : ((data as string | null) ?? null)));
  }, [estudioId]);
  const abierto = Boolean(hasta && hasta !== 'error' && hasta !== 'caducado');
  // Al llegar la hora, caducado. Antes, soporte_vigente() (no apunta entradas) dice si se ha retirado:
  // al volver a la pestaña y cada 3 minutos. Si no llega, se sigue como estaba.
  useEffect(() => {
    if (!abierto) return;
    const fin = window.setTimeout(() => setHasta('caducado'), Math.max(new Date(hasta!).getTime() - Date.now(), 0));
    const comprobar = () => {
      if (document.visibilityState !== 'visible') return;
      supabase().rpc('soporte_vigente', { p_estudio: estudioId })
        .then(({ data, error }) => { if (!error && data === false) setHasta('caducado'); });
    };
    document.addEventListener('visibilitychange', comprobar);
    const cada = window.setInterval(comprobar, 3 * 60_000);
    return () => { window.clearTimeout(fin); document.removeEventListener('visibilitychange', comprobar); window.clearInterval(cada); };
  }, [abierto, hasta, estudioId]);
  return hasta;
}

export function BandaSoporte({ hasta }: { hasta: string }) {
  return (
    <div role="status" className="sticky top-0 z-30 border-b border-rosa bg-elevada px-4 py-2 text-center text-sm font-semibold">
      Modo soporte de Calco · solo lectura · hasta {hastaCuando(hasta)}
    </div>
  );
}

type Entrada = { id: number; email: string; entrada: string; tipo: 'soporte' | 'exportacion' };

/** Responsable: da (48 h) o retira el permiso de soporte, y ve quién de Calco ha entrado. */
export function PermisoSoporte() {
  const { id } = useEstudio();
  const [hasta, setHasta] = useState<string | null | undefined>();
  const [entradas, setEntradas] = useState<Entrada[] | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const sb = supabase();
    sb.from('estudios').select('soporte_hasta').eq('id', id).single()
      .then(({ data }) => setHasta((data as { soporte_hasta: string | null } | null)?.soporte_hasta ?? null));
    sb.from('soporte_entradas').select('id, email, entrada, tipo').eq('estudio_id', id).order('entrada', { ascending: false })
      .then(({ data }) => setEntradas((data as Entrada[] | null) ?? []));
  }, [id]);

  async function permitir(activar: boolean) {
    setOcupado(true);
    setError('');
    const { data, error } = await supabase().rpc('soporte_permitir', { p_activar: activar });
    setOcupado(false);
    if (error) return setError('No se pudo cambiar el permiso. Revisa la conexión y vuelve a intentarlo.');
    setHasta((data as string | null) ?? null);
  }

  if (hasta === undefined) return null;
  const vigente = hasta && new Date(hasta) > new Date();
  const boton = 'rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue disabled:opacity-60';

  return (
    <section aria-labelledby="t-soporte" className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="t-soporte" className="font-display text-lg">Acceso de soporte</h2>
        <p className="text-sm text-tenue">
          Si necesitas ayuda, Calco puede ver tu panel durante 48 h (agenda, clientes y consentimientos), sin poder cambiar nada.
          Puedes retirar el permiso cuando quieras y cada entrada queda apuntada aquí.
        </p>
      </div>
      {vigente ? (
        <>
          <p className="text-sm"><b>Calco puede ver tu panel hasta {hastaCuando(hasta)}.</b></p>
          <p className="text-sm text-tenue">
            Si lo renuevas, las 48 h cuentan desde ese momento y Calco tiene que volver a entrar: queda otra entrada en el registro.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} onClick={() => permitir(false)} className={`${boton} border-aviso text-aviso`}>Retirar permiso</button>
            <button type="button" disabled={ocupado} onClick={() => permitir(true)} className={boton}>Renovar (48 h desde ahora)</button>
          </div>
        </>
      ) : (
        <button type="button" disabled={ocupado} onClick={() => permitir(true)} className="atardecer self-start rounded-xl px-5 py-2.5 font-semibold text-noche disabled:opacity-60">
          Permitir acceso de soporte (48 h)
        </button>
      )}
      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <section aria-labelledby="t-entradas" className="flex flex-col gap-2">
        <h3 id="t-entradas" className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Entradas de soporte</h3>
        {entradas === null ? null : entradas.length ? (
          <ul className="flex flex-col divide-y divide-borde rounded-xl border border-borde text-sm">
            {entradas.map((e) => (
              <li key={e.id} className="flex flex-wrap justify-between gap-x-3 px-4 py-2.5">
                <span className="min-w-0 break-all">{e.email}{e.tipo === 'exportacion' ? ' · exportó los datos' : ''}</span>
                <span className="text-tenue tabular-nums">
                  {new Date(e.entrada).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-tenue">Nadie ha entrado.</p>
        )}
      </section>
    </section>
  );
}
