/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import './venta.css';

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

const VENTAJAS = [
  ['Se acabó el ping-pong de mensajes', 'Tu cliente mira los huecos y pide cita solo, a cualquier hora. Tú no contestas «¿qué día tienes libre?» veinte veces.', 'Ahora: DMs y WhatsApp a todas horas'],
  ['Menos plantones', 'Pides la señal por Bizum antes de dar la cita por buena. Quien ha pagado la señal viene.', 'Ahora: huecos que se quedan vacíos'],
  ['El papeleo ya está hecho', 'El cliente firma el consentimiento en su móvil antes de llegar y queda guardado con su ficha. Sin papeles ni bolígrafos.', 'Ahora: folios que se pierden'],
  ['El diseño de cada cliente, en su ficha', 'Sube el diseño a la ficha del cliente. Cuando vuelva a los cinco meses, su diseño, sus fotos y sus notas están ahí. Lo buscas por nombre, no entre 50 diseños de la tablet.', 'Ahora: su diseño, perdido entre 50 más'],
  ['Todo el estudio, en cualquier móvil', 'Cada tatuador ve su agenda y recepción ve todas. Si se rompe o se pierde la tablet, no se pierde nada.', 'Ahora: una agenda atada a un solo iPad'],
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
  const base = 'inline-flex min-h-12 items-center justify-center rounded-full px-7 py-3 font-bold transition-transform hover:-translate-y-0.5 active:translate-y-0';
  if (!ENLACE) return null;
  return (
    <a href={ENLACE} target="_blank" rel="noreferrer" className={claro ? `${base} border-2 border-[var(--tinta)] hover:bg-[var(--tinta)] hover:text-[var(--papel)]` : `${base} bg-[var(--estarcido)] text-white shadow-[4px_4px_0_var(--registro)] hover:shadow-[6px_6px_0_var(--registro)]`}>
      {texto}
    </a>
  );
}

const MENOS_MOVIMIENTO = '(prefers-reduced-motion: reduce)';
const sinMovimiento = () => matchMedia(MENOS_MOVIMIENTO).matches;
function alCambiar(cb: () => void) {
  const m = matchMedia(MENOS_MOVIMIENTO);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
}

/** El móvil de la portada: vídeo corto de la app en bucle (solo la imagen si el visitante pide menos movimiento). */
function MovilConVideo() {
  const quieto = useSyncExternalStore(alCambiar, sinMovimiento, () => true);
  return (
    <div className="w-64 shrink-0 overflow-hidden rounded-[2.2rem] border-4 border-[var(--tinta)] bg-[var(--tinta)] p-1.5 shadow-[10px_10px_0_var(--registro)] sm:w-72 lg:w-80">
      {quieto ? (
        <img src="/venta/app-poster.jpg" alt="La app de Calco en un móvil: la web de citas, el consentimiento y el panel" width={540} height={1080} className="aspect-[1/2] w-full rounded-[1.5rem] object-cover" />
      ) : (
        <video autoPlay muted loop playsInline preload="metadata" poster="/venta/app-poster.jpg" aria-label="La app de Calco en un móvil: la web de citas, el consentimiento y el panel" width={540} height={1080} className="aspect-[1/2] w-full rounded-[1.5rem] object-cover">
          <source src="/venta/app.webm" type="video/webm" />
          <source src="/venta/app.mp4" type="video/mp4" />
        </video>
      )}
    </div>
  );
}

/** Aparece al hacer scroll y mueve el foco de luz de las tarjetas con el puntero. */
function useEfectos() {
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = raiz.current;
    if (!el) return;
    el.classList.add('venta-js');
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); } }), { threshold: 0.15 });
    el.querySelectorAll('.rv').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);
  return raiz;
}

function foco(e: React.PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
}

function inclinar(e: React.PointerEvent<HTMLElement>) {
  if (sinMovimiento()) return;
  const r = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  e.currentTarget.style.transform = `perspective(900px) rotateY(${x * 14}deg) rotateX(${-y * 10}deg)`;
}
const enderezar = (e: React.PointerEvent<HTMLElement>) => { e.currentTarget.style.transform = ''; };

