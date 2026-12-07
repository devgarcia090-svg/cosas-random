/* eslint-disable @next/next/no-img-element */
'use client';

// Web de venta de Calco (dominio raíz). Contacto por WhatsApp con NEXT_PUBLIC_WHATSAPP (solo cifras,
// con prefijo de país). Sin esa variable no sale el botón y el build no falla.

const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP ?? '').replace(/\D/g, '');
const ENLACE = WHATSAPP
  ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hola, quiero información sobre Calco para mi estudio de tatuaje.')}`
  : null;

/** 19 € el primer tatuador y 10 € cada uno más, sin IVA. */
const precio = (n: number) => 19 + 10 * (n - 1);

const PASOS = [
  ['Tu cliente pide cita', 'Entra en tu web, elige un día y cuenta su idea. No ve horas fijas: tú decides la hora y la duración.'],
  ['Tú le das hueco', 'Te llega el aviso al móvil. Con un toque confirmas la cita y le escribes por WhatsApp.'],
  ['Llega listo', 'Firma el consentimiento desde su móvil y paga la señal por Bizum antes de venir.'],
] as const;

const INCLUYE = [
  ['Tu web de citas', 'En tu-estudio.calco.app, con tu logo, tus colores y tus tatuadores.'],
  ['Agenda por tatuador', 'Solicitudes, citas, horarios y días cerrados de cada uno, y la recepción ve todo.'],
  ['Clientes y fichas', 'Historial de cada cliente, fotos de referencia y de trabajo, notas y deuda.'],
  ['Consentimiento digital', 'Con firma en el móvil y modelo según tu comunidad autónoma, que puedes editar.'],
  ['Señal por Bizum', 'Pides la señal, el cliente avisa de que la ha enviado y tú la confirmas.'],
  ['Pagos y facturación', 'Cobros por tatuador y por mes, formas de pago y tarjetas regalo.'],
  ['Galería de trabajos', 'Publica los tatuajes terminados en tu web, con permiso del cliente.'],
  ['Avisos', 'Notificaciones en el móvil, Telegram y un resumen diario de las citas.'],
] as const;

const PREGUNTAS = [
  ['¿Tengo que instalar algo?', 'No. Funciona en el navegador y se puede añadir a la pantalla de inicio del móvil como una app, con tu nombre.'],
  ['¿Quién ve los datos de mis clientes?', 'Solo tu estudio. Calco entra en tu panel únicamente si tú le das permiso, durante 48 horas y solo para ver. Cada entrada queda apuntada y la ves en tus ajustes.'],
  ['¿Qué pasa si me doy de baja?', 'Te entregamos una exportación con tus citas, clientes, pagos y consentimientos firmados. Guardamos tus datos 90 días y después los borramos por completo.'],
  ['¿El consentimiento tiene validez legal?', 'Es un modelo de partida según tu comunidad autónoma. Lo revisas y lo editas, y el texto final es responsabilidad de tu estudio. Conviene que lo vea tu asesor.'],
  ['¿Puedo apagar lo que no use?', 'Sí. Tarjetas regalo, señal por Bizum, galería, consentimientos, cuidados y Telegram se encienden o apagan desde los ajustes.'],
  ['¿Cómo me doy de alta y cómo se paga?', 'Nos escribes y te damos de alta nosotros. Se cobra cada mes por transferencia o Bizum, con factura.'],
] as const;

function Boton({ texto, claro = false }: { texto: string; claro?: boolean }) {
  const base = 'inline-flex min-h-12 items-center justify-center rounded-xl px-6 py-3 font-semibold';
  if (!ENLACE) return null;
  return (
    <a href={ENLACE} target="_blank" rel="noreferrer" className={claro ? `${base} border border-borde hover:border-tenue` : `${base} atardecer text-noche`}>
      {texto}
    </a>
  );
}

function Movil({ src, titulo }: { src: string; titulo: string }) {
  return (
    <figure className="flex w-56 shrink-0 snap-center flex-col gap-3 sm:w-auto">
      <div className="overflow-hidden rounded-[1.6rem] border border-borde bg-superficie p-1.5">
        <img src={src} alt={titulo} width={390} height={780} loading="lazy" className="aspect-[390/780] w-full rounded-[1.2rem] object-cover object-top" />
      </div>
      <figcaption className="text-center text-sm text-tenue">{titulo}</figcaption>
    </figure>
  );
}

const software = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Calco',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web, iOS, Android',
  description: 'Agenda de citas, consentimientos, señales y cobros para estudios de tatuaje.',
  offers: { '@type': 'Offer', price: '19', priceCurrency: 'EUR', description: 'Por mes y primer tatuador, sin IVA. 10 € al mes por cada tatuador más.' },
};

