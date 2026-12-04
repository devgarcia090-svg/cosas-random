'use client';

import { useEffect, useState } from 'react';

type PeticionInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// Chrome y Android avisan una vez, nada más cargar, de que la app se puede instalar: se guarda ese aviso.
let peticion: PeticionInstalar | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); peticion = e as PeticionInstalar; });
}

const OCULTO = 'origin-instalar-oculto';

function entorno() {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const instalada = window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  // El iPad con iPadOS se presenta como un Mac: se distingue por la pantalla táctil.
  const apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.userAgent.includes('Macintosh') && nav.maxTouchPoints > 1);
  return { instalada, apple, ipad: apple && !/iPhone|iPod/.test(nav.userAgent) };
}

/** Cómo tener el panel como app en el móvil o la tablet. `compacto`: aviso que se puede cerrar (en la agenda). */
export function InstalarApp({ compacto = false }: { compacto?: boolean }) {
  const [info, setInfo] = useState<ReturnType<typeof entorno> | null>(null);
  const [oculto, setOculto] = useState(true);
  const [android, setAndroid] = useState(false);

  useEffect(() => {
    // Se lee del navegador al montar (no existe en el HTML estático).
    const e = entorno();
    let o = false;
    try { o = localStorage.getItem(OCULTO) === '1'; } catch {}
    const t = window.setTimeout(() => { setInfo(e); setOculto(o); setAndroid(Boolean(peticion)); }, 0);
    const alAviso = () => setAndroid(true);
    window.addEventListener('beforeinstallprompt', alAviso);
    return () => { window.clearTimeout(t); window.removeEventListener('beforeinstallprompt', alAviso); };
  }, []);

  if (!info || info.instalada || (compacto && oculto)) return null;
  if (!info.apple && !android) return null; // ordenador u otro navegador: no hay nada que instalar

  async function instalar() {
    if (!peticion) return;
    await peticion.prompt();
    await peticion.userChoice;
    peticion = null;
    setAndroid(false);
  }

  function ocultar() {
    try { localStorage.setItem(OCULTO, '1'); } catch {}
    setOculto(true);
  }

  return (
    <section aria-labelledby="t-instalar" className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="t-instalar" className="font-display text-lg">Ten el panel como app</h2>
          <p className="text-sm text-tenue">Con su icono en la pantalla de inicio y a pantalla completa. Se actualiza sola.</p>
        </div>
        {compacto ? <button type="button" onClick={ocultar} className="shrink-0 text-sm text-tenue hover:text-texto">Ahora no</button> : null}
      </div>
      {info.apple ? (
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm">
          <li>Abre esta página en <b>Safari</b>.</li>
          <li>Pulsa <b>Compartir</b> (el cuadrado con la flecha hacia arriba, {info.ipad ? 'arriba a la derecha' : 'abajo en el centro'}).</li>
          <li>Elige <b>Añadir a pantalla de inicio</b> y pulsa <b>Añadir</b>.</li>
        </ol>
      ) : (
        <button type="button" onClick={instalar} className="atardecer self-start rounded-xl px-5 py-3 text-sm font-semibold text-noche">
          Instalar la app
        </button>
      )}
    </section>
  );
}
