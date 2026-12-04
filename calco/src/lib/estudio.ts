// Datos del estudio: salen de la base de datos (estudio_publico) según el subdominio.
// En la web se leen con useEstudio() (components/estudio-contexto.tsx).

import { publico } from './supabase';

export type TatuadorPublico = { id: string; slug: string; nombre: string; color: string; estilo: string; instagram: string };

export type Estudio = {
  id: string;
  subdominio: string;
  nombre: string;
  /** Nombre corto de la app en el móvil. */
  nombre_corto: string;
  direccion: string;
  ciudad: string;
  region: string;
  /** Norma sanitaria de tatuaje que se cita en el consentimiento (cambia según la comunidad autónoma). */
  normativa: string;
  telefono: string;
  instagram: string;
  mapa: string;
  /** Para la política de privacidad: nombre o razón social del titular y su NIF. */
  titular: string;
  nif: string;
  /** Enlace para dejar una reseña en Google. Vacío: no se pide reseña. */
  resenas: string;
  logo: string | null;
  color_principal: string | null;
  color_secundario: string | null;
  fondo: 'oscuro' | 'claro';
  modulos: Record<string, boolean>;
  /** Los que están de alta hoy, en orden. */
  tatuadores: TatuadorPublico[];
};

/** Colores de los tatuadores que no tienen uno propio, por orden. */
const PALETA = ['var(--color-t1)', 'var(--color-t2)', 'var(--color-t3)', 'var(--color-t4)', 'var(--color-t5)'];

/** Pone a cada tatuador su color, o el de la paleta según su posición (la lista ya viene en orden). */
export function conColores<T extends { color?: string | null }>(lista: T[]): (T & { color: string })[] {
  return lista.map((t, i) => ({ ...t, color: t.color || PALETA[i % PALETA.length] }));
}

export function colorDe(t: { color?: string | null } | undefined) {
  return t?.color || 'var(--color-tenue)';
}

/** Datos públicos de un estudio activo; null si no existe o está de baja. */
export async function cargarEstudio(subdominio: string): Promise<Estudio | null> {
  const { data, error } = await publico().rpc('estudio_publico', { p_subdominio: subdominio });
  if (error) throw error;
  if (!data) return null;
  const e = data as Record<string, unknown> & { tatuadores: (TatuadorPublico & Record<string, string | null>)[] };
  const s = (k: string) => (typeof e[k] === 'string' ? (e[k] as string) : '');
  return {
    id: s('id'),
    subdominio: s('subdominio'),
    nombre: s('nombre'),
    nombre_corto: s('nombre_corto') || s('nombre'),
    direccion: s('direccion'),
    ciudad: s('ciudad'),
    region: s('region'),
    normativa: s('normativa') || 'la normativa higiénico-sanitaria de tatuaje de su comunidad autónoma',
    telefono: s('telefono'),
    instagram: s('instagram'),
    mapa: s('mapa'),
    titular: s('titular'),
    nif: s('nif'),
    resenas: s('resenas'),
    logo: s('logo') || null,
    color_principal: s('color_principal') || null,
    color_secundario: s('color_secundario') || null,
    fondo: s('fondo') === 'claro' ? 'claro' : 'oscuro',
    modulos: (e.modulos as Record<string, boolean> | null) ?? {},
    tatuadores: conColores(e.tatuadores.map((t) => ({ ...t, estilo: t.estilo ?? '', instagram: t.instagram ?? '' }))),
  };
}

/** Partes de la app que cada estudio enciende o apaga (Ajustes del responsable). */
export const MODULOS = {
  regalos: 'Tarjetas regalo',
  bizum: 'Señal por Bizum',
  galeria: 'Galería de trabajos en la web',
  consentimientos: 'Consentimiento informado',
  cuidados: 'Cuidados y seguimiento',
  telegram: 'Avisos por Telegram',
} as const;
export type Modulo = keyof typeof MODULOS;

/** Encendido salvo que el estudio lo haya apagado. */
export function conModulo(e: Estudio, m: Modulo) {
  return e.modulos[m] !== false;
}

/** «Ana y Leo», «Ana, Luis y Marta»… */
export function nombresTatuadores(e: Estudio): string {
  return e.tatuadores.map((t) => t.nombre).join(', ').replace(/, ([^,]*)$/, ' y $1');
}

/** Jornada que dibuja cada franja del calendario. */
export const JORNADA = { desde: 10, hasta: 21 };
