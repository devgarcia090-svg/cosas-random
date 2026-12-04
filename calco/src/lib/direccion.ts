'use client';

import { useSyncExternalStore } from 'react';

const sinCambios = () => () => {};

/**
 * La dirección de la página (location.href), leída sin tocar `location` al renderizar.
 * null al generar el HTML estático, donde no hay dirección.
 */
export function useDireccion(): URL | null {
  const href = useSyncExternalStore(sinCambios, () => location.href, () => null);
  return href ? new URL(href) : null;
}
