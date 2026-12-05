'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Firma } from '@/components/firma';
import { CONSIENTO_SALUD, DECLARACIONES, edad, PERMISO_FOTOS, SALUD, VERSION_CONSENTIMIENTO, type DatosConsentimiento } from '@/lib/consentimiento';
import { useEstudio } from '@/components/estudio-contexto';
import { conModulo } from '@/lib/estudio';
import { diaLargo, hoy } from '@/lib/fechas';
import { publico } from '@/lib/supabase';

/** Datos de la última vez. El DNI no viaja entero (solo sus 4 últimos caracteres, como pista): se vuelve a escribir. */
type Previo = { nombre?: string; dni_final?: string; nacimiento?: string; telefono?: string; tutor?: { nombre: string; relacion: string } | null };
type Info = { tatuador: string; fecha: string | null; cliente: string; firmado: boolean; previo?: Previo | null; texto?: { declaraciones: string[] } };

/** Respuesta de la base de datos cuando el estudio está dado de baja, o un enlace de otro estudio (no del de esta web). */
const noDisponible = (d: unknown, subdominio: string) =>
  typeof d === 'object' && d !== null && ((d as { error?: string }).error === 'no_disponible' || (d as { subdominio?: string }).subdominio !== subdominio);

export function FormularioConsentimiento() {
  const estudio = useEstudio();
  const token = useSearchParams().get('t') ?? '';
  const [cargada, setInfo] = useState<Info | null | 'no' | 'no_disponible'>(null);
  const activo = conModulo(estudio, 'consentimientos');
  const info = !activo ? 'no_disponible' : token ? cargada : 'no';
  const [menor, setMenor] = useState(false);
  const [firma, setFirma] = useState<string | null>(null);
  const [estado, setEstado] = useState<'editando' | 'enviando' | 'hecho'>('editando');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !activo) return;
    publico().rpc('consentimiento_ver', { p_token: token }).then(({ data }) => {
      if (noDisponible(data, estudio.subdominio)) return setInfo('no_disponible');
      const i = (data as Info | null) ?? null;
      setInfo(i ?? 'no');
      // Si ya firmó antes con un tutor, la casilla de menor sale marcada (puede quitarla).
      if (i?.previo?.tutor) setMenor(true);
    });
  }, [token, activo, estudio.subdominio]);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const t = (k: string) => String(f.get(k) ?? '').trim();
    // La casilla manda; la fecha sólo sirve para avisar si no cuadra con ella.
    const anios = edad(t('nacimiento'));
    if (anios < 18 && !menor) return setError(`Por tu fecha de nacimiento tienes ${anios} años. Revisa la fecha o marca «Soy menor de 18 años» y añade los datos de tu madre, padre o tutor.`);
    if (anios >= 18 && menor) return setError('Has marcado que eres menor de 18 años, pero tu fecha de nacimiento dice que no. Revisa la fecha o quita la marca.');
    if (!firma) return setError(menor ? 'Falta la firma de la madre, el padre o el tutor.' : 'Falta tu firma.');
    const datos: DatosConsentimiento = {
      version: VERSION_CONSENTIMIENTO,
      nombre: t('nombre'),
      dni: t('dni').toUpperCase(),
      nacimiento: t('nacimiento'),
      telefono: t('telefono'),
      tutor: menor ? { nombre: t('tutor_nombre'), dni: t('tutor_dni').toUpperCase(), relacion: t('tutor_relacion') } : null,
      zona: t('zona'),
      descripcion: t('descripcion'),
      salud: SALUD.filter((s) => f.get(`salud-${s.id}`) === 'on').map((s) => s.id),
      salud_detalle: t('salud_detalle'),
      fotos: f.get('fotos') === 'on',
    };
    setEstado('enviando');
    setError('');
    const { data, error } = await publico().rpc('consentimiento_firmar', { p_token: token, p_datos: datos, p_firma: firma });
    if (!error && noDisponible(data, estudio.subdominio)) return setInfo('no_disponible');
    if (error || data !== true) {
      setEstado('editando');
      return setError(data === false ? 'Este consentimiento ya estaba firmado.' : 'No se pudo enviar. Revisa la conexión y vuelve a intentarlo.');
    }
    setEstado('hecho');
    window.scrollTo({ top: 0 });
  }

  if (info === null) return <p className="text-tenue">Cargando…</p>;
  if (info === 'no_disponible') {
    return (
      <Aviso titulo="Enlace no disponible">
        Este enlace no se puede abrir en esta web, así que no se puede firmar aquí. Habla directamente con el estudio.
      </Aviso>
    );
  }
  if (info === 'no') {
    return (
      <Aviso titulo="Enlace no válido">
        Este enlace no existe o está incompleto. Pide al estudio que te lo vuelva a enviar.
      </Aviso>
    );
  }
  if (estado === 'hecho' || info.firmado) {
    return (
      <Aviso titulo={estado === 'hecho' ? '¡Firmado, gracias!' : 'Ya está firmado'}>
        {info.tatuador} ya tiene tu consentimiento. Nos vemos {info.fecha ? `el ${diaLargo(info.fecha).toLowerCase()}` : 'en el estudio'}.
      </Aviso>
    );
  }

  const previo = info.previo;
  return (
    <form onSubmit={enviar} className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <span className="atardecer h-1 w-16 rounded-full" />
        <h1 className="font-display text-3xl">Consentimiento informado</h1>
        <p className="text-tenue">
          Antes de tatuarte necesitamos tus datos, unas preguntas de salud y tu firma. Tardas un par de minutos.
          {info.fecha ? ` Es para tu cita del ${diaLargo(info.fecha).toLowerCase()} con ${info.tatuador}.` : ` Es para tu tatuaje con ${info.tatuador}.`}
        </p>
        {previo ? (
          <p className="rounded-xl border border-borde bg-superficie px-4 py-3 text-sm">
            Hemos rellenado tus datos de la última vez: revísalos y escribe de nuevo el DNI. Las preguntas de salud contéstalas otra vez, porque pueden haber cambiado.
          </p>
        ) : null}
      </div>

      <Seccion titulo="Tus datos">
        <Campo etiqueta="Nombre y apellidos">
          <input id="nombre" name="nombre" required minLength={3} maxLength={120} autoComplete="name" defaultValue={previo?.nombre ?? info.cliente} className="campo" />
        </Campo>
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <Campo etiqueta="DNI o NIE">
            <input id="dni" name="dni" required minLength={8} maxLength={12} autoCapitalize="characters" placeholder={previo?.dni_final ? `Termina en ${previo.dni_final}` : undefined} className="campo uppercase" />
          </Campo>
          <Campo etiqueta="Fecha de nacimiento">
            <input id="nacimiento" name="nacimiento" type="date" required max={hoy()} defaultValue={previo?.nacimiento} className="campo" />
          </Campo>
        </div>
        <Campo etiqueta="Teléfono">
          <input id="telefono" name="telefono" type="tel" required minLength={9} maxLength={20} autoComplete="tel" defaultValue={previo?.telefono} className="campo" />
        </Campo>
        <label className="flex items-center gap-3 text-sm">
          <input id="menor" type="checkbox" checked={menor} onChange={(e) => setMenor(e.target.checked)} className="size-5 shrink-0 accent-[var(--color-rosa)]" />
          Soy menor de 18 años
        </label>
      </Seccion>

      {menor ? (
        <Seccion titulo="Madre, padre o tutor">
          <p className="text-sm text-tenue">Como eres menor de 18 años, tiene que autorizarlo y firmar tu madre, tu padre o tu tutor legal, que debe venir contigo a la cita.</p>
          <Campo etiqueta="Nombre y apellidos">
            <input id="tutor_nombre" name="tutor_nombre" required minLength={3} maxLength={120} defaultValue={previo?.tutor?.nombre} className="campo" />
          </Campo>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <Campo etiqueta="DNI o NIE">
              <input id="tutor_dni" name="tutor_dni" required minLength={8} maxLength={12} autoCapitalize="characters" className="campo uppercase" />
            </Campo>
            <Campo etiqueta="Es tu…">
              <select id="tutor_relacion" name="tutor_relacion" defaultValue={previo?.tutor?.relacion} className="campo">
                <option>Madre</option>
                <option>Padre</option>
                <option>Tutor legal</option>
              </select>
            </Campo>
          </div>
        </Seccion>
      ) : null}

      <Seccion titulo="El tatuaje">
        <Campo etiqueta="Zona del cuerpo">
          <input id="zona" name="zona" required maxLength={80} placeholder="Ej.: antebrazo izquierdo" className="campo" />
        </Campo>
        <Campo etiqueta="Qué te vas a tatuar (opcional)">
          <input id="descripcion" name="descripcion" maxLength={200} placeholder="Ej.: golondrina fine line, 5 cm" className="campo" />
        </Campo>
      </Seccion>

      <Seccion titulo="Salud">
        <p className="text-sm text-tenue">Marca lo que te pase. Si no te pasa nada, déjalo sin marcar.</p>
        <div className="flex flex-col divide-y divide-borde rounded-xl border border-borde">
          {SALUD.map((s) => (
            <label key={s.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <input id={`salud-${s.id}`} name={`salud-${s.id}`} type="checkbox" className="size-5 shrink-0 accent-[var(--color-rosa)]" />
              {s.texto}
            </label>
          ))}
        </div>
        <Campo etiqueta="Si has marcado algo o tomas alguna medicación, cuéntanoslo">
          <textarea id="salud_detalle" name="salud_detalle" maxLength={600} rows={2} className="campo" />
        </Campo>
      </Seccion>

      <Seccion titulo="Declaro que">
        <div className="flex flex-col gap-3">
          {(info.texto?.declaraciones ?? DECLARACIONES).map((d, i) => (
            <label key={i} className="flex items-start gap-3 text-sm">
              <input id={`declaro-${i}`} type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-[var(--color-rosa)]" />
              {d}
            </label>
          ))}
          <label className="flex items-start gap-3 text-sm">
            <input id="consiento-salud" type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-[var(--color-rosa)]" />
            {CONSIENTO_SALUD}
          </label>
          <label className="flex items-start gap-3 border-t border-borde pt-3 text-sm">
            <input id="fotos" name="fotos" type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--color-rosa)]" />
            <span>{PERMISO_FOTOS} <span className="text-tenue">(Opcional.)</span></span>
          </label>
        </div>
      </Seccion>

      <Seccion titulo="Firma">
        <Firma onCambio={setFirma} etiqueta={menor ? 'Firma de la madre, el padre o el tutor' : 'Tu firma'} />
        <p className="text-xs text-tenue">
          {estudio.nombre} guarda este documento como exige la normativa sanitaria. Solo lo ve tu tatuador. Más información en la{' '}
          <Link href="/privacidad/" target="_blank" className="underline underline-offset-2">política de privacidad</Link>.
        </p>
      </Seccion>

      {error ? <p role="alert" className="text-sm text-aviso">{error}</p> : null}
      <button type="submit" disabled={estado === 'enviando'} className="atardecer rounded-xl px-5 py-3.5 font-semibold text-noche disabled:opacity-60">
        {estado === 'enviando' ? 'Enviando…' : 'Firmar y enviar'}
      </button>
    </form>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 text-xs font-semibold tracking-[0.3em] text-tenue uppercase">{titulo}</legend>
      {children}
    </fieldset>
  );
}

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold">
      {etiqueta}
      {children}
    </label>
  );
}

function Aviso({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-6" role="status">
      <span className="atardecer h-1 w-16 rounded-full" />
      <h1 className="font-display text-xl">{titulo}</h1>
      <p className="text-tenue">{children}</p>
    </div>
  );
}
