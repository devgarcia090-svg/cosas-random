'use client';

import { useEffect, useState } from 'react';
import { useEstudio } from '@/components/estudio-contexto';
import { DECLARACIONES } from '@/lib/consentimiento';
import { MODULOS, type Modulo } from '@/lib/estudio';
import { supabase } from '@/lib/supabase';
import { CuentasEstudio } from './cuentas';
import { PermisoSoporte } from './soporte';

/** Campos que cambia la responsable (el logo y los colores llegarán más adelante). */
const DATOS = [
  ['nombre', 'Nombre del estudio', 'Estudio Demo'],
  ['nombre_corto', 'Nombre corto (app del móvil)', 'Demo'],
  ['direccion', 'Dirección', 'Calle Mayor, 1 · Madrid'],
  ['ciudad', 'Ciudad', 'Madrid'],
  ['region', 'Comunidad autónoma', 'Comunidad de Madrid'],
  ['telefono', 'Teléfono', '+34 600 000 000'],
  ['instagram', 'Instagram (sin @)', 'estudio'],
  ['mapa', 'Enlace a Google Maps', 'https://maps.google.com/…'],
  ['resenas', 'Enlace para dejar una reseña en Google', 'https://g.page/r/…'],
] as const;
const LEGALES = [
  ['titular', 'Titular (nombre o razón social)', 'Nombre y apellidos o sociedad'],
  ['nif', 'NIF', '12345678Z'],
  ['normativa', 'Normativa de tatuaje que se cita en el consentimiento', 'la normativa de tatuaje de la Comunidad de Madrid'],
] as const;
type Campo = (typeof DATOS)[number][0] | (typeof LEGALES)[number][0];
type Fila = Record<Campo, string | null> & { modulos: Partial<Record<Modulo, boolean>> | null };

/** Ajustes de la responsable: los datos del estudio, el permiso de soporte y las cuentas. */
export function AjustesEstudio() {
  return (
    <>
      <DatosEstudio />
      <TextoConsentimiento />
      <PermisoSoporte />
      <CuentasEstudio />
    </>
  );
}

/** Datos del estudio, textos legales y módulos. Se guardan en su fila de `estudios`. */
function DatosEstudio() {
  const { id } = useEstudio();
  const [fila, setFila] = useState<Fila | null>(null);
  const [estado, setEstado] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const campos = [...DATOS, ...LEGALES].map(([c]) => c).join(', ');
    supabase().from('estudios').select(`${campos}, modulos`).eq('id', id).single()
      .then(({ data }) => setFila((data as unknown as Fila | null) ?? null));
  }, [id]);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const texto = (c: Campo) => String(f.get(c) ?? '').trim() || null;
    const cambios = Object.fromEntries([...DATOS, ...LEGALES].map(([c]) => [c, texto(c)]));
    if (!cambios.nombre) return setEstado('El estudio necesita un nombre.');
    const modulos = Object.fromEntries(Object.keys(MODULOS).map((m) => [m, f.get(`modulo-${m}`) === 'on']));
    setEnviando(true);
    setEstado('');
    const { error } = await supabase().from('estudios').update({ ...cambios, modulos }).eq('id', id);
    setEnviando(false);
    if (error) return setEstado('No se pudo guardar. Los enlaces (mapa, reseñas) tienen que empezar por https://; si no, revisa la conexión y vuelve a intentarlo.');
    // La web y el panel leen el estudio al cargar: se recarga para que todo salga ya con lo nuevo.
    window.location.reload();
  }

  if (!fila) return null;
  const campo = ([c, nombre, ejemplo]: readonly [Campo, string, string]) => (
    <label key={c} className="flex flex-col gap-1 text-sm font-semibold">
      {nombre}
      <input id={`estudio-${c}`} name={c} required={c === 'nombre'} maxLength={c === 'normativa' ? 300 : c === 'nombre' ? 80 : 200} defaultValue={fila[c] ?? ''} placeholder={ejemplo} className="campo" />
    </label>
  );

  return (
    <section aria-labelledby="t-estudio" className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="t-estudio" className="font-display text-lg">Datos del estudio</h2>
        <p className="text-sm text-tenue">Salen en la web, en los mensajes a los clientes y en los textos legales. Lo que dejes vacío no se muestra.</p>
      </div>
      <form onSubmit={guardar} className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">{DATOS.map(campo)}</div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Textos legales</legend>
          <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">{LEGALES.map(campo)}</div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-semibold tracking-[0.3em] text-tenue uppercase">Módulos</legend>
          <p className="text-sm text-tenue">Lo que apagues desaparece del panel y de la web.</p>
          {(Object.entries(MODULOS) as [Modulo, string][]).map(([m, nombre]) => (
            <label key={m} className="flex items-center gap-2 text-sm">
              <input id={`modulo-${m}`} name={`modulo-${m}`} type="checkbox" defaultChecked={fila.modulos?.[m] !== false} className="size-5 shrink-0 accent-[var(--color-rosa)]" />
              {nombre}
            </label>
          ))}
        </fieldset>
        {estado ? <p role="alert" className="text-sm text-aviso">{estado}</p> : null}
        <button type="submit" disabled={enviando} aria-label="Guardar los datos del estudio" className="atardecer self-start rounded-xl px-5 py-2.5 font-semibold text-noche disabled:opacity-60">
          {enviando ? 'Guardando…' : 'Guardar'}
        </button>
      </form>
    </section>
  );
}

