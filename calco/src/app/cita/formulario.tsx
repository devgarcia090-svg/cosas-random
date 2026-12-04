'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { subirFotos } from '@/lib/fotos';
import { useEstudio } from '@/components/estudio-contexto';
import { estadoDia, useHorarios } from '@/lib/datos';
import { colorDe } from '@/lib/estudio';
import { diaLargo, hoy } from '@/lib/fechas';
import { publico } from '@/lib/supabase';
import { CambiarCita } from '@/components/cambiar-cita';

export function FormularioCita() {
  const params = useSearchParams();
  const estudio = useEstudio();
  const { tatuadores } = estudio;
  const { horarios, cierres } = useHorarios(estudio.id);
  const [slug, setSlug] = useState(params.get('t') ?? '');
  const fechaInicial = params.get('f') ?? '';
  const [estado, setEstado] = useState<'editando' | 'enviando' | 'enviada'>('editando');
  const [error, setError] = useState('');
  const [fotos, setFotos] = useState<File[]>([]);

  const elegido = tatuadores.find((t) => t.slug === slug);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('web')) return setEstado('enviada'); // campo trampa: sólo lo rellenan los bots
    if (!elegido) return setError('Elige con quién quieres tatuarte.');
    // El iPhone no siempre avisa de los mínimos: se comprueban aquí, campo a campo.
    if (String(f.get('nombre')).trim().length < 2) return setError('Escribe tu nombre (al menos 2 letras).');
    if (String(f.get('contacto')).trim().length < 6) return setError('Escribe un teléfono o tu usuario de Instagram.');
    if (String(f.get('idea')).trim().length < 5) return setError('Cuéntanos un poco más tu idea: qué quieres, en qué zona y de qué tamaño.');
    const fecha = String(f.get('fecha') || '');
    if (fecha && estadoDia(horarios, cierres, elegido.id, fecha).cerrado) {
      return setError(`${elegido.nombre} no abre el ${diaLargo(fecha).toLowerCase()}. Elige otro día o déjalo en blanco.`);
    }
    setEstado('enviando');
    setError('');
    let rutas: string[] = [];
    try {
      rutas = await subirFotos(estudio.id, elegido.id, fotos, publico());
    } catch {
      setEstado('editando');
      return setError('No se pudieron subir las fotos. Prueba con otras o envía la solicitud sin fotos.');
    }
    const { error } = await publico()
      .from('solicitudes')
      .insert({
        fotos: rutas,
        acepta_privacidad: f.get('privacidad') === 'on',
        tatuador_id: elegido.id,
        nombre: String(f.get('nombre')).trim(),
        contacto: String(f.get('contacto')).trim(),
        idea: String(f.get('idea')).trim(),
        fecha_preferida: f.get('fecha') || null,
        franja: f.get('franja'),
      });
    if (error) {
      setEstado('editando');
      if (error.code === '54000') {
        return setError('Ya nos ha llegado una solicitud tuya hace un momento. Tu tatuador te escribirá; si quieres añadir algo, escríbenos por WhatsApp.');
      }
      setError(
        error.code === '23514' || error.code === '42501'
          ? 'Revisa los datos: nombre de al menos 2 letras, un teléfono o Instagram, tu idea en unas palabras, un día de hoy en adelante en el que abra tu tatuador y acepta la política de privacidad.'
          : 'No se pudo enviar. Revisa la conexión y vuelve a intentarlo.',
      );
      return;
    }
    setEstado('enviada');
  }

  if (estado === 'enviada') {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-6" role="status">
        <span className="atardecer h-1 w-16 rounded-full" />
        <h2 className="font-display text-xl">Solicitud enviada</h2>
        <p className="text-tenue">
          {elegido ? `${elegido.nombre} la verá` : 'La veremos'} en su panel y te escribirá para cerrar la cita.
          {estudio.telefono ? <> Si es urgente, llama o escribe al <span className="text-texto tabular-nums">{estudio.telefono}</span>.</> : null}
        </p>
        <Link href={elegido ? `/${elegido.slug}/` : '/'} className="text-sm font-semibold underline underline-offset-4">
          Volver a la agenda
        </Link>
        <CambiarCita compacto tatuador={elegido?.nombre} />
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold">¿Con quién?</legend>
        <div className="grid grid-cols-2 gap-2">
          {tatuadores.map((t) => (
            <label
              key={t.id}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-borde bg-superficie px-4 py-3 has-checked:border-texto has-checked:bg-elevada"
            >
              <input
                type="radio"
                name="tatuador"
                value={t.slug}
                checked={slug === t.slug}
                onChange={() => setSlug(t.slug)}
                className="sr-only"
              />
              <span className="size-3 rounded-sm" style={{ background: colorDe(t) }} />
              <span className="font-display">{t.nombre}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Campo etiqueta="Tu nombre">
        <input id="nombre" name="nombre" required minLength={2} maxLength={80} autoComplete="name" className="campo" />
      </Campo>
      <Campo etiqueta="Teléfono o Instagram" ayuda="Por donde prefieras que te escribamos.">
        <input id="contacto" name="contacto" required minLength={6} maxLength={80} autoComplete="tel" className="campo" />
      </Campo>
      <Campo etiqueta="Tu idea" ayuda="Qué quieres, en qué zona, tamaño aproximado y estilo. Si tienes referencias, nos las enseñas por mensaje.">
        <textarea id="idea" name="idea" required minLength={5} maxLength={1000} rows={4} className="campo" />
      </Campo>

      <div className="grid gap-4 sm:grid-cols-2 [&>*]:min-w-0">
        <Campo etiqueta="Día que prefieres (opcional)" ayuda={fechaInicial ? `Has elegido el ${diaLargo(fechaInicial).toLowerCase()}.` : undefined}>
          <input id="fecha" name="fecha" type="date" min={hoy()} defaultValue={fechaInicial >= hoy() ? fechaInicial : ''} className="campo" />
        </Campo>
        <Campo etiqueta="Mejor por la">
          <select id="franja" name="franja" defaultValue="indiferente" className="campo">
            <option value="indiferente">Me da igual</option>
            <option value="mañana">Mañana</option>
            <option value="tarde">Tarde</option>
          </select>
        </Campo>
      </div>

      <SelectorFotos fotos={fotos} onCambio={setFotos} />

      <label className="flex items-start gap-3 text-sm">
        <input id="privacidad" name="privacidad" type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-[var(--color-rosa)]" />
        <span>
          He leído y acepto la{' '}
          <Link href="/privacidad/" target="_blank" className="font-semibold underline underline-offset-2">política de privacidad</Link>.
        </span>
      </label>

      {/* Trampa para bots: invisible para personas. */}
      <input name="web" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />

      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}

      <button
        type="submit"
        disabled={estado === 'enviando'}
        className="atardecer rounded-xl px-5 py-3.5 font-semibold text-noche disabled:opacity-60"
      >
        {estado === 'enviando' ? 'Enviando…' : 'Enviar solicitud'}
      </button>
      <p className="text-xs text-tenue">
        Sólo el tatuador que elijas ve tus datos, y los usa para contactarte sobre esta cita. Para cambiarla o
        cancelarla, escríbenos por WhatsApp: si cancelas, la señal no se devuelve.
      </p>
    </form>
  );
}

function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {etiqueta}
      {children}
      {ayuda ? <span className="text-xs font-normal text-tenue">{ayuda}</span> : null}
    </label>
  );
}

