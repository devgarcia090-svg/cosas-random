'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { cargarEstudio, type Estudio } from '@/lib/estudio';
import { subdominioDe } from '@/lib/subdominio';

const Contexto = createContext<Estudio | null>(null);

/** Carga el estudio del subdominio y no pinta la web hasta tenerlo. */
export function EstudioProvider({ children }: { children: React.ReactNode }) {
  const [estudio, setEstudio] = useState<Estudio | null | 'no' | 'error' | 'admin' | 'venta'>(null);

  useEffect(() => {
    // /admin/ es de la administración de Calco: no es de ningún estudio.
    if (location.pathname === '/admin' || location.pathname.startsWith('/admin/')) return void Promise.resolve().then(() => setEstudio('admin'));
    const sub = subdominioDe(location.hostname);
    // El dominio raíz (calco.app) enseña la web de venta; cualquier otra ruta sin estudio no existe.
    if (!sub) return void Promise.resolve().then(() => setEstudio(location.pathname === '/' ? 'venta' : 'no'));
    cargarEstudio(sub).then((e) => setEstudio(e ?? 'no'), () => setEstudio('error'));
  }, []);

  if (estudio === null) return <p className="gutter py-10 text-tenue">Cargando…</p>;
  if (estudio === 'admin' || estudio === 'venta') return children;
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
  return (
    <Contexto.Provider value={estudio}>
      <TituloDelEstudio nombre={estudio.nombre} />
      {children}
    </Contexto.Provider>
  );
}

/** Al hidratar la pestaña vuelve al título genérico del layout: se le pone el del estudio (el de cada página se respeta). */
function TituloDelEstudio({ nombre }: { nombre: string }) {
  useEffect(() => {
    if (document.title === 'Citas') document.title = nombre;
  }, [nombre]);
  return null;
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
