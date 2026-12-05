// Textos del consentimiento informado. Los usan el formulario que firma el
// cliente y la copia imprimible del panel, para que coincidan siempre.
// Basado en lo habitual para el Decreto 17/2003 de la Región de Murcia
// (tatuaje y piercing): revisarlo con el estudio antes de usarlo.

export const VERSION_CONSENTIMIENTO = 2;

/** Preguntas de salud: se marcan las que correspondan. */
export const SALUD = [
  { id: 'alergias', texto: 'Alergias (látex, metales, tintas, anestésicos, antibióticos…)' },
  { id: 'diabetes', texto: 'Diabetes' },
  { id: 'coagulacion', texto: 'Problemas de coagulación o tomo anticoagulantes' },
  { id: 'corazon', texto: 'Enfermedad del corazón o de la tensión' },
  { id: 'epilepsia', texto: 'Epilepsia o desmayos' },
  { id: 'piel', texto: 'Problemas de piel en la zona (psoriasis, dermatitis, queloides…)' },
  { id: 'infecciosa', texto: 'Hepatitis, VIH u otra enfermedad infecciosa' },
  { id: 'embarazo', texto: 'Embarazo o lactancia' },
  { id: 'defensas', texto: 'Defensas bajas o en tratamiento (quimioterapia, corticoides…)' },
] as const;

/** Lo que el cliente declara; todas son obligatorias. */
export const DECLARACIONES = [
  'Me han explicado en qué consiste el tatuaje, que es permanente y que quitarlo es costoso y puede no ser completo.',
  'Me han informado de los riesgos (infección, reacción a las tintas, mala cicatrización) y de los cuidados posteriores, que me comprometo a seguir.',
  'Me han informado de que se usa material estéril o de un solo uso.',
  'He contestado con sinceridad a las preguntas de salud y no estoy bajo los efectos del alcohol ni de drogas.',
  'Doy mi consentimiento para que me hagan el tatuaje descrito.',
] as const;

/** Consentimiento explícito para tratar los datos de salud (art. 9.2.a RGPD). Desde la versión 2. */
export const CONSIENTO_SALUD = 'Consiento que el estudio trate mis datos de salud de este formulario para tatuarme con seguridad y los conserve el tiempo que exige la normativa sanitaria.';

export const PERMISO_FOTOS = 'Autorizo al estudio a publicar fotos del tatuaje terminado en su web y sus redes (sin que se me vea la cara).';
/** Texto que firmaron los consentimientos de la versión 1 (se muestra tal cual en su copia). */
export const PERMISO_FOTOS_V1 = 'Autorizo al estudio a publicar fotos del tatuaje terminado en sus redes (sin que se me vea la cara).';

export type DatosConsentimiento = {
  version: number;
  nombre: string;
  dni: string;
  nacimiento: string;
  telefono: string;
  tutor?: { nombre: string; dni: string; relacion: string } | null;
  zona: string;
  descripcion: string;
  salud: string[];
  salud_detalle: string;
  fotos: boolean;
  /** Texto que se firmó (lo guarda el servidor al firmar; en los consentimientos antiguos no está). */
  declaraciones?: string[];
  normativa?: string;
};

export function edad(nacimiento: string, hoy = new Date()) {
  const [a, m, d] = nacimiento.split('-').map(Number);
  let e = hoy.getFullYear() - a;
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) e--;
  return e;
}
