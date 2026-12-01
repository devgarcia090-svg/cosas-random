'use client';

import { useState } from 'react';
import { Cabecera } from '@/components/cabecera';
import { supabase } from '@/lib/supabase';

export function Login() {
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnviando(true);
    setError('');
    const { error } = await supabase().auth.signInWithPassword({
      email: String(f.get('email')),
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
          <h1 className="font-display text-2xl">Panel del estudio</h1>
          <p className="text-tenue">Entra con tu cuenta para gestionar tu agenda.</p>
        </div>
        <form onSubmit={entrar} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Correo
            <input id="email" name="email" type="email" required autoComplete="username" className="campo" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            Contraseña
            <input id="password" name="password" type="password" required autoComplete="current-password" className="campo" />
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
