'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { cargarEstudio, type Estudio } from '@/lib/estudio';
import { subdominioDe } from '@/lib/subdominio';

const Contexto = createContext<Estudio | null>(null);

/** Carga el estudio del subdominio y no pinta la web hasta tenerlo. */
export function EstudioProvider({ children }: { children: React.ReactNode }) {
  const [estudio, setEstudio] = useState<Estudio | null | 'no' | 'error' | 'admin'>(null);

  useEffect(() => {
    // /admin/ es de la administración de Calco: no es de ningún estudio.
    if (location.pathname === '/admin' || location.pathname.startsWith('/admin/')) return void Promise.resolve().then(() => setEstudio('admin'));
    const sub = subdominioDe(location.hostname);
    if (!sub) return void Promise.resolve().then(() => setEstudio('no'));
    cargarEstudio(sub).then((e) => setEstudio(e ?? 'no'), () => setEstudio('error'));
  }, []);

  if (estudio === null) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (estudio === 'admin') return children;
  if (estudio === 'no' || estudio === 'error') {
    return (
      <main className="gutter mx-auto flex max-w-lg flex-1 flex-col justify-center gap-3 py-10">
        <h1 className="font-display text-2xl">
          {estudio === 'no' ? 'Este estudio no está disponible' : 'No se pudo cargar la web'}
        </h1>
        <p className="text-tenue">
          {estudio === 'no' ? 'Revisa la dirección o pregunta al estudio por su web.' : 'Revisa la conexión y recarga la página.'}
        </p>
      </main>
    );
  }
  return <Contexto.Provider value={estudio}>{children}</Contexto.Provider>;
}

/** El estudio, o null fuera de él (en /admin/). */
export function useEstudioSiHay(): Estudio | null {
  return useContext(Contexto);
}

export function useEstudio(): Estudio {
  const e = useContext(Contexto);
  if (!e) throw new Error('useEstudio fuera de <EstudioProvider>');
  return e;
}
