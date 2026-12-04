# Montar la app para otro estudio

La app está hecha para Origin Tattoo Studio, pero todo lo propio del estudio está
en pocos sitios. Para otro estudio se copia el proyecto, se cambian esos sitios y
se crean su base de datos y su web. Cuenta con unas horas, la mayoría esperando a
que el estudio te pase textos, fotos y logo.

## 0. Lo que te tiene que dar el estudio

- Nombre, dirección, ciudad y comunidad autónoma, teléfono e Instagram.
- Titular y NIF (para el aviso legal y la privacidad).
- Logo en blanco y en negro (PNG cuadrado, fondo transparente, 512 px o más).
- Sus colores (si no, se queda la paleta de atardecer).
- Cada tatuador: nombre, estilo, Instagram, tres fotos de trabajos y el correo
  con el que entrará al panel.
- Su normativa sanitaria de tatuaje (cambia por comunidad autónoma) y, si la
  tienen, su hoja de cuidados.
- Enlace de reseñas de Google (opcional).

## 1. Copiar el proyecto

Copia la carpeta `agenda-tatuajes` a un repositorio nuevo del estudio (o haz un
fork). Cada estudio tiene el suyo: su web, su base de datos y sus datos aparte.

## 2. Cambiar lo del estudio en el código

| Qué | Dónde |
| --- | --- |
| Nombre, cabecera, nombre corto de la app, web, dirección, ciudad, comunidad, teléfono, Instagram, titular, NIF, normativa, reseñas | `src/lib/estudio.ts` → `ESTUDIO` |
| Tatuadores (slug = su dirección, `/ana/`), color y presentación con sus trabajos | `src/lib/estudio.ts` → `TATUADORES` y `ARTISTAS` |
| Colores (fondo, superficies, atardecer, color de cada tatuador) | `src/app/globals.css` → bloque `@theme` |
| Logo de la cabecera, del consentimiento y de la tarjeta regalo | `public/logo-blanco.png`, `public/logo-negro.png`, `public/logo-96.webp` |
| Icono de la app y de la pestaña | `public/iconos/*.png`, `src/app/icon.png`, `src/app/apple-icon.png` |
| Imagen al compartir el enlace (1200 × 630) | `public/og.jpg` |
| Fotos de trabajos | `public/trabajos/` (cada foto en `.webp` y su versión `-600.webp`) |
| Textos del consentimiento (salud, declaraciones, permiso de fotos) | `src/lib/consentimiento.ts` (revísalos con el estudio y su normativa) |
| Hoja de cuidados | `src/lib/cuidados.ts` |
| Tatuadores en la base de datos (mismos slug que en `estudio.ts`) | `supabase/seed.sql` |

Busca después `origin` y `Origin` en `src/` por si queda algo (las claves de
`localStorage` con «origin-» pueden quedarse igual).

## 3. Base de datos (Supabase)

Sigue «Puesta en marcha → 1. Supabase» del README: proyecto nuevo, todas las
migraciones en orden, `seed.sql`, registro cerrado, una cuenta por tatuador y
vincularlas. Después, en el SQL Editor, los datos del estudio para los mensajes
de Telegram y de los avisos:

```sql
update public.estudio set nombre = 'Nombre del estudio', web = 'https://su-web.pages.dev';
```

Opcional: cuenta de mostrador (`insert into public.recepcion …`) y Telegram
(lo configura la cuenta de administración desde el panel).

## 4. Avisos en la app

Sigue «Avisos en la app» del README: claves VAPID nuevas para este estudio
(nunca reutilices las de otro), la función `avisar` y la fila de `push_config`.

## 5. Web (Cloudflare Pages)

Sigue «Puesta en marcha → 2. Cloudflare Pages» del README con un proyecto nuevo
y sus variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_VAPID_KEY`, `NODE_VERSION`). Cambia en
`public/_headers` la dirección de Supabase de la CSP por la del proyecto nuevo:
si no, la web no podrá hablar con su base de datos.

## 6. Comprobar antes de entregar

- [ ] La portada y la agenda de cada tatuador muestran sus datos, fotos y colores.
- [ ] Pedir una cita desde el móvil llega al panel (y a Telegram o a los avisos).
- [ ] Cada tatuador entra con su cuenta, cambia la contraseña y solo ve lo suyo.
- [ ] El consentimiento se firma desde el móvil y se imprime en una página.
- [ ] La app se instala en un iPhone y los avisos llegan («Probar» en Ajustes).
- [ ] Señal por Bizum: cada tatuador ha puesto su número en Ajustes.
- [ ] `/privacidad/` y `/aviso-legal/` llevan el titular y el NIF.
- [ ] Cartel QR impreso con la dirección definitiva (si luego cambia el dominio,
      hay que reimprimirlo).