/** Hasta 3 fotos de referencia, con vista previa y opción de quitarlas. */
function SelectorFotos({ fotos, onCambio }: { fotos: File[]; onCambio: (f: File[]) => void }) {
  const vistas = useMemo(() => fotos.map((f) => URL.createObjectURL(f)), [fotos]);
  useEffect(() => () => vistas.forEach((u) => URL.revokeObjectURL(u)), [vistas]);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">Fotos de referencia (opcional)</span>
      <span className="text-xs text-tenue">Hasta 3: la idea, un diseño que te guste o la zona del cuerpo. Solo las verá tu tatuador.</span>
      <div className="flex flex-wrap gap-2">
        {vistas.map((u, i) => (
          <div key={u} className="relative size-24 overflow-hidden rounded-xl border border-borde">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={`Foto de referencia ${i + 1}`} className="size-full object-cover" />
            <button
              type="button"
              onClick={() => onCambio(fotos.filter((_, j) => j !== i))}
              aria-label={`Quitar foto ${i + 1}`}
              className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-noche/80 text-sm"
            >
              ✕
            </button>
          </div>
        ))}
        {fotos.length < 3 ? (
          <label className="grid size-24 cursor-pointer place-items-center rounded-xl border border-dashed border-tenue text-center text-xs text-tenue hover:border-texto">
            <span><span className="block text-2xl leading-none">+</span>Añadir foto</span>
            <input
              id="fotos"
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                const nuevas = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
                onCambio([...fotos, ...nuevas].slice(0, 3));
                e.target.value = '';
              }}
            />
          </label>
        ) : null}
      </div>
    </div>
  );
}
