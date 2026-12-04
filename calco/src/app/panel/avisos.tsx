'use client';

import { useCallback, useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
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
export function AvisosTelegram({ compacto = false }: { compacto?: boolean }) {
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

/** Administración: guardar la clave del bot del estudio (una vez). */
export function ConfigurarTelegram() {
  const estudio = useEstudio();
  const { estado, cargar } = useEstadoTelegram();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const token = String(f.get('token')).trim();
    const usuario = String(f.get('usuario')).trim();
    if (!/^\d+:[\w-]{30,}$/.test(token)) return setError('La clave no tiene el formato de BotFather (números, dos puntos y letras).');
    setEnviando(true);
    setError('');
    const { error } = await supabase().rpc('configurar_telegram', { p_token: token, p_usuario: usuario });
    setEnviando(false);
    if (error) return setError('No se pudo guardar. Revisa los datos y vuelve a intentarlo.');
    setAbierto(false);
    cargar();
  }

  if (!estado) return null;
  return (
    <div className="flex flex-col gap-2 border-t border-borde pt-3 text-sm">
      <p>
        <b>Avisos por Telegram:</b>{' '}
        <span className="text-tenue">{estado.bot ? `activados con el bot @${estado.bot}. Cada tatuador lo conecta desde su panel, en «Ajustes».` : 'sin configurar.'}</span>{' '}
        <button type="button" onClick={() => setAbierto((a) => !a)} className="font-semibold underline underline-offset-2">
          {estado.bot ? 'Cambiar bot' : 'Configurar'}
        </button>
      </p>
      {abierto ? (
        <form onSubmit={guardar} className="flex flex-col gap-3 rounded-xl bg-noche p-3">
          <ol className="list-decimal space-y-1 pl-5 text-tenue">
            <li>En Telegram, abre <b className="text-texto">@BotFather</b> y escribe <code>/newbot</code>.</li>
            <li>Ponle un nombre (p. ej. «{estudio.nombre_corto} Avisos») y un usuario que acabe en «bot» (p. ej. «{estudio.nombre_corto.replace(/\s/g, '')}AvisosBot»).</li>
            <li>BotFather te da una clave larga. Cópiala y pégala aquí con el usuario del bot.</li>
          </ol>
          <label className="flex flex-col gap-1 font-semibold">
            Usuario del bot
            <input id="tg-usuario" name="usuario" required placeholder={`${estudio.nombre_corto.replace(/\s/g, '')}AvisosBot`} className="campo" />
          </label>
          <label className="flex flex-col gap-1 font-semibold">
            Clave del bot
            <input id="tg-token" name="token" type="password" required autoComplete="off" placeholder="123456789:AA…" className="campo" />
          </label>
          <p className="text-xs text-tenue">La clave se guarda en la base de datos y no se puede volver a ver desde la web.</p>
          {error ? <p role="alert" className="text-aviso">{error}</p> : null}
          <button type="submit" disabled={enviando} className="atardecer self-start rounded-xl px-5 py-2.5 font-semibold text-noche disabled:opacity-60">
            {enviando ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      ) : null}
    </div>
  );
}
