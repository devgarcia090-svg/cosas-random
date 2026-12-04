// Tras `next build`: pone en out/_headers (copia de public/_headers) la dirección de Supabase del build,
// que la CSP lleva como {SUPABASE} (https://…) y {SUPABASE_WS} (wss://…, para el tiempo real).
import { readFileSync, writeFileSync } from 'node:fs';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!url) {
  console.error('cabeceras: falta NEXT_PUBLIC_SUPABASE_URL; out/_headers se queda sin la dirección de Supabase.');
  process.exit(1);
}
const { origin, host, protocol } = new URL(url);
const ws = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}`;
const fichero = new URL('../out/_headers', import.meta.url);
writeFileSync(fichero, readFileSync(fichero, 'utf8').replaceAll('{SUPABASE_WS}', ws).replaceAll('{SUPABASE}', origin));
console.log(`cabeceras: CSP con ${origin}`);
