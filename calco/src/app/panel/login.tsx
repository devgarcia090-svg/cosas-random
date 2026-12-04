'use client';

import { useState } from 'react';
import { Cabecera } from '@/components/cabecera';
import { CORREO, recordarSesion, supabase } from '@/lib/supabase';

export function Login({ titulo = 'Panel del estudio', texto = 'Entra con tu cuenta para gestionar tu agenda.' }: { titulo?: string; texto?: string }) {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [guardado] = useState(() => {
    try { return localStorage.getItem(CORREO) ?? ''; } catch { return ''; }
  });

  async function entrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email')).trim();
    const recordar = f.get('recordar') === 'on';
    setEnviando(true);
    setError('');
    recordarSesion(recordar);
    try {
      if (recordar) localStorage.setItem(CORREO, email);
      else localStorage.removeItem(CORREO);
    } catch {}
    const { error } = await supabase().auth.signInWithPassword({
      email,
      password: String(f.get('password')),
    });
    if (error) {
      setError('Correo o contraseña incorrectos.');
      setEnviando(false);
    }
  }

  return (
    <>
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-10">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl">{titulo}</h1>
          <p className="text-tenue">{texto}</p>
        </div>
        <form onSubmit={entrar} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Correo
            <input id="email" name="email" type="email" required autoComplete="username" defaultValue={guardado} className="campo" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Contraseña
            <input id="password" name="password" type="password" required autoComplete="current-password" autoFocus={Boolean(guardado)} className="campo" />
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input id="recordar" name="recordar" type="checkbox" defaultChecked className="size-5 shrink-0 accent-[var(--color-rosa)]" />
            Recordarme en este dispositivo
          </label>
          {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
          <button type="submit" disabled={enviando} className="atardecer rounded-xl px-5 py-3 font-semibold text-noche disabled:opacity-60">
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </main>
    </>
  );
}