function Probador() {
  const [n, setN] = useState(2);
  return (
    <div className="flex flex-col gap-6">
      <label htmlFor="n-tat" className="font-semibold">¿Cuántos tatuadores trabajáis?</label>
      <div className="flex items-end gap-4">
        <span className="font-display text-6xl leading-none sm:text-8xl">{n}</span>
        <span className="pb-2 text-white/70">{n === 1 ? 'tatuador' : 'tatuadores'}</span>
      </div>
      <input id="n-tat" type="range" min={1} max={10} value={n} onChange={(e) => setN(Number(e.target.value))} />
      <p key={n} className="salto font-display text-5xl sm:text-7xl">
        <span className="registro-suave">{precio(n)} €</span>
        <span className="text-lg text-white/70 sm:text-2xl"> /mes</span>
      </p>
      <p className="text-sm text-white/70">Sin IVA. 19 € el primero y 10 € cada uno más.</p>
    </div>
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
  const raiz = useEfectos();
  const banda = INCLUYE.map(([t]) => t);
  return (
    <div ref={raiz} className="venta">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(software).replace(/</g, '\\u003c') }} />

      <header className="gutter mx-auto flex w-full max-w-6xl items-center justify-between gap-3 py-4">
        <span className="font-display text-xl tracking-wide uppercase registro-suave">Calco</span>
        <Boton texto="Escríbenos por WhatsApp" claro />
      </header>

      <main className="flex w-full flex-col">
        <section className="gutter mx-auto flex w-full max-w-6xl flex-col items-center gap-12 pt-8 pb-20 lg:flex-row lg:justify-between lg:pt-16" aria-labelledby="t-hero">
          <div className="flex flex-col gap-7 lg:max-w-2xl">
            <p className="w-fit -rotate-2 bg-[var(--tinta)] px-3 py-1 text-xs font-bold tracking-[0.25em] text-[var(--papel)] uppercase">Para estudios de tatuaje</p>
            <h1 id="t-hero" className="font-display text-5xl leading-[1.02] sm:text-7xl lg:text-8xl">
              Tu agenda, <span className="registro text-[var(--estarcido)]">con tu marca</span>
            </h1>
            <p className="max-w-xl text-lg sm:text-xl">
              Deja de perseguir clientes por mensajes. Ellos piden cita en tu web, pagan la señal y firman el consentimiento. Tú solo confirmas.
            </p>
            <div className="flex flex-wrap gap-4">
              <Boton texto="Escríbenos por WhatsApp" />
              <a href="#precio" className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[var(--tinta)] px-7 py-3 font-bold transition-transform hover:-translate-y-0.5 hover:bg-[var(--tinta)] hover:text-[var(--papel)]">
                Calcula tu precio
              </a>
            </div>
            <p className="max-w-md border-l-4 border-[var(--registro)] pl-4 text-sm">Nació en un estudio de tatuaje de verdad, donde se usa a diario. Cada pantalla está pensada para el día a día de un estudio.</p>
          </div>
          <div className="rv relative" onPointerMove={inclinar} onPointerLeave={enderezar} style={{ transition: 'transform .15s ease-out' }}>
            <span aria-hidden className="troquel absolute -top-6 -left-6 hidden h-full w-full rounded-[2.5rem] text-[var(--estarcido)] sm:block" />
            <MovilConVideo />
          </div>
        </section>

        <div className="overflow-hidden border-y-2 border-[var(--tinta)] bg-[var(--estarcido)] py-3 text-white" aria-hidden>
          <div className="banda">
            {[...banda, ...banda, ...banda, ...banda].map((t, i) => (
              <span key={i} className="mx-6 font-display text-lg whitespace-nowrap uppercase">{t} <span className="text-[var(--registro)]">✦</span></span>
            ))}
          </div>
        </div>

        <section className="gutter mx-auto flex w-full max-w-6xl flex-col gap-10 pt-24" aria-labelledby="t-gana">
          <div className="rv flex flex-col gap-3">
            <h2 id="t-gana" className="font-display text-4xl sm:text-6xl">Lo que <span className="registro-suave">ganas</span> frente a la agenda del iPad</h2>
            <p className="max-w-2xl text-lg">La agenda de papel o de iPad solo apunta citas. Calco además trabaja por ti mientras tatúas.</p>
          </div>
          <ul className="grid gap-6 md:grid-cols-2">
            {VENTAJAS.map(([titulo, texto, antes], i) => (
              <li key={titulo} className="rv flex flex-col gap-3 rounded-3xl border-2 border-[var(--tinta)] bg-white p-7 shadow-[6px_6px_0_var(--registro)] md:odd:last:col-span-2 transition-transform hover:-translate-y-1" style={{ '--d': `${(i % 2) * 120}ms` } as React.CSSProperties}>
                <p className="w-fit rounded-full bg-[var(--tinta)] px-3 py-1 text-xs font-bold text-[var(--papel)] line-through decoration-[var(--registro)] decoration-2">{antes}</p>
                <h3 className="font-display text-2xl text-[var(--estarcido)]">{titulo}</h3>
                <p className="text-lg">{texto}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="gutter mx-auto flex w-full max-w-6xl flex-col gap-10 py-24" aria-labelledby="t-como">
          <h2 id="t-como" className="rv font-display text-4xl sm:text-6xl">Tres pasos y <span className="registro-suave">listo</span></h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {PASOS.map(([titulo, texto], i) => (
              <li key={titulo} className="rv relative flex flex-col gap-3 rounded-3xl border-2 border-[var(--tinta)] bg-white p-7 shadow-[6px_6px_0_var(--tinta)] transition-transform hover:-translate-y-1 hover:-rotate-1" style={{ '--d': `${i * 120}ms` } as React.CSSProperties}>
                <span className="font-display text-7xl leading-none text-[var(--estarcido)] registro-suave">{i + 1}</span>
                <h3 className="text-xl font-bold">{titulo}</h3>
                <p>{texto}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="overflow-hidden bg-[var(--tinta)] py-24 text-[var(--papel)]" aria-labelledby="t-capturas">
          <div className="gutter mx-auto flex w-full max-w-6xl flex-col gap-10">
            <h2 id="t-capturas" className="rv font-display text-4xl sm:text-6xl">Así se ve <span className="text-[var(--registro)]">por dentro</span></h2>
            <div className="-mx-4 flex snap-x gap-6 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
              {[['/venta/web-citas.jpg', 'La web que ve tu cliente', '-rotate-2'], ['/venta/panel.jpg', 'Tu panel de citas', 'sm:translate-y-8'], ['/venta/consentimiento.jpg', 'El consentimiento en su móvil', 'rotate-2']].map(([src, t, c], i) => (
                <figure key={src} className={`rv flex w-60 shrink-0 snap-center flex-col gap-4 transition-transform duration-300 hover:rotate-0 hover:scale-105 sm:w-auto ${c}`} style={{ '--d': `${i * 120}ms` } as React.CSSProperties}>
                  <div className="overflow-hidden rounded-[1.8rem] border-4 border-[var(--papel)] bg-[var(--papel)]">
                    <img src={src} alt={t} width={390} height={780} loading="lazy" className="aspect-[390/780] w-full object-cover object-top" />
                  </div>
                  <figcaption className="text-center text-sm text-white/70">{t}</figcaption>
                </figure>
              ))}
            </div>
            <p className="text-sm text-white/60">Capturas de un estudio de demostración.</p>
          </div>
        </section>

        <section className="gutter mx-auto flex w-full max-w-6xl flex-col gap-10 py-24" aria-labelledby="t-incluye">
          <div className="rv flex flex-col gap-3">
            <h2 id="t-incluye" className="font-display text-4xl sm:text-6xl">Todo en <span className="registro-suave">el mismo precio</span></h2>
            <p className="text-lg">Lo que no uses, lo apagas.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {INCLUYE.map(([titulo, texto], i) => (
              <li key={titulo} onPointerMove={foco} className="rv group relative flex flex-col gap-2 overflow-hidden rounded-3xl border-2 border-[var(--tinta)] bg-white p-5 transition-transform hover:-translate-y-1" style={{ '--d': `${(i % 4) * 80}ms` } as React.CSSProperties}>
                <span aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: 'radial-gradient(220px circle at var(--mx,50%) var(--my,50%), color-mix(in srgb, var(--estarcido) 22%, transparent), transparent 70%)' }} />
                <span className="relative font-display text-sm text-[var(--estarcido)]">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="relative text-lg font-bold">{titulo}</h3>
                <p className="relative text-sm">{texto}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="precio" className="scroll-mt-6 bg-[var(--estarcido)] py-24 text-white" aria-labelledby="t-precio">
          <div className="gutter mx-auto grid w-full max-w-6xl gap-12 lg:grid-cols-2 lg:items-center">
            <div className="rv flex flex-col gap-5">
              <h2 id="t-precio" className="font-display text-4xl sm:text-6xl">Pagas por <span className="registro">tatuador</span></h2>
              <p className="text-lg">Sin permanencia ni letra pequeña. Mueve la barra y mira lo que te costaría.</p>
              <p className="text-sm text-white/80">Se cuenta cada tatuador que ha estado de alta en el mes. Se cobra cada mes por transferencia o Bizum, con factura.</p>
              <div className="mt-2"><Boton texto="Pedir el alta por WhatsApp" claro /></div>
            </div>
            <div className="rv troquel rounded-3xl bg-[var(--tinta)] p-7 text-white sm:p-10" style={{ '--d': '120ms' } as React.CSSProperties}>
              <Probador />
            </div>
          </div>
        </section>

        <section className="gutter mx-auto flex w-full max-w-4xl flex-col gap-8 py-24" aria-labelledby="t-faq">
          <h2 id="t-faq" className="rv font-display text-4xl sm:text-6xl">Preguntas</h2>
          <div className="flex flex-col gap-3">
            {PREGUNTAS.map(([p, r]) => (
              <details key={p} className="rv group rounded-2xl border-2 border-[var(--tinta)] bg-white px-5 py-4 open:shadow-[5px_5px_0_var(--registro)]">
                <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 font-bold [&::-webkit-details-marker]:hidden">
                  {p}
                  <span aria-hidden className="text-2xl text-[var(--estarcido)] transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pt-3">{r}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="bg-[var(--tinta)] py-20 text-center text-[var(--papel)]">
          <div className="gutter mx-auto flex max-w-3xl flex-col items-center gap-6">
            <p className="rv font-display text-4xl sm:text-6xl">Tu estudio, <span className="text-[var(--registro)]">con tu marca</span>.</p>
            <div className="rv"><Boton texto="Escríbenos por WhatsApp" /></div>
          </div>
        </section>
      </main>

      <footer className="gutter mx-auto flex w-full max-w-6xl flex-wrap gap-x-6 gap-y-2 py-6 text-sm">
        <span className="font-display uppercase">Calco</span>
        <span>Agenda de citas para estudios de tatuaje</span>
      </footer>
    </div>
  );
}
