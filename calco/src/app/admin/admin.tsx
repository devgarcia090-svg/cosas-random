'use client';

import { useCallback, useEffect, useState } from 'react';
import { Cabecera } from '@/components/cabecera';
import { subdominioDe } from '@/lib/subdominio';
import { supabase } from '@/lib/supabase';
import { CambiarClave } from '../panel/cambiar-clave';
import { Login } from '../panel/login';
import { Salir, SinComprobar } from '../panel/panel';
import { useSesion } from '../panel/sesion';
import { Estudios } from './estudios';

/** Administración de Calco: solo en calco.app y solo para el superadmin. Sin `children`, la lista de estudios. */
export function Admin({ children }: { children?: React.ReactNode }) {
  // EstudioProvider no pinta /admin/ hasta estar en el navegador: aquí ya hay location.
  if (subdominioDe(location.hostname)) {
    return (
      <main className="gutter mx-auto flex max-w-lg flex-1 flex-col justify-center gap-3 py-10">
        <h1 className="font-display text-2xl">Esta página no es de ningún estudio</h1>
        <p className="text-tenue">El panel de Calco está en calco.app/admin/</p>
      </main>
    );
  }
  return <AdminCalco>{children}</AdminCalco>;
}

function AdminCalco({ children }: { children?: React.ReactNode }) {
  const sesion = useSesion();
  if (sesion.cargando) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (!sesion.sesion) return <Login titulo="Administración de Calco" texto="Entra con tu cuenta de la administración." />;
  if (sesion.error) return <SinComprobar />;
  if (!sesion.superadmin) {
    return (
      <>
        <Cabecera derecha={<Salir />} />
        <main className="gutter mx-auto flex max-w-lg flex-col gap-3 py-10">
          <h1 className="font-display text-2xl">Solo para la administración de Calco</h1>
          <p className="text-tenue">
            Has entrado como {sesion.sesion.user.email}. Para el panel de tu estudio, entra desde la web de tu estudio.
          </p>
        </main>
      </>
    );
  }
  if (sesion.debeCambiarClave) return <CambiarClave email={sesion.sesion.user.email ?? ''} />;
  return (
    <>
      <div className="no-imprimir"><Cabecera derecha={<Salir />} /></div>
      {children ?? (
        <main className="gutter mx-auto flex w-full max-w-3xl flex-col gap-6 py-6">
          <Estudios />
          <BotTelegram />
        </main>
      )}
    </>
  );
}

type Bot = { bot_usuario: string | null; configurado: boolean };

/** El bot de Telegram de toda la plataforma: con él los tatuadores conectan sus avisos. */
function BotTelegram() {
  const [bot, setBot] = useState<Bot | null>(null);
  const [error, setError] = useState('');
  const [sinCargar, setSinCargar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const cargar = useCallback(() => {
    supabase().rpc('admin_telegram').then(({ data, error }) => (error ? setSinCargar(true) : setBot(data as Bot)));
  }, []);
  useEffect(cargar, [cargar]);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setGuardando(true);
    setError('');
    const { error } = await supabase().rpc('configurar_telegram', { p_token: String(f.get('clave')), p_usuario: String(f.get('usuario')) });
    setGuardando(false);
    // Con código, lo rechazó la base de datos; sin él, no llegó (red).
    if (error) return setError(error.code ? `No se pudo guardar: ${error.message}` : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.');
    form.reset();
    cargar();
  }

  return (
    <section aria-labelledby="t-telegram" className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="t-telegram" className="font-display text-lg">Avisos por Telegram</h2>
        <p className="text-sm text-tenue">
          {sinCargar
            ? 'No se pudo comprobar si están activados. Revisa la conexión y recarga la página.'
            : !bot
            ? 'Cargando…'
            : bot.configurado
              ? `Activados con el bot @${bot.bot_usuario}. Cada tatuador lo conecta desde su panel.`
              : 'Sin activar: los tatuadores no pueden recibir avisos hasta que guardes un bot.'}
        </p>
      </div>
      <form onSubmit={guardar} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Clave del bot (de @BotFather)
          <input id="bot-clave" name="clave" type="password" required autoComplete="off" className="campo" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Usuario del bot
          <input id="bot-usuario" name="usuario" required autoComplete="off" placeholder="@CalcoAvisosBot" className="campo" />
        </label>
        {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
        <button type="submit" disabled={guardando} className="atardecer self-start rounded-xl px-5 py-3 font-semibold text-noche disabled:opacity-60">
          {guardando ? 'Guardando…' : 'Guardar el bot'}
        </button>
      </form>
    </section>
  );
}
