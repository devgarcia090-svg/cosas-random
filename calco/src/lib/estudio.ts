// Datos del estudio: todo lo que cambia para montar la app en otro estudio está
// aquí (ver PLANTILLA.md). Los tatuadores tienen que coincidir con supabase/seed.sql
// (el slug es la dirección de su agenda: /sergio, /josan).

export const ESTUDIO = {
  nombre: 'Origin Tattoo Studio',
  /** Cómo se parte el nombre en la cabecera (dos líneas) y nombre corto de la app en el móvil. */
  cabecera: ['Origin Tattoo', 'Studio'],
  nombreCorto: 'Origin',
  /** Dirección de la web (sin barra final). La misma que la fila de la tabla «estudio» en Supabase. */
  web: 'https://origin-tattoo.pages.dev',
  ciudad: 'Cartagena',
  region: 'Murcia',
  /** Norma sanitaria de tatuaje que se cita en el consentimiento (cambia según la comunidad autónoma). */
  normativa: 'la normativa higiénico-sanitaria de tatuaje de la Región de Murcia',
  direccion: 'Calle Paz de Belgrado, 13 · Cartagena',
  mapa: 'https://maps.google.com/?q=Calle+Paz+de+Belgrado+13+Cartagena',
  telefono: '+34 690 314 229',
  instagram: 'origintattoospain',
  /** Para la política de privacidad: nombre o razón social del titular y su NIF. */
  titular: '',
  nif: '',
  /** Enlace para dejar una reseña en Google (Google Business Profile → «Pedir reseñas»). Vacío: no se pide reseña. */
  resenas: '',
};

export const TATUADORES = [
  { slug: 'sergio', nombre: 'Sergio', color: 'var(--color-sergio)' },
  { slug: 'josan', nombre: 'Josan', color: 'var(--color-josan)' },
] as const;

/** Presentación de cada tatuador y sus trabajos destacados (fotos en public/trabajos). */
export const ARTISTAS: Record<string, { estilo: string; instagram: string; trabajos: { img: string; titulo: string; detalle: string; alt: string }[] }> = {
  sergio: {
    estilo: 'Anime y blackwork con puntillismo',
    instagram: 'sergioescuderotattoo',
    trabajos: [
      { img: '/trabajos/sergio-jack.webp', titulo: 'Jack el Destripador', detalle: '1.er premio Anime · Ibiza Tattoo Convention', alt: 'Tatuaje en el muslo de Jack el Destripador estilo anime, junto al trofeo de primer premio' },
      { img: '/trabajos/sergio-cell.webp', titulo: 'Perfect Cell', detalle: '2.º premio Anime · Sevilla Tattoo Convention 2026', alt: 'Tatuaje de Perfect Cell en el muslo, junto al trofeo de segundo premio de anime' },
      { img: '/trabajos/sergio-roshi.webp', titulo: 'Muten Roshi', detalle: 'Categoría Anime · Jerez 2026', alt: 'Tatuaje de Muten Roshi en el muslo, en puntillismo, junto a un trofeo' },
    ],
  },
  josan: {
    estilo: 'Realismo en negro y gris',
    instagram: 'josanalbaladejotattoo',
    trabajos: [
      { img: '/trabajos/josan-egipcia.webp', titulo: 'Manga egipcia', detalle: 'Manga completa, ya curada', alt: 'Manga completa de realismo con una reina egipcia y Anubis' },
      { img: '/trabajos/josan-angel.webp', titulo: 'Ángel', detalle: '10 horas de trabajo', alt: 'Tatuaje realista de un ángel rezando en el antebrazo' },
      { img: '/trabajos/josan-mono.webp', titulo: 'Mono', detalle: 'Propuesta para Almería Tattoo Convention', alt: 'Tatuaje realista de un mono con puro en la pierna' },
    ],
  },
};

/** «Sergio y Josan», «Ana, Luis y Marta»… */
export const NOMBRES_TATUADORES = TATUADORES.map((t) => t.nombre).join(', ').replace(/, ([^,]*)$/, ' y $1');

export type Slug = (typeof TATUADORES)[number]['slug'];

export function colorDe(slug: string) {
  return TATUADORES.find((t) => t.slug === slug)?.color ?? 'var(--color-tenue)';
}

/** Jornada que dibuja cada franja del calendario. */
export const JORNADA = { desde: 10, hasta: 21 };
