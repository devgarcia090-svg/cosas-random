'use client';

import { useEffect, useRef, useState } from 'react';

/** Recuadro para firmar con el dedo (o el ratón). Devuelve la firma como PNG, o null si está vacío. */
export function Firma({ onCambio, etiqueta }: { onCambio: (png: string | null) => void; etiqueta: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const trazando = useRef(false);
  const [vacia, setVacia] = useState(true);

  useEffect(() => {
    const c = lienzo.current!;
    const ajustar = () => {
      const escala = Math.min(window.devicePixelRatio || 1, 2);
      c.width = c.clientWidth * escala;
      c.height = c.clientHeight * escala;
      const ctx = c.getContext('2d')!;
      ctx.scale(escala, escala);
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#111';
      setVacia(true);
      onCambio(null);
    };
    ajustar();
    // Girar el móvil cambia el tamaño: se empieza de nuevo para no deformar la firma.
    const ro = new ResizeObserver(() => { if (c.width !== Math.round(c.clientWidth * Math.min(window.devicePixelRatio || 1, 2))) ajustar(); });
    ro.observe(c);
    return () => ro.disconnect();
  }, [onCambio]);

  const punto = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  function empezar(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    trazando.current = true;
    const ctx = e.currentTarget.getContext('2d')!;
    const [x, y] = punto(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  }

  function mover(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!trazando.current) return;
    const ctx = e.currentTarget.getContext('2d')!;
    const [x, y] = punto(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function acabar(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!trazando.current) return;
    trazando.current = false;
    setVacia(false);
    onCambio(e.currentTarget.toDataURL('image/png'));
  }

  function borrar() {
    const c = lienzo.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setVacia(true);
    onCambio(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold">{etiqueta}</span>
        <button type="button" onClick={borrar} className="text-sm text-tenue underline underline-offset-2">Borrar</button>
      </div>
      <div className="relative">
        <canvas
          ref={lienzo}
          onPointerDown={empezar}
          onPointerMove={mover}
          onPointerUp={acabar}
          onPointerCancel={acabar}
          aria-label={etiqueta}
          className="h-44 w-full touch-none rounded-xl bg-white"
        />
        {vacia ? (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-neutral-400">Firma aquí con el dedo</span>
        ) : null}
        <span className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-neutral-300" aria-hidden />
      </div>
    </div>
  );
}
