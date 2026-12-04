import { useContext } from 'react';
import { SoloLectura } from './soporte';

/** Número para WhatsApp (con prefijo, sin «+») si el contacto es un teléfono; si no, null. */
export function numeroWhatsapp(contacto: string) {
  const digitos = contacto.replace(/[^\d+]/g, '');
  if (digitos.replace('+', '').length < 9) return null;
  return digitos.startsWith('+') ? digitos.slice(1) : digitos.length === 9 ? '34' + digitos : digitos;
}

/** Enlaces para contactar a un cliente según lo que haya dejado (teléfono o @instagram). En soporte, solo el dato. */
export function EnlacesContacto({ contacto }: { contacto: string }) {
  const soloLectura = useContext(SoloLectura);
  const wa = soloLectura ? null : numeroWhatsapp(contacto);
  const insta = !soloLectura && contacto.trim().match(/^@?([a-zA-Z0-9._]{2,30})$/);

  const clase = 'rounded-full border border-borde px-3 py-1 text-xs font-semibold hover:border-tenue';
  return (
    <span className="flex flex-wrap items-center gap-2">
      <span className="text-sm tabular-nums">{contacto}</span>
      {wa ? (
        <>
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={clase}>WhatsApp</a>
          <a href={`tel:+${wa}`} className={clase}>Llamar</a>
        </>
      ) : insta ? (
        <a href={`https://instagram.com/${insta[1]}`} target="_blank" rel="noreferrer" className={clase}>Instagram</a>
      ) : null}
    </span>
  );
}
