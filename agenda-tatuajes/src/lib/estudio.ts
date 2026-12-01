// Datos del estudio. Los tatuadores tienen que coincidir con supabase/seed.sql
// (el slug es la dirección de su agenda: /sergio, /josan).

export const ESTUDIO = {
  nombre: 'Origin Tattoo Studio',
  direccion: 'Calle Paz de Belgrado, 13 · Cartagena',
  mapa: 'https://maps.google.com/?q=Calle+Paz+de+Belgrado+13+Cartagena',
  telefono: '+34 690 314 229',
  instagram: 'origintattoospain',
};

export const TATUADORES = [
  { slug: 'sergio', nombre: 'Sergio', color: 'var(--color-sergio)' },
  { slug: 'josan', nombre: 'Josan', color: 'var(--color-josan)' },
] as const;

export type Slug = (typeof TATUADORES)[number]['slug'];

export function colorDe(slug: string) {
  return TATUADORES.find((t) => t.slug === slug)?.color ?? 'var(--color-tenue)';
}

/** Jornada que dibuja cada franja del calendario. */
export const JORNADA = { desde: 10, hasta: 21 };
