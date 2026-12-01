import Link from 'next/link';
import { AgendaPublica } from '@/components/agenda-publica';
import { Cabecera } from '@/components/cabecera';
import { FaltaConfigurar } from '@/components/falta-configurar';
import { Pie } from '@/components/pie';
import { hasSupabaseEnv } from '@/lib/env';
import { colorDe, ESTUDIO, TATUADORES } from '@/lib/estudio';

export default function Inicio() {
  if (!hasSupabaseEnv()) return <FaltaConfigurar />;

  return (
    <>
      <Cabecera />
      <main className="gutter mx-auto flex w-full max-w-6xl flex-col gap-10 pt-4 pb-12">
        <section className="flex flex-col gap-5">
          <p className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Cartagena · Agenda de citas</p>
          <h1 className="font-display text-3xl leading-[1.05] text-balance sm:text-5xl">
            Mira los huecos libres y <span className="texto-atardecer">pide tu cita</span>
          </h1>
          <p className="max-w-xl text-tenue">
            En {ESTUDIO.nombre} tatúan Sergio y Josan. Abre la agenda de quien quieras, elige un día libre y
            cuéntanos tu idea: te escribimos para cerrarla.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 sm:max-w-xl">
            {TATUADORES.map((t) => (
              <Link
                key={t.slug}
                href={`/${t.slug}/`}
                className="group flex items-center justify-between rounded-2xl border border-borde bg-superficie px-5 py-4 hover:border-tenue"
              >
                <span className="flex items-center gap-3">
                  <span className="size-3 rounded-sm" style={{ background: colorDe(t.slug) }} />
                  <span className="font-display text-lg">{t.nombre}</span>
                </span>
                <span className="text-sm text-tenue group-hover:text-texto">Ver agenda →</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Agenda del estudio</h2>
          <AgendaPublica />
        </section>
      </main>
      <Pie />
    </>
  );
}
