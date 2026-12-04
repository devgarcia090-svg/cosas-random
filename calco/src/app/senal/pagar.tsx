'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { euros } from '@/lib/dinero';
import { diaLargo } from '@/lib/fechas';
import { publico } from '@/lib/supabase';

type Info = { tatuador: string; bizum: string | null; importe_cents: number; fecha: string; inicio: string; fin: string; concepto: string; avisada: boolean; pagada: boolean };

/** Respuesta de la base de datos cuando el estudio está dado de baja, o un enlace de otro estudio (no del de esta web). */
const noDisponible = (d: unknown, subdominio: string) =>
  typeof d === 'object' && d !== null && ((d as { error?: string }).error === 'no_disponible' || (d as { subdominio?: string }).subdominio !== subdominio);

/** Lo que ve el cliente con el enlace de la señal: a qué número, cuánto y con qué concepto, y el botón para avisar. */
export function PagarSenal() {
  const estudio = useEstudio();
  const token = useSearchParams().get('t') ?? '';
  const [cargada, setInfo] = useState<Info | null | 'no' | 'no_disponible'>(null);
  const activo = conModulo(estudio, 'bizum');
  const info = !activo ? 'no_disponible' : token ? cargada : 'no';
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !activo) return;
    publico().rpc('senal_ver', { p_token: token })
      .then(({ data }) => setInfo(noDisponible(data, estudio.subdominio) ? 'no_disponible' : ((data as Info | null) ?? 'no')));
  }, [token, activo, estudio.subdominio]);

  async function avisar() {
    setEnviando(true);
    setError('');
    const { data, error } = await publico().rpc('senal_avisar', { p_token: token });
    setEnviando(false);
    if (error) return setError('No se pudo avisar. Revisa la conexión y vuelve a intentarlo.');
    if (noDisponible(data, estudio.subdominio)) return setInfo('no_disponible');
    setInfo((i) => (i && typeof i === 'object' ? { ...i, avisada: true } : i));
    window.scrollTo({ top: 0 });
  }

  if (info === null) return <p className="text-tenue">Cargando…</p>;
  if (info === 'no_disponible') {
    return <Aviso titulo="Enlace no disponible">Este enlace no se puede abrir en esta web. Habla directamente con el estudio.</Aviso>;
  }
  if (info === 'no' || !info.bizum) {
    return <Aviso titulo="Enlace no válido">Este enlace no existe o está incompleto. Pide al estudio que te lo vuelva a enviar.</Aviso>;
  }
  const cuando = `${diaLargo(info.fecha).toLowerCase()}${info.fin === '24:00:00' ? '' : ` a las ${info.inicio.slice(0, 5)}`}`;
  if (info.pagada) return <Aviso titulo="Señal recibida">{info.tatuador} ya tiene tu señal. ¡Nos vemos el {cuando}!</Aviso>;
  if (info.avisada) {
    return (
      <Aviso titulo="¡Gracias!">
        Ya hemos avisado a {info.tatuador}. Lo comprobará en su banco y te confirmará la cita del {cuando}. {estudio.telefono ? `Si tienes cualquier duda, escríbenos al ${estudio.telefono}.` : null}
      </Aviso>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <span className="atardecer h-1 w-16 rounded-full" />
        <h1 className="font-display text-3xl">Señal por Bizum</h1>
        <p className="text-tenue">Para reservar tu cita del {cuando} con {info.tatuador}. Sin la señal no se guarda el hueco; si cancelas, no se devuelve.</p>
      </div>

      <div className="flex flex-col divide-y divide-borde rounded-2xl border border-borde bg-superficie">
        <Dato k="Importe" v={euros(info.importe_cents)} grande />
        <Dato k="Bizum al número" v={info.bizum} copiar={info.bizum.replace(/\s/g, '')} />
        <Dato k="Concepto" v={info.concepto} copiar={info.concepto} />
      </div>

      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
        <li>Abre la app de tu banco y entra en <b>Bizum → Enviar dinero</b>.</li>
        <li>Pon el número, el importe y el concepto de arriba (con «Copiar» los pegas tal cual).</li>
        <li>Cuando lo hayas enviado, vuelve aquí y pulsa el botón.</li>
      </ol>

      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <button type="button" onClick={avisar} disabled={enviando} className="atardecer rounded-xl px-5 py-3.5 font-semibold text-noche disabled:opacity-60">
        {enviando ? 'Avisando…' : 'Ya he hecho el Bizum'}
      </button>
      <p className="text-xs text-tenue">{[estudio.nombre, estudio.direccion, estudio.telefono].filter(Boolean).join(' · ')}</p>
    </div>
  );
}

function Dato({ k, v, copiar, grande }: { k: string; v: string; copiar?: string; grande?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs font-semibold tracking-wider text-tenue uppercase">{k}</span>
        <span className={grande ? 'font-display text-3xl tabular-nums' : 'text-lg font-semibold tabular-nums'}>{v}</span>
      </div>
      {copiar ? (
        <button type="button" onClick={() => navigator.clipboard.writeText(copiar).then(() => setCopiado(true))}
          className="shrink-0 rounded-full border border-borde px-4 py-2 text-sm font-semibold hover:border-tenue">
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      ) : null}
    </div>
  );
}

function Aviso({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-6" role="status">
      <span className="atardecer h-1 w-16 rounded-full" />
      <h1 className="font-display text-xl">{titulo}</h1>
      <p className="text-tenue">{children}</p>
    </div>
  );
}
