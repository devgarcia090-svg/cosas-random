'use client';

import { useState } from 'react';
import { Cabecera } from '@/components/cabecera';
import { supabase } from '@/lib/supabase';

/** Primer acceso: la contraseña provisional se cambia antes de entrar al panel. */
export function CambiarClave({ email }: { email: string }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const clave = String(f.get('clave'));
    // Lo mismo exige Supabase en el servidor (configuración de Auth): 10 caracteres con minúsculas, mayúsculas y números.
    if (clave.length < 10 || !/[a-z]/.test(clave) || !/[A-Z]/.test(clave) || !/\d/.test(clave)) {
      return setError('La contraseña tiene que tener al menos 10 caracteres, con minúsculas, mayúsculas y números.');
    }
    if (clave !== String(f.get('repite'))) return setError('Las dos contraseñas no coinciden.');
    setEnviando(true);
    setError('');
    const { error } = await supabase().auth.updateUser({ password: clave, data: { must_change_password: false } });
    setEnviando(false);
    if (error) {
      setError(/different|same/i.test(error.message)
        ? 'La nueva contraseña tiene que ser distinta de la provisional.'
        : /weak|password/i.test(error.message)
          ? 'La contraseña es demasiado débil: al menos 10 caracteres, con minúsculas, mayúsculas y números.'
          : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.');
    }
  }

  return (
    <>
      <Cabecera derecha={<button type="button" onClick={() => supabase().auth.signOut()} className="rounded-full border border-borde shrink-0 px-3 py-1.5 font-semibold hover:border-tenue">Cerrar sesión</button>} />
      <main className="gutter mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-10">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl">Pon tu contraseña</h1>
          <p className="text-tenue">
            Has entrado como {email} con una contraseña provisional. Elige una nueva para seguir; solo la sabrás tú.
          </p>
        </div>
        <form onSubmit={guardar} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Nueva contraseña
            <input id="clave" name="clave" type="password" required minLength={10} autoComplete="new-password" aria-describedby="clave-ayuda" className="campo" />
            <span id="clave-ayuda" className="text-xs font-normal text-tenue">Al menos 10 caracteres, con minúsculas, mayúsculas y números.</span>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Repítela
            <input id="repite" name="repite" type="password" required minLength={10} autoComplete="new-password" className="campo" />
          </label>
          {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
          <button type="submit" disabled={enviando} className="atardecer rounded-xl px-5 py-3 font-semibold text-noche disabled:opacity-60">
            {enviando ? 'Guardando…' : 'Guardar y entrar'}
          </button>
        </form>
      </main>
    </>
  );
}
