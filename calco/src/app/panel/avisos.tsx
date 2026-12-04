'use client';

import { useCallback, useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { supabase } from '@/lib/supabase';

type Estado = { bot: string | null; conectado: boolean | null; enlace: string | null };

function useEstadoTelegram() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const cargar = useCallback(() => {
    supabase().rpc('telegram_estado').then(({ data }) => setEstado((data as Estado) ?? { bot: null, conectado: null, enlace: null }));
  }, []);
  useEffect(cargar, [cargar]);
  return { estado, cargar };
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Tatuador: conectar su Telegram para recibir las solicitudes nuevas. */
export function AvisosTelegram(props: { compacto?: boolean }) {
  return conModulo(useEstudio(), 'telegram') ? <Telegram {...props} /> : null;
}

function Telegram({ compacto = false }: { compacto?: boolean }) {
  const { estado, cargar } = useEstadoTelegram();
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState('');

  async function comprobar() {
    setBuscando(true);
    setError('');
    const sb = supabase();
    // Telegram tarda unos segundos en entregar el «Iniciar»: se pregunta varias veces.
    for (let intento = 0; intento < 5; intento++) {
      const { data: peticion, error } = await sb.rpc('telegram_buscar');
      if (error) {
        setBuscando(false);
        return setError('No se pudo comprobar. Inténtalo de nuevo en unos segundos.');
      }
      for (let i = 0; i < 5; i++) {
        await esperar(800);
        const { data } = await sb.rpc('telegram_comprobar', { p_peticion: peticion });
        if (data === 'conectado') {
          setBuscando(false);
          return cargar();
        }
        if (data === 'no_encontrado') break;
      }
      await esperar(1500);
    }
    setBuscando(false);
    setError('No encuentro tu mensaje. Abre el bot con el botón 1, pulsa «Iniciar» y vuelve a probar.');
  }

  async function desconectar() {
    await supabase().rpc('telegram_desconectar');
    cargar();
  }

  if (!estado) return null;
  if (compacto && (estado.conectado || !estado.bot)) return null;

  return (
    <section aria-labelledby="t-telegram" className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="t-telegram" className="font-display text-lg">Avisos por Telegram</h2>
        <p className="text-sm text-tenue">
          {estado.conectado
            ? 'Conectado. Cada solicitud de cita nueva te llega al momento por Telegram.'
            : 'Recibe cada solicitud de cita nueva en tu Telegram, al momento.'}
        </p>
      </div>
      {!estado.bot ? (
        <p className="text-sm text-tenue">La administración del estudio todavía no ha activado los avisos.</p>
      ) : estado.conectado ? (
        <button type="button" onClick={desconectar} className="self-start text-sm text-tenue underline underline-offset-2">
          Dejar de recibir avisos
        </button>
      ) : (
        <div className="flex flex-col gap-2">
          <a href={estado.enlace ?? '#'} target="_blank" rel="noreferrer" className="atardecer rounded-xl px-4 py-3 text-center text-sm font-semibold text-noche">
            1. Abrir Telegram y pulsar «Iniciar»
          </a>
          <button type="button" onClick={comprobar} disabled={buscando} className="rounded-xl border border-borde px-4 py-3 text-sm font-semibold hover:border-tenue disabled:opacity-60">
            {buscando ? 'Comprobando…' : '2. Ya lo he hecho'}
          </button>
          {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
        </div>
      )}
    </section>
  );
}
