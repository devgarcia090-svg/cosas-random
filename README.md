# cosas-random

## Proyectos

- [`pedidos-qr/`](pedidos-qr/) — carta digital por QR con servicio en mesa (Next.js + Supabase).
- [`calco/`](calco/) — agenda de citas multiestudio para tatuadores (parte de `agenda-tatuajes/`; Next.js + Supabase).
- [`agenda-tatuajes/`](agenda-tatuajes/) — agenda de citas de Origin Tattoo Studio: huecos públicos por QR, solicitudes y panel por tatuador (Next.js estático + Supabase, para Cloudflare Pages).

## Despliegues: cada proyecto va por su lado

Cada carpeta es un proyecto independiente (su `package.json`, su base de datos y su
despliegue). Para que tocar uno no mueva a los demás:

| Carpeta | Despliegue | Se reconstruye solo si cambia | Base de datos |
|---|---|---|---|
| `agenda-tatuajes/` | Cloudflare Pages `origin-tattoo` (raíz `agenda-tatuajes`) | `agenda-tatuajes/*` | Supabase de Origin (producción) |
| `calco/` | Cloudflare Pages `calco` (raíz `calco`) | `calco/*` | Supabase `calco` (proyecto aparte) |
| `sitio-recuperado/` | Worker `mayarottweiler` (`wrangler.jsonc` de la raíz) | su propia configuración | — |
| `pedidos-qr/` | sin desplegar | — | Supabase propio |

- En Cloudflare Pages esto se logra con **Build watch paths** (en la API,
  `source.config.path_includes`): cada proyecto solo se construye cuando cambian
  archivos de su carpeta. Un cambio en `calco/`, `docs/` o en este README no
  reconstruye Origin.
- Nunca se comparten claves, proyectos de Supabase ni proyectos de Pages entre
  carpetas. Calco no usa nada de Origin (ni al revés).
- Al crear un proyecto de Pages nuevo, pon su carpeta raíz y su *watch path*
  desde el primer día.

