'use client';

import { useEstudio } from '@/components/estudio-contexto';
import { nombresTatuadores, type Estudio } from '@/lib/estudio';

const enlaceWhatsapp = (estudio: Estudio, telefono: string, tatuador?: string) =>
  `https://wa.me/${telefono.replace('+', '')}?text=${encodeURIComponent(
    `Hola, quiero cambiar o cancelar mi cita. Soy (tu nombre), con ${tatuador ?? `(${nombresTatuadores(estudio).replace(/ y ([^ ]*)$/, ' o $1')})`}, el día (fecha).`,
  )}`;

/** Cómo cambiar o cancelar: siempre hablando con el estudio, que es quien gestiona la cita y la señal. */
export function CambiarCita({ compacto = false, tatuador }: { compacto?: boolean; tatuador?: string }) {
  const estudio = useEstudio();
  const telefono = estudio.telefono.replace(/[^\d+]/g, '');
  return (
    <section
      aria-labelledby="t-cambiar"
      className={`flex flex-col gap-4 rounded-2xl border border-borde bg-superficie ${compacto ? 'p-5' : 'p-5 sm:p-7'}`}
    >
      <div className="flex flex-col gap-1.5">
        <h2 id="t-cambiar" className={`font-display ${compacto ? 'text-lg' : 'text-xl sm:text-2xl'}`}>
          ¿Necesitas cambiar o cancelar tu cita?
        </h2>
        <p className="text-sm text-tenue">
          Escríbenos con tu nombre, tu tatuador y el día de la cita, y lo vemos contigo.
        </p>
        <p className="text-sm font-semibold text-naranja">Si cancelas, la señal no se devuelve.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {telefono ? (
          <a href={enlaceWhatsapp(estudio, telefono, tatuador)} target="_blank" rel="noreferrer" className="atardecer rounded-xl px-5 py-3 text-sm font-semibold text-noche">
            Escribir por WhatsApp
          </a>
        ) : null}
        {estudio.instagram ? (
          <a
            href={`https://instagram.com/${estudio.instagram}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-borde px-5 py-3 text-sm font-semibold hover:border-tenue"
          >
            Instagram
          </a>
        ) : null}
        {telefono ? (
          <a href={`tel:${telefono}`} className="rounded-xl border border-borde px-5 py-3 text-sm font-semibold tabular-nums hover:border-tenue">
            Llamar · {estudio.telefono}
          </a>
        ) : null}
      </div>
    </section>
  );
}
