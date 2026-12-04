'use client';

import { AgendaPublica } from '@/components/agenda-publica';
import { Cabecera } from '@/components/cabecera';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { Pie } from '@/components/pie';
import { Artistas } from '@/components/galeria';
import { CambiarCita } from '@/components/cambiar-cita';
import { useEstudio } from '@/components/estudio-contexto';
import { hasSupabaseEnv } from '@/lib/env';
import { nombresTatuadores, type Estudio } from '@/lib/estudio';
import { useDireccion } from '@/lib/direccion';

/** Ficha de negocio local para Google (datos del estudio, sin nada que venga del visitante). */
function negocio(e: Estudio, sitio: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'TattooParlor',
    name: e.nombre,
    url: `${sitio}/`,
    image: `${sitio}/og.jpg`,
    logo: `${sitio}/logo-negro.png`,
    telephone: e.telefono.replace(/\s/g, ''),
    address: { '@type': 'PostalAddress', streetAddress: e.direccion.split(' · ')[0], addressLocality: e.ciudad, addressRegion: e.region, addressCountry: 'ES' },
    sameAs: e.instagram ? [`https://instagram.com/${e.instagram}`] : [],
  };
}

export default function Inicio() {
  const estudio = useEstudio();
  const direccion = useDireccion();
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;

  return (
    <>
      {direccion ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(negocio(estudio, direccion.origin)).replace(/</g, '\\u003c') }} />
      ) : null}
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-6xl flex-col gap-10 pt-4 pb-12">
        <section className="flex flex-col gap-5">
          <p className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">{estudio.ciudad ? `${estudio.ciudad} · ` : ''}Agenda de citas</p>
          <h1 className="font-display text-3xl leading-[1.05] text-balance sm:text-5xl">
            Mira los huecos libres y <span className="texto-atardecer">pide tu cita</span>
          </h1>
          <p className="max-w-xl text-tenue">
            En {estudio.nombre} tatúan {nombresTatuadores(estudio)}. Abre la agenda de quien quieras, elige un día libre y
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