/** Declaraciones del consentimiento: el modelo de Calco o el texto propio del estudio. */
function TextoConsentimiento() {
  const { id } = useEstudio();
  const [propio, setPropio] = useState<string[] | null | undefined>();
  const [estado, setEstado] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    supabase().from('estudios').select('consentimiento_declaraciones').eq('id', id).single()
      .then(({ data }) => setPropio((data as { consentimiento_declaraciones: string[] | null } | null)?.consentimiento_declaraciones ?? null));
  }, [id]);

  async function guardar(declaraciones: string[] | null) {
    setEnviando(true);
    setEstado('');
    const { error } = await supabase().from('estudios').update({ consentimiento_declaraciones: declaraciones }).eq('id', id);
    setEnviando(false);
    if (error) return setEstado('No se pudo guardar. Quita las líneas vacías (máximo 12) y revisa la conexión.');
    setPropio(declaraciones);
    setEstado(declaraciones ? 'Guardado. Los consentimientos nuevos usan este texto.' : 'Vuelves al modelo de Calco.');
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const lineas = String(new FormData(e.currentTarget).get('declaraciones') ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
    guardar(lineas.length ? lineas : null);
  }

  if (propio === undefined) return null;
  return (
    <section aria-labelledby="t-consentimiento" className="flex flex-col gap-4 rounded-2xl border border-borde bg-superficie p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 id="t-consentimiento" className="font-display text-lg">Texto del consentimiento</h2>
        <p className="text-sm text-tenue">
          {propio ? 'Usas tu propio texto.' : 'Usas el modelo de Calco para tu comunidad autónoma.'} Una declaración por línea (máximo 12).
          Las preguntas de salud y el consentimiento de datos no se cambian. Los consentimientos ya firmados conservan el texto que firmaron.
        </p>
        <p className="text-sm text-aviso">El texto final es responsabilidad del estudio: revísalo con tu asesor antes de usarlo.</p>
      </div>
      <form onSubmit={enviar} className="flex flex-col gap-3">
        <textarea name="declaraciones" rows={8} maxLength={5000} defaultValue={(propio ?? [...DECLARACIONES]).join('\n')} aria-label="Declaraciones del consentimiento" className="campo" />
        {estado ? <p role="status" className="text-sm text-tenue">{estado}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={enviando} className="atardecer rounded-xl px-5 py-2.5 font-semibold text-noche disabled:opacity-60">Guardar texto</button>
          {propio ? (
            <button type="button" disabled={enviando} onClick={() => guardar(null).then(() => window.location.reload())} className="rounded-xl border border-borde px-4 py-2.5 text-sm font-semibold hover:border-tenue disabled:opacity-60">
              Volver al modelo de Calco
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}
