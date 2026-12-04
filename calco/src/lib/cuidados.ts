// Mensajes que el tatuador manda por WhatsApp después de tatuar. Escritos para
// que el estudio los cambie a su gusto: son solo texto.
import type { Estudio } from './estudio';

const nombrePila = (cliente: string) => (cliente ? ` ${cliente.trim().split(' ')[0]}` : '');

/** Cuidados del tatuaje, para mandar al acabar la cita. */
export function mensajeCuidados(estudio: Estudio, cliente: string, tatuador: string) {
  return [
    `Hola${nombrePila(cliente)}, gracias por confiar en ${estudio.nombre}. Estos son los cuidados de tu tatuaje:`,
    '',
    '1. Quita el film a las 2–4 horas y lava con agua tibia y jabón neutro, con las manos limpias. Seca a toques con papel.',
    '2. Ponte una capa fina de crema cicatrizante 2–3 veces al día durante 2 semanas.',
    '3. No rasques ni arranques las costras, aunque pique.',
    '4. Nada de sol, piscina, mar ni sauna mientras cicatriza (unas 3 semanas). Después, protector solar alto siempre.',
    '5. Ropa holgada sobre el tatuaje los primeros días.',
    '',
    `Cualquier duda, escríbenos por aquí. — ${tatuador}, ${estudio.nombre}`,
  ].join('\n');
}

/** A la semana: cómo va la curación y, si hay enlace, la reseña en Google. */
export function mensajeSeguimiento(estudio: Estudio, cliente: string, tatuador: string) {
  return (
    `Hola${nombrePila(cliente)}, soy ${tatuador}, de ${estudio.nombre}. ¿Qué tal va la curación de tu tatuaje? Si tienes cualquier duda, escríbenos.` +
    (estudio.resenas ? `\n\nSi te ha gustado, nos ayudaría muchísimo una reseña en Google: ${estudio.resenas}\n\n¡Gracias!` : '')
  );
}
