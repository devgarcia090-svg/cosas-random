import { AgendaPublica } from '@/components/agenda-publica';
import { Cabecera } from '@/components/cabecera';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { Pie } from '@/components/pie';
import { Artistas } from '@/components/trabajos';
import { CambiarCita } from '@/components/cambiar-cita';
import { hasSupabaseEnv } from '@/lib/env';
import { ESTUDIO, NOMBRES_TATUADORES } from '@/lib/estudio';

const SITIO = process.env.NEXT_PUBLIC_SITE_URL || ESTUDIO.web;

/** Ficha de negocio local para Google (datos fijos del estudio, sin nada que venga del usuario). */
const NEGOCIO = {
  '@context': 'https://schema.org',
  '@type': 'TattooParlor',
  name: ESTUDIO.nombre,
  url: `${SITIO}/`,
  image: `${SITIO}/og.jpg`,
  logo: `${SITIO}/logo-negro.png`,
  telephone: ESTUDIO.telefono.replace(/\s/g, ''),
  address: { '@type': 'PostalAddress', streetAddress: ESTUDIO.direccion.split(' · ')[0], addressLocality: ESTUDIO.ciudad, addressRegion: ESTUDIO.region, addressCountry: 'ES' },
  sameAs: [`https://instagram.com/${ESTUDIO.instagram}`],
};

export default function Inicio() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(NEGOCIO).replace(/</g, '\\u003c') }} />
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-6xl flex-col gap-10 pt-4 pb-12">
        <section className="flex flex-col gap-5">
          <p className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">{ESTUDIO.ciudad} · Agenda de citas</p>
          <h1 className="font-display text-3xl leading-[1.05] text-balance sm:text-5xl">
            Mira los huecos libres y <span className="texto-atardecer">pide tu cita</span>
          </h1>
          <p className="max-w-xl text-tenue">
            En {ESTUDIO.nombre} tatúan {NOMBRES_TATUADORES}. Abre la agenda de quien quieras, elige un día libre y
            cuéntanos tu idea: te escribimos para cerrarla.
          </p>
          <a href="#agenda" className="atardecer self-start rounded-xl px-5 py-3 font-semibold text-noche">Ver huecos libres</a>
        </section>

        <Artistas />

        <section id="agenda" className="flex scroll-mt-6 flex-col gap-4">
          <h2 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Agenda del estudio</h2>
          <AgendaPublica />
        </section>

        <CambiarCita />
      </main>
      <Pie />
    </>
  );
}
