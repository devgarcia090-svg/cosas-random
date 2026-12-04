import { ESTUDIO, NOMBRES_TATUADORES } from '@/lib/estudio';

const telefono = ESTUDIO.telefono.replace(/[^\d+]/g, '');
const enlaceWhatsapp = (tatuador?: string) =>
  `https://wa.me/${telefono.replace('+', '')}?text=${encodeURIComponent(
    `Hola, quiero cambiar o cancelar mi cita. Soy (tu nombre), con ${tatuador ?? `(${NOMBRES_TATUADORES.replace(/ y ([^ ]*)$/, ' o $1')})`}, el día (fecha).`,
  )}`;

/** Cómo cambiar o cancelar: siempre hablando con el estudio, que es quien gestiona la cita y la señal. */
export function CambiarCita({ compacto = false, tatuador }: { compacto?: boolean; tatuador?: string }) {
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
        <a href={enlaceWhatsapp(tatuador)} target="_blank" rel="noreferrer" className="atardecer rounded-xl px-5 py-3 text-sm font-semibold text-noche">
          Escribir por WhatsApp
        </a>
        <a
          href={`https://instagram.com/${ESTUDIO.instagram}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-xl border border-borde px-5 py-3 text-sm font-semibold hover:border-tenue"
        >
          Instagram
        </a>
        <a href={`tel:${telefono}`} className="rounded-xl border border-borde px-5 py-3 text-sm font-semibold tabular-nums hover:border-tenue">
          Llamar · {ESTUDIO.telefono}
        </a>
      </div>
    </section>
  );
}
