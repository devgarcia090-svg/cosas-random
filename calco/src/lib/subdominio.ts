// Qué estudio pide la web: el subdominio de <subdominio>.calco.app.
// En local (localhost) y en el despliegue de pruebas de Pages (*.pages.dev, *.workers.dev) no hay subdominio: sale de ?estudio=demo o de NEXT_PUBLIC_ESTUDIO_LOCAL.
// (También lo usa el Worker, Task 7: sin window ni nada de Next.)

const DOMINIO = 'calco.app';

export function subdominioDe(host: string): string | null {
  const h = host.trim().toLowerCase().replace(/:\d+$/, '');
  if (h === 'localhost' || h === '127.0.0.1' || h.endsWith('.pages.dev') || h.endsWith('.workers.dev')) {
    const enUrl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('estudio');
    return enUrl || process.env.NEXT_PUBLIC_ESTUDIO_LOCAL || null;
  }
  if (!h.endsWith(`.${DOMINIO}`)) return null;
  const sub = h.slice(0, -DOMINIO.length - 1);
  // Un solo nivel: «www.demo.calco.app» no es ningún estudio, y «www» tampoco.
  return /^[a-z0-9-]+$/.test(sub) && sub !== 'www' ? sub : null;
}