export function Venta() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(software).replace(/</g, '\\u003c') }} />

      <header className="gutter mx-auto flex w-full max-w-5xl items-center justify-between gap-3 py-4">
        <span className="font-display text-lg tracking-wide uppercase">Calco</span>
        <Boton texto="Escríbenos por WhatsApp" claro />
      </header>

      <main className="gutter mx-auto flex w-full max-w-5xl flex-col gap-20 pt-8 pb-16 sm:gap-28 sm:pt-16">
        <section className="flex flex-col gap-6" aria-labelledby="t-hero">
          <p className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Para estudios de tatuaje</p>
          <h1 id="t-hero" className="max-w-3xl font-display text-4xl leading-[1.08] sm:text-6xl">
            La agenda de tu estudio, <span className="texto-atardecer">con tu marca</span>
          </h1>
          <p className="max-w-2xl text-lg text-tenue">
            Tus clientes piden cita en tu propia web. Tú decides la hora y la duración. Consentimientos, señales y cobros, todo en el móvil.
          </p>
          <div className="flex flex-wrap gap-3">
            <Boton texto="Escríbenos por WhatsApp" />
            <a href="#precio" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-borde px-6 py-3 font-semibold hover:border-tenue">
              Ver el precio
            </a>
          </div>
        </section>

        <section className="flex flex-col gap-8" aria-labelledby="t-como">
          <h2 id="t-como" className="font-display text-2xl sm:text-3xl">Cómo funciona</h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {PASOS.map(([titulo, texto], i) => (
              <li key={titulo} className="flex flex-col gap-2 rounded-2xl border border-borde bg-superficie p-5">
                <span className="font-display text-3xl texto-atardecer">{i + 1}</span>
                <h3 className="font-semibold">{titulo}</h3>
                <p className="text-sm text-tenue">{texto}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-6" aria-labelledby="t-capturas">
          <h2 id="t-capturas" className="font-display text-2xl sm:text-3xl">Así se ve</h2>
          <div className="-mx-4 flex snap-x gap-5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            <Movil src="/venta/web-citas.jpg" titulo="La web que ve tu cliente" />
            <Movil src="/venta/panel.jpg" titulo="Tu panel de citas" />
            <Movil src="/venta/consentimiento.jpg" titulo="El consentimiento en su móvil" />
          </div>
          <p className="text-sm text-tenue">Capturas de un estudio de demostración.</p>
        </section>

        <section className="flex flex-col gap-8" aria-labelledby="t-incluye">
          <div className="flex flex-col gap-2">
            <h2 id="t-incluye" className="font-display text-2xl sm:text-3xl">Lo que incluye</h2>
            <p className="text-tenue">Todo viene en el mismo precio. Lo que no uses, lo apagas.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {INCLUYE.map(([titulo, texto]) => (
              <li key={titulo} className="flex flex-col gap-1 rounded-2xl border border-borde bg-superficie p-4">
                <h3 className="font-semibold">{titulo}</h3>
                <p className="text-sm text-tenue">{texto}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="precio" className="flex scroll-mt-6 flex-col gap-6" aria-labelledby="t-precio">
          <h2 id="t-precio" className="font-display text-2xl sm:text-3xl">Precio</h2>
          <div className="flex flex-col gap-6 rounded-2xl border border-borde bg-superficie p-6 sm:p-8">
            <p className="font-display text-4xl sm:text-5xl">
              <span className="texto-atardecer">19 €</span> <span className="text-xl text-tenue">al mes por el primer tatuador</span>
            </p>
            <p className="text-tenue">
              Cada tatuador más suma <b className="text-texto">10 € al mes</b>. Precios sin IVA. Se cuenta cada tatuador que ha estado de alta en el mes.
            </p>
            <table className="w-full max-w-md text-left text-sm">
              <caption className="sr-only">Precio mensual según el número de tatuadores</caption>
              <thead className="text-tenue">
                <tr><th className="pb-2 font-medium">Tatuadores</th><th className="pb-2 text-right font-medium">Al mes, sin IVA</th></tr>
              </thead>
              <tbody className="divide-y divide-borde">
                {[1, 2, 3, 5].map((n) => (
                  <tr key={n}><td className="py-2">{n}</td><td className="py-2 text-right tabular-nums">{precio(n)} €</td></tr>
                ))}
              </tbody>
            </table>
            <div><Boton texto="Pedir el alta por WhatsApp" /></div>
          </div>
        </section>

        <section className="flex flex-col gap-6" aria-labelledby="t-faq">
          <h2 id="t-faq" className="font-display text-2xl sm:text-3xl">Preguntas</h2>
          <div className="flex flex-col divide-y divide-borde rounded-2xl border border-borde">
            {PREGUNTAS.map(([p, r]) => (
              <details key={p} className="group px-5 py-4">
                <summary className="flex min-h-8 list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {p}
                  <span aria-hidden className="text-tenue transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pt-3 text-sm text-tenue">{r}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="gutter mx-auto mt-auto flex w-full max-w-5xl flex-wrap gap-x-6 gap-y-2 border-t border-borde py-6 text-sm text-tenue">
        <span className="font-display uppercase">Calco</span>
        <span>Agenda de citas para estudios de tatuaje</span>
      </footer>
    </>
  );
}
